import { DurableObject } from 'cloudflare:workers';
import {
  BOT_RANK_PROFILES,
  DEFAULT_GAME_SETTINGS,
  calculateEloDelta,
  getRankTier,
  sanitizeBotProfilesConfig,
  sanitizeGameSettings,
} from './battleLogic.js';

export class LeaderboardDO extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.ctx.storage.sql.exec(`
      CREATE TABLE IF NOT EXISTS battle_ratings (
        user_id TEXT PRIMARY KEY,
        display_name TEXT NOT NULL,
        avatar_url TEXT,
        is_pro INTEGER NOT NULL DEFAULT 0,
        elo INTEGER NOT NULL DEFAULT 1000,
        xp INTEGER NOT NULL DEFAULT 0,
        wins INTEGER NOT NULL DEFAULT 0,
        losses INTEGER NOT NULL DEFAULT 0,
        draws INTEGER NOT NULL DEFAULT 0,
        win_streak INTEGER NOT NULL DEFAULT 0,
        best_win_streak INTEGER NOT NULL DEFAULT 0,
        matches_played INTEGER NOT NULL DEFAULT 0,
        last_solo_xp_at INTEGER NOT NULL DEFAULT 0,
        updated_at INTEGER NOT NULL DEFAULT 0
      );
      CREATE INDEX IF NOT EXISTS idx_battle_ratings_elo ON battle_ratings (elo DESC, xp DESC);
      CREATE INDEX IF NOT EXISTS idx_battle_ratings_xp ON battle_ratings (xp DESC, elo DESC, wins DESC);
      CREATE TABLE IF NOT EXISTS recorded_rooms (
        room_id TEXT PRIMARY KEY,
        recorded_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS game_config (
        key TEXT PRIMARY KEY,
        value_json TEXT NOT NULL,
        updated_at INTEGER NOT NULL DEFAULT 0,
        updated_by TEXT NOT NULL DEFAULT ''
      );
    `);
    try {
      this.ctx.storage.sql.exec('ALTER TABLE battle_ratings ADD COLUMN last_solo_xp_at INTEGER NOT NULL DEFAULT 0');
    } catch (_) {
      // Column already exists
    }
    try {
      this.ctx.storage.sql.exec("ALTER TABLE battle_ratings ADD COLUMN solo_day_key TEXT NOT NULL DEFAULT ''");
    } catch (_) {
      // Column already exists
    }
    try {
      this.ctx.storage.sql.exec('ALTER TABLE battle_ratings ADD COLUMN solo_day_count INTEGER NOT NULL DEFAULT 0');
    } catch (_) {
      // Column already exists
    }
  }

  ensureProfile(user) {
    const userId = String(user?.userId || '').trim();
    if (!userId) return null;
    const displayName = String(user?.displayName || 'Học viên HiVocab').trim().slice(0, 60) || 'Học viên HiVocab';
    const avatarUrl = user?.avatarUrl ? String(user.avatarUrl).slice(0, 300) : '';
    const isPro = user?.isPro ? 1 : 0;
    const now = Date.now();

    const existing = this.ctx.storage.sql
      .exec('SELECT * FROM battle_ratings WHERE user_id = ?', userId)
      .toArray()[0];

    if (!existing) {
      this.ctx.storage.sql.exec(
        `INSERT INTO battle_ratings (
          user_id, display_name, avatar_url, is_pro, elo, xp, wins, losses, draws, win_streak, best_win_streak, matches_played, updated_at
        ) VALUES (?, ?, ?, ?, 1000, 0, 0, 0, 0, 0, 0, 0, ?)`,
        userId,
        displayName,
        avatarUrl,
        isPro,
        now
      );
    } else if (
      existing.display_name !== displayName ||
      (avatarUrl && existing.avatar_url !== avatarUrl) ||
      existing.is_pro !== isPro
    ) {
      this.ctx.storage.sql.exec(
        `UPDATE battle_ratings
         SET display_name = ?, avatar_url = COALESCE(NULLIF(?, ''), avatar_url), is_pro = ?, updated_at = ?
         WHERE user_id = ?`,
        displayName,
        avatarUrl,
        isPro,
        now,
        userId
      );
    } else {
      return this.formatRow(existing);
    }

    const row = this.ctx.storage.sql
      .exec('SELECT * FROM battle_ratings WHERE user_id = ?', userId)
      .toArray()[0];
    return this.formatRow(row);
  }

  formatRow(row, rank = null) {
    if (!row) return null;
    return {
      userId: row.user_id,
      displayName: row.display_name,
      avatarUrl: row.avatar_url || '',
      isPro: Boolean(row.is_pro),
      elo: Number(row.elo) || 1000,
      xp: Number(row.xp) || 0,
      wins: Number(row.wins) || 0,
      losses: Number(row.losses) || 0,
      draws: Number(row.draws) || 0,
      winStreak: Number(row.win_streak) || 0,
      bestWinStreak: Number(row.best_win_streak) || 0,
      matchesPlayed: Number(row.matches_played) || 0,
      tier: getRankTier(row.xp),
      ...(rank !== null ? { rank } : {}),
    };
  }

  async fetch(request) {
    const url = new URL(request.url);

    if (request.method === 'POST' && url.pathname === '/profile') {
      const body = await request.json().catch(() => null);
      const profile = this.ensureProfile(body);
      if (!profile) return Response.json({ ok: false, error: 'Missing userId' }, { status: 400 });
      return Response.json({ ok: true, profile });
    }

    if (request.method === 'POST' && url.pathname === '/top') {
      const body = await request.json().catch(() => ({}));
      const limit = Math.max(5, Math.min(50, Number(body?.limit) || 25));
      let selfProfile = null;
      if (body?.user?.userId) {
        selfProfile = this.ensureProfile(body.user);
      }

      const rows = this.ctx.storage.sql
        .exec('SELECT * FROM battle_ratings ORDER BY xp DESC, elo DESC, wins DESC LIMIT ?', limit)
        .toArray();
      const leaderboard = rows.map((row, idx) => this.formatRow(row, idx + 1));

      if (selfProfile) {
        const rankRow = this.ctx.storage.sql
          .exec(
            'SELECT COUNT(*) + 1 AS rk FROM battle_ratings WHERE xp > ? OR (xp = ? AND elo > ?)',
            selfProfile.xp,
            selfProfile.xp,
            selfProfile.elo
          )
          .toArray()[0];
        selfProfile.rank = Number(rankRow?.rk || 1);
      }

      return Response.json({ ok: true, leaderboard, self: selfProfile });
    }

    if (request.method === 'POST' && url.pathname === '/record') {
      const body = await request.json().catch(() => null);
      const players = Array.isArray(body?.players) ? body.players : [];
      const isBotMatch = Boolean(body?.isBotMatch);
      const isSolo = Boolean(body?.isSolo);

      if (isSolo && players[0]?.userId) {
        const p = players[0];
        const soloNonce = String(body?.soloNonce || '').trim();
        if (!soloNonce) {
          return Response.json({ ok: false, error: 'Missing verified solo session token' }, { status: 400 });
        }
        const soloRoomKey = `solo:${soloNonce}`;
        const alreadyUsed = this.ctx.storage.sql
          .exec('SELECT room_id FROM recorded_rooms WHERE room_id = ?', soloRoomKey)
          .toArray();
        if (alreadyUsed.length > 0) {
          return Response.json({ ok: false, error: 'Solo session already recorded' }, { status: 409 });
        }

        const profile = this.ensureProfile(p);
        const now = Date.now();
        const todayKey = new Date(now + 7 * 3600 * 1000).toISOString().slice(0, 10);
        const existing = this.ctx.storage.sql
          .exec('SELECT last_solo_xp_at, solo_day_key, solo_day_count FROM battle_ratings WHERE user_id = ?', profile.userId)
          .toArray()[0];
        const lastSoloAt = Number(existing?.last_solo_xp_at || 0);
        if (lastSoloAt > 0 && now - lastSoloAt < 60000) {
          return Response.json(
            { ok: false, error: 'Solo XP cooldown active', retryAfterSec: Math.ceil((60000 - (now - lastSoloAt)) / 1000) },
            { status: 429 }
          );
        }
        const prevDayCount = existing?.solo_day_key === todayKey ? Number(existing?.solo_day_count || 0) : 0;
        const MAX_DAILY_SOLO_WINS = 5;
        if (prevDayCount >= MAX_DAILY_SOLO_WINS) {
          return Response.json(
            { ok: false, error: 'Daily solo XP limit reached', dailyCap: MAX_DAILY_SOLO_WINS },
            { status: 429 }
          );
        }

        // Fixed server-authoritative solo reward (never trust client xpEarned)
        const earnedXp = 20;
        const expBefore = Math.max(0, Number(profile.xp) || 0);
        const expAfter = expBefore + earnedXp;
        this.ctx.storage.sql.exec(
          'INSERT OR IGNORE INTO recorded_rooms (room_id, recorded_at) VALUES (?, ?)',
          soloRoomKey,
          now
        );
        this.ctx.storage.sql.exec(
          'UPDATE battle_ratings SET xp = ?, last_solo_xp_at = ?, solo_day_key = ?, solo_day_count = ?, updated_at = ? WHERE user_id = ?',
          expAfter,
          now,
          todayKey,
          prevDayCount + 1,
          now,
          profile.userId
        );
        const updated = this.ensureProfile(p);
        return Response.json({
          ok: true,
          deltas: {
            [profile.userId]: {
              eloDelta: 0,
              xpDelta: earnedXp,
              expBefore,
              expAfter,
              eloAfter: updated.elo,
            },
          },
        });
      }

      if (players.length < 2) {
        return Response.json({ ok: false, error: 'Need 2 players' }, { status: 400 });
      }

      const roomId = String(body?.roomId || '').trim();
      if (roomId) {
        const alreadyRecorded = this.ctx.storage.sql
          .exec('SELECT room_id FROM recorded_rooms WHERE room_id = ?', roomId)
          .toArray();
        if (alreadyRecorded.length > 0) {
          return Response.json({ ok: true, duplicate: true, deltas: {} });
        }
        this.ctx.storage.sql.exec(
          'INSERT OR IGNORE INTO recorded_rooms (room_id, recorded_at) VALUES (?, ?)',
          roomId,
          Date.now()
        );
      }

      const p1 = players[0];
      const p2 = players[1];
      const winnerId = body?.winnerUserId || null;
      const now = Date.now();
      const deltas = {};

      if (isBotMatch) {
        const human = p1.isBot ? p2 : p1;
        const bot = p1.isBot ? p1 : p2;
        const prof = this.ensureProfile(human);
        if (!prof) return Response.json({ ok: true, deltas: {} });

        const outcome = winnerId === null ? 0.5 : winnerId === human.userId ? 1 : 0;
        const rawDelta = calculateEloDelta(prof.elo, bot.elo || 1000, outcome, 16);
        // Gentle cap vs Bot so climbing high ranks still requires PvP humans
        const cappedDelta = outcome === 1 && prof.elo >= 1200 ? Math.min(4, Math.max(1, rawDelta)) : rawDelta;
        const nextElo = Math.max(800, prof.elo + cappedDelta);
        const expBefore = Math.max(0, Number(prof.xp) || 0);
        const rawExpDelta = outcome === 1 ? 25 : outcome === 0.5 ? 5 : -10;
        const expAfter = Math.max(0, expBefore + rawExpDelta);
        const actualExpDelta = expAfter - expBefore;
        const nextStreak = outcome === 1 ? prof.winStreak + 1 : 0;
        const nextBest = Math.max(prof.bestWinStreak, nextStreak);

        this.ctx.storage.sql.exec(
          `UPDATE battle_ratings
           SET elo = ?, xp = ?,
               wins = wins + ?, losses = losses + ?, draws = draws + ?,
               win_streak = ?, best_win_streak = ?, matches_played = matches_played + 1, updated_at = ?
           WHERE user_id = ?`,
          nextElo,
          expAfter,
          outcome === 1 ? 1 : 0,
          outcome === 0 ? 1 : 0,
          outcome === 0.5 ? 1 : 0,
          nextStreak,
          nextBest,
          now,
          prof.userId
        );
        deltas[prof.userId] = {
          eloDelta: cappedDelta,
          xpDelta: actualExpDelta,
          expBefore,
          expAfter,
          eloAfter: nextElo,
        };
        return Response.json({ ok: true, deltas });
      }

      const prof1 = this.ensureProfile(p1);
      const prof2 = this.ensureProfile(p2);
      if (!prof1 || !prof2) {
        return Response.json({ ok: false, error: 'Invalid player profiles' }, { status: 400 });
      }

      const s1 = winnerId === null ? 0.5 : winnerId === prof1.userId ? 1 : 0;
      const s2 = 1 - s1;
      const d1 = calculateEloDelta(prof1.elo, prof2.elo, s1, 24);
      const d2 = calculateEloDelta(prof2.elo, prof1.elo, s2, 24);

      const updates = [
        { prof: prof1, s: s1, delta: d1 },
        { prof: prof2, s: s2, delta: d2 },
      ];

      for (const item of updates) {
        const nextElo = Math.max(800, item.prof.elo + item.delta);
        const expBefore = Math.max(0, Number(item.prof.xp) || 0);
        const rawExpDelta = item.s === 1 ? 40 : item.s === 0.5 ? 10 : -20;
        const expAfter = Math.max(0, expBefore + rawExpDelta);
        const actualExpDelta = expAfter - expBefore;
        const nextStreak = item.s === 1 ? item.prof.winStreak + 1 : 0;
        const nextBest = Math.max(item.prof.bestWinStreak, nextStreak);

        this.ctx.storage.sql.exec(
          `UPDATE battle_ratings
           SET elo = ?, xp = ?,
               wins = wins + ?, losses = losses + ?, draws = draws + ?,
               win_streak = ?, best_win_streak = ?, matches_played = matches_played + 1, updated_at = ?
           WHERE user_id = ?`,
          nextElo,
          expAfter,
          item.s === 1 ? 1 : 0,
          item.s === 0 ? 1 : 0,
          item.s === 0.5 ? 1 : 0,
          nextStreak,
          nextBest,
          now,
          item.prof.userId
        );
        deltas[item.prof.userId] = {
          eloDelta: item.delta,
          xpDelta: actualExpDelta,
          expBefore,
          expAfter,
          eloAfter: nextElo,
        };
      }

      return Response.json({ ok: true, deltas });
    }

    if (request.method === 'POST' && url.pathname === '/config/get') {
      const rows = this.ctx.storage.sql
        .exec('SELECT key, value_json, updated_at, updated_by FROM game_config')
        .toArray();
      const byKey = {};
      for (const r of rows) {
        try {
          byKey[r.key] = {
            value: JSON.parse(r.value_json),
            updatedAt: Number(r.updated_at) || 0,
            updatedBy: r.updated_by || '',
          };
        } catch (_) {}
      }
      const botProfiles = sanitizeBotProfilesConfig(byKey.bot_profiles?.value || null);
      const gameSettings = sanitizeGameSettings(byKey.game_settings?.value || null);
      return Response.json({
        ok: true,
        botProfiles,
        defaultBotProfiles: BOT_RANK_PROFILES,
        gameSettings,
        defaultGameSettings: DEFAULT_GAME_SETTINGS,
        meta: {
          botProfilesUpdatedAt: byKey.bot_profiles?.updatedAt || 0,
          botProfilesUpdatedBy: byKey.bot_profiles?.updatedBy || '',
          gameSettingsUpdatedAt: byKey.game_settings?.updatedAt || 0,
          gameSettingsUpdatedBy: byKey.game_settings?.updatedBy || '',
        },
      });
    }

    if (request.method === 'POST' && url.pathname === '/config/set-bot-profiles') {
      const body = await request.json().catch(() => ({}));
      const sanitized = sanitizeBotProfilesConfig(body?.botProfiles || body);
      const updatedBy = String(body?.updatedBy || '').slice(0, 120);
      const now = Date.now();
      this.ctx.storage.sql.exec(
        'INSERT OR REPLACE INTO game_config (key, value_json, updated_at, updated_by) VALUES (?, ?, ?, ?)',
        'bot_profiles',
        JSON.stringify(sanitized),
        now,
        updatedBy
      );
      return Response.json({ ok: true, botProfiles: sanitized, updatedAt: now, updatedBy });
    }

    if (request.method === 'POST' && url.pathname === '/config/reset-bot-profiles') {
      this.ctx.storage.sql.exec('DELETE FROM game_config WHERE key = ?', 'bot_profiles');
      return Response.json({ ok: true, botProfiles: sanitizeBotProfilesConfig(null) });
    }

    if (request.method === 'POST' && url.pathname === '/config/set-game-settings') {
      const body = await request.json().catch(() => ({}));
      const sanitized = sanitizeGameSettings(body?.gameSettings || body);
      const updatedBy = String(body?.updatedBy || '').slice(0, 120);
      const now = Date.now();
      this.ctx.storage.sql.exec(
        'INSERT OR REPLACE INTO game_config (key, value_json, updated_at, updated_by) VALUES (?, ?, ?, ?)',
        'game_settings',
        JSON.stringify(sanitized),
        now,
        updatedBy
      );
      return Response.json({ ok: true, gameSettings: sanitized, updatedAt: now, updatedBy });
    }

    if (request.method === 'POST' && url.pathname === '/admin/players') {
      const body = await request.json().catch(() => ({}));
      const q = String(body?.query || '').trim().toLowerCase();
      const limit = Math.max(10, Math.min(200, Number(body?.limit) || 60));

      const statsRow = this.ctx.storage.sql
        .exec(
          'SELECT COUNT(*) AS total_players, COALESCE(SUM(matches_played), 0) AS total_matches, COALESCE(SUM(CASE WHEN xp >= 5000 THEN 1 ELSE 0 END), 0) AS master_count FROM battle_ratings'
        )
        .toArray()[0];

      const rows = q
        ? this.ctx.storage.sql
            .exec(
              `SELECT * FROM battle_ratings
               WHERE LOWER(display_name) LIKE ? OR LOWER(user_id) LIKE ?
               ORDER BY xp DESC, wins DESC
               LIMIT ?`,
              `%${q}%`,
              `%${q}%`,
              limit
            )
            .toArray()
        : this.ctx.storage.sql
            .exec('SELECT * FROM battle_ratings ORDER BY xp DESC, wins DESC LIMIT ?', limit)
            .toArray();

      const players = rows.map((r, idx) => {
        const tier = getRankTier(r.xp || 0);
        return {
          rank: idx + 1,
          userId: r.user_id,
          displayName: r.display_name,
          avatarUrl: r.avatar_url || '',
          isPro: Boolean(r.is_pro),
          xp: Number(r.xp) || 0,
          elo: Number(r.elo) || 1000,
          wins: Number(r.wins) || 0,
          losses: Number(r.losses) || 0,
          draws: Number(r.draws) || 0,
          winStreak: Number(r.win_streak) || 0,
          bestWinStreak: Number(r.best_win_streak) || 0,
          matchesPlayed: Number(r.matches_played) || 0,
          updatedAt: Number(r.updated_at) || 0,
          tierId: tier.tierId,
          tierName: tier.name,
          tierColor: tier.color,
        };
      });

      return Response.json({
        ok: true,
        stats: {
          totalPlayers: Number(statsRow?.total_players) || 0,
          totalMatches: Number(statsRow?.total_matches) || 0,
          masterCount: Number(statsRow?.master_count) || 0,
        },
        players,
      });
    }

    if (request.method === 'POST' && url.pathname === '/admin/player-update') {
      const body = await request.json().catch(() => ({}));
      const userId = String(body?.userId || '').trim();
      if (!userId) {
        return Response.json({ ok: false, error: 'Thiếu userId.' }, { status: 400 });
      }
      const existing = this.ctx.storage.sql
        .exec('SELECT * FROM battle_ratings WHERE user_id = ?', userId)
        .toArray()[0];
      if (!existing) {
        return Response.json({ ok: false, error: 'Không tìm thấy người chơi trên BXH.' }, { status: 404 });
      }
      const nextXp =
        body.xp !== undefined ? Math.max(0, Math.min(500000, Math.round(Number(body.xp) || 0))) : Number(existing.xp) || 0;
      const nextWins =
        body.wins !== undefined ? Math.max(0, Math.round(Number(body.wins) || 0)) : Number(existing.wins) || 0;
      const nextLosses =
        body.losses !== undefined ? Math.max(0, Math.round(Number(body.losses) || 0)) : Number(existing.losses) || 0;
      const nextStreak =
        body.winStreak !== undefined ? Math.max(0, Math.round(Number(body.winStreak) || 0)) : Number(existing.win_streak) || 0;
      const now = Date.now();

      this.ctx.storage.sql.exec(
        'UPDATE battle_ratings SET xp = ?, wins = ?, losses = ?, win_streak = ?, updated_at = ? WHERE user_id = ?',
        nextXp,
        nextWins,
        nextLosses,
        nextStreak,
        now,
        userId
      );
      const tier = getRankTier(nextXp);
      return Response.json({
        ok: true,
        player: {
          userId,
          displayName: existing.display_name,
          xp: nextXp,
          wins: nextWins,
          losses: nextLosses,
          winStreak: nextStreak,
          tierId: tier.tierId,
          tierName: tier.name,
          tierColor: tier.color,
        },
      });
    }

    return Response.json({ ok: false, error: 'Not found' }, { status: 404 });
  }
}
