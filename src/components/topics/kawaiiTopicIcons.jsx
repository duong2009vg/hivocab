// src/components/topics/kawaiiTopicIcons.jsx
// Semantic Kawaii Stationery SVG Illustration System for 60 Common Words & Custom Topics.
// Maps topic titles (Vietnamese & English keywords) to topic-specific cute vector artwork.
import React from 'react';

const INK = '#3D352E';

function stripAccents(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}

export const TOPIC_ICON_MATCHERS = [
  // Places & Buildings
  { key: 'hotelroom', terms: ['phong khach san', 'hotel room'] },
  { key: 'restaurant', terms: ['nha hang', 'khach san', 'restaurant', 'hotel'] },
  { key: 'livingroom', terms: ['phong khach', 'living room', 'sofa'] },
  { key: 'bedroom', terms: ['phong ngu', 'bedroom', 'giuong'] },
  { key: 'kitchen', terms: ['nha bep', 'kitchen', 'nau an', 'cooking'] },
  { key: 'hospital', terms: ['benh vien', 'hospital', 'clinic', 'y te'] },
  { key: 'school', terms: ['truong hoc', 'school', 'classroom', 'lop hoc'] },
  { key: 'airport', terms: ['san bay', 'airport', 'chuyen bay', 'flight'] },
  { key: 'post', terms: ['buu dien', 'post office', 'thu tu', 'mail', 'letter'] },
  { key: 'bank', terms: ['ngan hang', 'bank', 'tien te', 'tai chinh', 'finance', 'money'] },
  { key: 'store', terms: ['cua hang', 'shop', 'store', 'sieu thi', 'market'] },

  // Education, Work & Mindset
  { key: 'chores', terms: ['cong viec nha', 'viec nha', 'chores', 'don dep'] },
  { key: 'education', terms: ['giao duc', 'education', 'dai hoc', 'academic', 'du hoc'] },
  { key: 'stationery', terms: ['do dung hoc tap', 'stationery', 'pencil', 'pen'] },
  { key: 'study', terms: ['hoc tap', 'study', 'tu vung', 'reading', 'sach', 'book'] },
  { key: 'business', terms: ['nghe nghiep', 'kinh doanh', 'business', 'cong viec', 'thuong mai', 'office', 'career', 'job', 'work'] },
  { key: 'computer', terms: ['may tinh', 'computer', 'cong nghe', 'technology', 'laptop', 'phan mem', 'tech'] },

  // Travel, Geography, Nature & Weather
  { key: 'travel', terms: ['du lich', 'travel', 'ky nghi', 'phuot', 'tour', 'vacation'] },
  { key: 'direction', terms: ['chi duong', 'direction', 'ban do', 'map'] },
  { key: 'traffic', terms: ['giao thong', 'traffic', 'xe co', 'transport', 'o to'] },
  { key: 'country', terms: ['quoc gia', 'country', 'dat nuoc', 'the gioi', 'world'] },
  { key: 'hometown', terms: ['que huong', 'hometown', 'lang que', 'countryside', 'village'] },
  { key: 'beach', terms: ['bien', 'beach', 'ocean', 'sea', 'dai duong'] },
  { key: 'disaster', terms: ['tham hoa', 'disaster', 'thien tai', 'nui lua', 'storm'] },
  { key: 'environment', terms: ['moi truong', 'environment', 'thien nhien', 'eco', 'xanh'] },
  { key: 'weather', terms: ['thoi tiet', 'weather', 'khi hau', 'rain'] },
  { key: 'energy', terms: ['nang luong', 'energy', 'power', 'pin'] },
  { key: 'flower', terms: ['loai hoa', 'hoa', 'flower', 'garden'] },
  { key: 'plant', terms: ['thuc vat', 'plant', 'cay coi', 'tree'] },
  { key: 'insect', terms: ['con trung', 'insect', 'bug'] },
  { key: 'animal', terms: ['dong vat', 'animal', 'thu cung', 'pet', 'wildlife'] },

  // Food & Drinks
  { key: 'seafood', terms: ['hai san', 'seafood', 'fish', 'shrimp'] },
  { key: 'vegetable', terms: ['rau', 'cu qua', 'cu, qua', 'vegetable', 'veggie'] },
  { key: 'fruit', terms: ['trai cay', 'fruit', 'hoa qua'] },
  { key: 'diet', terms: ['che do an uong', 'dinh duong', 'diet', 'healthy'] },
  { key: 'drinks', terms: ['do uong', 'drink', 'beverage', 'nuoc uong', 'tra sua', 'ca phe'] },
  { key: 'food', terms: ['do an', 'food', 'mon an', 'am thuc', 'bua an'] },

  // Sports, Culture, Entertainment & Daily Life
  { key: 'soccer', terms: ['bong da', 'soccer', 'football'] },
  { key: 'sports', terms: ['the thao', 'sport', 'gym', 'fitness'] },
  { key: 'music', terms: ['am nhac', 'music', 'song'] },
  { key: 'cinema', terms: ['phim anh', 'movie', 'cinema', 'film'] },
  { key: 'entertainment', terms: ['giai tri', 'entertainment', 'game', 'tro choi'] },
  { key: 'christmas', terms: ['giang sinh', 'christmas', 'noel', 'xmas'] },
  { key: 'midautumn', terms: ['trung thu', 'mid autumn', 'tet'] },
  { key: 'wedding', terms: ['dam cuoi', 'wedding', 'hon nhan', 'marriage'] },
  { key: 'shopping', terms: ['mua sam', 'shopping'] },
  { key: 'jewelry', terms: ['trang suc', 'jewelry', 'da quy', 'diamond'] },
  { key: 'clothes', terms: ['quan ao', 'thoi trang', 'clothes', 'fashion'] },
  { key: 'colors', terms: ['mau sac', 'color', 'colour', 'my thuat', 'art'] },
  { key: 'routine', terms: ['hoat dong thuong ngay', 'daily routine', 'hang ngay'] },
  { key: 'action', terms: ['hanh dong', 'action', 'dong tu', 'verb'] },
  { key: 'time', terms: ['thoi gian', 'time', 'gio giac'] },
  { key: 'numbers', terms: ['so', 'numbers', 'toan', 'math', 'counting'] },

  // Body, Health, People & Relationships
  { key: 'health', terms: ['suc khoe', 'health'] },
  { key: 'body', terms: ['bo phan co the', 'co the', 'body'] },
  { key: 'family', terms: ['gia dinh', 'family'] },
  { key: 'friendship', terms: ['tinh ban', 'friendship', 'ban be'] },
  { key: 'love', terms: ['tinh yeu', 'love', 'romance'] },
  { key: 'emotion', terms: ['cam xuc', 'cam giac', 'emotion', 'feeling', 'tam trang'] },
  { key: 'personality', terms: ['tinh cach', 'personality', 'character'] },
];

const FALLBACK_VARIANTS = [
  'study',
  'education',
  'business',
  'bulb',
  'planet',
  'travel',
  'music',
  'clock',
  'flower',
  'cat',
];

function escapeRegex(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function resolveTopicMascotVariant(title, fallbackSeed = 0) {
  const normalized = stripAccents(title);
  if (normalized) {
    for (const matcher of TOPIC_ICON_MATCHERS) {
      for (const term of matcher.terms) {
        if (term.includes(' ')) {
          if (normalized.includes(term)) return matcher.key;
        } else if (new RegExp(`(^|[^a-z0-9])${escapeRegex(term)}([^a-z0-9]|$)`, 'i').test(normalized)) {
          return matcher.key;
        }
      }
    }
  }
  return FALLBACK_VARIANTS[Math.abs(fallbackSeed) % FALLBACK_VARIANTS.length];
}

function KawaiiFace({ cx = 60, cy = 54, scale = 1 }) {
  const dx = 8.8 * scale;
  const blushDx = 13.6 * scale;
  return (
    <g>
      <ellipse cx={cx - blushDx} cy={cy + 2.4 * scale} rx={3.5 * scale} ry={2.1 * scale} fill="#F7949E" opacity="0.72" />
      <ellipse cx={cx + blushDx} cy={cy + 2.4 * scale} rx={3.5 * scale} ry={2.1 * scale} fill="#F7949E" opacity="0.72" />
      <circle cx={cx - dx} cy={cy - 1 * scale} r={2.4 * scale} fill={INK} />
      <circle cx={cx - dx - 0.7 * scale} cy={cy - 1.7 * scale} r={0.85 * scale} fill="#FFFFFF" />
      <circle cx={cx + dx} cy={cy - 1 * scale} r={2.4 * scale} fill={INK} />
      <circle cx={cx + dx - 0.7 * scale} cy={cy - 1.7 * scale} r={0.85 * scale} fill="#FFFFFF" />
      <path
        d={`M ${cx - 3.1 * scale} ${cy + 1.5 * scale} Q ${cx} ${cy + 5.1 * scale} ${cx + 3.1 * scale} ${cy + 1.5 * scale}`}
        fill="none"
        stroke={INK}
        strokeWidth={2 * scale}
        strokeLinecap="round"
      />
    </g>
  );
}

function renderMascotBody(variant, palette) {
  const main = palette.propMain;
  const sub = palette.propSub;
  const accent = palette.accent;

  switch (variant) {
    case 'education':
      return (
        <g>
          <path d="M36 47 V63 C36 70 47 75 60 75 C73 75 84 70 84 63 V47 Z" fill={main} stroke={INK} strokeWidth="2.8" strokeLinejoin="round" />
          <polygon points="60,18 96,36 60,54 24,36" fill="#463E59" stroke={INK} strokeWidth="2.8" strokeLinejoin="round" />
          <path d="M60 35 L86 44 V63" fill="none" stroke="#F5B82E" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="86" cy="65" r="4.5" fill="#FACC48" stroke={INK} strokeWidth="2" />
          <circle cx="60" cy="35" r="3" fill="#FACC48" stroke={INK} strokeWidth="1.8" />
          <KawaiiFace cx={60} cy={61} scale={0.8} />
        </g>
      );

    case 'school':
      return (
        <g>
          <rect x="28" y="42" width="64" height="36" rx="6" fill="#FFFDF9" stroke={INK} strokeWidth="2.8" />
          <polygon points="22,44 60,18 98,44" fill="#EF6458" stroke={INK} strokeWidth="2.8" strokeLinejoin="round" />
          <line x1="60" y1="8" x2="60" y2="20" stroke={INK} strokeWidth="2.4" strokeLinecap="round" />
          <polygon points="60,9 73,13 60,17" fill="#FACC15" stroke={INK} strokeWidth="1.8" strokeLinejoin="round" />
          <circle cx="60" cy="34" r="6" fill="#FEF3C7" stroke={INK} strokeWidth="2" />
          <line x1="60" y1="31" x2="60" y2="34" stroke={INK} strokeWidth="1.8" strokeLinecap="round" />
          <line x1="60" y1="34" x2="63" y2="34" stroke={INK} strokeWidth="1.8" strokeLinecap="round" />
          <rect x="51" y="57" width="18" height="21" rx="8" fill={main} stroke={INK} strokeWidth="2.4" />
          <rect x="34" y="52" width="11" height="11" rx="2.5" fill="#BAE6FD" stroke={INK} strokeWidth="2" />
          <rect x="75" y="52" width="11" height="11" rx="2.5" fill="#BAE6FD" stroke={INK} strokeWidth="2" />
          <KawaiiFace cx={60} cy={49} scale={0.62} />
        </g>
      );

    case 'study':
      return (
        <g>
          <rect x="26" y="24" width="68" height="52" rx="10" fill={main} stroke={INK} strokeWidth="2.8" />
          <rect x="31" y="20" width="58" height="48" rx="8" fill="#FFFDF9" stroke={INK} strokeWidth="2.6" />
          <path d="M72 20 V36 L77 32 L82 36 V20 Z" fill={sub} stroke={INK} strokeWidth="2.2" strokeLinejoin="round" />
          <line x1="39" y1="22" x2="39" y2="66" stroke={INK} strokeWidth="2" strokeDasharray="3 3" opacity="0.3" />
          <KawaiiFace cx={60} cy={48} scale={0.95} />
        </g>
      );

    case 'stationery':
      return (
        <g>
          <g transform="rotate(-18 52 50)">
            <rect x="33" y="18" width="22" height="58" rx="5" fill="#FDE047" stroke={INK} strokeWidth="2.5" />
            <line x1="33" y1="29" x2="40" y2="29" stroke={INK} strokeWidth="2" />
            <line x1="33" y1="39" x2="42" y2="39" stroke={INK} strokeWidth="2" />
            <line x1="33" y1="49" x2="40" y2="49" stroke={INK} strokeWidth="2" />
            <line x1="33" y1="59" x2="42" y2="59" stroke={INK} strokeWidth="2" />
          </g>
          <g transform="rotate(14 68 52)">
            <rect x="56" y="20" width="24" height="12" rx="5" fill="#F9A8D4" stroke={INK} strokeWidth="2.5" />
            <rect x="56" y="31" width="24" height="30" fill={main} stroke={INK} strokeWidth="2.5" />
            <polygon points="56,61 80,61 68,77" fill="#FDE6C4" stroke={INK} strokeWidth="2.5" strokeLinejoin="round" />
            <polygon points="64,72 72,72 68,77" fill={INK} />
            <KawaiiFace cx={68} cy={46} scale={0.65} />
          </g>
        </g>
      );

    case 'business':
      return (
        <g>
          <path d="M48 27 V21 C48 18.5 50 17 52.5 17 H67.5 C70 17 72 18.5 72 21 V27" fill="none" stroke={INK} strokeWidth="3" strokeLinecap="round" />
          <rect x="26" y="27" width="68" height="49" rx="12" fill={main} stroke={INK} strokeWidth="2.8" />
          <path d="M26 39 Q60 51 94 39 V29 C94 27.5 92 27 89 27 H31 C28 27 26 27.5 26 29 Z" fill={sub} stroke={INK} strokeWidth="2.5" />
          <rect x="53" y="42" width="14" height="9" rx="3" fill="#FACC15" stroke={INK} strokeWidth="2.2" />
          <KawaiiFace cx={60} cy={62} scale={0.82} />
        </g>
      );

    case 'bank':
      return (
        <g>
          <circle cx="60" cy="21" r="9.5" fill="#FACC15" stroke={INK} strokeWidth="2.4" />
          <text x="60" y="24.5" textAnchor="middle" fontSize="11" fontWeight="900" fill={INK}>$</text>
          <rect x="40" y="68" width="9" height="10" rx="3.5" fill="#F9A8D4" stroke={INK} strokeWidth="2.4" />
          <rect x="71" y="68" width="9" height="10" rx="3.5" fill="#F9A8D4" stroke={INK} strokeWidth="2.4" />
          <ellipse cx="60" cy="52" rx="28" ry="22" fill="#FBCFE8" stroke={INK} strokeWidth="2.8" />
          <polygon points="39,34 45,24 53,33" fill="#F9A8D4" stroke={INK} strokeWidth="2.4" strokeLinejoin="round" />
          <line x1="53" y1="34" x2="67" y2="34" stroke={INK} strokeWidth="3" strokeLinecap="round" />
          <ellipse cx="33" cy="52" rx="6" ry="7.5" fill="#F472B6" stroke={INK} strokeWidth="2.4" />
          <circle cx="31" cy="50" r="1.2" fill={INK} />
          <circle cx="31" cy="54" r="1.2" fill={INK} />
          <KawaiiFace cx={63} cy={52} scale={0.8} />
        </g>
      );

    case 'computer':
      return (
        <g>
          <rect x="54" y="62" width="12" height="10" fill="#CBD5E1" stroke={INK} strokeWidth="2.4" />
          <rect x="42" y="72" width="36" height="6" rx="3" fill={main} stroke={INK} strokeWidth="2.4" />
          <rect x="26" y="20" width="68" height="45" rx="10" fill={main} stroke={INK} strokeWidth="2.8" />
          <rect x="33" y="26" width="54" height="32" rx="5" fill="#FFFDF9" stroke={INK} strokeWidth="2.2" />
          <KawaiiFace cx={60} cy={43} scale={0.85} />
        </g>
      );

    case 'hospital':
      return (
        <g>
          <path d="M47 26 V20 C47 18 48.5 17 50.5 17 H69.5 C71.5 17 73 18 73 20 V26" fill="none" stroke={INK} strokeWidth="2.8" strokeLinecap="round" />
          <rect x="26" y="26" width="68" height="50" rx="12" fill="#FFFDF9" stroke={INK} strokeWidth="2.8" />
          <rect x="55" y="34" width="10" height="22" rx="3" fill="#EF4444" stroke={INK} strokeWidth="2" />
          <rect x="49" y="40" width="22" height="10" rx="3" fill="#EF4444" stroke={INK} strokeWidth="2" />
          <rect x="57" y="36" width="6" height="18" rx="2" fill="#EF4444" />
          <rect x="51" y="42" width="18" height="6" rx="2" fill="#EF4444" />
          <KawaiiFace cx={60} cy={63} scale={0.76} />
        </g>
      );

    case 'health':
      return (
        <g>
          <path d="M60 22 C63 14 73 12 76 19 C71 23 65 24 60 22 Z" fill="#65A30D" stroke={INK} strokeWidth="2.2" strokeLinejoin="round" />
          <line x1="60" y1="16" x2="60" y2="27" stroke={INK} strokeWidth="2.8" strokeLinecap="round" />
          <path
            d="M60 28 C44 23 31 33 32 50 C33 67 45 79 56 76 C59 75 61 75 64 76 C75 79 87 67 88 50 C89 33 76 23 60 28 Z"
            fill="#EF6458"
            stroke={INK}
            strokeWidth="2.8"
          />
          <circle cx="43" cy="39" r="3" fill="#FFFFFF" opacity="0.65" />
          <KawaiiFace cx={60} cy={53} scale={0.86} />
        </g>
      );

    case 'body':
      return (
        <g>
          <path
            d="M44 45 V29 C44 26 49 26 49 29 V42 V22 C49 18 55 18 55 22 V41 V20 C55 16 61 16 61 20 V41 V24 C61 20 67 20 67 24 V45 L73 39 C76 36 81 39 78 44 L69 62 C66 71 57 76 49 75 C40 74 37 64 38 52 Z"
            fill="#FDE6C4"
            stroke={INK}
            strokeWidth="2.8"
            strokeLinejoin="round"
          />
          <KawaiiFace cx={55} cy={58} scale={0.72} />
        </g>
      );

    case 'music':
      return (
        <g>
          <path d="M84 20 V31 M84 20 L92 18 V29" fill="none" stroke={accent} strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="82" cy="31" r="2.5" fill={accent} />
          <circle cx="90" cy="29" r="2.5" fill={accent} />
          <path d="M34 52 C34 24 86 24 86 52" fill="none" stroke={main} strokeWidth="8" strokeLinecap="round" />
          <path d="M34 52 C34 24 86 24 86 52" fill="none" stroke={INK} strokeWidth="2.8" strokeLinecap="round" />
          <rect x="25" y="47" width="15" height="26" rx="7" fill={sub} stroke={INK} strokeWidth="2.6" />
          <rect x="80" y="47" width="15" height="26" rx="7" fill={sub} stroke={INK} strokeWidth="2.6" />
          <circle cx="60" cy="57" r="18" fill="#FFFDF9" stroke={INK} strokeWidth="2.6" />
          <KawaiiFace cx={60} cy={57} scale={0.76} />
        </g>
      );

    case 'soccer':
      return (
        <g>
          <circle cx="60" cy="48" r="27" fill="#FFFDF9" stroke={INK} strokeWidth="2.8" />
          <polygon points="60,26 67,31 64,39 56,39 53,31" fill={INK} />
          <polygon points="36,41 42,46 39,55 34,53" fill={INK} />
          <polygon points="84,41 78,46 81,55 86,53" fill={INK} />
          <polygon points="48,66 56,64 60,72 52,74" fill={INK} />
          <polygon points="72,66 64,64 60,72 68,74" fill={INK} />
          <KawaiiFace cx={60} cy={52} scale={0.82} />
        </g>
      );

    case 'sports':
      return (
        <g>
          <path d="M39 30 H30 C26 30 25 38 30 43 C33 46 37 46 40 46" fill="none" stroke={INK} strokeWidth="2.8" strokeLinecap="round" />
          <path d="M81 30 H90 C94 30 95 38 90 43 C87 46 83 46 80 46" fill="none" stroke={INK} strokeWidth="2.8" strokeLinecap="round" />
          <path d="M38 22 H82 V42 C82 54 72 62 60 62 C48 62 38 54 38 42 Z" fill="#FCD34D" stroke={INK} strokeWidth="2.8" strokeLinejoin="round" />
          <rect x="55" y="62" width="10" height="10" fill="#F59E0B" stroke={INK} strokeWidth="2.4" />
          <rect x="42" y="71" width="36" height="9" rx="4" fill={main} stroke={INK} strokeWidth="2.6" />
          <KawaiiFace cx={60} cy={41} scale={0.85} />
        </g>
      );

    case 'cinema':
      return (
        <g>
          <g transform="rotate(-12 60 32)">
            <rect x="28" y="20" width="64" height="13" rx="3" fill={INK} />
            <polygon points="34,20 44,20 39,33 29,33" fill="#FFFDF9" />
            <polygon points="52,20 62,20 57,33 47,33" fill="#FFFDF9" />
            <polygon points="70,20 80,20 75,33 65,33" fill="#FFFDF9" />
          </g>
          <rect x="28" y="34" width="64" height="43" rx="8" fill={main} stroke={INK} strokeWidth="2.8" />
          <rect x="34" y="40" width="52" height="31" rx="5" fill="#FFFDF9" stroke={INK} strokeWidth="2" />
          <KawaiiFace cx={60} cy={56} scale={0.86} />
        </g>
      );

    case 'entertainment':
      return (
        <g>
          <rect x="24" y="32" width="72" height="40" rx="20" fill={main} stroke={INK} strokeWidth="2.8" />
          <circle cx="42" cy="52" r="10" fill="#FFFDF9" stroke={INK} strokeWidth="2.2" />
          <line x1="42" y1="47" x2="42" y2="57" stroke={INK} strokeWidth="2.8" strokeLinecap="round" />
          <line x1="37" y1="52" x2="47" y2="52" stroke={INK} strokeWidth="2.8" strokeLinecap="round" />
          <circle cx="77" cy="46" r="3.4" fill="#FDE047" stroke={INK} strokeWidth="1.8" />
          <circle cx="84" cy="53" r="3.4" fill="#F472B6" stroke={INK} strokeWidth="1.8" />
          <circle cx="70" cy="53" r="3.4" fill="#60A5FA" stroke={INK} strokeWidth="1.8" />
          <circle cx="77" cy="60" r="3.4" fill="#4ADE80" stroke={INK} strokeWidth="1.8" />
          <KawaiiFace cx={60} cy={52} scale={0.58} />
        </g>
      );

    case 'drinks':
      return (
        <g>
          <line x1="65" y1="12" x2="60" y2="30" stroke="#F472B6" strokeWidth="4.5" strokeLinecap="round" />
          <path d="M40 31 H80 L74 75 C73.5 77 71.5 78 69 78 H51 C48.5 78 46.5 77 46 75 Z" fill={main} stroke={INK} strokeWidth="2.8" strokeLinejoin="round" />
          <path d="M36 31 C36 23 84 23 84 31 Z" fill="#FFFDF9" stroke={INK} strokeWidth="2.6" />
          <circle cx="50" cy="71" r="3.2" fill={INK} />
          <circle cx="60" cy="72" r="3.2" fill={INK} />
          <circle cx="70" cy="71" r="3.2" fill={INK} />
          <KawaiiFace cx={60} cy={52} scale={0.78} />
        </g>
      );

    case 'food':
      return (
        <g>
          <path d="M30 47 C30 28 90 28 90 47 Z" fill="#FBBF24" stroke={INK} strokeWidth="2.8" strokeLinejoin="round" />
          <circle cx="48" cy="34" r="1.4" fill="#FFFDF9" />
          <circle cx="60" cy="31" r="1.4" fill="#FFFDF9" />
          <circle cx="72" cy="35" r="1.4" fill="#FFFDF9" />
          <path d="M27 52 Q36 47 45 52 Q54 47 63 52 Q72 47 81 52 Q88 48 93 52" fill="none" stroke="#4ADE80" strokeWidth="5.5" strokeLinecap="round" />
          <rect x="29" y="55" width="62" height="10" rx="5" fill="#9A3412" stroke={INK} strokeWidth="2.5" />
          <path d="M32 65 H88 V70 C88 75 83 78 78 78 H42 C37 78 32 75 32 70 Z" fill="#F59E0B" stroke={INK} strokeWidth="2.6" />
          <KawaiiFace cx={60} cy={40} scale={0.72} />
        </g>
      );

    case 'diet':
      return (
        <g>
          <circle cx="46" cy="36" r="11" fill="#86EFAC" stroke={INK} strokeWidth="2.4" />
          <circle cx="72" cy="35" r="11" fill="#FCA5A5" stroke={INK} strokeWidth="2.4" />
          <circle cx="59" cy="32" r="12" fill="#FDE047" stroke={INK} strokeWidth="2.4" />
          <path d="M29 44 H91 C90 66 76 77 60 77 C44 77 30 66 29 44 Z" fill={main} stroke={INK} strokeWidth="2.8" strokeLinejoin="round" />
          <KawaiiFace cx={60} cy={59} scale={0.84} />
        </g>
      );

    case 'seafood':
      return (
        <g>
          <polygon points="82,48 97,35 94,48 97,61" fill={sub} stroke={INK} strokeWidth="2.6" strokeLinejoin="round" />
          <ellipse cx="56" cy="48" rx="28" ry="20" fill="#60A5FA" stroke={INK} strokeWidth="2.8" />
          <path d="M52 29 C56 20 66 20 67 30" fill={sub} stroke={INK} strokeWidth="2.4" strokeLinejoin="round" />
          <circle cx="38" cy="24" r="3" fill="#BAE6FD" stroke={INK} strokeWidth="1.6" />
          <circle cx="31" cy="17" r="2" fill="#BAE6FD" stroke={INK} strokeWidth="1.4" />
          <KawaiiFace cx={52} cy={48} scale={0.82} />
        </g>
      );

    case 'fruit':
      return (
        <g>
          <path d="M44 28 Q52 17 60 25 Q68 17 76 28 Q60 33 44 28 Z" fill="#4ADE80" stroke={INK} strokeWidth="2.4" strokeLinejoin="round" />
          <path
            d="M36 37 C36 25 84 25 84 37 C84 57 70 78 60 78 C50 78 36 57 36 37 Z"
            fill="#FB7185"
            stroke={INK}
            strokeWidth="2.8"
          />
          <circle cx="46" cy="41" r="1.4" fill="#FEF08A" />
          <circle cx="74" cy="41" r="1.4" fill="#FEF08A" />
          <circle cx="52" cy="64" r="1.4" fill="#FEF08A" />
          <circle cx="68" cy="64" r="1.4" fill="#FEF08A" />
          <KawaiiFace cx={60} cy={49} scale={0.78} />
        </g>
      );

    case 'vegetable':
      return (
        <g>
          <path d="M60 27 C52 14 44 17 50 28" fill="#4ADE80" stroke={INK} strokeWidth="2.3" strokeLinejoin="round" />
          <path d="M60 27 C60 12 69 12 65 27" fill="#22C55E" stroke={INK} strokeWidth="2.3" strokeLinejoin="round" />
          <path d="M40 31 C40 23 80 23 80 31 C80 51 67 79 60 79 C53 79 40 51 40 31 Z" fill="#FB923C" stroke={INK} strokeWidth="2.8" />
          <KawaiiFace cx={60} cy={43} scale={0.76} />
        </g>
      );

    case 'flower':
      return (
        <g>
          <line x1="60" y1="54" x2="60" y2="80" stroke="#16A34A" strokeWidth="3.5" strokeLinecap="round" />
          <circle cx="60" cy="24" r="11" fill="#F9A8D4" stroke={INK} strokeWidth="2.4" />
          <circle cx="41" cy="36" r="11" fill="#F472B6" stroke={INK} strokeWidth="2.4" />
          <circle cx="79" cy="36" r="11" fill="#F472B6" stroke={INK} strokeWidth="2.4" />
          <circle cx="47" cy="56" r="11" fill="#F9A8D4" stroke={INK} strokeWidth="2.4" />
          <circle cx="73" cy="56" r="11" fill="#F9A8D4" stroke={INK} strokeWidth="2.4" />
          <circle cx="60" cy="42" r="14" fill="#FEF08A" stroke={INK} strokeWidth="2.6" />
          <KawaiiFace cx={60} cy={42} scale={0.74} />
        </g>
      );

    case 'plant':
      return (
        <g>
          <path d="M60 40 C58 24 41 18 37 28 C34 36 49 41 60 40 Z" fill="#7CC45A" stroke={INK} strokeWidth="2.6" strokeLinejoin="round" />
          <path d="M60 40 C62 22 80 16 84 27 C87 35 71 41 60 40 Z" fill="#9AD975" stroke={INK} strokeWidth="2.6" strokeLinejoin="round" />
          <line x1="60" y1="38" x2="60" y2="48" stroke={INK} strokeWidth="2.8" strokeLinecap="round" />
          <rect x="36" y="46" width="48" height="10" rx="5" fill={main} stroke={INK} strokeWidth="2.6" />
          <path d="M40 56 H80 L75 78 C74.4 80.5 72.2 82 69.6 82 H50.4 C47.8 82 45.6 80.5 45 78 Z" fill={sub} stroke={INK} strokeWidth="2.6" strokeLinejoin="round" />
          <KawaiiFace cx={60} cy={68} scale={0.82} />
        </g>
      );

    case 'animal':
    case 'cat':
      return (
        <g>
          <polygon points="36,38 38,18 52,30" fill="#FFFDF9" stroke={INK} strokeWidth="2.6" strokeLinejoin="round" />
          <polygon points="84,38 82,18 68,30" fill="#FFFDF9" stroke={INK} strokeWidth="2.6" strokeLinejoin="round" />
          <polygon points="40,34 41,23 49,30" fill="#FBCFE8" />
          <polygon points="80,34 79,23 71,30" fill="#FBCFE8" />
          <rect x="33" y="28" width="54" height="48" rx="24" fill="#FFFDF9" stroke={INK} strokeWidth="2.8" />
          <line x1="56" y1="29" x2="56" y2="35" stroke={main} strokeWidth="2.6" strokeLinecap="round" />
          <line x1="60" y1="29" x2="60" y2="37" stroke={main} strokeWidth="2.6" strokeLinecap="round" />
          <line x1="64" y1="29" x2="64" y2="35" stroke={main} strokeWidth="2.6" strokeLinecap="round" />
          <KawaiiFace cx={60} cy={52} scale={0.9} />
        </g>
      );

    case 'insect':
      return (
        <g>
          <path d="M51 28 L44 19 M69 28 L76 19" stroke={INK} strokeWidth="2.6" strokeLinecap="round" />
          <circle cx="44" cy="19" r="2.5" fill={INK} />
          <circle cx="76" cy="19" r="2.5" fill={INK} />
          <circle cx="60" cy="51" r="24" fill="#FB7185" stroke={INK} strokeWidth="2.8" />
          <path d="M40 38 C46 27 74 27 80 38 Z" fill={INK} />
          <circle cx="43" cy="52" r="3.5" fill={INK} />
          <circle cx="77" cy="52" r="3.5" fill={INK} />
          <circle cx="48" cy="65" r="3" fill={INK} />
          <circle cx="72" cy="65" r="3" fill={INK} />
          <KawaiiFace cx={60} cy={53} scale={0.78} />
        </g>
      );

    case 'beach':
      return (
        <g>
          <path d="M28 54 C28 31 44 21 60 21 C76 21 92 31 92 54 C85 65 74 71 60 71 C46 71 35 65 28 54 Z" fill="#FDBA74" stroke={INK} strokeWidth="2.8" strokeLinejoin="round" />
          <path d="M60 22 V68 M43 26 L51 69 M77 26 L69 69" stroke={INK} strokeWidth="2" opacity="0.35" strokeLinecap="round" />
          <rect x="44" y="68" width="32" height="8" rx="4" fill="#FDE68A" stroke={INK} strokeWidth="2.2" />
          <KawaiiFace cx={60} cy={48} scale={0.82} />
        </g>
      );

    case 'environment':
      return (
        <g>
          <circle cx="60" cy="49" r="25" fill="#7DD3FC" stroke={INK} strokeWidth="2.8" />
          <path d="M42 38 C48 34 55 37 52 43 C49 47 42 46 41 42 Z" fill="#4ADE80" stroke={INK} strokeWidth="1.8" />
          <path d="M67 34 C75 35 79 42 74 48 C69 52 64 46 65 39 Z" fill="#4ADE80" stroke={INK} strokeWidth="1.8" />
          <path d="M60 25 C58 14 48 11 45 18 C43 24 52 27 60 25 Z" fill="#22C55E" stroke={INK} strokeWidth="2.2" />
          <path d="M60 25 C63 13 75 11 77 19 C78 25 68 27 60 25 Z" fill="#86EFAC" stroke={INK} strokeWidth="2.2" />
          <KawaiiFace cx={60} cy={52} scale={0.82} />
        </g>
      );

    case 'country':
      return (
        <g>
          <path d="M40 68 C48 76 72 76 80 68" fill="none" stroke={INK} strokeWidth="2.8" strokeLinecap="round" />
          <line x1="60" y1="73" x2="60" y2="79" stroke={INK} strokeWidth="3" />
          <rect x="44" y="77" width="32" height="5" rx="2.5" fill={sub} stroke={INK} strokeWidth="2.2" />
          <circle cx="60" cy="46" r="24" fill="#7DD3FC" stroke={INK} strokeWidth="2.8" />
          <path d="M43 34 C48 31 54 33 52 39 C50 43 43 43 41 38 Z" fill="#86EFAC" stroke={INK} strokeWidth="1.8" />
          <path d="M67 30 C74 32 79 38 75 44 C71 48 66 43 66 37 Z" fill="#86EFAC" stroke={INK} strokeWidth="1.8" />
          <KawaiiFace cx={60} cy={50} scale={0.8} />
        </g>
      );

    case 'hometown':
      return (
        <g>
          <path d="M24 76 C36 56 84 56 96 76 Z" fill="#86EFAC" stroke={INK} strokeWidth="2.6" strokeLinejoin="round" />
          <rect x="44" y="42" width="32" height="24" rx="4" fill="#FFFDF9" stroke={INK} strokeWidth="2.6" />
          <polygon points="39,43 60,24 81,43" fill="#FB923C" stroke={INK} strokeWidth="2.6" strokeLinejoin="round" />
          <circle cx="30" cy="44" r="9" fill="#4ADE80" stroke={INK} strokeWidth="2.2" />
          <line x1="30" y1="53" x2="30" y2="67" stroke={INK} strokeWidth="2.6" />
          <KawaiiFace cx={60} cy={54} scale={0.68} />
        </g>
      );

    case 'family':
      return (
        <g>
          <path d="M26 48 L60 20 L94 48" fill="none" stroke="#DE5D53" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M26 48 L60 20 L94 48" fill="none" stroke={INK} strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="34" y="45" width="52" height="33" rx="6" fill="#FFFDF9" stroke={INK} strokeWidth="2.8" />
          <path d="M60 30 C60 26 65 26 65 29.5 C65 33 60 36 60 36 C60 36 55 33 55 29.5 C55 26 60 26 60 30 Z" fill="#FB7185" stroke={INK} strokeWidth="1.6" />
          <KawaiiFace cx={60} cy={61} scale={0.82} />
        </g>
      );

    case 'travel':
      return (
        <g>
          <path d="M51 25 V17 C51 15.5 52.5 14 54 14 H66 C67.5 14 69 15.5 69 17 V25" fill="none" stroke={INK} strokeWidth="2.8" />
          <circle cx="43" cy="77" r="4" fill={INK} />
          <circle cx="77" cy="77" r="4" fill={INK} />
          <rect x="35" y="25" width="50" height="50" rx="12" fill={main} stroke={INK} strokeWidth="2.8" />
          <line x1="47" y1="25" x2="47" y2="75" stroke="#FFFDF9" strokeWidth="3.5" opacity="0.65" />
          <line x1="73" y1="25" x2="73" y2="75" stroke="#FFFDF9" strokeWidth="3.5" opacity="0.65" />
          <KawaiiFace cx={60} cy={52} scale={0.78} />
        </g>
      );

    case 'airport':
      return (
        <g>
          <path d="M20 72 C28 60 40 66 46 56" fill="none" stroke={INK} strokeWidth="2.2" strokeDasharray="4 4" strokeLinecap="round" opacity="0.45" />
          <polygon points="26,48 94,24 72,74 56,56" fill="#FFFDF9" stroke={INK} strokeWidth="2.8" strokeLinejoin="round" />
          <polygon points="56,56 94,24 52,69" fill={main} stroke={INK} strokeWidth="2.4" strokeLinejoin="round" />
          <KawaiiFace cx={64} cy={47} scale={0.68} />
        </g>
      );

    case 'traffic':
      return (
        <g>
          <path d="M36 46 L44 28 H76 L84 46 Z" fill={main} stroke={INK} strokeWidth="2.6" strokeLinejoin="round" />
          <rect x="44" y="32" width="32" height="12" rx="4" fill="#BAE6FD" stroke={INK} strokeWidth="2" />
          <rect x="24" y="45" width="72" height="24" rx="10" fill={main} stroke={INK} strokeWidth="2.8" />
          <circle cx="40" cy="71" r="7.5" fill="#475569" stroke={INK} strokeWidth="2.5" />
          <circle cx="80" cy="71" r="7.5" fill="#475569" stroke={INK} strokeWidth="2.5" />
          <circle cx="40" cy="71" r="2.8" fill="#FFFDF9" />
          <circle cx="80" cy="71" r="2.8" fill="#FFFDF9" />
          <KawaiiFace cx={60} cy={57} scale={0.74} />
        </g>
      );

    case 'direction':
      return (
        <g>
          <line x1="60" y1="20" x2="60" y2="79" stroke="#854D0E" strokeWidth="6" strokeLinecap="round" />
          <path d="M32 24 H76 L86 33 L76 42 H32 Z" fill={main} stroke={INK} strokeWidth="2.5" strokeLinejoin="round" />
          <path d="M88 46 H44 L34 55 L44 64 H88 Z" fill={sub} stroke={INK} strokeWidth="2.5" strokeLinejoin="round" />
          <KawaiiFace cx={58} cy={33} scale={0.55} />
        </g>
      );

    case 'weather':
      return (
        <g>
          <circle cx="42" cy="36" r="13" fill="#FACC15" stroke={INK} strokeWidth="2.4" />
          <path
            d="M34 69 H86 C93 69 97 63 95 56 C94 51 89 48 84 49 C83 40 75 35 66 37 C60 31 48 33 45 42 C36 42 30 49 30 57 C30 64 31 69 34 69 Z"
            fill="#FFFDF9"
            stroke={INK}
            strokeWidth="2.8"
            strokeLinejoin="round"
          />
          <KawaiiFace cx={62} cy={55} scale={0.82} />
        </g>
      );

    case 'disaster':
      return (
        <g>
          <path d="M26 76 L46 38 H74 L94 76 Z" fill="#9A3412" stroke={INK} strokeWidth="2.8" strokeLinejoin="round" />
          <path d="M46 38 C40 24 54 18 60 27 C66 18 80 24 74 38" fill="#FB923C" stroke={INK} strokeWidth="2.4" strokeLinejoin="round" />
          <polygon points="56,38 64,38 68,49 60,44 52,49" fill="#EF4444" />
          <KawaiiFace cx={60} cy={60} scale={0.78} />
        </g>
      );

    case 'energy':
      return (
        <g>
          <rect x="51" y="16" width="18" height="7" rx="3" fill="#CBD5E1" stroke={INK} strokeWidth="2.4" />
          <rect x="37" y="23" width="46" height="55" rx="11" fill="#4ADE80" stroke={INK} strokeWidth="2.8" />
          <polygon points="62,28 52,44 61,44 57,56 69,39 60,39" fill="#FDE047" stroke={INK} strokeWidth="1.8" strokeLinejoin="round" />
          <KawaiiFace cx={60} cy={64} scale={0.78} />
        </g>
      );

    case 'post':
      return (
        <g>
          <rect x="26" y="29" width="68" height="46" rx="9" fill="#FFFDF9" stroke={INK} strokeWidth="2.8" />
          <path d="M27 31 L60 55 L93 31" fill="none" stroke={INK} strokeWidth="2.5" strokeLinejoin="round" />
          <rect x="75" y="34" width="12" height="12" rx="2" fill={main} stroke={INK} strokeWidth="1.8" />
          <KawaiiFace cx={60} cy={62} scale={0.74} />
        </g>
      );

    case 'store':
      return (
        <g>
          <rect x="28" y="42" width="64" height="36" rx="7" fill="#FFFDF9" stroke={INK} strokeWidth="2.8" />
          <path d="M24 44 L30 24 H90 L96 44 Z" fill={main} stroke={INK} strokeWidth="2.8" strokeLinejoin="round" />
          <path d="M24 44 Q33 52 42 44 Q51 52 60 44 Q69 52 78 44 Q87 52 96 44" fill={sub} stroke={INK} strokeWidth="2.4" />
          <KawaiiFace cx={60} cy={61} scale={0.82} />
        </g>
      );

    case 'shopping':
      return (
        <g>
          <path d="M46 31 C46 17 74 17 74 31" fill="none" stroke={INK} strokeWidth="3" strokeLinecap="round" />
          <path d="M32 30 H88 L93 75 C93 77 91 79 88 79 H32 C29 79 27 77 27 75 Z" fill={main} stroke={INK} strokeWidth="2.8" strokeLinejoin="round" />
          <KawaiiFace cx={60} cy={56} scale={0.88} />
        </g>
      );

    case 'jewelry':
      return (
        <g>
          <polygon points="40,24 80,24 94,42 60,78 26,42" fill="#7DD3FC" stroke={INK} strokeWidth="2.8" strokeLinejoin="round" />
          <polyline points="26,42 94,42" fill="none" stroke={INK} strokeWidth="2.2" />
          <polyline points="40,24 48,42 60,78 72,42 80,24" fill="none" stroke="#FFFDF9" strokeWidth="2.2" opacity="0.85" />
          <KawaiiFace cx={60} cy={53} scale={0.7} />
        </g>
      );

    case 'wedding':
      return (
        <g>
          <circle cx="60" cy="54" r="21" fill="none" stroke="#FACC15" strokeWidth="6.5" />
          <circle cx="60" cy="54" r="24" fill="none" stroke={INK} strokeWidth="2.4" />
          <circle cx="60" cy="54" r="18" fill="none" stroke={INK} strokeWidth="2.2" />
          <polygon points="49,23 71,23 76,31 60,40 44,31" fill="#BAE6FD" stroke={INK} strokeWidth="2.4" strokeLinejoin="round" />
          <KawaiiFace cx={60} cy={56} scale={0.68} />
        </g>
      );

    case 'clothes':
      return (
        <g>
          <path d="M55 21 C55 16 64 16 64 21 L76 28 H44 Z" fill="none" stroke={INK} strokeWidth="2.6" strokeLinejoin="round" />
          <path d="M36 28 L49 26 Q60 35 71 26 L84 28 L93 46 L81 52 L77 43 V76 H43 V43 L39 52 L27 46 Z" fill={main} stroke={INK} strokeWidth="2.8" strokeLinejoin="round" />
          <KawaiiFace cx={60} cy={55} scale={0.78} />
        </g>
      );

    case 'colors':
      return (
        <g>
          <path
            d="M60 22 C37 22 26 37 26 52 C26 68 41 78 58 78 C66 78 71 73 70 67 C69 62 74 59 79 60 C87 61 94 55 94 46 C94 31 78 22 60 22 Z"
            fill="#FDE6C4"
            stroke={INK}
            strokeWidth="2.8"
          />
          <circle cx="44" cy="36" r="4.5" fill="#EF4444" stroke={INK} strokeWidth="1.6" />
          <circle cx="60" cy="31" r="4.5" fill="#FACC15" stroke={INK} strokeWidth="1.6" />
          <circle cx="76" cy="37" r="4.5" fill="#3B82F6" stroke={INK} strokeWidth="1.6" />
          <circle cx="80" cy="50" r="4.5" fill="#22C55E" stroke={INK} strokeWidth="1.6" />
          <KawaiiFace cx={52} cy={58} scale={0.74} />
        </g>
      );

    case 'kitchen':
      return (
        <g>
          <ellipse cx="60" cy="34" rx="25" ry="6" fill="#CBD5E1" stroke={INK} strokeWidth="2.4" />
          <circle cx="60" cy="24" r="4.5" fill={main} stroke={INK} strokeWidth="2.2" />
          <rect x="27" y="42" width="7" height="10" rx="3" fill={INK} />
          <rect x="86" y="42" width="7" height="10" rx="3" fill={INK} />
          <path d="M34 38 H86 V64 C86 73 76 78 60 78 C44 78 34 73 34 64 Z" fill={main} stroke={INK} strokeWidth="2.8" strokeLinejoin="round" />
          <KawaiiFace cx={60} cy={58} scale={0.82} />
        </g>
      );

    case 'restaurant':
      return (
        <g>
          <circle cx="60" cy="26" r="5" fill="#FACC15" stroke={INK} strokeWidth="2.4" />
          <path d="M29 66 C29 41 42 30 60 30 C78 30 91 41 91 66 Z" fill="#E2E8F0" stroke={INK} strokeWidth="2.8" strokeLinejoin="round" />
          <rect x="23" y="66" width="74" height="8" rx="4" fill={main} stroke={INK} strokeWidth="2.6" />
          <KawaiiFace cx={60} cy={51} scale={0.8} />
        </g>
      );

    case 'livingroom':
      return (
        <g>
          <rect x="31" y="25" width="58" height="34" rx="12" fill={main} stroke={INK} strokeWidth="2.8" />
          <rect x="24" y="44" width="13" height="27" rx="6" fill={sub} stroke={INK} strokeWidth="2.5" />
          <rect x="83" y="44" width="13" height="27" rx="6" fill={sub} stroke={INK} strokeWidth="2.5" />
          <rect x="33" y="55" width="54" height="17" rx="6" fill={sub} stroke={INK} strokeWidth="2.6" />
          <KawaiiFace cx={60} cy={42} scale={0.78} />
        </g>
      );

    case 'bedroom':
      return (
        <g>
          <rect x="26" y="34" width="68" height="38" rx="8" fill={main} stroke={INK} strokeWidth="2.8" />
          <rect x="33" y="38" width="24" height="13" rx="6" fill="#FFFDF9" stroke={INK} strokeWidth="2.2" />
          <rect x="63" y="38" width="24" height="13" rx="6" fill="#FFFDF9" stroke={INK} strokeWidth="2.2" />
          <rect x="26" y="49" width="68" height="26" rx="8" fill={sub} stroke={INK} strokeWidth="2.6" />
          <KawaiiFace cx={60} cy={62} scale={0.8} />
        </g>
      );

    case 'hotelroom':
      return (
        <g>
          <rect x="36" y="26" width="48" height="52" rx="10" fill={main} stroke={INK} strokeWidth="2.8" />
          <circle cx="60" cy="36" r="4" fill="#FAF5EB" stroke={INK} strokeWidth="2.2" />
          <rect x="44" y="46" width="32" height="23" rx="6" fill="#FFFDF9" stroke={INK} strokeWidth="2.2" />
          <KawaiiFace cx={60} cy={58} scale={0.68} />
        </g>
      );

    case 'chores':
      return (
        <g>
          <ellipse cx="60" cy="34" rx="23" ry="6" fill="#BAE6FD" stroke={INK} strokeWidth="2.4" />
          <path d="M37 34 H83 L76 76 H44 Z" fill={main} stroke={INK} strokeWidth="2.8" strokeLinejoin="round" />
          <circle cx="48" cy="24" r="5" fill="#E0F2FE" stroke={INK} strokeWidth="2" />
          <circle cx="65" cy="21" r="6" fill="#E0F2FE" stroke={INK} strokeWidth="2" />
          <KawaiiFace cx={60} cy={56} scale={0.8} />
        </g>
      );

    case 'midautumn':
      return (
        <g>
          <line x1="60" y1="12" x2="60" y2="23" stroke={INK} strokeWidth="2.5" />
          <circle cx="60" cy="50" r="24" fill="#FBBF24" stroke={INK} strokeWidth="2.8" />
          <path d="M40 34 C50 28 70 28 80 34" fill="none" stroke="#EA580C" strokeWidth="2.4" />
          <path d="M40 66 C50 72 70 72 80 66" fill="none" stroke="#EA580C" strokeWidth="2.4" />
          <line x1="60" y1="74" x2="60" y2="84" stroke="#EF4444" strokeWidth="3.5" strokeLinecap="round" />
          <KawaiiFace cx={60} cy={50} scale={0.82} />
        </g>
      );

    case 'christmas':
      return (
        <g>
          <rect x="54" y="68" width="12" height="11" rx="2" fill="#9A3412" stroke={INK} strokeWidth="2.4" />
          <polygon points="60,22 86,69 34,69" fill="#22C55E" stroke={INK} strokeWidth="2.8" strokeLinejoin="round" />
          <path d="M60 12 L63 18 L70 19 L65 24 L66 30 L60 27 L54 30 L55 24 L50 19 L57 18 Z" fill="#FACC15" stroke={INK} strokeWidth="1.8" strokeLinejoin="round" />
          <circle cx="50" cy="60" r="3" fill="#EF4444" />
          <circle cx="71" cy="58" r="3" fill="#FACC15" />
          <KawaiiFace cx={60} cy={50} scale={0.68} />
        </g>
      );

    case 'time':
      return (
        <g>
          <circle cx="38" cy="27" r="9" fill={sub} stroke={INK} strokeWidth="2.6" />
          <circle cx="82" cy="27" r="9" fill={sub} stroke={INK} strokeWidth="2.6" />
          <line x1="42" y1="72" x2="36" y2="79" stroke={INK} strokeWidth="3.2" strokeLinecap="round" />
          <line x1="78" y1="72" x2="84" y2="79" stroke={INK} strokeWidth="3.2" strokeLinecap="round" />
          <circle cx="60" cy="51" r="25" fill={main} stroke={INK} strokeWidth="2.8" />
          <circle cx="60" cy="51" r="19" fill="#FFFDF9" stroke={INK} strokeWidth="2.2" />
          <line x1="60" y1="39" x2="60" y2="45" stroke={INK} strokeWidth="2.4" strokeLinecap="round" />
          <line x1="60" y1="45" x2="68" y2="45" stroke={accent} strokeWidth="2.4" strokeLinecap="round" />
          <KawaiiFace cx={60} cy={56} scale={0.74} />
        </g>
      );

    case 'numbers':
      return (
        <g>
          <rect x="27" y="42" width="28" height="28" rx="6" fill={main} stroke={INK} strokeWidth="2.5" />
          <text x="41" y="61" textAnchor="middle" fontSize="15" fontWeight="900" fill={INK}>1</text>
          <rect x="65" y="42" width="28" height="28" rx="6" fill={sub} stroke={INK} strokeWidth="2.5" />
          <text x="79" y="61" textAnchor="middle" fontSize="15" fontWeight="900" fill={INK}>3</text>
          <rect x="46" y="20" width="28" height="28" rx="6" fill="#FFFDF9" stroke={INK} strokeWidth="2.6" />
          <KawaiiFace cx={60} cy={35} scale={0.62} />
        </g>
      );

    case 'action':
      return (
        <g>
          <line x1="20" y1="46" x2="34" y2="46" stroke={accent} strokeWidth="3" strokeLinecap="round" />
          <line x1="24" y1="56" x2="34" y2="56" stroke={accent} strokeWidth="3" strokeLinecap="round" />
          <path d="M36 42 L48 27 L64 41 L82 46 C89 48 92 54 91 61 H36 Z" fill={main} stroke={INK} strokeWidth="2.8" strokeLinejoin="round" />
          <rect x="34" y="61" width="58" height="10" rx="5" fill="#FFFDF9" stroke={INK} strokeWidth="2.6" />
          <KawaiiFace cx={58} cy={52} scale={0.65} />
        </g>
      );

    case 'routine':
      return (
        <g>
          <rect x="31" y="24" width="58" height="52" rx="10" fill="#FFFDF9" stroke={INK} strokeWidth="2.8" />
          <rect x="31" y="24" width="58" height="15" rx="6" fill={main} stroke={INK} strokeWidth="2.6" />
          <line x1="45" y1="18" x2="45" y2="29" stroke={INK} strokeWidth="3" strokeLinecap="round" />
          <line x1="75" y1="18" x2="75" y2="29" stroke={INK} strokeWidth="3" strokeLinecap="round" />
          <KawaiiFace cx={60} cy={57} scale={0.82} />
        </g>
      );

    case 'friendship':
      return (
        <g>
          <path d="M44 29 L49 41 L61 42 L52 50 L54 63 L44 57 L34 63 L36 50 L27 42 L39 41 Z" fill={main} stroke={INK} strokeWidth="2.4" strokeLinejoin="round" />
          <path d="M76 31 L81 43 L93 44 L84 52 L86 65 L76 59 L66 65 L68 52 L59 44 L71 43 Z" fill={sub} stroke={INK} strokeWidth="2.4" strokeLinejoin="round" />
          <KawaiiFace cx={44} cy={49} scale={0.44} />
          <KawaiiFace cx={76} cy={51} scale={0.44} />
        </g>
      );

    case 'love':
      return (
        <g>
          <path
            d="M60 75 C60 75 29 56 29 37 C29 25 39 18 49 21 C54 22 58 26 60 30 C62 26 66 22 71 21 C81 18 91 25 91 37 C91 56 60 75 60 75 Z"
            fill="#FB7185"
            stroke={INK}
            strokeWidth="2.8"
            strokeLinejoin="round"
          />
          <KawaiiFace cx={60} cy={45} scale={0.82} />
        </g>
      );

    case 'emotion':
      return (
        <g>
          <circle cx="60" cy="49" r="25" fill="#FDE047" stroke={INK} strokeWidth="2.8" />
          <KawaiiFace cx={60} cy={50} scale={0.95} />
        </g>
      );

    case 'personality':
      return (
        <g>
          <polygon points="49,25 53,15 60,21 67,15 71,25" fill="#FACC48" stroke={INK} strokeWidth="2.2" strokeLinejoin="round" />
          <path
            d="M60 24 L68 40 L86 42.5 L73 55 L76 73 L60 64.5 L44 73 L47 55 L34 42.5 L52 40 Z"
            fill={main}
            stroke={INK}
            strokeWidth="2.8"
            strokeLinejoin="round"
          />
          <KawaiiFace cx={60} cy={51} scale={0.76} />
        </g>
      );

    case 'planet':
      return (
        <g>
          <ellipse cx="60" cy="50" rx="40" ry="11" transform="rotate(-14 60 50)" fill="none" stroke={sub} strokeWidth="6" />
          <ellipse cx="60" cy="50" rx="40" ry="11" transform="rotate(-14 60 50)" fill="none" stroke={INK} strokeWidth="2.4" />
          <circle cx="60" cy="49" r="24" fill={main} stroke={INK} strokeWidth="2.8" />
          <path d="M22 57 C36 66 84 55 98 41" fill="none" stroke={sub} strokeWidth="5.5" strokeLinecap="round" />
          <path d="M22 57 C36 66 84 55 98 41" fill="none" stroke={INK} strokeWidth="2.4" strokeLinecap="round" />
          <KawaiiFace cx={60} cy={47} scale={0.82} />
        </g>
      );

    case 'clock':
      return renderMascotBody('time', palette);

    case 'bulb':
    default:
      return (
        <g>
          <line x1="60" y1="10" x2="60" y2="16" stroke="#F59E0B" strokeWidth="2.8" strokeLinecap="round" />
          <line x1="34" y1="20" x2="39" y2="24" stroke="#F59E0B" strokeWidth="2.8" strokeLinecap="round" />
          <line x1="86" y1="20" x2="81" y2="24" stroke="#F59E0B" strokeWidth="2.8" strokeLinecap="round" />
          <path d="M60 20 C44 20 35 31 35 44 C35 53 41 59 45 64 H75 C79 59 85 53 85 44 C85 31 76 20 60 20 Z" fill="#FEF08A" stroke={INK} strokeWidth="2.8" strokeLinejoin="round" />
          <rect x="47" y="64" width="26" height="8" rx="3" fill="#D6D3D1" stroke={INK} strokeWidth="2.4" />
          <rect x="51" y="72" width="18" height="7" rx="3.5" fill="#A8A29E" stroke={INK} strokeWidth="2.4" />
          <KawaiiFace cx={60} cy={46} scale={0.92} />
        </g>
      );
  }
}

export function CuteTopicMascot({ variant = 'study', palette }) {
  return (
    <svg
      viewBox="0 0 120 92"
      aria-hidden="true"
      className="w-28 h-[88px] sm:w-32 sm:h-[100px] drop-shadow-[0_4px_0_rgba(61,53,46,0.14)] transition-transform duration-300 group-hover:scale-108 group-hover:-translate-y-1"
    >
      {/* Floating micro-sparkles */}
      <g className="topic-star-twinkle">
        <path d="M18 22 L19.6 26 L23.5 27.5 L19.6 29 L18 33 L16.4 29 L12.5 27.5 L16.4 26 Z" fill={palette.accent} opacity="0.7" />
      </g>
      <circle cx="101" cy="24" r="3" fill={palette.propSub} stroke={INK} strokeWidth="1.5" />
      <circle cx="22" cy="70" r="2.2" fill={palette.propMain} opacity="0.65" />
      <path d="M98 66 C98 63.8 101 63.8 101 66 C101 63.8 104 63.8 104 66 C104 68.4 101 70.6 101 70.6 C101 70.6 98 68.4 98 66 Z" fill="#F472B6" opacity="0.8" />

      {/* Ground oval shadow */}
      <ellipse cx="60" cy="83" rx="30" ry="5" fill={INK} opacity="0.1" />

      {renderMascotBody(variant, palette)}
    </svg>
  );
}
