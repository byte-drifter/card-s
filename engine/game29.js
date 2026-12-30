import {
  SUITS,
  SUIT_NAMES,
  SUIT_SYMBOLS,
  createDeck29,
  shuffle,
  strength29,
  points29,
  sortHand,
  formatCard,
  removeCard,
} from './cards.js';

export function teamOf(seat) {
  return seat % 2; // Team 0: seats 0 & 2, Team 1: seats 1 & 3
}

function nextSeat(seat) {
  return (seat + 1) % 4; // Counter-clockwise: S(0) -> E(1) -> N(2) -> W(3)
}

function handPoints(cards) {
  return cards.reduce((sum, c) => sum + points29(c.rank), 0);
}

export class Game29 {
  constructor(options = {}) {
    this.mode = '29';
    this.options = {
      targetScore: options.targetScore ?? 6,
      lastTrickBonus: options.lastTrickBonus ?? true,
      allowDouble: options.allowDouble ?? true,
    };

    this.teamScores = [0, 0]; // Game points (red/black pips toward +6 / -6)
    this.dealer = 0;
    this.handNumber = 0;
    this.history = [];
    this.matchWinner = null; // 0 | 1 | null
    this.events = [];

    this._initHand();
  }

  _maxPoints() {
    return this.options.lastTrickBonus ? 29 : 28;
  }

  _initHand() {
    this.handNumber += 1;
    this.deck = shuffle(createDeck29());
    this.hands = [[], [], [], []];
    for (let i = 0; i < 4; i++) {
      this.hands[i] = sortHand(this.deck.splice(0, 4), '29');
    }

    this.phase = 'bidding'; // bidding | trump_select | stakes | playing | trick_pause | round_end | match_end
    this.turn = nextSeat(this.dealer);

    // Bidding state
    this.currentBid = 0;
    this.bidWinner = null;
    this.passed = [false, false, false, false];
    this.bidHistory = [];

    // Trump state
    this.trumpSuit = null;
    this.trumpRevealed = false;
    this.trumpRevealedBy = null;
    this.mustPlayTrumpSeat = null;

    // Stakes state
    this.stakes = 1; // 1 = normal, 2 = doubled, 4 = redoubled
    this.doubledBy = null;
    this.redoubledBy = null;
    this.stakesStage = null; // 'double' | 'redouble'
    this.stakesPassed = [false, false, false, false];

    // Pair (marriage) state
    this.pairDeclared = false;
    this.pairTeam = null;
    this.pairSeat = null;
    this.effectiveBid = null;

    // Trick play state
    this.tricksPlayed = 0;
    this.currentTrick = []; // [{ seat, card }]
    this.leadSuit = null;
    this.lastTrick = null; // { cards: [{seat, card}], winner, points, leadSuit }
    this.teamPoints = [0, 0];
    this.teamTricks = [0, 0];
    this.lastTrickBonusTeam = null;
    this.lastHandSummary = null;
    this.roundResult = null;
    this.trickWinnerSeat = null;
    this.redealNote = null;

    this._pushEvent(`Hand #${this.handNumber} dealt (4 cards each). Waiting for bids.`);
  }

  _pushEvent(text, type = 'info') {
    this.events.push({ ts: Date.now(), text, type });
    if (this.events.length > 40) this.events.shift();
  }

  getLeadCardWinning(trick) {
    if (!trick.length) return null;
    const leadSuit = trick[0].card.suit;
    let best = trick[0];
    for (let i = 1; i < trick.length; i++) {
      const entry = trick[i];
      if (this.trumpRevealed && this.trumpSuit) {
        const entryIsTrump = entry.card.suit === this.trumpSuit;
        const bestIsTrump = best.card.suit === this.trumpSuit;
        if (entryIsTrump && !bestIsTrump) {
          best = entry;
          continue;
        }
        if (entryIsTrump && bestIsTrump) {
          if (strength29(entry.card.rank) > strength29(best.card.rank)) {
            best = entry;
          }
          continue;
        }
      }
      if (entry.card.suit === leadSuit && best.card.suit === leadSuit) {
        if (strength29(entry.card.rank) > strength29(best.card.rank)) {
          best = entry;
        }
      }
    }
    return best;
  }

  getValidCards(seat) {
    if (this.phase !== 'playing' || this.turn !== seat) return [];
    const hand = this.hands[seat];
    if (this.currentTrick.length === 0) return hand.map((c) => c.id);

    const leadSuit = this.currentTrick[0].card.suit;
    const ofLead = hand.filter((c) => c.suit === leadSuit);
    if (ofLead.length > 0) return ofLead.map((c) => c.id);

    if (this.mustPlayTrumpSeat === seat && this.trumpRevealed && this.trumpSuit) {
      const trumps = hand.filter((c) => c.suit === this.trumpSuit);
      if (trumps.length > 0) return trumps.map((c) => c.id);
    }

    return hand.map((c) => c.id);
  }

  canAskTrump(seat) {
    if (this.phase !== 'playing' || this.turn !== seat) return false;
    if (this.trumpRevealed) return false;
    if (this.currentTrick.length === 0) return false;
    const leadSuit = this.currentTrick[0].card.suit;
    return !this.hands[seat].some((c) => c.suit === leadSuit);
  }

  canDeclarePair(seat) {
    if (this.phase !== 'playing' || this.turn !== seat) return false;
    if (!this.trumpRevealed || !this.trumpSuit) return false;
    if (this.pairDeclared) return false;
    if (this.teamTricks[teamOf(seat)] < 1) return false;
    const hand = this.hands[seat];
    const hasK = hand.some((c) => c.suit === this.trumpSuit && c.rank === 'K');
    const hasQ = hand.some((c) => c.suit === this.trumpSuit && c.rank === 'Q');
    return hasK && hasQ;
  }

  canRedealZeroPoints(seat) {
    if (this.phase !== 'bidding') return false;
    if (this.hands[seat].length !== 4) return false;
    return handPoints(this.hands[seat]) === 0;
  }

  placeBid(seat, amount) {
    if (this.phase !== 'bidding') return { ok: false, error: 'Not in bidding phase.' };
    if (this.turn !== seat) return { ok: false, error: 'Not your turn to bid.' };
    if (this.passed[seat]) return { ok: false, error: 'You already passed.' };

    const maxBid = this._maxPoints();
    if (amount === 'pass' || amount === null) {
      this.passed[seat] = true;
      this.bidHistory.push({ seat, bid: 'pass' });
      this._pushEvent(`Seat ${seat + 1} passed.`);
    } else {
      const num = Number(amount);
      if (!Number.isInteger(num) || num < 16 || num > maxBid) {
        return { ok: false, error: `Bid must be between 16 and ${maxBid}.` };
      }
      if (num <= this.currentBid) {
        return { ok: false, error: `Bid must be higher than ${this.currentBid}.` };
      }
      this.currentBid = num;
      this.bidWinner = seat;
      this.bidHistory.push({ seat, bid: num });
      this._pushEvent(`Seat ${seat + 1} bid ${num}.`, 'bid');

      // Reaching max bid wins immediately
      if (num === maxBid) {
        this._enterTrumpSelect();
        return { ok: true };
      }
    }

    const active = [0, 1, 2, 3].filter((s) => !this.passed[s]);
    if (active.length === 0) {
      // Everyone passed -> dealer forced to take 16
      this.currentBid = 16;
      this.bidWinner = this.dealer;
      this._pushEvent(`All passed! Dealer (Seat ${this.dealer + 1}) takes 16.`, 'bid');
      this._enterTrumpSelect();
      return { ok: true };
    }
    if (active.length === 1 && this.bidWinner !== null && active[0] === this.bidWinner) {
      this._enterTrumpSelect();
      return { ok: true };
    }

    // Move to next non-passed seat
    let nxt = nextSeat(seat);
    for (let i = 0; i < 4; i++) {
      if (!this.passed[nxt]) break;
      nxt = nextSeat(nxt);
    }
    this.turn = nxt;
    return { ok: true };
  }

  redealZeroPoints(seat) {
    if (!this.canRedealZeroPoints(seat)) {
      return { ok: false, error: 'Redeal only allowed with 0 card points in initial 4 cards.' };
    }
    const note = `Seat ${seat + 1} had 0 points — fresh redeal!`;
    this.handNumber -= 1; // keep hand number clean
    this._initHand();
    this.redealNote = note;
    this._pushEvent(note, 'highlight');
    return { ok: true };
  }

  _enterTrumpSelect() {
    this.phase = 'trump_select';
    this.turn = this.bidWinner;
    this.effectiveBid = this.currentBid;
    this._pushEvent(`Seat ${this.bidWinner + 1} won the bid (${this.currentBid}) and is choosing hidden trump.`, 'bid');
  }

  selectTrump(seat, suit) {
    if (this.phase !== 'trump_select') return { ok: false, error: 'Not choosing trump.' };
    if (seat !== this.bidWinner) return { ok: false, error: 'Only the bid winner chooses trump.' };
    if (!SUITS.includes(suit)) return { ok: false, error: 'Invalid suit.' };

    this.trumpSuit = suit;
    // Deal remaining 4 cards to each player
    for (let i = 0; i < 4; i++) {
      this.hands[i] = sortHand([...this.hands[i], ...this.deck.splice(0, 4)], '29');
    }

    this._pushEvent(`Hidden trump selected. Final 4 cards dealt!`, 'highlight');

    if (this.options.allowDouble) {
      this.phase = 'stakes';
      this.stakesStage = 'double';
      this.stakesPassed = [false, false, false, false];
      const defStart = nextSeat(this.bidWinner);
      this.turn = teamOf(defStart) !== teamOf(this.bidWinner) ? defStart : nextSeat(defStart);
    } else {
      this._startPlaying();
    }
    return { ok: true };
  }

  callStake(seat, action) {
    if (this.phase !== 'stakes') return { ok: false, error: 'Not in stakes phase.' };
    if (this.turn !== seat) return { ok: false, error: 'Not your turn.' };

    const bidderTeam = teamOf(this.bidWinner);
    const myTeam = teamOf(seat);

    if (this.stakesStage === 'double') {
      if (myTeam === bidderTeam) return { ok: false, error: 'Only defending team can Double.' };
      if (action === 'double') {
        this.stakes = 2;
        this.doubledBy = seat;
        this.stakesStage = 'redouble';
        this.stakesPassed = [false, false, false, false];
        this._pushEvent(`Seat ${seat + 1} called DOUBLE! Stakes are now 2×.`, 'highlight');
        this.turn = this.bidWinner;
        return { ok: true };
      }
      if (action === 'pass') {
        this.stakesPassed[seat] = true;
        const defenders = [0, 1, 2, 3].filter((s) => teamOf(s) !== bidderTeam);
        const remaining = defenders.filter((s) => !this.stakesPassed[s]);
        if (remaining.length === 0) {
          this._startPlaying();
        } else {
          this.turn = remaining[0];
        }
        return { ok: true };
      }
      return { ok: false, error: 'Invalid stake action.' };
    }

    if (this.stakesStage === 'redouble') {
      if (myTeam !== bidderTeam) return { ok: false, error: 'Only bidding team can Redouble.' };
      if (action === 'redouble') {
        this.stakes = 4;
        this.redoubledBy = seat;
        this._pushEvent(`Seat ${seat + 1} called REDOUBLE! Stakes are now 4×.`, 'highlight');
        this._startPlaying();
        return { ok: true };
      }
      if (action === 'pass') {
        this.stakesPassed[seat] = true;
        const bidders = [0, 1, 2, 3].filter((s) => teamOf(s) === bidderTeam);
        const remaining = bidders.filter((s) => !this.stakesPassed[s]);
        if (remaining.length === 0) {
          this._startPlaying();
        } else {
          this.turn = remaining[0];
        }
        return { ok: true };
      }
      return { ok: false, error: 'Invalid stake action.' };
    }

    return { ok: false, error: 'Invalid stakes stage.' };
  }

  _startPlaying() {
    this.phase = 'playing';
    this.turn = nextSeat(this.dealer);
    this._pushEvent(`Play begins! Seat ${this.turn + 1} leads.`);
  }

  askForTrump(seat) {
    if (!this.canAskTrump(seat)) {
      return { ok: false, error: 'You can only ask for trump when void in the led suit.' };
    }
    this.trumpRevealed = true;
    this.trumpRevealedBy = seat;
    this.mustPlayTrumpSeat = seat;
    this._pushEvent(
      `Seat ${seat + 1} revealed the hidden trump: ${SUIT_NAMES[this.trumpSuit]} ${SUIT_SYMBOLS[this.trumpSuit]}!`,
      'trump'
    );
    return { ok: true, trumpSuit: this.trumpSuit };
  }

  declarePair(seat) {
    if (!this.canDeclarePair(seat)) {
      return { ok: false, error: 'Cannot declare pair right now.' };
    }
    const myTeam = teamOf(seat);
    const bidderTeam = teamOf(this.bidWinner);
    const oldTarget = this.effectiveBid;
    const maxP = this._maxPoints();

    if (myTeam === bidderTeam) {
      this.effectiveBid = Math.max(16, this.currentBid - 4);
    } else {
      this.effectiveBid = Math.min(maxP, this.currentBid + 4);
    }

    this.pairDeclared = true;
    this.pairTeam = myTeam;
    this.pairSeat = seat;

    this._pushEvent(
      `Seat ${seat + 1} declared PAIR (K+Q of ${SUIT_SYMBOLS[this.trumpSuit]})! Target ${oldTarget} → ${this.effectiveBid}.`,
      'pair'
    );
    return { ok: true, effectiveBid: this.effectiveBid };
  }

  playCard(seat, cardId) {
    if (this.phase !== 'playing') return { ok: false, error: 'Not in play phase.' };
    if (this.turn !== seat) return { ok: false, error: 'Not your turn.' };

    const valid = this.getValidCards(seat);
    if (!valid.includes(cardId)) {
      return { ok: false, error: 'That card cannot be played right now.' };
    }

    const card = removeCard(this.hands[seat], cardId);
    if (!card) return { ok: false, error: 'Card not found in hand.' };

    if (this.currentTrick.length === 0) {
      this.leadSuit = card.suit;
    }
    this.currentTrick.push({ seat, card });
    if (this.mustPlayTrumpSeat === seat) {
      this.mustPlayTrumpSeat = null;
    }

    if (this.currentTrick.length < 4) {
      this.turn = nextSeat(seat);
      return { ok: true, trickComplete: false };
    }

    // Complete trick
    const winningEntry = this.getLeadCardWinning(this.currentTrick);
    const winnerSeat = winningEntry.seat;
    const winnerTeam = teamOf(winnerSeat);
    let pts = this.currentTrick.reduce((sum, e) => sum + points29(e.card.rank), 0);

    this.tricksPlayed += 1;
    let gotLastBonus = false;
    if (this.tricksPlayed === 8 && this.options.lastTrickBonus) {
      pts += 1;
      gotLastBonus = true;
      this.lastTrickBonusTeam = winnerTeam;
    }

    this.teamPoints[winnerTeam] += pts;
    this.teamTricks[winnerTeam] += 1;
    this.trickWinnerSeat = winnerSeat;

    this.lastTrick = {
      cards: this.currentTrick.map((e) => ({ seat: e.seat, card: { ...e.card } })),
      winner: winnerSeat,
      winnerTeam,
      points: pts,
      leadSuit: this.leadSuit,
      gotLastBonus,
    };

    const bonusNote = gotLastBonus ? ' (+1 last trick)' : '';
    this._pushEvent(
      `Seat ${winnerSeat + 1} won trick #${this.tricksPlayed} with ${formatCard(winningEntry.card)} (+${pts} pts${bonusNote}).`,
      'trick'
    );

    this.phase = 'trick_pause';
    return { ok: true, trickComplete: true, winnerSeat, points: pts };
  }

  finishTrickPause() {
    if (this.phase !== 'trick_pause') return;
    this.currentTrick = [];
    this.leadSuit = null;
    const winner = this.trickWinnerSeat;
    this.trickWinnerSeat = null;

    if (this.tricksPlayed >= 8) {
      this._finishHand();
    } else {
      this.phase = 'playing';
      this.turn = winner;
    }
  }

  _finishHand() {
    const bidderTeam = teamOf(this.bidWinner);
    const captured = this.teamPoints[bidderTeam];
    const target = this.effectiveBid ?? this.currentBid;
    const success = captured >= target;
    const delta = success ? this.stakes : -this.stakes;

    this.teamScores[bidderTeam] += delta;

    this.roundResult = {
      handNumber: this.handNumber,
      bidWinner: this.bidWinner,
      bidderTeam,
      originalBid: this.currentBid,
      effectiveBid: target,
      trumpSuit: this.trumpSuit,
      stakes: this.stakes,
      pairTeam: this.pairTeam,
      teamPoints: [...this.teamPoints],
      teamTricks: [...this.teamTricks],
      lastTrickBonusTeam: this.lastTrickBonusTeam,
      success,
      delta,
      teamScores: [...this.teamScores],
    };
    this.history.push(this.roundResult);

    const teamLabel = bidderTeam === 0 ? 'Team A (Seats 1 & 3)' : 'Team B (Seats 2 & 4)';
    this._pushEvent(
      success
        ? `${teamLabel} MADE ${captured}/${target}! (+${this.stakes} game pt${this.stakes > 1 ? 's' : ''})`
        : `${teamLabel} SET at ${captured}/${target}! (-${this.stakes} game pt${this.stakes > 1 ? 's' : ''})`,
      'round'
    );

    const tgt = this.options.targetScore;
    if (this.teamScores[0] >= tgt || this.teamScores[1] <= -tgt) {
      this.matchWinner = 0;
      this.phase = 'match_end';
      this._pushEvent('Team A wins the match!', 'win');
    } else if (this.teamScores[1] >= tgt || this.teamScores[0] <= -tgt) {
      this.matchWinner = 1;
      this.phase = 'match_end';
      this._pushEvent('Team B wins the match!', 'win');
    } else {
      this.phase = 'round_end';
    }
  }

  startNextHand() {
    if (this.phase !== 'round_end') return { ok: false, error: 'Hand is still in progress.' };
    this.dealer = nextSeat(this.dealer);
    this._initHand();
    return { ok: true };
  }

  // Trump as this seat is allowed to know it.
  _knownTrump(seat) {
    return this.trumpRevealed || seat === this.bidWinner ? this.trumpSuit : null;
  }

  getBotAction(seat) {
    if (this.turn !== seat) return null;

    if (this.phase === 'bidding') {
      const hand = this.hands[seat];
      const bySuit = { S: [], H: [], C: [], D: [] };
      for (const c of hand) bySuit[c.suit].push(c);

      let bestScore = 0;
      for (const s of SUITS) {
        let score = 0;
        const cards = bySuit[s];
        for (const c of cards) {
          if (c.rank === 'J') score += 4.5;
          else if (c.rank === '9') score += 3;
          else if (c.rank === 'A') score += 1.5;
          else if (c.rank === '10') score += 1.2;
          else if (c.rank === 'K' || c.rank === 'Q') score += 0.5;
        }
        if (cards.length >= 2) score += (cards.length - 1) * 1.4;
        if (cards.some((c) => c.rank === 'K') && cards.some((c) => c.rank === 'Q')) score += 1.2;
        if (score > bestScore) bestScore = score;
      }

      const sideBonus = hand.filter((c) => c.rank === 'J').length * 1.3 + hand.filter((c) => c.rank === 'A').length * 0.6;
      const estimated = Math.round(13 + bestScore * 0.72 + sideBonus * 0.35);
      const minNext = this.currentBid === 0 ? 16 : this.currentBid + 1;
      const cap = Math.min(22, this._maxPoints());

      // Don't overbid partner lightly
      if (this.bidWinner !== null && teamOf(this.bidWinner) === teamOf(seat) && this.currentBid >= 17) {
        if (estimated < this.currentBid + 2) return { type: 'bid', value: 'pass' };
      }

      if (estimated >= minNext && minNext <= cap) {
        return { type: 'bid', value: minNext };
      }
      return { type: 'bid', value: 'pass' };
    }

    if (this.phase === 'trump_select') {
      const hand = this.hands[seat];
      let bestSuit = 'S';
      let bestVal = -1;
      for (const s of SUITS) {
        const cards = hand.filter((c) => c.suit === s);
        let val = cards.length * 0.9;
        for (const c of cards) {
          if (c.rank === 'J') val += 4.5;
          else if (c.rank === '9') val += 3.0;
          else if (c.rank === 'A') val += 1.5;
          else if (c.rank === '10') val += 1.2;
          else if (c.rank === 'K' || c.rank === 'Q') val += 0.4;
        }
        if (cards.some((c) => c.rank === 'K') && cards.some((c) => c.rank === 'Q')) val += 1.6;
        if (val > bestVal) {
          bestVal = val;
          bestSuit = s;
        }
      }
      return { type: 'trump', suit: bestSuit };
    }

    if (this.phase === 'stakes') {
      const hand = this.hands[seat];
      const jacks = hand.filter((c) => c.rank === 'J').length;
      const nines = hand.filter((c) => c.rank === '9').length;
      const pts = handPoints(hand);
      if (this.stakesStage === 'double') {
        if ((jacks >= 2 && nines >= 1 && this.currentBid >= 18) || (pts >= 10 && this.currentBid >= 20)) {
          return { type: 'stake', action: 'double' };
        }
        return { type: 'stake', action: 'pass' };
      }
      if (this.stakesStage === 'redouble') {
        const known = this._knownTrump(seat);
        const trumps = known ? hand.filter((c) => c.suit === known) : [];
        const hasTrumpJ = trumps.some((c) => c.rank === 'J');
        if (hasTrumpJ && jacks >= 2 && pts >= 9) {
          return { type: 'stake', action: 'redouble' };
        }
        return { type: 'stake', action: 'pass' };
      }
    }

    if (this.phase === 'playing') {
      if (this.canDeclarePair(seat)) {
        return { type: 'pair' };
      }

      const hand = this.hands[seat];
      const validIds = this.getValidCards(seat);
      const validCards = hand.filter((c) => validIds.includes(c.id));

      // Ask for trump smartly when void and opponents currently hold the trick
      if (this.canAskTrump(seat) && this.currentTrick.length > 0) {
        const winningNow = this.getLeadCardWinning(this.currentTrick);
        const trickPts = this.currentTrick.reduce((s, e) => s + points29(e.card.rank), 0);
        const isPartnerWinning = teamOf(winningNow.seat) === teamOf(seat);
        if (!isPartnerWinning && (trickPts >= 2 || this.tricksPlayed >= 1)) {
          return { type: 'askTrump' };
        }
      }

      // Leading
      if (this.currentTrick.length === 0) {
        const sorted = [...validCards].sort((a, b) => {
          // Prefer strong J or safe 0-point lead
          const aJ = a.rank === 'J' ? 2 : 0;
          const bJ = b.rank === 'J' ? 2 : 0;
          if (aJ !== bJ) return bJ - aJ;
          const aLow = points29(a.rank) === 0 ? 1 : 0;
          const bLow = points29(b.rank) === 0 ? 1 : 0;
          if (aLow !== bLow) return bLow - aLow;
          return strength29(b.rank) - strength29(a.rank);
        });
        // Avoid leading secret trump when unrevealed if we have other cards
        const secret = this.trumpRevealed ? null : this._knownTrump(seat);
        const nonTrump = secret ? sorted.filter((c) => c.suit !== secret) : sorted;
        return { type: 'play', cardId: (nonTrump[0] || sorted[0]).id };
      }

      // Following or discarding
      const currentWinner = this.getLeadCardWinning(this.currentTrick);
      const partnerWinning = teamOf(currentWinner.seat) === teamOf(seat);
      const leadSuit = this.currentTrick[0].card.suit;

      if (partnerWinning) {
        // Feed points (10/A/9) if safe, otherwise dump lowest zero
        const feed = [...validCards].sort((a, b) => {
          if (this.currentTrick.length === 3) return points29(b.rank) - points29(a.rank);
          const aZero = points29(a.rank) === 0 ? 0 : 1;
          const bZero = points29(b.rank) === 0 ? 0 : 1;
          if (aZero !== bZero) return aZero - bZero;
          return strength29(a.rank) - strength29(b.rank);
        });
        return { type: 'play', cardId: feed[0].id };
      }

      // Try to beat current winner with cheapest winning card
      const beating = validCards.filter((c) => {
        if (this.trumpRevealed && this.trumpSuit) {
          const cT = c.suit === this.trumpSuit;
          const wT = currentWinner.card.suit === this.trumpSuit;
          if (cT && !wT) return true;
          if (cT && wT) return strength29(c.rank) > strength29(currentWinner.card.rank);
          if (!cT && wT) return false;
        }
        return c.suit === leadSuit && strength29(c.rank) > strength29(currentWinner.card.rank);
      });

      if (beating.length > 0) {
        beating.sort((a, b) => strength29(a.rank) - strength29(b.rank));
        return { type: 'play', cardId: beating[0].id };
      }

      // Otherwise dump lowest-point, weakest card
      const dump = [...validCards].sort((a, b) => {
        const pd = points29(a.rank) - points29(b.rank);
        if (pd !== 0) return pd;
        return strength29(a.rank) - strength29(b.rank);
      });
      return { type: 'play', cardId: dump[0].id };
    }

    return null;
  }

  getView(viewerSeat) {
    const canSeeTrump =
      this.trumpRevealed ||
      this.phase === 'round_end' ||
      this.phase === 'match_end' ||
      (viewerSeat !== null && viewerSeat === this.bidWinner && this.trumpSuit !== null);

    return {
      mode: '29',
      options: this.options,
      phase: this.phase,
      handNumber: this.handNumber,
      dealer: this.dealer,
      turn: this.turn,
      teamScores: [...this.teamScores],
      teamPoints: [...this.teamPoints],
      teamTricks: [...this.teamTricks],
      currentBid: this.currentBid,
      effectiveBid: this.effectiveBid,
      bidWinner: this.bidWinner,
      passed: [...this.passed],
      bidHistory: this.bidHistory.slice(-12),
      trumpRevealed: this.trumpRevealed,
      trumpRevealedBy: this.trumpRevealedBy,
      trumpSuit: canSeeTrump ? this.trumpSuit : null,
      trumpHidden: this.trumpSuit !== null && !this.trumpRevealed,
      stakes: this.stakes,
      stakesStage: this.stakesStage,
      doubledBy: this.doubledBy,
      redoubledBy: this.redoubledBy,
      pairDeclared: this.pairDeclared,
      pairTeam: this.pairTeam,
      pairSeat: this.pairSeat,
      tricksPlayed: this.tricksPlayed,
      leadSuit: this.leadSuit,
      currentTrick: this.currentTrick.map((e) => ({ seat: e.seat, card: { ...e.card } })),
      trickWinnerSeat: this.trickWinnerSeat,
      lastTrick: this.lastTrick,
      lastTrickBonusTeam: this.lastTrickBonusTeam,
      roundResult: this.roundResult,
      matchWinner: this.matchWinner,
      history: this.history.slice(-10),
      handCounts: this.hands.map((h) => h.length),
      myHand: viewerSeat !== null && viewerSeat >= 0 ? this.hands[viewerSeat] : [],
      validCards: viewerSeat !== null && viewerSeat >= 0 ? this.getValidCards(viewerSeat) : [],
      canAskTrump: viewerSeat !== null && viewerSeat >= 0 ? this.canAskTrump(viewerSeat) : false,
      canDeclarePair: viewerSeat !== null && viewerSeat >= 0 ? this.canDeclarePair(viewerSeat) : false,
      canRedealZero: viewerSeat !== null && viewerSeat >= 0 ? this.canRedealZeroPoints(viewerSeat) : false,
      mustPlayTrump: viewerSeat !== null && viewerSeat === this.mustPlayTrumpSeat,
      redealNote: this.redealNote,
      maxBid: this._maxPoints(),
      events: this.events.slice(-12),
    };
  }
}
