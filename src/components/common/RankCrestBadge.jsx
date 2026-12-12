// src/components/common/RankCrestBadge.jsx
// High-detail game-style esports/RPG Rank Crest Emblems (64x64 multi-layered vector art)
// Covers all Vocab Battle tiers (bronze, silver, gold, diamond, elite, master)
// and all App-wide EXP tiers (seedling, bronze, silver, gold, platinum, diamond, grandmaster).

import React, { useId } from 'react';

const INK = '#241B17';

const DIVISION_STYLE = {
  bronze: { bg: 'linear-gradient(180deg, #5C2E14 0%, #2D1508 100%)', border: '#F0B27A', text: '#FFF3E0' },
  silver: { bg: 'linear-gradient(180deg, #334155 0%, #0F172A 100%)', border: '#E2E8F0', text: '#F8FAFC' },
  gold: { bg: 'linear-gradient(180deg, #78350F 0%, #3B1604 100%)', border: '#FDE047', text: '#FEF9C3' },
  platinum: { bg: 'linear-gradient(180deg, #164E63 0%, #082F49 100%)', border: '#67E8F9', text: '#ECFEFF' },
  diamond: { bg: 'linear-gradient(180deg, #0C4A6E 0%, #08203E 100%)', border: '#7DD3FC', text: '#F0F9FF' },
  elite: { bg: 'linear-gradient(180deg, #4C1D95 0%, #24074A 100%)', border: '#E879F9', text: '#FAF5FF' },
  master: { bg: 'linear-gradient(180deg, #7F1D1D 0%, #3B0808 100%)', border: '#FDE047', text: '#FEF9C3' },
  grandmaster: { bg: 'linear-gradient(180deg, #7F1D1D 0%, #3B0808 100%)', border: '#FDE047', text: '#FEF9C3' },
  seedling: { bg: 'linear-gradient(180deg, #274023 0%, #142412 100%)', border: '#B5E48C', text: '#F4FBE9' },
};

const TIER_DROP_SHADOW = {
  seedling: 'drop-shadow(0 1px 1.5px rgba(39, 64, 35, 0.35))',
  bronze: 'drop-shadow(0 1.5px 2px rgba(92, 46, 20, 0.42))',
  silver: 'drop-shadow(0 1.5px 2.5px rgba(30, 41, 59, 0.44))',
  gold: 'drop-shadow(0 1.5px 3px rgba(180, 83, 9, 0.48))',
  platinum: 'drop-shadow(0 1.5px 3px rgba(8, 145, 178, 0.48))',
  diamond: 'drop-shadow(0 2px 4px rgba(2, 132, 199, 0.52))',
  elite: 'drop-shadow(0 2px 4.5px rgba(124, 58, 237, 0.56))',
  master: 'drop-shadow(0 2px 5px rgba(220, 38, 38, 0.62))',
  grandmaster: 'drop-shadow(0 2px 5.5px rgba(217, 119, 6, 0.64))',
};

function normalizeTier(tierId) {
  const id = String(tierId || 'bronze').toLowerCase().trim();
  if (
    id === 'seedling' ||
    id === 'bronze' ||
    id === 'silver' ||
    id === 'gold' ||
    id === 'platinum' ||
    id === 'diamond' ||
    id === 'elite' ||
    id === 'master' ||
    id === 'grandmaster'
  ) {
    return id;
  }
  return 'bronze';
}

export default function RankCrestBadge({
  tierId = 'bronze',
  division = null,
  size = 38,
  animated = true,
  className = '',
}) {
  const rawUid = useId();
  const uid = rawUid.replace(/[^a-zA-Z0-9_-]/g, '');
  const id = normalizeTier(tierId);
  const showDiv =
    division != null &&
    Number(division) >= 1 &&
    Number(division) <= 5 &&
    id !== 'master' &&
    id !== 'grandmaster';

  const divStyle = DIVISION_STYLE[id] || DIVISION_STYLE.bronze;
  const isPrestige = id === 'diamond' || id === 'elite' || id === 'master' || id === 'grandmaster';
  const showAura = animated && isPrestige && size >= 28;
  const auraColor =
    id === 'master'
      ? 'rgba(239, 68, 68, 0.44)'
      : id === 'grandmaster'
        ? 'rgba(245, 158, 11, 0.48)'
        : id === 'elite'
          ? 'rgba(168, 85, 247, 0.44)'
          : 'rgba(56, 189, 248, 0.40)';

  return (
    <span
      className={`relative inline-flex items-center justify-center shrink-0 select-none ${className}`}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      {showAura && (
        <span
          className="absolute inset-0 rounded-full pointer-events-none bvn-rank-aura"
          style={{
            background: `radial-gradient(circle, ${auraColor} 0%, transparent 72%)`,
          }}
        />
      )}

      <svg
        viewBox="0 0 64 64"
        width={size}
        height={size}
        className="relative z-10 overflow-visible"
        style={{ filter: TIER_DROP_SHADOW[id] }}
      >
        <defs>
          {/* ── SEEDLING (Mầm Non) ── */}
          {id === 'seedling' && (
            <>
              <linearGradient id={`${uid}-s-rim`} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#D9F99D" />
                <stop offset="48%" stopColor="#65A30D" />
                <stop offset="100%" stopColor="#274023" />
              </linearGradient>
              <linearGradient id={`${uid}-s-body`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#4D7C0F" />
                <stop offset="55%" stopColor="#2E5326" />
                <stop offset="100%" stopColor="#1A3216" />
              </linearGradient>
              <linearGradient id={`${uid}-s-leaf`} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#ECFCCB" />
                <stop offset="55%" stopColor="#84CC16" />
                <stop offset="100%" stopColor="#3F6212" />
              </linearGradient>
              <radialGradient id={`${uid}-s-gem`} cx="38%" cy="32%" r="65%">
                <stop offset="0%" stopColor="#F7FEE7" />
                <stop offset="45%" stopColor="#84CC16" />
                <stop offset="100%" stopColor="#14532D" />
              </radialGradient>
            </>
          )}

          {/* ── BRONZE (Đồng) ── */}
          {id === 'bronze' && (
            <>
              <linearGradient id={`${uid}-b-rim`} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#FDE6C4" />
                <stop offset="36%" stopColor="#CD7F45" />
                <stop offset="72%" stopColor="#8C481E" />
                <stop offset="100%" stopColor="#4A220B" />
              </linearGradient>
              <linearGradient id={`${uid}-b-plate`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#5C2D14" />
                <stop offset="55%" stopColor="#3A1A0B" />
                <stop offset="100%" stopColor="#220F06" />
              </linearGradient>
              <linearGradient id={`${uid}-b-spear`} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#FFF2DC" />
                <stop offset="48%" stopColor="#E69B5C" />
                <stop offset="100%" stopColor="#8A441A" />
              </linearGradient>
            </>
          )}

          {/* ── SILVER (Bạc) ── */}
          {id === 'silver' && (
            <>
              <linearGradient id={`${uid}-sv-rim`} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#FFFFFF" />
                <stop offset="32%" stopColor="#CBD5E1" />
                <stop offset="68%" stopColor="#64748B" />
                <stop offset="100%" stopColor="#334155" />
              </linearGradient>
              <linearGradient id={`${uid}-sv-plate`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#475569" />
                <stop offset="55%" stopColor="#1E293B" />
                <stop offset="100%" stopColor="#0F172A" />
              </linearGradient>
              <linearGradient id={`${uid}-sv-wing`} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#F8FAFC" />
                <stop offset="50%" stopColor="#94A3B8" />
                <stop offset="100%" stopColor="#475569" />
              </linearGradient>
              <radialGradient id={`${uid}-sv-gem`} cx="35%" cy="30%" r="70%">
                <stop offset="0%" stopColor="#FFFFFF" />
                <stop offset="45%" stopColor="#BAE6FD" />
                <stop offset="100%" stopColor="#334155" />
              </radialGradient>
            </>
          )}

          {/* ── GOLD (Vàng) ── */}
          {id === 'gold' && (
            <>
              <linearGradient id={`${uid}-g-rim`} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#FEF9C3" />
                <stop offset="32%" stopColor="#FACC15" />
                <stop offset="68%" stopColor="#D97706" />
                <stop offset="100%" stopColor="#78350F" />
              </linearGradient>
              <linearGradient id={`${uid}-g-wing`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#FEF08A" />
                <stop offset="52%" stopColor="#EAB308" />
                <stop offset="100%" stopColor="#92400E" />
              </linearGradient>
              <linearGradient id={`${uid}-g-core`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#7F1D1D" />
                <stop offset="55%" stopColor="#451A03" />
                <stop offset="100%" stopColor="#1C0A02" />
              </linearGradient>
            </>
          )}

          {/* ── PLATINUM (Bạch Kim) ── */}
          {id === 'platinum' && (
            <>
              <linearGradient id={`${uid}-p-rim`} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#ECFEFF" />
                <stop offset="34%" stopColor="#67E8F9" />
                <stop offset="70%" stopColor="#0E7490" />
                <stop offset="100%" stopColor="#164E63" />
              </linearGradient>
              <linearGradient id={`${uid}-p-core`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#155E75" />
                <stop offset="60%" stopColor="#082F49" />
                <stop offset="100%" stopColor="#041826" />
              </linearGradient>
              <radialGradient id={`${uid}-p-gem`} cx="38%" cy="32%" r="68%">
                <stop offset="0%" stopColor="#FFFFFF" />
                <stop offset="40%" stopColor="#67E8F9" />
                <stop offset="100%" stopColor="#0369A1" />
              </radialGradient>
            </>
          )}

          {/* ── DIAMOND (Kim Cương) ── */}
          {id === 'diamond' && (
            <>
              <linearGradient id={`${uid}-d-wing`} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#F0F9FF" />
                <stop offset="35%" stopColor="#7DD3FC" />
                <stop offset="75%" stopColor="#0284C7" />
                <stop offset="100%" stopColor="#0C4A6E" />
              </linearGradient>
              <linearGradient id={`${uid}-d-body`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#38BDF8" />
                <stop offset="50%" stopColor="#0369A1" />
                <stop offset="100%" stopColor="#08203E" />
              </linearGradient>
              <linearGradient id={`${uid}-d-facet`} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#FFFFFF" />
                <stop offset="55%" stopColor="#BAE6FD" />
                <stop offset="100%" stopColor="#0EA5E9" />
              </linearGradient>
            </>
          )}

          {/* ── ELITE (Tinh Anh) ── */}
          {id === 'elite' && (
            <>
              <linearGradient id={`${uid}-e-wing`} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#F5D0FE" />
                <stop offset="35%" stopColor="#A855F7" />
                <stop offset="72%" stopColor="#6D28D9" />
                <stop offset="100%" stopColor="#2E1065" />
              </linearGradient>
              <linearGradient id={`${uid}-e-gold`} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#FEF08A" />
                <stop offset="50%" stopColor="#EAB308" />
                <stop offset="100%" stopColor="#92400E" />
              </linearGradient>
              <linearGradient id={`${uid}-e-core`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#3B0764" />
                <stop offset="65%" stopColor="#1E0638" />
                <stop offset="100%" stopColor="#0F0320" />
              </linearGradient>
              <radialGradient id={`${uid}-e-gem`} cx="40%" cy="32%" r="68%">
                <stop offset="0%" stopColor="#FFFFFF" />
                <stop offset="38%" stopColor="#F0ABFC" />
                <stop offset="78%" stopColor="#9333EA" />
                <stop offset="100%" stopColor="#3B0764" />
              </radialGradient>
            </>
          )}

          {/* ── MASTER / GRANDMASTER (Cao Thủ / Huyền Thoại) ── */}
          {(id === 'master' || id === 'grandmaster') && (
            <>
              <linearGradient id={`${uid}-m-flame`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#FEF08A" />
                <stop offset="34%" stopColor="#F97316" />
                <stop offset="72%" stopColor="#DC2626" />
                <stop offset="100%" stopColor="#7F1D1D" />
              </linearGradient>
              <linearGradient id={`${uid}-m-gold`} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#FFFBEB" />
                <stop offset="28%" stopColor="#FDE047" />
                <stop offset="68%" stopColor="#D97706" />
                <stop offset="100%" stopColor="#78350F" />
              </linearGradient>
              <linearGradient id={`${uid}-m-core`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#450A0A" />
                <stop offset="60%" stopColor="#260509" />
                <stop offset="100%" stopColor="#120305" />
              </linearGradient>
              <radialGradient id={`${uid}-m-gem`} cx="42%" cy="34%" r="66%">
                <stop offset="0%" stopColor="#FFFFFF" />
                <stop offset="36%" stopColor="#FEF08A" />
                <stop offset="72%" stopColor="#EF4444" />
                <stop offset="100%" stopColor="#7F1D1D" />
              </radialGradient>
            </>
          )}
        </defs>

        {/* ═══════════════════════════════════════════════════════════════
            1. SEEDLING (Mầm Non) — Verdant Ranger Leaf-Winged Shield
           ═══════════════════════════════════════════════════════════════ */}
        {id === 'seedling' && (
          <g>
            {/* Side leaf-wings */}
            <path
              d="M15 24 C6 21 4 14 7 10 C13 11 17 15 19 20 Z"
              fill={`url(#${uid}-s-leaf)`}
              stroke={INK}
              strokeWidth="2.1"
              strokeLinejoin="round"
            />
            <path
              d="M49 24 C58 21 60 14 57 10 C51 11 47 15 45 20 Z"
              fill={`url(#${uid}-s-leaf)`}
              stroke={INK}
              strokeWidth="2.1"
              strokeLinejoin="round"
            />
            {/* Main shield frame */}
            <path
              d="M32 6 L50 13 L48 36 C47 46 39 54 32 59 C25 54 17 46 16 36 L14 13 Z"
              fill={`url(#${uid}-s-rim)`}
              stroke={INK}
              strokeWidth="2.4"
              strokeLinejoin="round"
            />
            {/* Recessed inner shield */}
            <path
              d="M32 11 L45 16.5 L43.5 35 C42.5 43 37 49 32 53 C27 49 21.5 43 20.5 35 L19 16.5 Z"
              fill={`url(#${uid}-s-body)`}
              stroke={INK}
              strokeWidth="1.6"
              strokeLinejoin="round"
            />
            {/* Central sapling crest */}
            <path
              d="M32 45 V24 M32 33 C25 32 23 26 24 21 C29 21 32 25 32 30 M32 29 C39 28 41 22 40 17 C35 17 32 21 32 26"
              fill={`url(#${uid}-s-leaf)`}
              stroke="#ECFCCB"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {/* Dewdrop gem at base */}
            <polygon
              points="32,37 36,42 32,47 28,42"
              fill={`url(#${uid}-s-gem)`}
              stroke={INK}
              strokeWidth="1.4"
            />
            {/* Top rivet */}
            <circle cx="32" cy="11" r="2" fill="#ECFCCB" stroke={INK} strokeWidth="1.2" />
          </g>
        )}

        {/* ═══════════════════════════════════════════════════════════════
            2. BRONZE (Đồng) — Forged Iron & Bronze Vanguard Shield
           ═══════════════════════════════════════════════════════════════ */}
        {id === 'bronze' && (
          <g>
            {/* Forged side armor flanges */}
            <path
              d="M14 19 L5 23 L8 33 L15 35 Z"
              fill={`url(#${uid}-b-rim)`}
              stroke={INK}
              strokeWidth="2.2"
              strokeLinejoin="round"
            />
            <path
              d="M50 19 L59 23 L56 33 L49 35 Z"
              fill={`url(#${uid}-b-rim)`}
              stroke={INK}
              strokeWidth="2.2"
              strokeLinejoin="round"
            />
            {/* Top forged spike */}
            <polygon
              points="32,4 38,11 26,11"
              fill={`url(#${uid}-b-spear)`}
              stroke={INK}
              strokeWidth="2"
              strokeLinejoin="round"
            />
            {/* Outer heavy octagonal bronze shield */}
            <path
              d="M15 12 L32 8 L49 12 L52 32 L45 48 L32 59 L19 48 L12 32 Z"
              fill={`url(#${uid}-b-rim)`}
              stroke={INK}
              strokeWidth="2.5"
              strokeLinejoin="round"
            />
            {/* Inner recessed iron-bronze core */}
            <path
              d="M20 17 L32 14 L44 17 L46 31 L41 44 L32 52 L23 44 L18 31 Z"
              fill={`url(#${uid}-b-plate)`}
              stroke={INK}
              strokeWidth="1.6"
              strokeLinejoin="round"
            />
            {/* Engraved inner chevron ribs */}
            <path
              d="M20 28 L32 37 L44 28"
              fill="none"
              stroke="#CD7F45"
              strokeWidth="2"
              strokeLinejoin="round"
              opacity="0.7"
            />
            {/* Central forged spearhead medallion */}
            <polygon
              points="32,18 39,30 32,45 25,30"
              fill={`url(#${uid}-b-spear)`}
              stroke={INK}
              strokeWidth="1.6"
              strokeLinejoin="round"
            />
            <polygon points="32,20 35,30 32,41" fill="#FFF2DC" opacity="0.55" />
            {/* 4 Corner armor rivets */}
            <circle cx="17" cy="16" r="1.9" fill="#FDE6C4" stroke={INK} strokeWidth="1.1" />
            <circle cx="47" cy="16" r="1.9" fill="#FDE6C4" stroke={INK} strokeWidth="1.1" />
            <circle cx="16.5" cy="32" r="1.7" fill="#FDE6C4" stroke={INK} strokeWidth="1.1" />
            <circle cx="47.5" cy="32" r="1.7" fill="#FDE6C4" stroke={INK} strokeWidth="1.1" />
          </g>
        )}

        {/* ═══════════════════════════════════════════════════════════════
            3. SILVER (Bạc) — Tempered Steel Winged Paladin Crest
           ═══════════════════════════════════════════════════════════════ */}
        {id === 'silver' && (
          <g>
            {/* Twin bladed steel wings (2-tier) */}
            <path
              d="M16 17 L3 13 L8 25 L4 32 L17 36 Z"
              fill={`url(#${uid}-sv-wing)`}
              stroke={INK}
              strokeWidth="2.1"
              strokeLinejoin="round"
            />
            <path
              d="M48 17 L61 13 L56 25 L60 32 L47 36 Z"
              fill={`url(#${uid}-sv-wing)`}
              stroke={INK}
              strokeWidth="2.1"
              strokeLinejoin="round"
            />
            {/* Inner wing highlight slashes */}
            <path d="M7 17 L15 20 M57 17 L49 20" stroke="#FFFFFF" strokeWidth="1.4" strokeLinecap="round" />
            {/* Top visor crest */}
            <polygon
              points="32,3 39,12 32,15 25,12"
              fill={`url(#${uid}-sv-rim)`}
              stroke={INK}
              strokeWidth="2"
              strokeLinejoin="round"
            />
            {/* Main faceted steel kite shield */}
            <path
              d="M15 13 L32 9 L49 13 L47 37 L32 60 L17 37 Z"
              fill={`url(#${uid}-sv-rim)`}
              stroke={INK}
              strokeWidth="2.4"
              strokeLinejoin="round"
            />
            {/* Split light/shadow bevel */}
            <path d="M32 9 L49 13 L47 37 L32 60 Z" fill="#0F172A" opacity="0.16" />
            {/* Dark gunmetal recessed inner frame */}
            <path
              d="M20 17.5 L32 14.5 L44 17.5 L42.5 35 L32 52 L21.5 35 Z"
              fill={`url(#${uid}-sv-plate)`}
              stroke={INK}
              strokeWidth="1.6"
              strokeLinejoin="round"
            />
            {/* Frost-silver central crystal + cross-guard */}
            <path d="M23 30 H41" stroke="#CBD5E1" strokeWidth="2.2" strokeLinecap="round" />
            <polygon
              points="32,19 40,30 32,46 24,30"
              fill={`url(#${uid}-sv-gem)`}
              stroke={INK}
              strokeWidth="1.7"
              strokeLinejoin="round"
            />
            <polygon points="32,21 36,30 32,39 28,30" fill="#FFFFFF" opacity="0.82" />
            {/* Rivets */}
            <circle cx="20" cy="17.5" r="1.7" fill="#FFFFFF" stroke={INK} strokeWidth="1.1" />
            <circle cx="44" cy="17.5" r="1.7" fill="#FFFFFF" stroke={INK} strokeWidth="1.1" />
          </g>
        )}

        {/* ═══════════════════════════════════════════════════════════════
            4. GOLD (Vàng) — Imperial Sun-Aegis Valkyrie Crest
           ═══════════════════════════════════════════════════════════════ */}
        {id === 'gold' && (
          <g>
            {/* Layered 3-feather Valkyrie Gold Wings */}
            <path
              d="M17 18 L2 11 L7 21 L3 26 L10 31 L6 37 L19 41 Z"
              fill={`url(#${uid}-g-wing)`}
              stroke={INK}
              strokeWidth="2.1"
              strokeLinejoin="round"
            />
            <path
              d="M47 18 L62 11 L57 21 L61 26 L54 31 L58 37 L45 41 Z"
              fill={`url(#${uid}-g-wing)`}
              stroke={INK}
              strokeWidth="2.1"
              strokeLinejoin="round"
            />
            <path d="M6 15 L16 20 M7 25 L16 28 M58 15 L48 20 M57 25 L48 28" stroke="#FEF9C3" strokeWidth="1.3" strokeLinecap="round" />
            {/* 3-Spire Imperial Gold Crown */}
            <polygon
              points="21,14 23,6 28,11 32,3 36,11 41,6 43,14"
              fill={`url(#${uid}-g-rim)`}
              stroke={INK}
              strokeWidth="2.1"
              strokeLinejoin="round"
            />
            {/* Main Royal Gold Shield */}
            <path
              d="M15 15 H49 L48 36 C47 46 39 54 32 60 C25 54 17 46 16 36 Z"
              fill={`url(#${uid}-g-rim)`}
              stroke={INK}
              strokeWidth="2.4"
              strokeLinejoin="round"
            />
            {/* Crimson-obsidian inner heraldry */}
            <path
              d="M20 20 H44 L43 35 C42 43 37 49 32 53.5 C27 49 22 43 21 35 Z"
              fill={`url(#${uid}-g-core)`}
              stroke={INK}
              strokeWidth="1.6"
              strokeLinejoin="round"
            />
            {/* Inner filigree lines */}
            <path d="M23 23 H41" stroke="#FACC15" strokeWidth="1.4" opacity="0.85" />
            {/* Blazing 8-point Sun Star */}
            <polygon
              points="32,22 34.8,29.5 42,29.5 36.2,34.2 38.4,41.8 32,37.2 25.6,41.8 27.8,34.2 22,29.5 29.2,29.5"
              fill={`url(#${uid}-g-rim)`}
              stroke={INK}
              strokeWidth="1.4"
              strokeLinejoin="round"
            />
            <circle cx="32" cy="33" r="3" fill="#FEF9C3" stroke={INK} strokeWidth="1.1" />
            {/* Crown ruby dot */}
            <circle cx="32" cy="10.5" r="1.8" fill="#EF4444" stroke={INK} strokeWidth="1" />
          </g>
        )}

        {/* ═══════════════════════════════════════════════════════════════
            5. PLATINUM (Bạch Kim) — Astral Titanium-Cyan Prism Crest
           ═══════════════════════════════════════════════════════════════ */}
        {id === 'platinum' && (
          <g>
            {/* Swept twin angular platinum-cyan blades */}
            <path
              d="M17 17 L2 14 L9 24 L4 33 L18 39 Z"
              fill={`url(#${uid}-p-rim)`}
              stroke={INK}
              strokeWidth="2.1"
              strokeLinejoin="round"
            />
            <path
              d="M47 17 L62 14 L55 24 L60 33 L46 39 Z"
              fill={`url(#${uid}-p-rim)`}
              stroke={INK}
              strokeWidth="2.1"
              strokeLinejoin="round"
            />
            {/* Top floating crown peak */}
            <polygon
              points="32,3 40,12 32,16 24,12"
              fill={`url(#${uid}-p-rim)`}
              stroke={INK}
              strokeWidth="2"
              strokeLinejoin="round"
            />
            {/* Sleek armored hexagonal shield */}
            <polygon
              points="32,11 49,17 47,40 32,60 17,40 15,17"
              fill={`url(#${uid}-p-rim)`}
              stroke={INK}
              strokeWidth="2.4"
              strokeLinejoin="round"
            />
            {/* Deep ocean-steel inner chamber */}
            <polygon
              points="32,16 44,20.5 42.5,38 32,53 21.5,38 20,20.5"
              fill={`url(#${uid}-p-core)`}
              stroke={INK}
              strokeWidth="1.6"
              strokeLinejoin="round"
            />
            {/* Faceted Octagon Astral Gem */}
            <polygon
              points="32,21 40,28 38,39 32,46 26,39 24,28"
              fill={`url(#${uid}-p-gem)`}
              stroke={INK}
              strokeWidth="1.6"
              strokeLinejoin="round"
            />
            {/* Prism cross-cut sparkle */}
            <polygon points="32,24 35,33 32,42 29,33" fill="#FFFFFF" opacity="0.88" />
            <polygon points="26,33 32,30 38,33 32,36" fill="#FFFFFF" opacity="0.72" />
            {/* Specular corner glints */}
            <circle cx="10" cy="18" r="1.4" fill="#ECFEFF" />
            <circle cx="54" cy="18" r="1.4" fill="#ECFEFF" />
          </g>
        )}

        {/* ═══════════════════════════════════════════════════════════════
            6. DIAMOND (Kim Cương) — Frost-Sapphire Crystalline Sovereign
           ═══════════════════════════════════════════════════════════════ */}
        {id === 'diamond' && (
          <g>
            {/* Jagged crystalline side wing shards */}
            <polygon
              points="16,17 2,10 8,23 2,31 12,36 7,44 20,44"
              fill={`url(#${uid}-d-wing)`}
              stroke={INK}
              strokeWidth="2.1"
              strokeLinejoin="round"
            />
            <polygon
              points="48,17 62,10 56,23 62,31 52,36 57,44 44,44"
              fill={`url(#${uid}-d-wing)`}
              stroke={INK}
              strokeWidth="2.1"
              strokeLinejoin="round"
            />
            {/* 3 Crystal Crown Spires */}
            <polygon
              points="21,15 24,5 29,12 32,2 35,12 40,5 43,15"
              fill={`url(#${uid}-d-facet)`}
              stroke={INK}
              strokeWidth="2"
              strokeLinejoin="round"
            />
            {/* Outer Brilliant-Cut Diamond Shield */}
            <polygon
              points="18,14 46,14 52,27 32,61 12,27"
              fill={`url(#${uid}-d-body)`}
              stroke={INK}
              strokeWidth="2.5"
              strokeLinejoin="round"
            />
            {/* Upper crown facets */}
            <polygon points="18,14 46,14 40,26 24,26" fill="#7DD3FC" opacity="0.92" />
            <polygon points="18,14 24,26 12,27" fill="#E0F2FE" opacity="0.78" />
            <polygon points="46,14 52,27 40,26" fill="#0284C7" opacity="0.88" />
            {/* Lower pavilion facets */}
            <polygon points="24,26 40,26 32,57" fill="#38BDF8" opacity="0.85" />
            <polygon points="12,27 24,26 32,57" fill="#0369A1" opacity="0.92" />
            <polygon points="40,26 52,27 32,57" fill="#082F49" opacity="0.85" />
            {/* Inner bevel outline */}
            <path
              d="M12 27 H52 M24 26 L18 14 M40 26 L46 14 M24 26 L32 57 L40 26"
              fill="none"
              stroke="#E0F2FE"
              strokeWidth="1.2"
              opacity="0.78"
            />
            {/* Glowing Prism Heart */}
            <polygon
              points="32,19 39,28 32,42 25,28"
              fill="#FFFFFF"
              stroke={INK}
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            <polygon points="32,23 35.5,28.5 32,36 28.5,28.5" fill="#38BDF8" />
            {/* Twin crystal star glints */}
            <path d="M10 15 L11.5 18.5 L15 20 L11.5 21.5 L10 25 L8.5 21.5 L5 20 L8.5 18.5 Z" fill="#FFFFFF" opacity="0.92" />
            <path d="M54 14 L55 16.5 L57.5 17.5 L55 18.5 L54 21 L53 18.5 L50.5 17.5 L53 16.5 Z" fill="#E0F2FE" opacity="0.88" />
          </g>
        )}

        {/* ═══════════════════════════════════════════════════════════════
            7. ELITE (Tinh Anh) — Arcane Void-Amethyst Seraph Crest
           ═══════════════════════════════════════════════════════════════ */}
        {id === 'elite' && (
          <g>
            {/* 4-Blade Serrated Seraph Wings */}
            <path
              d="M18 17 L1 8 L8 19 L2 24 L10 29 L4 36 L13 40 L9 47 L22 45 Z"
              fill={`url(#${uid}-e-wing)`}
              stroke={INK}
              strokeWidth="2.1"
              strokeLinejoin="round"
            />
            <path
              d="M46 17 L63 8 L56 19 L62 24 L54 29 L60 36 L51 40 L55 47 L42 45 Z"
              fill={`url(#${uid}-e-wing)`}
              stroke={INK}
              strokeWidth="2.1"
              strokeLinejoin="round"
            />
            {/* Gold wing filigree accents */}
            <path d="M5 12 L16 19 M6 24 L16 28 M59 12 L48 19 M58 24 L48 28" stroke="#FDE047" strokeWidth="1.35" strokeLinecap="round" />
            {/* Horned Royal Gold-Amethyst Diadem Crown */}
            <polygon
              points="19,16 16,6 25,11 32,2 39,11 48,6 45,16"
              fill={`url(#${uid}-e-gold)`}
              stroke={INK}
              strokeWidth="2.1"
              strokeLinejoin="round"
            />
            {/* Outer Gold-Edged Arcane Shield */}
            <polygon
              points="32,12 49,17 47,41 32,61 17,41 15,17"
              fill={`url(#${uid}-e-gold)`}
              stroke={INK}
              strokeWidth="2.4"
              strokeLinejoin="round"
            />
            {/* Inner Void-Amethyst Sanctum */}
            <polygon
              points="32,16.5 44,20.5 42.5,39 32,54 21.5,39 20,20.5"
              fill={`url(#${uid}-e-core)`}
              stroke={INK}
              strokeWidth="1.6"
              strokeLinejoin="round"
            />
            {/* Arcane Rune Ring */}
            <polygon
              points="32,20 41,31 32,48 23,31"
              fill="none"
              stroke="#C084FC"
              strokeWidth="1.6"
              opacity="0.85"
            />
            {/* Radiant Amethyst Core Gem */}
            <polygon
              points="32,22 38.5,32 32,45 25.5,32"
              fill={`url(#${uid}-e-gem)`}
              stroke={INK}
              strokeWidth="1.6"
              strokeLinejoin="round"
            />
            <polygon points="32,25 35,32 32,39 29,32" fill="#FFFFFF" opacity="0.88" />
            {/* Crown violet jewel */}
            <polygon points="32,7 34.5,11 32,14.5 29.5,11" fill="#E879F9" stroke={INK} strokeWidth="1.1" />
            {/* Floating arcane sparks */}
            <circle cx="11" cy="51" r="1.8" fill="#F0ABFC" stroke={INK} strokeWidth="0.9" />
            <circle cx="53" cy="51" r="1.8" fill="#F0ABFC" stroke={INK} strokeWidth="0.9" />
          </g>
        )}

        {/* ═══════════════════════════════════════════════════════════════
            8 & 9. MASTER (Cao Thủ) & GRANDMASTER (Huyền Thoại)
            Infernal Crimson-Gold Phoenix Dragon Sovereign Crest
           ═══════════════════════════════════════════════════════════════ */}
        {(id === 'master' || id === 'grandmaster') && (
          <g>
            {/* Blazing Phoenix / Dragon Multi-Plume Wings */}
            <path
              d="M19 19 L1 6 L8 18 L1 22 L10 29 L3 35 L13 40 L7 48 L22 48 Z"
              fill={`url(#${uid}-m-flame)`}
              stroke={INK}
              strokeWidth="2.1"
              strokeLinejoin="round"
            />
            <path
              d="M45 19 L63 6 L56 18 L63 22 L54 29 L61 35 L51 40 L57 48 L42 48 Z"
              fill={`url(#${uid}-m-flame)`}
              stroke={INK}
              strokeWidth="2.1"
              strokeLinejoin="round"
            />
            {/* Molten gold feather ribs */}
            <path
              d="M5 11 L17 20 M5 23 L16 28 M8 35 L18 38 M59 11 L47 20 M59 23 L48 28 M56 35 L46 38"
              stroke="#FEF08A"
              strokeWidth="1.4"
              strokeLinecap="round"
            />
            {/* 5-Spire Sovereign Shogun/Challenger Crown */}
            <polygon
              points="18,17 15,6 23,12 27,4 32,11 37,4 41,12 49,6 46,17"
              fill={`url(#${uid}-m-gold)`}
              stroke={INK}
              strokeWidth="2.1"
              strokeLinejoin="round"
            />
            {/* Center pinnacle spire */}
            <polygon
              points="32,1 35,9 32,13 29,9"
              fill="#FFFBEB"
              stroke={INK}
              strokeWidth="1.6"
              strokeLinejoin="round"
            />
            {/* Outer Molten-Gold War Shield */}
            <polygon
              points="32,13 49,18 47,42 32,62 17,42 15,18"
              fill={`url(#${uid}-m-gold)`}
              stroke={INK}
              strokeWidth="2.4"
              strokeLinejoin="round"
            />
            {/* Obsidian Crimson Inner Armor */}
            <polygon
              points="32,17.5 44,21.5 42.5,39.5 32,54.5 21.5,39.5 20,21.5"
              fill={`url(#${uid}-m-core)`}
              stroke={INK}
              strokeWidth="1.6"
              strokeLinejoin="round"
            />
            {/* Twin inner golden dragon horns */}
            <path
              d="M23 24 L27 33 L24 41 M41 24 L37 33 L40 41"
              fill="none"
              stroke="#FDE047"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {/* Radiant Solar Diamond Core */}
            <polygon
              points="32,21 40,33 32,48 24,33"
              fill={`url(#${uid}-m-gem)`}
              stroke={INK}
              strokeWidth="1.7"
              strokeLinejoin="round"
            />
            <polygon points="32,25 36,33 32,41 28,33" fill="#FFFBEB" opacity="0.92" />
            {/* Grandmaster extra celestial starlight halo */}
            {id === 'grandmaster' && (
              <polygon
                points="32,27 33.4,31.4 38,33 33.4,34.6 32,39 30.6,34.6 26,33 30.6,31.4"
                fill="#FFFFFF"
              />
            )}
            {/* Rising ember sparks */}
            <polygon points="10,52 12,55 10,58 8,55" fill="#FDE047" stroke={INK} strokeWidth="0.9" />
            <polygon points="54,52 56,55 54,58 52,55" fill="#FDE047" stroke={INK} strokeWidth="0.9" />
            {/* Crown ruby centerpiece */}
            <circle cx="32" cy="14" r="2.2" fill="#EF4444" stroke={INK} strokeWidth="1.1" />
          </g>
        )}
      </svg>

      {showDiv && size >= 24 && (
        <span
          className="absolute -bottom-1 -right-1 z-20 min-w-[16px] h-[16px] px-1 rounded-[5px] text-[9.5px] font-black leading-none inline-flex items-center justify-center shadow-[0_1.5px_0_rgba(0,0,0,0.65)]"
          style={{
            background: divStyle.bg,
            border: `1.5px solid ${divStyle.border}`,
            color: divStyle.text,
          }}
        >
          {division}
        </span>
      )}
    </span>
  );
}
