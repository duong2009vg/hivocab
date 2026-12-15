// src/components/common/StudyIdentityCardSheet.jsx
// Vanity Mirror (Spotify Playbook × Cozy Crayon): Identity-based shareable study card
// Pure HTML5 Canvas PNG export + Web Share API (zero external dependencies)
import React, { useMemo, useState } from 'react';
import { Share2, Download, Sparkles, X, Flame, BookCheck } from 'lucide-react';
import { CrayonSheet, CrayonButton, triggerHaptic } from '../ui/crayon/index.jsx';
import RankCrestBadge from './RankCrestBadge.jsx';

function resolveStudyPersona({ streak = 0, masteredCount = 0, accuracyPct = null }) {
  const hour = new Date().getHours();
  if (streak >= 14) {
    return {
      title: 'Người giữ lửa bền bỉ',
      quote: `Chuỗi ${streak} ngày liên tiếp — kỷ luật là siêu năng lực thầm lặng.`,
    };
  }
  if (accuracyPct !== null && accuracyPct >= 95) {
    return {
      title: 'Tay thiện xạ từ vựng',
      quote: 'Độ chính xác gần tuyệt đối — trí nhớ dài hạn đang vào guồng.',
    };
  }
  if (masteredCount >= 200) {
    return {
      title: 'Nhà sưu tầm ngôn từ',
      quote: 'Mỗi ngày thêm vài từ vững chắc, vốn tiếng Anh tự khắc nảy nở.',
    };
  }
  if (hour >= 21 || hour < 4) {
    return {
      title: 'Cú đêm HiVocab',
      quote: 'Yên tĩnh lúc đêm muộn là khung giờ vàng để ghi nhớ sâu.',
    };
  }
  if (hour >= 5 && hour < 9) {
    return {
      title: 'Chiến binh bình minh',
      quote: 'Khởi đầu ngày mới bằng một phiên ôn từ gọn gàng.',
    };
  }
  return {
    title: 'Người bạn đồng hành của Bé Hổ',
    quote: 'Mỗi phiên học ngắn hôm nay là nền tảng cho kỳ thi ngày mai.',
  };
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

async function renderIdentityCardBlob({
  displayName,
  personaTitle,
  personaQuote,
  streak,
  masteredCount,
  rankName,
  xpLabel,
  accuracyPct,
}) {
  const width = 900;
  const height = 1125; // 4:5 Instagram / Zalo portrait ratio
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Warm paper ground
  ctx.fillStyle = '#FAF5EB';
  ctx.fillRect(0, 0, width, height);

  // Subtle dot grid
  ctx.fillStyle = 'rgba(56, 46, 43, 0.06)';
  for (let gx = 40; gx < width; gx += 44) {
    for (let gy = 40; gy < height; gy += 44) {
      ctx.beginPath();
      ctx.arc(gx, gy, 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Main crayon card with offset shadow
  ctx.fillStyle = '#382E2B';
  drawRoundedRect(ctx, 64, 72, width - 120, height - 136, 44);
  ctx.fill();

  ctx.fillStyle = '#FFFDF9';
  drawRoundedRect(ctx, 56, 60, width - 120, height - 136, 44);
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = '#382E2B';
  ctx.stroke();

  // Brand pill
  ctx.fillStyle = '#E8F1E8';
  drawRoundedRect(ctx, 104, 110, 240, 52, 26);
  ctx.fill();
  ctx.fillStyle = '#4D6B53';
  ctx.font = '700 24px Quicksand, sans-serif';
  ctx.fillText('HiVocab · Study Card', 124, 144);

  // Mascot image (best-effort)
  try {
    const img = await new Promise((resolve, reject) => {
      const i = new Image();
      i.crossOrigin = 'anonymous';
      i.onload = () => resolve(i);
      i.onerror = reject;
      i.src = '/mascot/mascot_cozy.png';
    });
    ctx.drawImage(img, width - 270, 96, 160, 160);
  } catch {
    // Skip mascot if offline/blocked
  }

  // Persona headline
  ctx.fillStyle = '#D95D39';
  ctx.font = '700 24px Quicksand, sans-serif';
  ctx.fillText(displayName || 'Học viên HiVocab', 104, 240);

  ctx.fillStyle = '#382E2B';
  ctx.font = '700 50px Comfortaa, Quicksand, sans-serif';
  ctx.fillText(personaTitle, 104, 310, width - 220);

  // Quote wrap
  ctx.fillStyle = '#6E6259';
  ctx.font = '600 26px Quicksand, sans-serif';
  const words = personaQuote.split(' ');
  let line = '';
  let y = 368;
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > width - 220) {
      ctx.fillText(line, 104, y);
      line = w;
      y += 38;
    } else {
      line = test;
    }
  }
  if (line) ctx.fillText(line, 104, y);

  // 2x2 metric tiles
  const stats = [
    { label: 'CHUỖI NGÀY', value: `${streak} ngày`, bg: '#FFF7E8', accent: '#D98A1C' },
    { label: 'TỪ ĐÃ THUỘC', value: `${masteredCount.toLocaleString('vi-VN')}`, bg: '#E8F1E8', accent: '#4D6B53' },
    { label: 'HẠNG HIỆN TẠI', value: rankName || 'Mầm Non', bg: '#EAF4FB', accent: '#2A7BA0' },
    {
      label: accuracyPct !== null ? 'CHÍNH XÁC PHIÊN' : 'TÍCH LŨY',
      value: accuracyPct !== null ? `${accuracyPct}%` : xpLabel || 'FSRS-6',
      bg: '#FBECE7',
      accent: '#D95D39',
    },
  ];

  const tileW = 330;
  const tileH = 180;
  const startX = 104;
  const startY = 480;
  stats.forEach((st, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const tx = startX + col * (tileW + 32);
    const ty = startY + row * (tileH + 28);

    ctx.fillStyle = st.bg;
    drawRoundedRect(ctx, tx, ty, tileW, tileH, 28);
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#E3D7C5';
    ctx.stroke();

    ctx.fillStyle = '#6E6259';
    ctx.font = '700 20px Quicksand, sans-serif';
    ctx.fillText(st.label, tx + 28, ty + 54);

    ctx.fillStyle = st.accent;
    ctx.font = '700 48px Consolas, monospace';
    ctx.fillText(st.value, tx + 28, ty + 128, tileW - 56);
  });

  // Footer
  ctx.fillStyle = '#E3D7C5';
  ctx.fillRect(104, height - 170, width - 208, 2);
  ctx.fillStyle = '#6E6259';
  ctx.font = '600 22px Quicksand, sans-serif';
  ctx.fillText('hivocab.pages.dev · Cozy Crayon Study Room', 104, height - 122);

  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
}

export function StudyIdentityCardSheet({
  open = false,
  onClose,
  displayName = 'Học viên HiVocab',
  streak = 0,
  masteredCount = 0,
  rankInfo = null,
  accuracyPct = null,
  xpEarned = null,
}) {
  const [busy, setBusy] = useState(false);
  const [statusNote, setStatusNote] = useState('');

  const persona = useMemo(
    () => resolveStudyPersona({ streak, masteredCount, accuracyPct }),
    [streak, masteredCount, accuracyPct]
  );

  const handleExport = async (preferShare) => {
    if (busy) return;
    setBusy(true);
    setStatusNote('');
    triggerHaptic(10);
    try {
      const blob = await renderIdentityCardBlob({
        displayName,
        personaTitle: persona.title,
        personaQuote: persona.quote,
        streak,
        masteredCount,
        rankName: rankInfo?.current?.name || 'Mầm Non',
        xpLabel: xpEarned ? `+${xpEarned} XP` : `${rankInfo?.totalXp || 0} EXP`,
        accuracyPct,
      });
      if (!blob) throw new Error('Không thể tạo ảnh.');

      const file = new File([blob], 'hivocab-study-card.png', { type: 'image/png' });
      if (preferShare && navigator.share && navigator.canShare?.({ files: [file] })) {
        await navigator.share({
          title: `HiVocab · ${persona.title}`,
          text: `${persona.title} — ${persona.quote}`,
          files: [file],
        });
        setStatusNote('Đã mở trình chia sẻ.');
      } else {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'hivocab-study-card.png';
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        setStatusNote('Đã tải ảnh thẻ học tập (PNG).');
      }
    } catch (err) {
      if (err?.name !== 'AbortError') {
        setStatusNote('Chưa thể xuất ảnh lúc này, thử lại nhé.');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <CrayonSheet
      open={open}
      onClose={onClose}
      labelledBy="study-identity-card-title"
      className="max-w-md px-4 pt-1 pb-6"
    >
      <div className="flex items-center justify-between pb-3 mb-3 border-b border-[#E3D7C5]">
        <div>
          <h2 id="study-identity-card-title" className="text-[17px] font-bold text-[#382E2B] font-heading">
            Thẻ học tập của tôi
          </h2>
          <p className="text-[12px] font-semibold text-[#6E6259]">
            Lưu ảnh hoặc khoe tiến độ học hôm nay
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng thẻ học tập"
          className="w-11 h-11 rounded-full bg-[#FFFDF9] border-[1.5px] border-[#E3D7C5] flex items-center justify-center text-[#382E2B] active:scale-95 cursor-pointer shrink-0"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Live Preview Card — 60/30/10 Cozy Crayon */}
      <div className="rounded-3xl bg-[#FFFDF9] border-2 border-[#382E2B] shadow-[0_4px_0px_#382E2B] p-4 space-y-3.5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#E8F1E8] text-[#4D6B53] text-[11px] font-bold">
              <Sparkles className="w-3 h-3" />
              <span>{displayName}</span>
            </span>
            <h3 className="text-[20px] font-bold text-[#382E2B] font-heading leading-snug">
              {persona.title}
            </h3>
            <p className="text-[12px] font-semibold text-[#6E6259] leading-relaxed">
              {persona.quote}
            </p>
          </div>
          <img
            src="/mascot/mascot_cozy.png"
            alt="Bé Hổ Churbito"
            className="w-16 h-16 object-contain mix-blend-multiply shrink-0 select-none"
          />
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div className="rounded-2xl bg-[#FFF7E8] border border-[#E3D7C5] p-3">
            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#6E6259]">
              <Flame className="w-3.5 h-3.5 text-[#D98A1C]" />
              <span>Chuỗi ngày</span>
            </span>
            <div className="text-[22px] font-bold font-mono text-[#D98A1C] tabular-nums mt-0.5">
              {streak}
            </div>
          </div>
          <div className="rounded-2xl bg-[#E8F1E8] border border-[#E3D7C5] p-3">
            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#6E6259]">
              <BookCheck className="w-3.5 h-3.5 text-[#4D6B53]" />
              <span>Từ đã thuộc</span>
            </span>
            <div className="text-[22px] font-bold font-mono text-[#4D6B53] tabular-nums mt-0.5">
              {masteredCount.toLocaleString('vi-VN')}
            </div>
          </div>
        </div>

        {rankInfo && (
          <div className="flex items-center justify-between px-3 py-2 rounded-2xl bg-[#FAF5EB] border border-[#E3D7C5] text-[12px] font-bold">
            <span className="inline-flex items-center gap-1.5 text-[#382E2B]">
              <RankCrestBadge tierId={rankInfo.current.id} size={20} />
              <span>Hạng {rankInfo.current.name}</span>
            </span>
            <span className="font-mono text-[#D95D39] tabular-nums">
              {accuracyPct !== null ? `${accuracyPct}% chính xác` : `${rankInfo.totalXp.toLocaleString('vi-VN')} EXP`}
            </span>
          </div>
        )}
      </div>

      {statusNote && (
        <p className="text-center text-[12px] font-bold text-[#4D6B53] mt-3">{statusNote}</p>
      )}

      <div className="grid grid-cols-2 gap-2.5 mt-4">
        <CrayonButton
          variant="outline"
          size="md"
          disabled={busy}
          onClick={() => handleExport(false)}
          className="min-h-[46px] justify-center gap-1.5"
        >
          <Download className="w-4 h-4 shrink-0" />
          <span>Lưu ảnh PNG</span>
        </CrayonButton>
        <CrayonButton
          variant="primary"
          size="md"
          disabled={busy}
          onClick={() => handleExport(true)}
          className="min-h-[46px] justify-center gap-1.5"
        >
          <Share2 className="w-4 h-4 shrink-0" />
          <span>Chia sẻ ngay</span>
        </CrayonButton>
      </div>
    </CrayonSheet>
  );
}

export default StudyIdentityCardSheet;
