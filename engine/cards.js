// Unbiased random integer in [0, max) using Web Crypto (browser and Node 19+).
export function randomInt(max) {
  const limit = Math.floor(0x100000000 / max) * max;
  const buf = new Uint32Array(1);
  do { globalThis.crypto.getRandomValues(buf); } while (buf[0] >= limit);
  return buf[0] % max;
}

export const SUITS = ['S', 'H', 'C', 'D'];
export const SUIT_NAMES = {
  S: 'Spades',
  H: 'Hearts',
  C: 'Clubs',
  D: 'Diamonds',
};
export const SUIT_SYMBOLS = {
  S: '♠',
  H: '♥',
  C: '♣',
  D: '♦',
};

export const RANKS_52 = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
export const RANKS_29 = ['7', '8', 'Q', 'K', '10', 'A', '9', 'J']; // ascending strength

export const POINTS_29 = {
  J: 3,
  '9': 2,
  A: 1,
  '10': 1,
  K: 0,
  Q: 0,
  '8': 0,
  '7': 0,
};

export function makeCard(rank, suit) {
  return { id: `${rank}${suit}`, rank, suit };
}

export function createDeck52() {
  const deck = [];
  for (const suit of SUITS) {
    for (const rank of RANKS_52) {
      deck.push(makeCard(rank, suit));
    }
  }
  return deck;
}

export function createDeck29() {
  const deck = [];
  for (const suit of SUITS) {
    for (const rank of RANKS_29) {
      deck.push(makeCard(rank, suit));
    }
  }
  return deck;
}

export function shuffle(cards) {
  const arr = [...cards];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

export function strength29(rank) {
  return RANKS_29.indexOf(rank);
}

export function strengthSpectrum(rank) {
  return RANKS_52.indexOf(rank);
}

export function points29(rank) {
  return POINTS_29[rank] ?? 0;
}

export function suitOrder(suit) {
  return SUITS.indexOf(suit);
}

export function sortHand(cards, mode) {
  const rankFn = mode === '29' ? strength29 : strengthSpectrum;
  return [...cards].sort((a, b) => {
    const sd = suitOrder(a.suit) - suitOrder(b.suit);
    if (sd !== 0) return sd;
    return rankFn(b.rank) - rankFn(a.rank);
  });
}

export function formatCard(card) {
  if (!card) return '';
  return `${card.rank}${SUIT_SYMBOLS[card.suit] || card.suit}`;
}

export function isSameCard(a, b) {
  return Boolean(a && b && a.rank === b.rank && a.suit === b.suit);
}

export function cardById(cards, cardId) {
  return cards.find((c) => c.id === cardId) || null;
}

export function removeCard(cards, cardId) {
  const idx = cards.findIndex((c) => c.id === cardId);
  if (idx === -1) return null;
  const [removed] = cards.splice(idx, 1);
  return removed;
}
