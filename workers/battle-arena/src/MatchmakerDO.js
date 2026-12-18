import { DurableObject } from 'cloudflare:workers';
import {
  QUICK_QUEUE_TTL_MS,
  normalizeLevelId,
  selectQuickMatchCandidate,
} from './battleLogic.js';

const PRIVATE_ROOM_TTL_MS = 30 * 60 * 1000;
const ROOM_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function generateRoomCode() {
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += ROOM_CODE_CHARS[Math.floor(Math.random() * ROOM_CODE_CHARS.length)];
  }
  return code;
}

export class MatchmakerDO extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.ctx.storage.sql.exec(`
      CREATE TABLE IF NOT EXISTS waiting_queue (
        room_id TEXT PRIMARY KEY,
        room_code TEXT NOT NULL,
        mode TEXT NOT NULL,
        host_user_id TEXT NOT NULL,
        host_elo INTEGER NOT NULL DEFAULT 1000,
        host_xp INTEGER NOT NULL DEFAULT 0,
        level_id TEXT NOT NULL DEFAULT 'mixed',
        topic_id TEXT,
        created_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_waiting_queue_mode ON waiting_queue (mode, created_at ASC);

      CREATE TABLE IF NOT EXISTS room_codes (
        room_code TEXT PRIMARY KEY,
        room_id TEXT NOT NULL,
        mode TEXT NOT NULL,
        created_at INTEGER NOT NULL
      );
    `);

    for (const ddl of [
      'ALTER TABLE waiting_queue ADD COLUMN host_xp INTEGER NOT NULL DEFAULT 0',
      "ALTER TABLE waiting_queue ADD COLUMN level_id TEXT NOT NULL DEFAULT 'mixed'",
    ]) {
      try {
        this.ctx.storage.sql.exec(ddl);
      } catch (_) {
        // Column already exists
      }
    }
  }

  cleanupExpired(now = Date.now()) {
    this.ctx.storage.sql.exec('DELETE FROM waiting_queue WHERE created_at < ?', now - QUICK_QUEUE_TTL_MS);
    this.ctx.storage.sql.exec('DELETE FROM room_codes WHERE created_at < ?', now - PRIVATE_ROOM_TTL_MS);
  }

  allocateUniqueCode() {
    for (let i = 0; i < 12; i++) {
      const code = generateRoomCode();
      const exists = this.ctx.storage.sql
        .exec('SELECT room_code FROM room_codes WHERE room_code = ?', code)
        .toArray()[0];
      if (!exists) return code;
    }
    return `${Date.now().toString(36).slice(-6)}`.toUpperCase();
  }

  async fetch(request) {
    const url = new URL(request.url);
    const now = Date.now();
    this.cleanupExpired(now);

    if (request.method === 'POST' && url.pathname === '/queue/claim-or-create') {
      const body = await request.json().catch(() => null);
      const userId = String(body?.userId || '').trim();
      const mode = String(body?.mode || 'speed_blitz').trim();
      const elo = Number(body?.elo) || 1000;
      const xp = Math.max(0, Number(body?.xp) || 0);
      const levelId = normalizeLevelId(body?.levelId);
      const topicId = body?.topicId ? String(body.topicId) : null;

      if (!userId) return Response.json({ ok: false, error: 'Missing userId' }, { status: 400 });

      // Remove any previous stale waiting room owned by the same user
      this.ctx.storage.sql.exec('DELETE FROM waiting_queue WHERE host_user_id = ?', userId);

      // Load active waiting rooms for this mode and pick best match by:
      // 1) exact level_id first (relaxes across levels after CROSS_LEVEL_RELAX_MS),
      // 2) closest XP rank (ABS(host_xp - xp)), 3) FIFO wait order
      const candidates = this.ctx.storage.sql
        .exec('SELECT * FROM waiting_queue WHERE mode = ? AND host_user_id != ?', mode, userId)
        .toArray();

      const match = selectQuickMatchCandidate(candidates, {
        userId,
        mode,
        xp,
        levelId,
        topicId,
        now,
      });

      if (match) {
        this.ctx.storage.sql.exec('DELETE FROM waiting_queue WHERE room_id = ?', match.room_id);
        return Response.json({
          ok: true,
          matched: true,
          roomId: match.room_id,
          roomCode: match.room_code,
        });
      }

      const roomId = crypto.randomUUID();
      const roomCode = this.allocateUniqueCode();
      this.ctx.storage.sql.exec(
        'INSERT INTO waiting_queue (room_id, room_code, mode, host_user_id, host_elo, host_xp, level_id, topic_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        roomId,
        roomCode,
        mode,
        userId,
        elo,
        xp,
        levelId,
        topicId,
        now
      );
      this.ctx.storage.sql.exec(
        'INSERT OR REPLACE INTO room_codes (room_code, room_id, mode, created_at) VALUES (?, ?, ?, ?)',
        roomCode,
        roomId,
        mode,
        now
      );

      return Response.json({
        ok: true,
        matched: false,
        roomId,
        roomCode,
      });
    }

    // Progressive cross-level sweep invoked by a waiting quick-match player after CROSS_LEVEL_RELAX_MS:
    // atomically merges two waiting players from different levels (e.g. A1-A2 & Mixed) if both are still open!
    if (request.method === 'POST' && url.pathname === '/queue/try-relax') {
      const body = await request.json().catch(() => null);
      const userId = String(body?.userId || '').trim();
      const ownRoomId = String(body?.roomId || '').trim();
      const xp = Math.max(0, Number(body?.xp) || 0);
      if (!userId || !ownRoomId) {
        return Response.json({ ok: false, error: 'Missing userId or roomId' }, { status: 400 });
      }

      const ownRow = this.ctx.storage.sql
        .exec('SELECT * FROM waiting_queue WHERE room_id = ? AND host_user_id = ?', ownRoomId, userId)
        .toArray()[0];

      // Own room already matched or expired
      if (!ownRow || ownRow.topic_id) {
        return Response.json({ ok: true, matched: false });
      }

      const candidates = this.ctx.storage.sql
        .exec('SELECT * FROM waiting_queue WHERE mode = ? AND host_user_id != ?', ownRow.mode, userId)
        .toArray();

      const match = selectQuickMatchCandidate(candidates, {
        userId,
        mode: ownRow.mode,
        xp,
        levelId: ownRow.level_id,
        topicId: null,
        now,
        allowRelaxSelf: true,
      });

      if (!match) {
        return Response.json({ ok: true, matched: false });
      }

      // Atomically remove both rooms from public waiting_queue before joining
      this.ctx.storage.sql.exec('DELETE FROM waiting_queue WHERE room_id IN (?, ?)', ownRoomId, match.room_id);
      return Response.json({
        ok: true,
        matched: true,
        roomId: match.room_id,
        roomCode: match.room_code,
        mode: match.mode,
      });
    }

    if (request.method === 'POST' && url.pathname === '/room/register-private') {
      const body = await request.json().catch(() => null);
      const mode = String(body?.mode || 'speed_blitz').trim();
      const roomId = crypto.randomUUID();
      const roomCode = this.allocateUniqueCode();
      this.ctx.storage.sql.exec(
        'INSERT OR REPLACE INTO room_codes (room_code, room_id, mode, created_at) VALUES (?, ?, ?, ?)',
        roomCode,
        roomId,
        mode,
        now
      );
      return Response.json({ ok: true, roomId, roomCode });
    }

    if (request.method === 'POST' && url.pathname === '/room/resolve') {
      const body = await request.json().catch(() => null);
      const roomCode = String(body?.roomCode || '').trim().toUpperCase();
      if (!roomCode) return Response.json({ ok: false, error: 'Thiếu mã phòng.' }, { status: 400 });
      const row = this.ctx.storage.sql
        .exec('SELECT room_id, mode FROM room_codes WHERE room_code = ?', roomCode)
        .toArray()[0];
      if (!row) {
        return Response.json({ ok: false, error: 'Không tìm thấy phòng hoặc phòng đã hết hạn.' }, { status: 404 });
      }
      return Response.json({ ok: true, roomId: row.room_id, mode: row.mode, roomCode });
    }

    if (request.method === 'POST' && url.pathname === '/queue/remove') {
      const body = await request.json().catch(() => null);
      if (body?.roomId) {
        this.ctx.storage.sql.exec('DELETE FROM waiting_queue WHERE room_id = ?', String(body.roomId));
      }
      return Response.json({ ok: true });
    }

    if (request.method === 'POST' && url.pathname === '/admin/queue-stats') {
      const rows = this.ctx.storage.sql
        .exec('SELECT room_id, room_code, mode, host_user_id, host_xp, level_id, topic_id, created_at FROM waiting_queue ORDER BY created_at ASC')
        .toArray();
      const privateCountRow = this.ctx.storage.sql
        .exec('SELECT COUNT(*) AS cnt FROM room_codes')
        .toArray()[0];

      const byMode = {};
      const byLevel = {};
      for (const r of rows) {
        byMode[r.mode] = (byMode[r.mode] || 0) + 1;
        const lv = r.level_id || 'mixed';
        byLevel[lv] = (byLevel[lv] || 0) + 1;
      }

      return Response.json({
        ok: true,
        waitingCount: rows.length,
        activeRoomCodes: Number(privateCountRow?.cnt) || 0,
        byMode,
        byLevel,
        queue: rows.slice(0, 40).map((r) => ({
          roomId: r.room_id,
          roomCode: r.room_code,
          mode: r.mode,
          hostUserId: r.host_user_id,
          hostXp: Number(r.host_xp) || 0,
          levelId: r.level_id || 'mixed',
          topicId: r.topic_id || null,
          waitSeconds: Math.max(0, Math.round((now - (Number(r.created_at) || now)) / 1000)),
        })),
      });
    }

    if (request.method === 'POST' && url.pathname === '/admin/queue-flush') {
      const beforeRow = this.ctx.storage.sql.exec('SELECT COUNT(*) AS cnt FROM waiting_queue').toArray()[0];
      this.ctx.storage.sql.exec('DELETE FROM waiting_queue');
      return Response.json({ ok: true, flushed: Number(beforeRow?.cnt) || 0 });
    }

    return Response.json({ ok: false, error: 'Not found' }, { status: 404 });
  }
}
