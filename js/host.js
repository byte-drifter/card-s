// Authoritative card table. Runs only in the room OWNER's browser.
// Players are keyed by their Free4Talk participant ID; no names or profile data are handled here.
import { Game29 } from '../engine/game29.js';
import { GameSpectrum } from '../engine/gameSpectrum.js';
import { randomInt } from '../engine/cards.js';

const BOT_NAMES = ['Tariq', 'Maya', 'Aarav', 'Nadia', 'Liam', 'Sofia', 'Kenji', 'Rafi', 'Zara', 'Noah'];
const COLORS = ['#2563EB', '#0EA5E9', '#10B981', '#8B5CF6', '#F59E0B', '#EC4899', '#14B8A6', '#F43F5E'];
export const REACTIONS = {
  clap: '👏', haha: '😂', fire: '🔥', think: '🤔', wow: '😮', gg: '👍', heart: '❤️', sweat: '😅',
};
const PACE = { relaxed: 1150, normal: 780, fast: 420 };
const isSeat = (n) => Number.isInteger(n) && n >= 0 && n <= 3;

export class Table {
  /** @param send (participantId, message) => void */
  constructor({ ownerId, send, awayMs = 15000 }) {
    this.ownerId = ownerId;
    this.send = send;
    this.awayMs = awayMs; // grace period before a bot plays for someone who left
    this.players = new Map();
    this.seats = [null, null, null, null];
    this.mode = '29';
    this.settings = {
      botSpeed: 'normal',
      g29: { targetScore: 6, lastTrickBonus: true, allowDouble: true },
      spectrum: { variant: 'callbreak', totalRounds: 5, mustBeat: true, targetScore: 250 },
    };
    this.game = null;
    this.chat = [];
    this.botCount = 0;
    this.messageCount = 0;
    this.timer = null;
    this.lastSent = new Map();
    this._join(ownerId);
  }

  /* ---------- membership ---------- */

  syncParticipants(ids) {
    const present = new Set([...ids, this.ownerId]);
    let changed = false;

    for (const p of [...this.players.values()]) {
      if (p.isBot || present.has(p.id) || !p.connected) continue;
      changed = true;
      const seat = this.seats.indexOf(p.id);
      this._system(`{p:${p.id}} left the table.`);
      if (this.game && seat !== -1) {
        // Keep the seat so they can come back; the bot covers after a short wait.
        p.connected = false;
        p.awayAt = Date.now();
      } else {
        if (seat !== -1) this.seats[seat] = null;
        this.players.delete(p.id);
      }
    }

    for (const id of present) {
      const p = this.players.get(id);
      if (!p) {
        this._join(id);
        changed = true;
      } else if (!p.connected) {
        p.connected = true;
        this._system(`{p:${id}} is back.`);
        changed = true;
      }
    }

    if (changed) {
      this.broadcast();
      this._schedule();
    }
  }

  _join(id) {
    this.players.set(id, { id, isBot: false, connected: true });
    let seat = this.seats.indexOf(null);
    // In the lobby a real person takes priority over a bot.
    if (seat === -1 && !this.game) seat = this.seats.findIndex((s) => this.players.get(s)?.isBot);
    if (seat !== -1) {
      this._vacate(seat);
      this.seats[seat] = id;
    }
    this._system(seat === -1 ? `{p:${id}} is watching.` : `{p:${id}} sat at Seat ${seat + 1}.`);
  }

  _makeBot() {
    const used = new Set([...this.players.values()].map((p) => p.name));
    const name = BOT_NAMES.find((n) => !used.has(n)) || `Bot ${this.botCount + 1}`;
    this.botCount += 1;
    const bot = {
      id: `bot-${this.botCount}`,
      name,
      color: COLORS[this.botCount % COLORS.length],
      isBot: true,
      connected: true,
    };
    this.players.set(bot.id, bot);
    return bot;
  }

  // Empty a seat, discarding whatever bot or absent player held it.
  _vacate(seat) {
    const p = this.players.get(this.seats[seat]);
    if (p && (p.isBot || !p.connected)) this.players.delete(p.id);
    this.seats[seat] = null;
  }

  _fillBots() {
    for (let i = 0; i < 4; i++) {
      if (!this.seats[i]) this.seats[i] = this._makeBot().id;
    }
  }

  /* ---------- messages ---------- */

  handle(from, msg) {
    const player = this.players.get(from);
    if (!player || player.isBot || !msg || typeof msg.type !== 'string') return;

    const isHost = from === this.ownerId;
    const seat = this.seats.indexOf(from);
    const target = Number(msg.seat);
    const fail = (error) => this.send(from, { type: 'error', message: error });
    const hostOnly = ['add_bot', 'remove_bot', 'fill_bots', 'update_settings', 'start_game', 'return_lobby', 'rematch'];
    if (hostOnly.includes(msg.type) && !isHost) return fail('Only the host can do that.');

    switch (msg.type) {
      case 'hello':
        this._sendState(from);
        return;

      case 'chat': {
        const text = String(msg.text ?? '').replace(/\s+/g, ' ').replace(/[{}]/g, '').trim().slice(0, 240);
        if (!text || this._tooSoon(from, 'chat', 600)) return;
        this._push({ kind: 'user', from, text });
        break;
      }

      case 'reaction': {
        const emoji = Object.hasOwn(REACTIONS, msg.reaction) ? REACTIONS[msg.reaction] : null;
        if (!emoji || this._tooSoon(from, 'reaction', 900)) return;
        this._fx({ type: 'reaction', from, seat: seat === -1 ? null : seat, emoji });
        return;
      }

      case 'take_seat': {
        if (!isSeat(target) || target === seat) return;
        const occupant = this.players.get(this.seats[target]);
        const open = !occupant || occupant.isBot || !occupant.connected;
        if (this.game) {
          // Late arrivals can take over a bot's hand.
          if (seat !== -1 || !open) return fail('You can only take over a bot seat while watching.');
          this._vacate(target);
          this.seats[target] = from;
          this._system(`{p:${from}} took over Seat ${target + 1}.`);
        } else if (open) {
          if (seat !== -1) this.seats[seat] = null;
          this._vacate(target);
          this.seats[target] = from;
        } else if (isHost && seat !== -1) {
          this.seats[seat] = occupant.id;
          this.seats[target] = from;
        } else {
          return fail('That seat is taken.');
        }
        break;
      }

      case 'stand_up':
        if (this.game || seat === -1) return;
        this.seats[seat] = null;
        break;

      case 'add_bot': {
        if (!isSeat(target)) return;
        const occupant = this.players.get(this.seats[target]);
        if (occupant) {
          // Mid-game only: the host may replace someone who is away or idle.
          if (!this.game || occupant.isBot || occupant.id === this.ownerId) return;
          const bot = this._makeBot();
          this.seats[target] = bot.id;
          if (!occupant.connected) this.players.delete(occupant.id);
          this._system(`${bot.name} (bot) stepped in for {p:${occupant.id}}.`);
        } else {
          this.seats[target] = this._makeBot().id;
        }
        break;
      }

      case 'remove_bot':
        if (this.game || !isSeat(target) || !this.players.get(this.seats[target])?.isBot) return;
        this._vacate(target);
        break;

      case 'fill_bots':
        if (this.game) return;
        this._fillBots();
        break;

      case 'update_settings':
        if (this.game) {
          if (!Object.hasOwn(PACE, msg.botSpeed)) return fail('Return to the lobby to change rules.');
          this.settings.botSpeed = msg.botSpeed;
        } else {
          this._updateSettings(msg);
        }
        break;

      case 'start_game':
        if (this.game) return;
        if (this.seats.some((s) => !s)) return fail('Fill all 4 seats (or use Fill Bots) to start.');
        this._startGame();
        break;

      case 'rematch':
        if (this.game?.phase !== 'match_end') return;
        if (this.seats.some((s) => !s)) return fail('Fill all 4 seats first.');
        this._startGame();
        break;

      case 'return_lobby':
        if (!this.game) return;
        this.game = null;
        for (const p of [...this.players.values()]) {
          if (p.isBot || p.connected) continue;
          const i = this.seats.indexOf(p.id);
          if (i !== -1) this.seats[i] = null;
          this.players.delete(p.id);
        }
        this._system('The table returned to the lobby.');
        break;

      case 'next_round': {
        if (!this.game || (seat === -1 && !isHost)) return;
        const res = this.game.mode === '29' ? this.game.startNextHand() : this.game.startNextRound();
        if (!res.ok) return fail(res.error);
        this._fx({ type: 'sfx', sound: 'deal' });
        break;
      }

      case 'game_action':
        if (!this.game || seat === -1) return fail('You are not seated in an active game.');
        this._apply(seat, msg.action, from);
        return;

      default:
        return;
    }

    this.broadcast();
    this._schedule();
  }

  _updateSettings(msg) {
    const { g29, spectrum } = this.settings;
    if (msg.mode === '29' || msg.mode === 'spectrum') this.mode = msg.mode;
    if (Object.hasOwn(PACE, msg.botSpeed)) this.settings.botSpeed = msg.botSpeed;
    const a = msg.g29 || {};
    if ([4, 6, 8].includes(a.targetScore)) g29.targetScore = a.targetScore;
    if (typeof a.lastTrickBonus === 'boolean') g29.lastTrickBonus = a.lastTrickBonus;
    if (typeof a.allowDouble === 'boolean') g29.allowDouble = a.allowDouble;
    const b = msg.spectrum || {};
    if (b.variant === 'spades' || b.variant === 'callbreak') spectrum.variant = b.variant;
    if ([3, 5, 7].includes(b.totalRounds)) spectrum.totalRounds = b.totalRounds;
    if (typeof b.mustBeat === 'boolean') spectrum.mustBeat = b.mustBeat;
    if ([250, 500].includes(b.targetScore)) spectrum.targetScore = b.targetScore;
  }

  /* ---------- game flow ---------- */

  _startGame() {
    this.game = this.mode === '29'
      ? new Game29({ ...this.settings.g29 })
      : new GameSpectrum({ ...this.settings.spectrum });
    const label = this.mode === '29'
      ? '29'
      : (this.settings.spectrum.variant === 'spades' ? 'Spectrum Spades' : 'Spectrum Callbreak');
    this._system(`Started ${label}.`);
    this._fx({ type: 'sfx', sound: 'deal' });
  }

  _apply(seat, action, from = null) {
    const game = this.game;
    if (!game || !action || typeof action.type !== 'string') return;

    const calls = {
      bid: () => game.placeBid(seat, action.value),
      play: () => game.playCard(seat, action.cardId),
    };
    if (game.mode === '29') {
      Object.assign(calls, {
        redeal: () => game.redealZeroPoints(seat),
        trump: () => game.selectTrump(seat, action.suit),
        stake: () => game.callStake(seat, action.action),
        askTrump: () => game.askForTrump(seat),
        pair: () => game.declarePair(seat),
      });
    }
    const res = Object.hasOwn(calls, action.type) ? calls[action.type]() : { ok: false, error: 'Unknown action.' };
    if (!res.ok) {
      if (from) this.send(from, { type: 'error', message: res.error });
      return;
    }

    const sounds = { askTrump: 'trump', pair: 'pair', bid: 'bid', stake: 'double' };
    const sound = action.type === 'play' ? (res.trickComplete ? 'trick' : 'card') : sounds[action.type] || 'deal';
    this._fx({ type: 'sfx', sound });
    this.broadcast();
    this._schedule();
  }

  _schedule() {
    clearTimeout(this.timer);
    const game = this.game;
    if (!game) return;

    if (game.phase === 'trick_pause') {
      this.timer = setTimeout(() => {
        game.finishTrickPause();
        if (game.phase === 'round_end' || game.phase === 'match_end') {
          this._fx({ type: 'sfx', sound: game.phase === 'match_end' ? 'win' : 'round' });
        }
        this.broadcast();
        this._schedule();
      }, this.settings.botSpeed === 'fast' ? 850 : 1450);
      return;
    }
    if (game.phase === 'round_end' || game.phase === 'match_end') return;

    const seat = game.turn;
    const p = this.players.get(this.seats[seat]);
    if (!p || (!p.isBot && p.connected)) return;
    const wait = p.isBot ? 0 : Math.max(0, p.awayAt + this.awayMs - Date.now());
    this.timer = setTimeout(() => {
      const action = game.getBotAction(seat);
      if (action) this._apply(seat, action);
    }, wait + PACE[this.settings.botSpeed]);
  }

  destroy() {
    clearTimeout(this.timer);
  }

  /* ---------- output ---------- */

  snapshotFor(id) {
    const seats = this.seats.map((pid) => {
      const p = this.players.get(pid);
      return p ? { id: p.id, isBot: p.isBot, connected: p.connected, name: p.name, color: p.color } : null;
    });
    const mySeat = this.seats.indexOf(id);
    const spectators = [...this.players.values()]
      .filter((p) => !p.isBot && p.connected && !this.seats.includes(p.id))
      .map((p) => p.id);
    return {
      ownerId: this.ownerId,
      mode: this.mode,
      settings: this.settings,
      seats,
      spectators,
      mySeat,
      bots: Object.fromEntries([...this.players.values()].filter((p) => p.isBot).map((p) => [p.id, p.name])),
      chat: this.chat.slice(-30),
      // getView hides other hands and the unrevealed trump from this viewer.
      game: this.game ? this.game.getView(mySeat >= 0 ? mySeat : null) : null,
    };
  }

  _sendState(id) {
    this.send(id, { type: 'state', state: this.snapshotFor(id) });
  }

  _humans() {
    return [...this.players.values()].filter((p) => !p.isBot && p.connected);
  }

  broadcast() {
    for (const p of this._humans()) this._sendState(p.id);
  }

  _fx(msg) {
    for (const p of this._humans()) this.send(p.id, msg);
  }

  _tooSoon(id, kind, ms) {
    const key = `${id}:${kind}`;
    const now = Date.now();
    if (now - (this.lastSent.get(key) || 0) < ms) return true;
    this.lastSent.set(key, now);
    return false;
  }

  _push(entry) {
    this.messageCount += 1;
    this.chat.push({ n: this.messageCount, ...entry });
    if (this.chat.length > 60) this.chat.shift();
  }

  _system(text) {
    this._push({ kind: 'system', text });
  }
}
