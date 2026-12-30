import { renderCardFaceSVG, renderCardBackSVG, CARD_BACK_OPTIONS, SUIT_SYMBOL } from './card-art.js';
import { soundEngine } from './audio.js';
import { renderRulesHTML } from './rules.js';
import { Table, REACTIONS } from './host.js';
import { connect, sendTo, profileURL, EMBEDDED, SIMULATED } from './f4t.js';
import { morph, escapeHtml } from './dom.js';
import { store } from './store.js';

const TURN_PHASES = ['bidding', 'trump_select', 'stakes', 'playing'];
const $ = (id) => document.getElementById(id);
const compact = window.matchMedia('(max-width: 820px), (max-height: 620px)'); // large-print cards
const narrow = window.matchMedia('(max-width: 700px) and (orientation: portrait)'); // two-row hand

const ui = {
  me: { id: '', role: '' },
  participants: [],
  ready: false,
  table: null, // only set for the OWNER
  view: null, // latest state from the table
  lastChatN: 0,
  unread: 0,
  theme: store.get('fft_theme') || 'dark',
  deckBack: store.get('fft_deck') || 'fft-blue',
  pts: store.get('fft_pts_hint') !== '0',
  sidebar: window.innerWidth > 980,
  tab: 'chat',
  lastTrick: false,
  rulesTab: '29',
  confirm: null,
};

/* ==================== CONNECTION ==================== */

const ownerId = () => ui.participants.find((p) => p.role === 'OWNER')?.id;

function send(msg) {
  if (ui.table) ui.table.handle(ui.me.id, msg);
  else if (ui.view) sendTo(ownerId(), { app: 'fftcards', msg });
}

// Messages from the table, whether local (owner) or relayed (guest).
function receive(msg) {
  if (msg.type === 'state') {
    applyState(msg.state);
  } else if (msg.type === 'sfx') {
    soundEngine.play(msg.sound);
  } else if (msg.type === 'error') {
    toast(msg.message, 'error');
  } else if (msg.type === 'reaction') {
    showEmote(msg);
  }
}

// A guest must not be able to receive markup from another participant's browser.
function defang(value) {
  if (typeof value === 'string') return value.replace(/</g, '‹').replace(/>/g, '›').replace(/["`]/g, '”');
  if (Array.isArray(value)) return value.map(defang);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, defang(v)]));
  }
  return value;
}

let helloTimer = null;
function sayHello() {
  clearTimeout(helloTimer);
  if (ui.table || ui.view || !ui.ready) return;
  const owner = ownerId();
  if (owner) sendTo(owner, { app: 'fftcards', msg: { type: 'hello' } });
  helloTimer = setTimeout(sayHello, 2000);
}

function startSession() {
  ui.ready = true;
  if (ui.me.role === 'OWNER') {
    ui.table = new Table({
      ownerId: ui.me.id,
      send: (to, msg) => {
        if (to === ui.me.id) receive(msg);
        else sendTo(to, { app: 'fftcards', msg });
      },
    });
    ui.table.syncParticipants(ui.participants.map((p) => p.id));
    ui.table.broadcast();
  } else {
    sayHello();
  }
  render();
}

function startEmbedded() {
  connect({
    me: (me) => { ui.me = me; render(); },
    participants: (list) => {
      ui.participants = Array.isArray(list) ? list : [];
      if (ui.table) {
        ui.table.syncParticipants(ui.participants.map((p) => p.id));
      } else if (ui.ready && !ownerId()) {
        ui.view = null; // host closed the app
        sayHello();
        render();
      } else if (ui.ready && !ui.view) {
        sayHello();
      }
    },
    displayMode: (mode) => {
      const minimized = mode === 'MINIMIZED';
      document.body.classList.toggle('minimized', minimized);
      soundEngine.setMinimized(minimized);
    },
    ready: startSession,
    message: (from, data) => {
      if (data?.app !== 'fftcards' || !data.msg) return;
      if (ui.table) ui.table.handle(from, data.msg);
      else if (from === ownerId()) receive(defang(data.msg));
    },
  });
}

// Opened directly in a browser tab: a one-person preview against bots.
function startPreview() {
  ui.me = { id: 'you', role: 'OWNER' };
  ui.participants = [ui.me];
  document.body.classList.add('preview');
  startSession();
}

function applyState(state) {
  ui.view = state;
  const fresh = state.chat.filter((m) => m.n > ui.lastChatN);
  if (ui.lastChatN && fresh.some((m) => m.kind === 'user' && m.from !== ui.me.id)) {
    if (!ui.sidebar || ui.tab !== 'chat') ui.unread += fresh.filter((m) => m.kind === 'user').length;
    soundEngine.play('chat');
  }
  ui.lastChatN = state.chat.at(-1)?.n ?? ui.lastChatN;
  render();
}

/* ==================== PEOPLE ==================== */

// Humans are drawn by Free4Talk's profile iframe; this app never learns their names.
function who(id, { width = 92 } = {}) {
  if (id === ui.me.id) return '<span class="pname">You</span>';
  const bot = ui.view?.bots[id];
  if (bot) return `<span class="pname">${escapeHtml(bot)}</span>`;
  if (!EMBEDDED || SIMULATED) return `<span class="pname">P-${escapeHtml(String(id).slice(-4))}</span>`;
  const src = profileURL('name', id, {
    fontSize: '12px',
    fontWeight: '700',
    lineHeight: '16px',
    color: ui.theme === 'light' ? '#0F172A' : '#F1F5F9',
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
  });
  return `<span class="pname-frame" style="width:${width}px" data-key="n-${escapeHtml(id)}"><iframe src="${escapeHtml(src)}" sandbox="allow-scripts allow-same-origin" title="Player name" tabindex="-1"></iframe></span>`;
}

const whoSeat = (seat, opts) => {
  const p = ui.view.seats[seat];
  return p ? who(p.id, opts) : `<span class="pname">Seat ${seat + 1}</span>`;
};

function avatar(p, size, dot) {
  const corner = dot ? `<span class="status-corner ${dot}"></span>` : '';
  const style = `width:${size}px;height:${size}px`;
  if (!p.isBot && EMBEDDED && !SIMULATED) {
    const src = profileURL('avatar', p.id, { width: `${size}px`, height: `${size}px` });
    return `<span class="avatar-circle" style="${style}" data-key="a-${escapeHtml(p.id)}"><iframe src="${escapeHtml(src)}" sandbox="allow-scripts allow-same-origin" title="Player avatar" tabindex="-1"></iframe>${corner}</span>`;
  }
  const label = p.isBot ? p.name.slice(0, 2).toUpperCase() : (p.id === ui.me.id ? 'ME' : 'P');
  return `<span class="avatar-circle" style="${style};background:${escapeHtml(p.color || '#2563EB')};font-size:11px">${escapeHtml(label)}${corner}</span>`;
}

const systemText = (text) => escapeHtml(text).replace(/\{p:([^}]+)\}/g, (_, id) => who(id));
const signed = (n) => `${n >= 0 ? '+' : ''}${n}`;
const red = (suit) => suit === 'H' || suit === 'D';
const button = (cls, msg, label, extra = '') =>
  `<button type="button" class="${cls}" data-send="${escapeHtml(JSON.stringify(msg))}" ${extra}>${label}</button>`;
const act = (cls, action, label, extra) => button(cls, { type: 'game_action', action }, label, extra);

/* ==================== RENDER ==================== */

function render() {
  const v = ui.view;
  let notice = '';
  if (!v) {
    if (!ui.ready) notice = 'Connecting to Free4Talk…';
    else if (!ownerId()) notice = 'The host closed the card table. It resumes with a new match when they reopen it.';
    else notice = 'Waiting for the host’s table…';
  }
  $('notice').textContent = notice;
  $('notice').classList.toggle('hidden', !notice);
  $('roomView').classList.toggle('hidden', !v);
  renderMini();
  if (!v) return;

  const isHost = v.ownerId === ui.me.id;
  const g = v.game;
  $('modePill').textContent = v.mode === '29' ? '29' : (v.settings.spectrum.variant === 'spades' ? 'Spades' : 'Callbreak');
  $('roomSidebar').classList.toggle('collapsed', !ui.sidebar);
  $('unreadBadge').textContent = ui.unread;
  $('unreadBadge').classList.toggle('hidden', ui.unread <= 0);
  $('lobbyStage').classList.toggle('hidden', Boolean(g));
  $('gameStage').classList.toggle('hidden', !g);
  if (g) renderGame(v, g, isHost);
  else renderLobby(v, isHost);
  renderSidebar(v, isHost);
}

function renderMini() {
  const v = ui.view;
  const g = v?.game;
  const mine = g && v.mySeat >= 0 && TURN_PHASES.includes(g.phase) && g.turn === v.mySeat;
  $('miniView').classList.toggle('your-turn', Boolean(mine));
  $('miniView').textContent = !g ? '♠ Card table: in lobby' : (mine ? '♠ Your turn!' : '♠ Game in progress');
}

function renderLobby(v, isHost) {
  const { g29, spectrum } = v.settings;
  const is29 = v.mode === '29';
  const isSpades = spectrum.variant === 'spades';
  const teams = is29 || isSpades;

  $('lobbyModeBadge').textContent = is29 ? '29' : (isSpades ? 'Spades' : 'Callbreak');
  $('lobbyModeSub').textContent = teams ? 'Partners: 1 & 3 vs 2 & 4' : 'Solo free-for-all • ♠ trump';

  const filled = v.seats.filter(Boolean).length;
  $('fillBotsBtn').classList.toggle('hidden', !isHost);
  $('startGameBtn').classList.toggle('hidden', !isHost);
  $('hostOnlyNote').classList.toggle('hidden', isHost);
  $('startGameBtn').disabled = filled < 4;
  $('startGameBtn').textContent = filled < 4 ? `Start (${filled}/4)` : 'Start Game';

  document.querySelectorAll('[data-lobby-mode]').forEach((b) => {
    b.classList.toggle('active', b.dataset.lobbyMode === v.mode);
    b.disabled = !isHost;
  });
  $('settings29').classList.toggle('hidden', !is29);
  $('settingsSpectrum').classList.toggle('hidden', is29);
  $('optSpecRoundsWrap').classList.toggle('hidden', isSpades);
  $('optSpecTargetWrap').classList.toggle('hidden', !isSpades);
  const values = {
    opt29Target: g29.targetScore, opt29LastTrick: g29.lastTrickBonus, opt29AllowDouble: g29.allowDouble,
    optSpecVariant: spectrum.variant, optSpecRounds: spectrum.totalRounds, optSpecTarget: spectrum.targetScore,
    optSpecMustBeat: spectrum.mustBeat, optBotSpeed: v.settings.botSpeed,
  };
  for (const [id, value] of Object.entries(values)) {
    const el = $(id);
    if (el.type === 'checkbox') el.checked = value;
    else el.value = String(value);
    el.disabled = !isHost;
  }

  morph($('lobbySeats'), v.seats.map((p, i) => {
    const team = teams ? `team-${i % 2}` : '';
    const label = teams ? `Team ${i % 2 ? 'B' : 'A'}` : `Seat ${i + 1}`;
    if (!p) {
      return `<div class="lobby-seat-card pos-${i} ${team}" data-key="s${i}">
        <div class="seat-head"><span class="avatar-circle empty">+</span>
          <div class="seat-name-col"><div class="seat-name">Open seat ${i + 1}</div><div class="seat-sub">${label}</div></div></div>
        <div class="seat-btns">${button('btn btn-primary', { type: 'take_seat', seat: i }, 'Sit here')}
          ${isHost ? button('btn btn-outline', { type: 'add_bot', seat: i }, '+ Bot') : ''}</div></div>`;
    }
    const isMe = p.id === ui.me.id;
    const btns = [
      isMe ? button('btn btn-ghost', { type: 'stand_up' }, 'Stand') : '',
      !isMe && (p.isBot || (isHost && v.mySeat >= 0)) ? button('btn btn-outline', { type: 'take_seat', seat: i }, 'Swap') : '',
      p.isBot && isHost ? button('btn btn-ghost', { type: 'remove_bot', seat: i }, 'Remove') : '',
    ].join('');
    return `<div class="lobby-seat-card pos-${i} ${team} ${isMe ? 'is-me' : ''}" data-key="s${i}">
      <div class="seat-head">${avatar(p, 34, p.isBot ? 'fft-dot-blue' : 'fft-dot-green')}
        <div class="seat-name-col"><div class="seat-name">${who(p.id)}${p.id === v.ownerId ? ' 👑' : ''}</div>
          <div class="seat-sub">${label}${p.isBot ? ' • Bot' : ''}</div></div></div>
      <div class="seat-btns">${btns}</div></div>`;
  }).join(''));

  $('spectatorBar').classList.toggle('hidden', !v.spectators.length);
  morph($('spectatorBar'), `<span>Watching: </span>${v.spectators.map((id) => who(id)).join(' ')}`);
}

function renderGame(v, g, isHost) {
  const is29 = g.mode === '29';
  const mySeat = v.mySeat;
  const isSpades = !is29 && g.options.variant === 'spades';
  const relPos = (seat) => (seat - Math.max(mySeat, 0) + 4) % 4; // 0 bottom, 1 right, 2 top, 3 left

  $('togglePtsBtn').classList.toggle('hidden', !is29);
  $('togglePtsBtn').classList.toggle('active', ui.pts);
  $('hostLobbyBtn').classList.toggle('hidden', !isHost);
  $('lastTrickBtn').disabled = !g.lastTrick;

  let hud;
  if (is29) {
    const bid = g.bidWinner === null ? '' :
      `<span class="hud-chip">Bid <strong>${g.effectiveBid ?? g.currentBid}</strong>${g.stakes > 1 ? ` • ${g.stakes}×` : ''} ${whoSeat(g.bidWinner, { width: 70 })}</span>`;
    const trump = g.trumpRevealed && g.trumpSuit
      ? `<span class="hud-chip trump-chip is-trump">Trump <strong class="${red(g.trumpSuit) ? 'suit-is-red' : ''}">${SUIT_SYMBOL[g.trumpSuit]}</strong></span>`
      : (g.trumpHidden ? '<span class="hud-chip trump-chip is-trump">Trump hidden</span>' : '');
    hud = [0, 1].map((t) => `<span class="hud-chip team-${t ? 'b' : 'a'}">Team ${t ? 'B' : 'A'} <strong>${g.teamPoints[t]}</strong> pts <small>(${signed(g.teamScores[t])})</small></span>`).join('') + bid + trump;
  } else if (isSpades) {
    hud = [0, 1].map((t) => `<span class="hud-chip team-${t ? 'b' : 'a'}">Team ${t ? 'B' : 'A'} <strong>${g.scores[t]}</strong> <small>(bags ${g.bags[t]})</small></span>`).join('') +
      `<span class="hud-chip trump-chip">Rd ${g.roundNumber} • ♠</span>`;
  } else {
    hud = `<span class="hud-chip trump-chip">Round <strong>${g.roundNumber}/${g.totalRounds}</strong> • ♠</span><span class="hud-chip">Tricks <strong>${g.tricksPlayed}/13</strong></span>`;
  }
  morph($('hudScores'), hud);
  morph($('hudStatus'), statusHTML(v, g));

  const slots = ['seatBottom', 'seatRight', 'seatTop', 'seatLeft'];
  const bySlot = ['', '', '', ''];
  v.seats.forEach((p, i) => {
    if (!p) return;
    const rel = relPos(i);
    if (rel === 0 && mySeat >= 0) return; // your own seat is the badge
    const turn = TURN_PHASES.includes(g.phase) && g.turn === i;
    const won = g.phase === 'trick_pause' && g.trickWinnerSeat === i;
    const takeOver = mySeat < 0 && (p.isBot || !p.connected)
      ? button('pill-btn take-btn', { type: 'take_seat', seat: i }, 'Sit') : '';
    const dot = !p.connected ? 'fft-dot-gray' : (turn ? 'fft-dot-green pulse' : (p.isBot ? 'fft-dot-blue' : 'fft-dot-green'));
    const team = is29 || isSpades ? `team-${i % 2}` : '';
    bySlot[rel] = `<div class="opp-card ${team} ${turn ? 'active-turn' : ''} ${won ? 'trick-winner' : ''}" data-key="s${i}">
        ${avatar(p, 30, dot)}
        <div class="opp-meta"><div class="opp-name">${who(p.id, { width: 62 })}</div>
          <div class="opp-stats">${p.connected ? seatStat(g, i) : 'Away'}</div></div>
      </div>${takeOver}`;
  });
  slots.forEach((id, rel) => morph($(id), bySlot[rel]));

  morph($('trickCards'), g.currentTrick.map((e) => {
    const win = g.phase === 'trick_pause' && g.trickWinnerSeat === e.seat;
    return `<div class="played-card rel-${relPos(e.seat)} ${win ? 'winner-glow' : ''}" data-key="t${e.seat}-${e.card.id}">
      ${renderCardFaceSVG(e.card, { showPoints29: is29 && ui.pts, cardIdSuffix: `tr-${e.seat}`, large: compact.matches })}</div>`;
  }).join(''));

  // Special actions live in the trump corner, so they never take room from the played cards
  const mine = mySeat >= 0 && g.turn === mySeat && g.phase === 'playing';
  const special = !(is29 && mine) ? ''
    : (g.canAskTrump ? act('slot-btn gold', { type: 'askTrump' }, 'Reveal trump') : '')
      + (g.canDeclarePair ? act('slot-btn emerald', { type: 'pair' }, 'Declare pair') : '');
  const showSlot = is29 && (g.trumpHidden || g.trumpSuit);
  $('trumpSlot').classList.toggle('hidden', !showSlot);
  $('trumpSlot').classList.toggle('has-action', Boolean(special));
  morph($('trumpSlot'), !showSlot ? '' : special || (g.trumpSuit
    ? `<div class="trump-slot-suit" style="color:${red(g.trumpSuit) ? '#BE123C' : '#0F172A'}">${SUIT_SYMBOL[g.trumpSuit]}</div><span>${g.trumpRevealed ? 'Trump' : 'Secret'}</span>`
    : `<div class="trump-slot-card">${renderCardBackSVG(ui.deckBack, 'tslot')}</div><span>Hidden</span>`));

  renderLastTrick(g);
  renderDock(g, mySeat);
  renderOverlay(v, g, isHost);
  renderHand(v, g);
}

// One short line per seat: bid state in 29, tricks won / called in Spectrum.
function seatStat(g, i) {
  if (g.mode !== '29') {
    const call = g.bids[i] === null ? '…' : (g.bids[i] || 'Nil');
    return `Won ${g.tricksWon[i]}/${call}`;
  }
  if (g.bidWinner === i) return `Bid ${g.effectiveBid ?? g.currentBid}`;
  if (g.phase === 'bidding' && g.passed[i]) return 'Passed';
  return `Team ${i % 2 ? 'B' : 'A'}`;
}

// Humans are named by where they sit on your screen; their names are on the seat itself.
function seatLabel(seat) {
  const v = ui.view;
  const p = v.seats[seat];
  if (p?.id === ui.me.id) return 'You';
  if (p?.isBot) return escapeHtml(p.name);
  const rel = (seat - Math.max(v.mySeat, 0) + 4) % 4;
  const teams = v.game.mode === '29' || v.game.options.variant === 'spades';
  if (rel === 2 && teams && v.mySeat >= 0) return 'Partner';
  return `${['Bottom', 'Right', 'Top', 'Left'][rel]} player`;
}

function statusHTML(v, g) {
  if (g.phase === 'trick_pause') return g.trickWinnerSeat === v.mySeat ? 'You win the trick!' : `${seatLabel(g.trickWinnerSeat)} wins the trick!`;
  if (g.phase === 'round_end') return 'Hand complete!';
  if (g.phase === 'match_end') return 'Match complete!';
  const mine = g.turn === v.mySeat;
  const seat = g.phase === 'trump_select' ? g.bidWinner : g.turn;
  const them = seatLabel(seat);
  if (g.phase === 'bidding') return mine ? (g.mode === '29' ? 'Your turn to bid or pass' : 'Your turn to call tricks') : `${them} is bidding…`;
  if (g.phase === 'trump_select') return mine ? 'Choose your hidden trump' : `${them} is picking the trump…`;
  if (g.phase === 'stakes') return mine ? (g.stakesStage === 'double' ? 'Double or continue?' : 'Redouble or continue?') : `${them} may raise the stakes…`;
  const lead = g.leadSuit ? ` • Lead ${SUIT_SYMBOL[g.leadSuit]}` : '';
  return `${mine ? 'Your turn' : `${them} to play`}${lead}`;
}

function renderDock(g, mySeat) {
  let html = '';
  const mine = mySeat >= 0 && g.turn === mySeat;
  const block = (title, buttons = '') =>
    `<div class="action-dock-title">${title}</div>${buttons ? `<div class="action-dock-row">${buttons}</div>` : ''}`;

  if (mine && g.mode === '29') {
    if (g.phase === 'bidding') {
      const start = Math.max(16, g.currentBid + 1);
      let btns = '';
      for (let b = start; b <= Math.min(g.maxBid, start + 7); b++) btns += act('chip-btn', { type: 'bid', value: b }, b);
      if (start + 7 < g.maxBid) btns += act('chip-btn', { type: 'bid', value: g.maxBid }, g.maxBid);
      btns += act('chip-btn danger', { type: 'bid', value: 'pass' }, 'Pass');
      if (g.canRedealZero) btns += act('chip-btn gold', { type: 'redeal' }, 'Redeal (0 pts)');
      html = block(`Your bid (${g.currentBid ? `current ${g.currentBid}` : 'opens at 16'})`, btns);
    } else if (g.phase === 'trump_select') {
      html = block('Choose the hidden trump', ['S', 'H', 'C', 'D'].map((s) =>
        act(`chip-btn ${red(s) ? 'suit-red' : 'suit-black'}`, { type: 'trump', suit: s }, `${SUIT_SYMBOL[s]}`)).join(''));
    } else if (g.phase === 'stakes') {
      const dbl = g.stakesStage === 'double';
      html = block(dbl ? 'Raise the stakes?' : 'Opponents doubled. Redouble?',
        act(`chip-btn ${dbl ? 'danger' : 'gold'}`, { type: 'stake', action: dbl ? 'double' : 'redouble' }, dbl ? 'Double (2×)' : 'Redouble (4×)') +
        act('chip-btn', { type: 'stake', action: 'pass' }, 'Continue'));
    }
  } else if (mine && g.phase === 'bidding') {
    const spades = g.options.variant === 'spades';
    let btns = '';
    for (let b = spades ? 0 : 1; b <= 13; b++) btns += act(`chip-btn ${b ? '' : 'gold'}`, { type: 'bid', value: b }, b || 'Nil');
    html = block(`Call your tricks${spades ? ' (Nil = ±100)' : ''}`, btns);
  }
  morph($('actionDock'), html);
  $('actionDock').classList.toggle('hidden', !html);
}

function renderOverlay(v, g, isHost) {
  const over = g.phase === 'round_end' || g.phase === 'match_end';
  $('roundOverlay').classList.toggle('hidden', !over);
  if (!over) return morph($('roundOverlay'), '');

  const end = g.phase === 'match_end';
  const r = g.roundResult;
  const team = (t) => `Team ${t ? 'B' : 'A'}`;
  const tone = (n) => (n >= 0 ? 'summary-pos' : 'summary-neg');
  let title;
  let sub;
  let head;
  let rows;
  if (g.mode === '29') {
    title = end ? `🏆 ${team(g.matchWinner)} wins!` : `${team(r.bidderTeam)} ${r.success ? 'made the bid!' : 'was set!'}`;
    sub = `${team(r.bidderTeam)} took ${r.teamPoints[r.bidderTeam]} of ${r.effectiveBid} • Trump ${SUIT_SYMBOL[r.trumpSuit]} • ${r.stakes}×`;
    head = ['Team', 'Card pts', 'Tricks', 'Game'];
    rows = [0, 1].map((t) => [team(t), r.teamPoints[t], r.teamTricks[t], signed(r.teamScores[t])]);
  } else if (g.options.variant === 'spades') {
    title = end ? `🏆 ${team(g.matchWinner)} wins!` : `Round ${r.roundNumber} complete`;
    sub = 'Spades standings';
    head = ['Team', 'Round', 'Bags', 'Total'];
    rows = [0, 1].map((t) => [team(t), `<span class="${tone(r.roundDeltas[t])}">${signed(r.roundDeltas[t])}</span>`, r.bags[t], r.scores[t]]);
  } else {
    title = end ? `🏆 ${g.matchWinner === v.mySeat ? 'You win!' : `${whoSeat(g.matchWinner)} wins!`}` : `Round ${r.roundNumber} of ${g.totalRounds}`;
    sub = end ? 'Final standings' : 'Ready for the next round?';
    head = ['Player', 'Tricks', 'Round', 'Total'];
    rows = [0, 1, 2, 3].map((s) => [whoSeat(s), `${r.tricksWon[s]} / ${r.bids[s]}`,
      `<span class="${tone(r.roundDeltas[s])}">${signed(r.roundDeltas[s].toFixed(1) * 1)}</span>`, r.scores[s].toFixed(1)]);
  }
  const table = `<table class="summary-table"><thead><tr>${head.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map((row) => `<tr>${row.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  let next = '';
  if (end) next = isHost ? button('btn btn-primary', { type: 'rematch' }, 'Play again') : '<span class="muted">Waiting for the host…</span>';
  else if (v.mySeat >= 0 || isHost) next = button('btn btn-primary', { type: 'next_round' }, 'Next hand');
  morph($('roundOverlay'), `<div class="summary-card"><h3>${title}</h3><div class="sub">${sub}</div>${table}
    <div class="summary-actions">${next}${isHost ? button('btn btn-outline', { type: 'return_lobby' }, 'Lobby') : ''}</div></div>`);
}

function renderHand(v, g) {
  const mySeat = v.mySeat;
  const me = v.seats[mySeat];
  const myTurn = mySeat >= 0 && TURN_PHASES.includes(g.phase) && g.turn === mySeat;
  $('selfBadge').classList.toggle('active-turn', myTurn);
  morph($('selfBadge'), `${me ? avatar(me, 30) : ''}<div class="opp-meta"><div class="opp-name">${me ? 'You' : 'Watching'}</div>
    <div class="opp-stats">${me ? seatStat(g, mySeat) : 'Tap Sit'}</div></div>`);

  const hand = g.myHand || [];
  const valid = new Set(g.validCards || []);
  const canPlay = myTurn && g.phase === 'playing';
  const rows = narrow.matches && hand.length > 6 ? 2 : 1;
  const per = Math.ceil(hand.length / rows);
  const area = $('myHandArea');
  area.style.setProperty('--per', Math.max(per, 4)); // keeps the last few cards a steady size
  area.style.setProperty('--gaps', Math.max(per, 4) - 1);

  const cardHTML = (card) => {
    const playable = canPlay && valid.has(card.id);
    const cls = canPlay ? (playable ? 'playable' : 'disabled') : 'idle';
    const msg = playable ? `data-send="${escapeHtml(JSON.stringify({ type: 'game_action', action: { type: 'play', cardId: card.id } }))}"` : 'aria-disabled="true"';
    return `<button type="button" class="hand-card-btn ${cls}" data-key="${card.id}" ${msg} title="${card.rank}${SUIT_SYMBOL[card.suit]}">
      ${renderCardFaceSVG(card, { showPoints29: g.mode === '29' && ui.pts, cardIdSuffix: `hd-${card.id}`, large: compact.matches })}</button>`;
  };
  morph(area, Array.from({ length: hand.length ? rows : 0 }, (_, r) =>
    `<div class="hand-row">${hand.slice(r * per, (r + 1) * per).map(cardHTML).join('')}</div>`).join(''));
}

function renderLastTrick(g) {
  const open = ui.lastTrick && g.lastTrick;
  $('lastTrickModal').classList.toggle('hidden', !open);
  if (!open) return;
  const lt = g.lastTrick;
  morph($('lastTrickModal'), `<div class="lt-head"><span>Won by ${whoSeat(lt.winner)}${lt.points !== undefined ? ` (+${lt.points})` : ''}</span>
      <button type="button" class="icon-btn" data-ui="closeLastTrick">✕</button></div>
    <div class="lt-row">${lt.cards.map((c) => `<div class="lt-card-wrap" data-key="l${c.seat}">
      <div class="lt-card ${c.seat === lt.winner ? 'lt-win' : ''}">${renderCardFaceSVG(c.card, { cardIdSuffix: `lt-${c.seat}` })}</div>
      ${whoSeat(c.seat, { width: 48 })}</div>`).join('')}</div>`);
}

function renderSidebar(v, isHost) {
  document.querySelectorAll('[data-sb-tab]').forEach((b) => b.classList.toggle('active', b.dataset.sbTab === ui.tab));
  for (const tab of ['chat', 'scores', 'room']) {
    $(`sbPanel-${tab}`).classList.toggle('hidden', ui.tab !== tab);
  }

  if (!ui.sidebar) return; // no profile iframes for a closed panel
  const box = $('chatMessages');
  const atBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 40;
  morph(box, v.chat.map((m) => (m.kind === 'system'
    ? `<div class="chat-msg-sys" data-key="m${m.n}">${systemText(m.text)}</div>`
    : `<div class="chat-msg-user" data-key="m${m.n}"><div class="chat-bubble-body"><strong>${who(m.from, { width: 150 })}</strong><span>${escapeHtml(m.text)}</span></div></div>`)).join(''));
  if (atBottom) box.scrollTop = box.scrollHeight;

  const g = v.game;
  let scores = '<div class="empty-state"><p>Waiting to deal</p><span>Scores appear once a game starts.</span></div>';
  if (g) {
    let body;
    if (g.mode === '29') {
      const target = g.options.targetScore;
      body = [0, 1].map((t) => {
        const s = g.teamScores[t];
        const pips = Array.from({ length: target }, (_, i) => `<span class="pip-dot ${s >= i + 1 ? 'pos' : (s <= -(i + 1) ? 'neg' : '')}"></span>`).join('');
        return `<div class="score-card-box"><h4>Team ${t ? 'B (seats 2 & 4)' : 'A (seats 1 & 3)'}: <strong>${signed(s)}</strong> / ±${target}</h4><div class="pip-track">${pips}</div></div>`;
      }).join('');
    } else if (g.options.variant === 'spades') {
      body = `<div class="score-card-box">${[0, 1].map((t) => `<h4>Team ${t ? 'B' : 'A'}: <strong>${g.scores[t]}</strong> (${g.bags[t]} bags)</h4>`).join('')}</div>`;
    } else {
      body = `<div class="score-card-box">${[0, 1, 2, 3].map((s) => `<h4>${whoSeat(s)}: <strong>${g.scores[s].toFixed(1)}</strong></h4>`).join('')}</div>`;
    }
    scores = `${body}<div class="score-card-box"><h4>Recent play</h4>${g.events.slice(-6).reverse().map((e) => `<div class="event-line">${escapeHtml(e.text)}</div>`).join('')}</div>`;
  }
  morph($('scoreboardContent'), scores);

  const rows = v.seats.map((p, i) => {
    if (!p) return '';
    const replace = isHost && g && !p.isBot && p.id !== v.ownerId
      ? `<button type="button" class="pill-btn" data-ui="replace" data-seat="${i}">Swap in bot</button>` : '';
    return `<div class="member-row" data-key="s${i}"><span class="member-name">Seat ${i + 1}: ${who(p.id)}${p.id === v.ownerId ? ' 👑' : ''}${p.connected ? '' : ' (away)'}</span>${replace}</div>`;
  }).join('');
  morph($('roomPanelContent'), `<div class="score-card-box"><h4>Table</h4>${rows}
      ${v.spectators.map((id) => `<div class="member-row" data-key="w${escapeHtml(id)}"><span class="member-name">Watching: ${who(id)}</span></div>`).join('')}</div>
    <div class="score-card-box"><p class="hint-text">Friends join by opening this app in the same Free4Talk room. The host’s app must stay open.</p></div>`);
}

/* ==================== CHROME ==================== */

function toast(message, kind = 'info') {
  const el = document.createElement('div');
  el.className = `toast ${kind}`;
  el.textContent = message || 'Something went wrong.';
  $('toastStack').appendChild(el);
  setTimeout(() => el.remove(), 3000);
}

function showEmote(msg) {
  if (!ui.view?.game) return;
  const mySeat = Math.max(ui.view.mySeat, 0);
  const pos = msg.seat === null ? 2 : (msg.seat - mySeat + 4) % 4;
  const el = document.createElement('div');
  el.className = `floating-emote pos-${pos}`;
  el.innerHTML = `<span>${escapeHtml(msg.emoji)}</span><small>${who(msg.from, { width: 70 })}</small>`;
  $('emoteLayer').appendChild(el);
  setTimeout(() => el.remove(), 2250);
}

// window.confirm() is often blocked inside sandboxed iframes.
function ask(text, onYes) {
  ui.confirm = onYes;
  $('confirmText').textContent = text;
  $('confirmModal').classList.remove('hidden');
}

function applyTheme() {
  document.documentElement.dataset.theme = ui.theme;
  $('themeToggleBtn').textContent = ui.theme === 'light' ? '🌙' : '☀️';
}

function renderDeckMenu() {
  morph($('deckPickerMenu'), CARD_BACK_OPTIONS.map((o) =>
    `<button type="button" class="deck-opt ${ui.deckBack === o.id ? 'active' : ''}" data-ui="deck" data-deck="${o.id}">${renderCardBackSVG(o.id, `pick-${o.id}`)}<span>${o.label}</span></button>`).join(''));
}

function openRules() {
  $('rulesModalBody').innerHTML = renderRulesHTML(ui.rulesTab);
  $('rulesModal').classList.remove('hidden');
}

const actions = {
  theme: () => { ui.theme = ui.theme === 'light' ? 'dark' : 'light'; store.set('fft_theme', ui.theme); applyTheme(); render(); },
  mute: () => { $('muteBtn').textContent = soundEngine.toggleMute() ? '🔇' : '🔊'; },
  rules: () => { ui.rulesTab = ui.view?.mode || '29'; openRules(); },
  closeRules: () => $('rulesModal').classList.add('hidden'),
  reactMenu: () => $('quickReactBar').classList.toggle('hidden'),
  deckMenu: () => $('deckPickerMenu').classList.toggle('hidden'),
  deck: (el) => { ui.deckBack = el.dataset.deck; store.set('fft_deck', ui.deckBack); renderDeckMenu(); $('deckPickerMenu').classList.add('hidden'); render(); },
  sidebar: () => { ui.sidebar = !ui.sidebar; if (ui.sidebar && ui.tab === 'chat') ui.unread = 0; render(); },
  pts: () => { ui.pts = !ui.pts; store.set('fft_pts_hint', ui.pts ? '1' : '0'); render(); },
  lastTrick: () => { ui.lastTrick = !ui.lastTrick; render(); },
  closeLastTrick: () => { ui.lastTrick = false; render(); },
  lobby: () => ask('Return everyone to the lobby? The current match will be lost.', () => send({ type: 'return_lobby' })),
  replace: (el) => ask('Let a bot take over this seat?', () => send({ type: 'add_bot', seat: Number(el.dataset.seat) })),
  confirmYes: () => { $('confirmModal').classList.add('hidden'); ui.confirm?.(); ui.confirm = null; },
  confirmNo: () => { $('confirmModal').classList.add('hidden'); ui.confirm = null; },
};

function wireEvents() {
  document.addEventListener('click', (e) => {
    if (!e.target.closest('.deck-picker-wrap')) $('deckPickerMenu').classList.add('hidden');
    if (!e.target.closest('[data-ui="reactMenu"]')) $('quickReactBar').classList.add('hidden');
    const sender = e.target.closest('[data-send]');
    if (sender) return send(JSON.parse(sender.dataset.send));
    const local = e.target.closest('[data-ui]');
    if (local) return actions[local.dataset.ui]?.(local);
    const rulesTab = e.target.closest('[data-rules-tab]');
    if (rulesTab) { ui.rulesTab = rulesTab.dataset.rulesTab; return openRules(); }
    const sbTab = e.target.closest('[data-sb-tab]');
    if (sbTab) { ui.tab = sbTab.dataset.sbTab; if (ui.tab === 'chat') ui.unread = 0; return render(); }
    const mode = e.target.closest('[data-lobby-mode]');
    if (mode) return send({ type: 'update_settings', mode: mode.dataset.lobbyMode });
    if (e.target === $('rulesModal')) actions.closeRules();
  });

  const setting = (id, build) => $(id).addEventListener('change', (e) => send({ type: 'update_settings', ...build(e.target) }));
  setting('opt29Target', (el) => ({ g29: { targetScore: Number(el.value) } }));
  setting('opt29LastTrick', (el) => ({ g29: { lastTrickBonus: el.checked } }));
  setting('opt29AllowDouble', (el) => ({ g29: { allowDouble: el.checked } }));
  setting('optSpecVariant', (el) => ({ spectrum: { variant: el.value, mustBeat: el.value !== 'spades' } }));
  setting('optSpecRounds', (el) => ({ spectrum: { totalRounds: Number(el.value) } }));
  setting('optSpecTarget', (el) => ({ spectrum: { targetScore: Number(el.value) } }));
  setting('optSpecMustBeat', (el) => ({ spectrum: { mustBeat: el.checked } }));
  setting('optBotSpeed', (el) => ({ botSpeed: el.value }));

  $('chatForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const text = $('chatInput').value.trim();
    if (!text) return;
    send({ type: 'chat', text });
    $('chatInput').value = '';
  });
}

applyTheme();
document.body.classList.toggle('embedded', EMBEDDED);
compact.addEventListener('change', render);
narrow.addEventListener('change', render);
renderDeckMenu();
morph($('quickReactBar'), Object.entries(REACTIONS).map(([key, emoji]) =>
  button('react-btn', { type: 'reaction', reaction: key }, emoji, `title="${key}"`)).join(''));
$('muteBtn').textContent = soundEngine.muted ? '🔇' : '🔊';
wireEvents();
render();
if (EMBEDDED) startEmbedded();
else startPreview();
