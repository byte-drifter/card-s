// Original high-craft SVG playing card generator (Bicycle/Collector aesthetic, zero external images)

const SUIT_COLOR = {
  S: '#141923',
  C: '#141923',
  H: '#BE123C',
  D: '#C21833',
};

const SUIT_SYMBOL = {
  S: '♠',
  H: '♥',
  C: '♣',
  D: '♦',
};

const POINTS_29 = { J: 3, '9': 2, A: 1, '10': 1 };

const ROYAL_PALETTE = {
  S: { primary: '#1E293B', secondary: '#B91C1C', accent: '#D4A017', trim: '#3B82F6', hair: '#3B2F2F' },
  H: { primary: '#9F1239', secondary: '#1D4ED8', accent: '#EAB308', trim: '#FDE68A', hair: '#451A03' },
  C: { primary: '#065F46', secondary: '#991B1B', accent: '#D97706', trim: '#A7F3D0', hair: '#27272A' },
  D: { primary: '#B45309', secondary: '#1E3A8A', accent: '#F59E0B', trim: '#FECDD3', hair: '#78350F' },
};

// Classic sculpted suit paths centered at (0, 0) in roughly [-10..10] box
function suitPath(suit) {
  switch (suit) {
    case 'S':
      return `<path d="M0 -10.5 C1.5 -7 8.5 -2.5 8.5 2.4 C8.5 5.8 5.9 7.6 3.2 7.6 C1.7 7.6 0.8 6.8 0.5 6.0 L1.8 10.2 L-1.8 10.2 L-0.5 6.0 C-0.8 6.8 -1.7 7.6 -3.2 7.6 C-5.9 7.6 -8.5 5.8 -8.5 2.4 C-8.5 -2.5 -1.5 -7 0 -10.5 Z"/>`;
    case 'H':
      return `<path d="M0 9.6 C-1.6 7.8 -9.2 2.4 -9.2 -2.9 C-9.2 -6.5 -6.5 -9.0 -3.6 -9.0 C-1.7 -9.0 -0.4 -7.7 0 -6.4 C0.4 -7.7 1.7 -9.0 3.6 -9.0 C6.5 -9.0 9.2 -6.5 9.2 -2.9 C9.2 2.4 1.6 7.8 0 9.6 Z"/>`;
    case 'D':
      return `<path d="M0 -10.4 Q2.6 -3.8 8.4 0 Q2.6 3.8 0 10.4 Q-2.6 3.8 -8.4 0 Q-2.6 -3.8 0 -10.4 Z"/>`;
    case 'C':
      return `<path d="M0 -9.8 A4.2 4.2 0 1 1 -0.01 -9.8 M-4.6 -1.4 A4.2 4.2 0 1 1 -4.61 -1.4 M4.6 -1.4 A4.2 4.2 0 1 1 4.61 -1.4"/>
              <circle cx="0" cy="-5.4" r="4.15"/>
              <circle cx="-4.65" cy="1.2" r="4.15"/>
              <circle cx="4.65" cy="1.2" r="4.15"/>
              <path d="M-1.2 1.8 L1.2 1.8 L2.2 10.0 L-2.2 10.0 Z"/>`;
    default:
      return '';
  }
}

function pip(suit, x, y, scale = 1, flip = false) {
  const rot = flip ? ` rotate(180)` : '';
  return `<g transform="translate(${x} ${y})${rot} scale(${scale})">${suitPath(suit)}</g>`;
}

// Standard bicycle pip coordinates inside 140×196 card
const PIP_LAYOUTS = {
  '2': [[70, 44, false], [70, 152, true]],
  '3': [[70, 42, false], [70, 98, false], [70, 154, true]],
  '4': [[47, 44, false], [93, 44, false], [47, 152, true], [93, 152, true]],
  '5': [[47, 44, false], [93, 44, false], [70, 98, false], [47, 152, true], [93, 152, true]],
  '6': [[47, 44, false], [93, 44, false], [47, 98, false], [93, 98, false], [47, 152, true], [93, 152, true]],
  '7': [[47, 44, false], [93, 44, false], [70, 71, false], [47, 98, false], [93, 98, false], [47, 152, true], [93, 152, true]],
  '8': [[47, 42, false], [93, 42, false], [70, 70, false], [47, 98, false], [93, 98, false], [70, 126, true], [47, 154, true], [93, 154, true]],
  '9': [
    [47, 40, false], [93, 40, false],
    [47, 78, false], [93, 78, false],
    [70, 98, false],
    [47, 118, true], [93, 118, true],
    [47, 156, true], [93, 156, true],
  ],
  '10': [
    [47, 40, false], [93, 40, false],
    [70, 59, false],
    [47, 78, false], [93, 78, false],
    [47, 118, true], [93, 118, true],
    [70, 137, true],
    [47, 156, true], [93, 156, true],
  ],
};

function renderAceCenter(suit, color) {
  if (suit === 'S') {
    // Collector's ornate Ace of Spades
    return `
      <g transform="translate(70 98)">
        <circle cx="0" cy="-2" r="39" fill="none" stroke="#D4A017" stroke-width="1.2" stroke-dasharray="2.5 2"/>
        <circle cx="0" cy="-2" r="35" fill="none" stroke="${color}" stroke-width="0.9" opacity="0.55"/>
        <circle cx="0" cy="-2" r="31" fill="rgba(212,160,23,0.06)"/>
        <path d="M-28 -2 C-28 -20 -14 -33 0 -33 C14 -33 28 -20 28 -2" fill="none" stroke="#D4A017" stroke-width="1.1"/>
        <path d="M-28 -2 C-28 16 -14 29 0 29 C14 29 28 16 28 -2" fill="none" stroke="#D4A017" stroke-width="1.1"/>
        <g transform="translate(0 -4) scale(2.65)" fill="${color}">${suitPath('S')}</g>
        <g transform="translate(0 -5) scale(0.95)" fill="#D4A017" opacity="0.9">
          <path d="M0 -6 L2.2 -1.2 L6.8 -0.6 L3.2 2.4 L4.2 7 L0 4.5 L-4.2 7 L-3.2 2.4 L-6.8 -0.6 L-2.2 -1.2 Z"/>
        </g>
        <rect x="-32" y="34" width="64" height="14" rx="7" fill="${color}" stroke="#D4A017" stroke-width="1"/>
        <text x="0" y="43.8" text-anchor="middle" font-size="6.8" font-weight="700" letter-spacing="1.2" fill="#FDE68A" font-family="Georgia, serif">FFT DECK</text>
      </g>`;
  }

  return `
    <g transform="translate(70 98)">
      <circle cx="0" cy="0" r="30" fill="none" stroke="#D4A017" stroke-width="0.9" opacity="0.6" stroke-dasharray="3 2.5"/>
      <g transform="scale(2.85)" fill="${color}">${suitPath(suit)}</g>
      <g transform="scale(0.65)" fill="#FFFDF6" opacity="0.35">${suitPath(suit)}</g>
    </g>`;
}

function renderRoyalHalf(rank, suit, color) {
  const p = ROYAL_PALETTE[suit];
  const weapon = rank === 'K'
    ? `
      <!-- Royal Sword -->
      <line x1="88" y1="96" x2="96" y2="34" stroke="#94A3B8" stroke-width="3.6" stroke-linecap="round"/>
      <line x1="88" y1="96" x2="96" y2="34" stroke="#F8FAFC" stroke-width="1.2" stroke-linecap="round"/>
      <line x1="84" y1="81" x2="99" y2="83" stroke="${p.accent}" stroke-width="3.5" stroke-linecap="round"/>
      <circle cx="88" cy="96" r="3" fill="${p.accent}"/>`
    : rank === 'Q'
      ? `
      <!-- Royal Flower / Rose Scepter -->
      <line x1="92" y1="96" x2="94" y2="54" stroke="${p.accent}" stroke-width="2.4" stroke-linecap="round"/>
      <circle cx="94" cy="49" r="7.5" fill="#BE123C"/>
      <circle cx="94" cy="49" r="4.8" fill="#FB7185"/>
      <circle cx="94" cy="49" r="2.2" fill="#FDE68A"/>
      <path d="M93 64 Q85 59 88 53" fill="none" stroke="#15803D" stroke-width="2.2" stroke-linecap="round"/>`
      : `
      <!-- Royal Halberd / Feather -->
      <line x1="93" y1="97" x2="92" y2="35" stroke="#78350F" stroke-width="2.8" stroke-linecap="round"/>
      <path d="M92 33 L103 44 Q98 56 91 58 Z" fill="#CBD5E1" stroke="#475569" stroke-width="0.9"/>
      <circle cx="92" cy="34" r="2.6" fill="${p.accent}"/>`;

  const headwear = rank === 'K'
    ? `
      <!-- King's Golden Crown -->
      <path d="M51 47 L49 34 L59 41 L70 30 L81 41 L91 34 L89 47 Z" fill="${p.accent}" stroke="#78350F" stroke-width="1"/>
      <rect x="50" y="45" width="40" height="6" rx="1.5" fill="#FDE68A" stroke="#78350F" stroke-width="0.9"/>
      <circle cx="70" cy="48" r="2.2" fill="${p.secondary}"/>
      <circle cx="58" cy="48" r="1.5" fill="${p.trim}"/>
      <circle cx="82" cy="48" r="1.5" fill="${p.trim}"/>`
    : rank === 'Q'
      ? `
      <!-- Queen's Jeweled Tiara -->
      <path d="M53 47 Q70 30 87 47 Z" fill="${p.accent}" stroke="#78350F" stroke-width="1"/>
      <path d="M55 45 L62 36 L70 43 L78 36 L85 45 Z" fill="#FDE68A" stroke="#92400E" stroke-width="0.8"/>
      <circle cx="70" cy="38" r="2.3" fill="${color}"/>
      <circle cx="60" cy="42" r="1.5" fill="#FFF"/>
      <circle cx="80" cy="42" r="1.5" fill="#FFF"/>`
      : `
      <!-- Jack's Velvet Plume Cap -->
      <path d="M47 49 Q52 34 73 34 Q89 34 90 47 Z" fill="${p.primary}" stroke="#0F172A" stroke-width="0.9"/>
      <path d="M49 47 Q70 44 89 47" fill="none" stroke="${p.accent}" stroke-width="3.2"/>
      <path d="M47 46 Q38 35 46 28 Q54 34 51 44" fill="${p.secondary}" stroke="#7F1D1D" stroke-width="0.7"/>`;

  const beard = rank === 'K'
    ? `<path d="M58 63 Q61 76 70 76 Q79 76 82 63 Q76 70 70 69 Q64 70 58 63 Z" fill="${p.hair}"/>
       <path d="M63 66 Q67 62 70 65 Q73 62 77 66" fill="none" stroke="${p.hair}" stroke-width="2.1" stroke-linecap="round"/>`
    : rank === 'J'
      ? `<path d="M65 65 Q70 68 75 65" fill="none" stroke="#9A3412" stroke-width="1.4" stroke-linecap="round"/>`
      : `<path d="M66 64 Q70 67.5 74 64" fill="none" stroke="#BE123C" stroke-width="1.5" stroke-linecap="round"/>`;

  return `
    <!-- Ornate Background Medallion -->
    <rect x="29" y="25" width="82" height="73" fill="${rank === 'Q' ? '#FDF2F8' : '#F8FAFC'}" opacity="0.75"/>
    <path d="M29 25 L111 98 M111 25 L29 98" stroke="${p.accent}" stroke-width="0.6" opacity="0.22"/>
    <circle cx="70" cy="60" r="24" fill="none" stroke="${p.accent}" stroke-width="0.8" opacity="0.35" stroke-dasharray="2 2"/>

    <!-- Royal Cloak & Shoulders -->
    <path d="M29 98 C29 79 44 72 70 72 C96 72 111 79 111 98 Z" fill="${p.primary}" stroke="#1E293B" stroke-width="1.1"/>
    <!-- Inner Robe Tabard -->
    <path d="M52 73 L88 73 L93 98 L47 98 Z" fill="${p.secondary}"/>
    <!-- Diagonal Gold Sash -->
    <path d="M44 77 L93 98 L81 98 L36 81 Z" fill="${p.accent}" opacity="0.9"/>
    <!-- Heraldic Diamonds on Tabard -->
    <path d="M70 79 L75 86 L70 93 L65 86 Z" fill="${p.trim}" stroke="#78350F" stroke-width="0.8"/>
    <circle cx="70" cy="86" r="2.2" fill="${p.accent}"/>

    <!-- Neck & Lace Ruff Collar -->
    <path d="M54 71 Q70 78 86 71 L82 67 L58 67 Z" fill="#FFFDF7" stroke="#CBD5E1" stroke-width="0.8"/>
    <path d="M62 68 L78 68 L76 74 L64 74 Z" fill="#FDE6C4"/>

    <!-- Royal Portrait Face -->
    <path d="M56 51 C56 45 84 45 84 51 L83 62 C82 70 75 74 70 74 C65 74 58 70 57 62 Z" fill="#FBDCC4" stroke="#B45309" stroke-width="0.7"/>
    <!-- Hair curls -->
    <path d="M56 51 C52 54 51 66 57 70 L58 55 Z" fill="${p.hair}"/>
    <path d="M84 51 C88 54 89 66 83 70 L82 55 Z" fill="${p.hair}"/>
    <!-- Eyes & Brows -->
    <path d="M61 55 Q64 53 67 55" fill="none" stroke="${p.hair}" stroke-width="1.2" stroke-linecap="round"/>
    <path d="M73 55 Q76 53 79 55" fill="none" stroke="${p.hair}" stroke-width="1.2" stroke-linecap="round"/>
    <ellipse cx="64" cy="57.5" rx="2.1" ry="1.35" fill="#1E293B"/>
    <ellipse cx="76" cy="57.5" rx="2.1" ry="1.35" fill="#1E293B"/>
    <!-- Cheek tint -->
    <circle cx="61" cy="61.5" r="2.2" fill="#FDA4AF" opacity="0.45"/>
    <circle cx="79" cy="61.5" r="2.2" fill="#FDA4AF" opacity="0.45"/>
    <!-- Nose -->
    <path d="M70 57 L68.8 62.2 L71.2 62.2" fill="none" stroke="#C27848" stroke-width="0.9" stroke-linecap="round"/>
    ${beard}
    ${headwear}
    ${weapon}

    <!-- Corner Mini Suit Medallion -->
    <circle cx="39" cy="36" r="8" fill="#FFFDF7" stroke="${p.accent}" stroke-width="0.9"/>
    <g transform="translate(39 36) scale(0.55)" fill="${color}">${suitPath(suit)}</g>
  `;
}

function renderRoyalCenter(rank, suit, color, suffix) {
  const clipId = `rc-${rank}-${suit}-${suffix}`;
  return `
    <defs>
      <clipPath id="${clipId}-top"><rect x="29" y="25" width="82" height="73"/></clipPath>
      <clipPath id="${clipId}-bot"><rect x="29" y="98" width="82" height="73"/></clipPath>
    </defs>
    <rect x="28" y="24" width="84" height="148" rx="4" fill="#FFFDF8" stroke="#D4A017" stroke-width="1.5"/>
    <rect x="30.5" y="26.5" width="79" height="143" rx="2.5" fill="none" stroke="${ROYAL_PALETTE[suit].primary}" stroke-width="0.7" opacity="0.5"/>
    <g clip-path="url(#${clipId}-top)">${renderRoyalHalf(rank, suit, color)}</g>
    <g clip-path="url(#${clipId}-bot)" transform="rotate(180 70 98)">${renderRoyalHalf(rank, suit, color)}</g>
    <line x1="29" y1="98" x2="111" y2="98" stroke="#D4A017" stroke-width="1.15" opacity="0.85"/>
    <polygon points="70,94 74,98 70,102 66,98" fill="#D4A017"/>
  `;
}

export function renderCardFaceSVG(card, { showPoints29 = false, cardIdSuffix = '', large = false } = {}) {
  const { rank, suit } = card;
  const color = SUIT_COLOR[suit] || '#141923';
  const uid = `${rank}${suit}${cardIdSuffix}`;
  const isTen = rank === '10';
  const rankFont = isTen ? 20 : 22;
  const rankX = isTen ? 16.5 : 16;

  let centerHTML = '';
  if (rank === 'A') {
    centerHTML = renderAceCenter(suit, color);
  } else if (rank === 'K' || rank === 'Q' || rank === 'J') {
    centerHTML = renderRoyalCenter(rank, suit, color, cardIdSuffix);
  } else if (PIP_LAYOUTS[rank]) {
    const scale = Number(rank) >= 9 ? 0.92 : 1.02;
    centerHTML = `<g fill="${color}">${PIP_LAYOUTS[rank].map(([x, y, flip]) => pip(suit, x, y, scale, flip)).join('')}</g>`;
  }

  const pts = showPoints29 ? POINTS_29[rank] : 0;
  const pointBadge = pts
    ? `<g transform="translate(119 19)">
         <circle r="10.5" fill="${pts === 3 ? '#F59E0B' : pts === 2 ? '#2563EB' : '#10B981'}" stroke="#FFFDF8" stroke-width="1.6"/>
         <text y="3.8" text-anchor="middle" font-size="11" font-weight="800" fill="#FFFFFF" font-family="system-ui, sans-serif">${pts}</text>
       </g>`
    : '';

  // Large face: one big rank and suit that stay readable at thumb size.
  if (large) {
    return `
  <svg class="playing-card-svg" viewBox="0 0 140 196" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${rank} of ${suit}">
    <rect x="2" y="2" width="136" height="192" rx="13" fill="#FFFDF8" stroke="#B8AE9C" stroke-width="3"/>
    <text x="${isTen ? 42 : 36}" y="60" text-anchor="middle" fill="${color}" font-family="system-ui, -apple-system, Roboto, sans-serif" font-weight="800" font-size="62" letter-spacing="${isTen ? -5 : 0}">${rank}</text>
    <g transform="translate(36 92) scale(2.3)" fill="${color}">${suitPath(suit)}</g>
    <g transform="translate(82 144) scale(4.1)" fill="${color}">${suitPath(suit)}</g>
    ${pointBadge}
  </svg>`;
  }

  return `
  <svg class="playing-card-svg" viewBox="0 0 140 196" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${rank} of ${suit}">
    <defs>
      <linearGradient id="paper-${uid}" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#FFFFFF"/>
        <stop offset="55%" stop-color="#FCF9F2"/>
        <stop offset="100%" stop-color="#F2ECE0"/>
      </linearGradient>
    </defs>
    <!-- Card Stock -->
    <rect x="1.5" y="1.5" width="137" height="193" rx="11" fill="url(#paper-${uid})" stroke="#D6CEC0" stroke-width="1.5"/>
    <!-- Subtle inner hairline frame -->
    <rect x="6" y="6" width="128" height="184" rx="8" fill="none" stroke="rgba(180,160,120,0.22)" stroke-width="0.9"/>

    <!-- Top-Left Index -->
    <text x="${rankX}" y="27" text-anchor="middle" fill="${color}" font-family="Georgia, 'Times New Roman', serif" font-weight="700" font-size="${rankFont}" letter-spacing="${isTen ? '-1.5' : '0'}">${rank}</text>
    <g transform="translate(16 42) scale(0.68)" fill="${color}">${suitPath(suit)}</g>

    <!-- Bottom-Right Index (inverted) -->
    <g transform="rotate(180 70 98)">
      <text x="${rankX}" y="27" text-anchor="middle" fill="${color}" font-family="Georgia, 'Times New Roman', serif" font-weight="700" font-size="${rankFont}" letter-spacing="${isTen ? '-1.5' : '0'}">${rank}</text>
      <g transform="translate(16 42) scale(0.68)" fill="${color}">${suitPath(suit)}</g>
    </g>

    <!-- Center Artwork / Pips -->
    ${centerHTML}

    <!-- Optional Learner Point Badge (29 Mode) -->
    ${pointBadge}
  </svg>`;
}

export function renderCardBackSVG(theme = 'fft-blue', uidSuffix = '') {
  const palettes = {
    'fft-blue': { bg1: '#1E3A8A', bg2: '#1D4ED8', line: '#93C5FD', accent: '#FBBF24', badge: '#0F172A' },
    'fft-crimson': { bg1: '#7F1D1D', bg2: '#BE123C', line: '#FECDD3', accent: '#FCD34D', badge: '#450A0A' },
    'spectrum': { bg1: '#4F46E5', bg2: '#EC4899', line: '#FFFFFF', accent: '#FDE047', badge: '#1E1B4B' },
    'emerald': { bg1: '#064E3B', bg2: '#047857', line: '#6EE7B7', accent: '#FBBF24', badge: '#022C22' },
  };
  const pal = palettes[theme] || palettes['fft-blue'];
  const pid = `cb-${theme}-${uidSuffix}`;
  const isSpectrum = theme === 'spectrum';

  const bgGrad = isSpectrum
    ? `<linearGradient id="bg-${pid}" x1="0" y1="0" x2="1" y2="1">
         <stop offset="0%" stop-color="#2563EB"/>
         <stop offset="30%" stop-color="#7C3AED"/>
         <stop offset="60%" stop-color="#EC4899"/>
         <stop offset="85%" stop-color="#F59E0B"/>
         <stop offset="100%" stop-color="#10B981"/>
       </linearGradient>`
    : `<linearGradient id="bg-${pid}" x1="0" y1="0" x2="1" y2="1">
         <stop offset="0%" stop-color="${pal.bg1}"/>
         <stop offset="100%" stop-color="${pal.bg2}"/>
       </linearGradient>`;

  return `
  <svg class="playing-card-svg card-back-svg" viewBox="0 0 140 196" xmlns="http://www.w3.org/2000/svg" aria-label="Card back">
    <defs>
      ${bgGrad}
      <pattern id="pat-${pid}" width="14" height="14" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <rect width="14" height="14" fill="none"/>
        <path d="M7 0 L14 7 L7 14 L0 7 Z" fill="none" stroke="${pal.line}" stroke-width="0.7" opacity="0.28"/>
        <circle cx="7" cy="7" r="1.2" fill="${pal.accent}" opacity="0.32"/>
      </pattern>
    </defs>
    <!-- White Bicycle Margin -->
    <rect x="1.5" y="1.5" width="137" height="193" rx="11" fill="#FFFDF8" stroke="#D1C7B8" stroke-width="1.5"/>
    <!-- Colored Inner Back -->
    <rect x="9" y="9" width="122" height="178" rx="6" fill="url(#bg-${pid})"/>
    <!-- Filigree Pattern -->
    <rect x="12" y="12" width="116" height="172" rx="4.5" fill="url(#pat-${pid})" stroke="${pal.accent}" stroke-width="1.15" opacity="0.95"/>
    <!-- Inner Geometric Frame -->
    <rect x="17" y="17" width="106" height="162" rx="3" fill="none" stroke="#FFFFFF" stroke-width="0.8" opacity="0.55"/>
    <!-- Ornate Corner Rosettes -->
    <circle cx="24" cy="24" r="4" fill="${pal.accent}" opacity="0.7"/>
    <circle cx="116" cy="24" r="4" fill="${pal.accent}" opacity="0.7"/>
    <circle cx="24" cy="172" r="4" fill="${pal.accent}" opacity="0.7"/>
    <circle cx="116" cy="172" r="4" fill="${pal.accent}" opacity="0.7"/>
    <!-- Central FFT Collector Crest -->
    <g transform="translate(70 98)">
      <ellipse rx="30" ry="42" fill="${pal.badge}" fill-opacity="0.72" stroke="${pal.accent}" stroke-width="1.8"/>
      <ellipse rx="25" ry="37" fill="none" stroke="#FFFFFF" stroke-width="0.7" opacity="0.55" stroke-dasharray="2.5 2"/>
      <text y="-2" text-anchor="middle" font-family="Georgia, serif" font-weight="800" font-size="19" fill="${pal.accent}" letter-spacing="1.5">FFT</text>
      <text y="13" text-anchor="middle" font-family="system-ui, sans-serif" font-weight="700" font-size="7" fill="#FFFFFF" letter-spacing="2">CLUB</text>
      <g transform="translate(0 -22) scale(0.45)" fill="#FFFFFF" opacity="0.9">${suitPath('S')}</g>
      <g transform="translate(0 24) rotate(180) scale(0.45)" fill="${pal.accent}" opacity="0.9">${suitPath('D')}</g>
    </g>
  </svg>`;
}

export const CARD_BACK_OPTIONS = [
  { id: 'fft-blue', label: 'FFT Blue' },
  { id: 'fft-crimson', label: 'FFT Crimson' },
  { id: 'spectrum', label: 'Spectrum Foil' },
  { id: 'emerald', label: 'Emerald Club' },
];

export { SUIT_COLOR, SUIT_SYMBOL, POINTS_29 };
