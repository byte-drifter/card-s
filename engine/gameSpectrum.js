import {
  createDeck52,
  shuffle,
  strengthSpectrum,
  sortHand,
  formatCard,
  removeCard,
} from './cards.js';

function nextSeat(seat) {
  return (seat + 1) % 4; // Counter-clockwise
}

function teamOf(seat) {
  return seat % 2;
}

function roundTenth(n) {
  return Math.round(n * 10) / 10;
}

export class GameSpectrum {
  constructor(options = {}) {
    this.mode = 'spectrum';
    this.options = {
      variant: options.variant === 'spades' ? 'spades' : 'callbreak', // 'callbreak' | 'spades'
      totalRounds: options.totalRounds ?? 5,
      targetScore: options.targetScore ?? 250,
      mustBeat: options.mustBeat !== undefined ? Boolean(options.mustBeat) : options.variant !== 'spades',
    };

    this.trumpSuit = 'S'; // Spades is always trump
    this.dealer = 0;
    this.roundNumber = 0;
    this.scores = this.options.variant === 'spades' ? [0, 0] : [0, 0, 0, 0];
    this.bags = [0, 0]; // used in Spades 2v2
    this.history = [];
    this.matchWinner = null; // seat index (callbreak) or team index (spades)
    this.events = [];

    this._initRound();
  }

  _initRound() {
    this.roundNumber += 1;
    const deck = shuffle(createDeck52());
    this.hands = [[], [], [], []];
    for (let i = 0; i < 4; i++) {
      this.hands[i] = sortHand(deck.splice(0, 13), 'spectrum');
    }

    this.phase = 'bidding'; // bidding | playing | trick_pause | round_end | match_end
    this.turn = nextSeat(this.dealer);
    this.bids = [null, null, null, null];
    this.tricksWon = [0, 0, 0, 0];
    this.tricksPlayed = 0;
    this.spadesBroken = false;

    this.currentTrick = [];
    this.leadSuit = null;
    this.trickWinnerSeat = null;
    this.lastTrick = null;
    this.roundResult = null;

    const vLabel = this.options.variant === 'spades' ? 'Spectrum Spades (2v2)' : 'Spectrum Callbreak';
    this._pushEvent(`${vLabel} — Round #${this.roundNumber} dealt (13 cards each). Spades ♠ is trump!`);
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
      const entryIsTrump = entry.card.suit === this.trumpSuit;
      const bestIsTrump = best.card.suit === this.trumpSuit;
      if (entryIsTrump && !bestIsTrump) {
        best = entry;
      } else if (entryIsTrump && bestIsTrump) {
        if (strengthSpectrum(entry.card.rank) > strengthSpectrum(best.card.rank)) {
          best = entry;
        }
      } else if (entry.card.suit === leadSuit && best.card.suit === leadSuit) {
        if (strengthSpectrum(entry.card.rank) > strengthSpectrum(best.card.rank)) {
          best = entry;
        }
      }
    }
    return best;
  }

  getValidCards(seat) {
    if (this.phase !== 'playing' || this.turn !== seat) return [];
    const hand = this.hands[seat];

    // Leading a trick
    if (this.currentTrick.length === 0) {
      if (this.options.variant === 'spades' && !this.spadesBroken) {
        const nonSpades = hand.filter((c) => c.suit !== 'S');
        if (nonSpades.length > 0) return nonSpades.map((c) => c.id);
      }
      return hand.map((c) => c.id);
    }

    const leadSuit = this.currentTrick[0].card.suit;
    const ofLead = hand.filter((c) => c.suit === leadSuit);
    const winningNow = this.getLeadCardWinning(this.currentTrick);
    const trumpPlayed = winningNow.card.suit === this.trumpSuit;

    if (ofLead.length > 0) {
      if (this.options.mustBeat) {
        // Must beat if lead suit hasn't been trumped (or lead suit itself is Spades)
        if (!trumpPlayed || leadSuit === this.trumpSuit) {
          const higher = ofLead.filter(
            (c) => strengthSpectrum(c.rank) > strengthSpectrum(winningNow.card.rank)
          );
          if (higher.length > 0) return higher.map((c) => c.id);
        }
      }
      return ofLead.map((c) => c.id);
    }

    // Void in lead suit
    if (this.options.mustBeat) {
      const trumps = hand.filter((c) => c.suit === this.trumpSuit);
      if (trumps.length > 0) {
        if (!trumpPlayed) {
          return trumps.map((c) => c.id);
        }
        const higherTrumps = trumps.filter(
          (c) => strengthSpectrum(c.rank) > strengthSpectrum(winningNow.card.rank)
        );
        if (higherTrumps.length > 0) return higherTrumps.map((c) => c.id);
      }
    }

    return hand.map((c) => c.id);
  }

  placeBid(seat, amount) {
    if (this.phase !== 'bidding') return { ok: false, error: 'Not in bidding phase.' };
    if (this.turn !== seat) return { ok: false, error: 'Not your turn to call.' };

    const num = Number(amount);
    const minBid = this.options.variant === 'spades' ? 0 : 1;
    if (!Number.isInteger(num) || num < minBid || num > 13) {
      return { ok: false, error: `Call must be between ${minBid} and 13.` };
    }

    this.bids[seat] = num;
    const label = num === 0 ? 'NIL (0)' : String(num);
    this._pushEvent(`Seat ${seat + 1} called ${label}.`, 'bid');

    if (this.bids.every((b) => b !== null)) {
      this.phase = 'playing';
      this.turn = nextSeat(this.dealer);
      this._pushEvent(`All calls locked! Seat ${this.turn + 1} leads.`);
    } else {
      this.turn = nextSeat(seat);
    }
    return { ok: true };
  }

  playCard(seat, cardId) {
    if (this.phase !== 'playing') return { ok: false, error: 'Not in play phase.' };
    if (this.turn !== seat) return { ok: false, error: 'Not your turn.' };

    const valid = this.getValidCards(seat);
    if (!valid.includes(cardId)) {
      return { ok: false, error: 'That card is not a legal play right now.' };
    }

    const card = removeCard(this.hands[seat], cardId);
    if (!card) return { ok: false, error: 'Card not found in hand.' };

    if (this.currentTrick.length === 0) {
      this.leadSuit = card.suit;
    }
    if (card.suit === 'S' && !this.spadesBroken) {
      this.spadesBroken = true;
      this._pushEvent('Spades ♠ broken!', 'trump');
    }

    this.currentTrick.push({ seat, card });

    if (this.currentTrick.length < 4) {
      this.turn = nextSeat(seat);
      return { ok: true, trickComplete: false };
    }

    const winningEntry = this.getLeadCardWinning(this.currentTrick);
    const winnerSeat = winningEntry.seat;
    this.tricksWon[winnerSeat] += 1;
    this.tricksPlayed += 1;
    this.trickWinnerSeat = winnerSeat;

    this.lastTrick = {
      cards: this.currentTrick.map((e) => ({ seat: e.seat, card: { ...e.card } })),
      winner: winnerSeat,
      leadSuit: this.leadSuit,
    };

    this._pushEvent(
      `Seat ${winnerSeat + 1} won trick #${this.tricksPlayed} with ${formatCard(winningEntry.card)}.`,
      'trick'
    );

    this.phase = 'trick_pause';
    return { ok: true, trickComplete: true, winnerSeat };
  }

  finishTrickPause() {
    if (this.phase !== 'trick_pause') return;
    this.currentTrick = [];
    this.leadSuit = null;
    const winner = this.trickWinnerSeat;
    this.trickWinnerSeat = null;

    if (this.tricksPlayed >= 13) {
      this._finishRound();
    } else {
      this.phase = 'playing';
      this.turn = winner;
    }
  }

  _finishRound() {
    if (this.options.variant === 'spades') {
      const roundDeltas = [0, 0];
      const nilResults = [null, null, null, null];
      const bagUpdates = [0, 0];

      for (const team of [0, 1]) {
        const s1 = team;
        const s2 = team + 2;
        let combinedBid = 0;
        let combinedWon = 0;

        for (const s of [s1, s2]) {
          if (this.bids[s] === 0) {
            if (this.tricksWon[s] === 0) {
              roundDeltas[team] += 100;
              nilResults[s] = 'made';
            } else {
              roundDeltas[team] -= 100;
              nilResults[s] = 'failed';
              combinedWon += this.tricksWon[s];
            }
          } else {
            combinedBid += this.bids[s];
            combinedWon += this.tricksWon[s];
          }
        }

        if (combinedBid > 0) {
          if (combinedWon >= combinedBid) {
            const over = combinedWon - combinedBid;
            roundDeltas[team] += combinedBid * 10 + over;
            this.bags[team] += over;
            bagUpdates[team] = over;
            if (this.bags[team] >= 10) {
              roundDeltas[team] -= 100;
              this.bags[team] -= 10;
              this._pushEvent(`Team ${team === 0 ? 'A' : 'B'} hit 10 bags! -100 penalty.`, 'highlight');
            }
          } else {
            roundDeltas[team] -= combinedBid * 10;
          }
        }

        this.scores[team] += roundDeltas[team];
      }

      this.roundResult = {
        variant: 'spades',
        roundNumber: this.roundNumber,
        bids: [...this.bids],
        tricksWon: [...this.tricksWon],
        roundDeltas,
        nilResults,
        bagUpdates,
        bags: [...this.bags],
        scores: [...this.scores],
      };
      this.history.push(this.roundResult);

      this._pushEvent(
        `Round #${this.roundNumber} complete! Team A: ${roundDeltas[0] >= 0 ? '+' : ''}${roundDeltas[0]}, Team B: ${roundDeltas[1] >= 0 ? '+' : ''}${roundDeltas[1]}`,
        'round'
      );

      const tgt = this.options.targetScore;
      if ((this.scores[0] >= tgt || this.scores[1] >= tgt) && this.scores[0] !== this.scores[1]) {
        this.matchWinner = this.scores[0] > this.scores[1] ? 0 : 1;
        this.phase = 'match_end';
        this._pushEvent(`Team ${this.matchWinner === 0 ? 'A' : 'B'} wins Spectrum Spades!`, 'win');
      } else {
        this.phase = 'round_end';
      }
    } else {
      // Callbreak solo 4-player scoring
      const roundDeltas = [0, 0, 0, 0];
      for (let s = 0; s < 4; s++) {
        const bid = this.bids[s];
        const won = this.tricksWon[s];
        if (won >= bid) {
          roundDeltas[s] = roundTenth(bid + (won - bid) * 0.1);
        } else {
          roundDeltas[s] = -bid;
        }
        this.scores[s] = roundTenth(this.scores[s] + roundDeltas[s]);
      }

      this.roundResult = {
        variant: 'callbreak',
        roundNumber: this.roundNumber,
        bids: [...this.bids],
        tricksWon: [...this.tricksWon],
        roundDeltas,
        scores: [...this.scores],
      };
      this.history.push(this.roundResult);

      this._pushEvent(`Round #${this.roundNumber} scored!`, 'round');

      if (this.roundNumber >= this.options.totalRounds) {
        let best = 0;
        for (let s = 1; s < 4; s++) {
          if (this.scores[s] > this.scores[best]) best = s;
        }
        this.matchWinner = best;
        this.phase = 'match_end';
        this._pushEvent(`Seat ${best + 1} wins Spectrum Callbreak (${this.scores[best]} pts)!`, 'win');
      } else {
        this.phase = 'round_end';
      }
    }
  }

  startNextRound() {
    if (this.phase !== 'round_end') return { ok: false, error: 'Round is still in progress.' };
    this.dealer = nextSeat(this.dealer);
    this._initRound();
    return { ok: true };
  }

  getBotAction(seat) {
    if (this.turn !== seat) return null;

    if (this.phase === 'bidding') {
      const hand = this.hands[seat];
      const bySuit = { S: [], H: [], C: [], D: [] };
      for (const c of hand) bySuit[c.suit].push(c);

      let est = 0;
      for (const s of ['H', 'C', 'D']) {
        const ranks = bySuit[s].map((c) => c.rank);
        if (ranks.includes('A')) est += 0.95;
        if (ranks.includes('K') && ranks.length >= 2) est += 0.65;
        if (ranks.includes('Q') && ranks.length >= 3) est += 0.35;
      }

      const spades = bySuit.S;
      for (const c of spades) {
        if (c.rank === 'A') est += 1.0;
        else if (c.rank === 'K') est += 0.85;
        else if (c.rank === 'Q') est += 0.6;
        else if (c.rank === 'J') est += 0.4;
      }
      if (spades.length >= 4) est += (spades.length - 3) * 0.7;

      // Void/singleton ruffing potential
      for (const s of ['H', 'C', 'D']) {
        if (bySuit[s].length === 0 && spades.length >= 2) est += 0.75;
        else if (bySuit[s].length === 1 && !bySuit[s].some((c) => c.rank === 'A') && spades.length >= 2) est += 0.4;
      }

      let bid = Math.round(est);
      const minBid = this.options.variant === 'spades' ? 0 : 1;
      if (this.options.variant === 'spades' && bid === 0) {
        // Only go Nil if truly weak
        const hasHigh = hand.some((c) => c.rank === 'A' || c.rank === 'K' || (c.suit === 'S' && ['Q', 'J', '10'].includes(c.rank)));
        if (hasHigh) bid = 1;
      }
      bid = Math.max(minBid, Math.min(9, bid));
      return { type: 'bid', value: bid };
    }

    if (this.phase === 'playing') {
      const hand = this.hands[seat];
      const validIds = this.getValidCards(seat);
      const validCards = hand.filter((c) => validIds.includes(c.id));

      const nil = this.options.variant === 'spades' && this.bids[seat] === 0;
      const byStrength = (a, b) => strengthSpectrum(a.rank) - strengthSpectrum(b.rank);
      if (nil) {
        if (this.currentTrick.length === 0) {
          return { type: 'play', cardId: [...validCards].sort(byStrength)[0].id };
        }
        // Shed the highest card that still loses; otherwise the lowest card.
        const losing = validCards.filter(
          (c) => this.getLeadCardWinning([...this.currentTrick, { seat, card: c }]).seat !== seat
        );
        const pick = losing.length ? losing.sort(byStrength).at(-1) : [...validCards].sort(byStrength)[0];
        return { type: 'play', cardId: pick.id };
      }

      if (this.currentTrick.length === 0) {
        // Lead Aces first, then safe mid-low non-spades
        const sorted = [...validCards].sort((a, b) => {
          const aAce = a.rank === 'A' && a.suit !== 'S' ? 2 : 0;
          const bAce = b.rank === 'A' && b.suit !== 'S' ? 2 : 0;
          if (aAce !== bAce) return bAce - aAce;
          const aSpade = a.suit === 'S' ? 1 : 0;
          const bSpade = b.suit === 'S' ? 1 : 0;
          if (aSpade !== bSpade) return aSpade - bSpade;
          return strengthSpectrum(a.rank) - strengthSpectrum(b.rank);
        });
        return { type: 'play', cardId: sorted[0].id };
      }

      const winningNow = this.getLeadCardWinning(this.currentTrick);
      const partnerWinning =
        this.options.variant === 'spades' && teamOf(winningNow.seat) === teamOf(seat);
      const needTricks = this.bids[seat] === null ? true : this.tricksWon[seat] < this.bids[seat];

      if (partnerWinning && this.options.variant === 'spades') {
        // Duck under partner
        const lowest = [...validCards].sort((a, b) => {
          const aS = a.suit === 'S' ? 1 : 0;
          const bS = b.suit === 'S' ? 1 : 0;
          if (aS !== bS) return aS - bS;
          return strengthSpectrum(a.rank) - strengthSpectrum(b.rank);
        });
        return { type: 'play', cardId: lowest[0].id };
      }

      const leadSuit = this.currentTrick[0].card.suit;
      const beating = validCards.filter((c) => {
        const cT = c.suit === this.trumpSuit;
        const wT = winningNow.card.suit === this.trumpSuit;
        if (cT && !wT) return true;
        if (cT && wT) return strengthSpectrum(c.rank) > strengthSpectrum(winningNow.card.rank);
        if (!cT && wT) return false;
        return c.suit === leadSuit && strengthSpectrum(c.rank) > strengthSpectrum(winningNow.card.rank);
      });

      if (beating.length > 0 && (needTricks || this.options.variant === 'callbreak')) {
        beating.sort((a, b) => {
          const aS = a.suit === 'S' ? 1 : 0;
          const bS = b.suit === 'S' ? 1 : 0;
          if (aS !== bS) return aS - bS;
          return strengthSpectrum(a.rank) - strengthSpectrum(b.rank);
        });
        return { type: 'play', cardId: beating[0].id };
      }

      const dump = [...validCards].sort((a, b) => {
        const aS = a.suit === 'S' ? 1 : 0;
        const bS = b.suit === 'S' ? 1 : 0;
        if (aS !== bS) return aS - bS;
        return strengthSpectrum(a.rank) - strengthSpectrum(b.rank);
      });
      return { type: 'play', cardId: dump[0].id };
    }

    return null;
  }

  getView(viewerSeat) {
    return {
      mode: 'spectrum',
      options: this.options,
      phase: this.phase,
      roundNumber: this.roundNumber,
      totalRounds: this.options.variant === 'callbreak' ? this.options.totalRounds : null,
      dealer: this.dealer,
      turn: this.turn,
      trumpSuit: this.trumpSuit,
      spadesBroken: this.spadesBroken,
      bids: [...this.bids],
      tricksWon: [...this.tricksWon],
      tricksPlayed: this.tricksPlayed,
      scores: [...this.scores],
      bags: [...this.bags],
      leadSuit: this.leadSuit,
      currentTrick: this.currentTrick.map((e) => ({ seat: e.seat, card: { ...e.card } })),
      trickWinnerSeat: this.trickWinnerSeat,
      lastTrick: this.lastTrick,
      roundResult: this.roundResult,
      matchWinner: this.matchWinner,
      history: this.history.slice(-10),
      handCounts: this.hands.map((h) => h.length),
      myHand: viewerSeat !== null && viewerSeat >= 0 ? this.hands[viewerSeat] : [],
      validCards: viewerSeat !== null && viewerSeat >= 0 ? this.getValidCards(viewerSeat) : [],
      events: this.events.slice(-12),
    };
  }
}
