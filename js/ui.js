// Everything around the board: the caption, the two sheets (games and settings) and toasts.

import { LEVEL_NAMES } from './ai.js';
import { DRAW, WHITE, opponent } from './engine.js';
import { t, timeAgo } from './i18n.js';
import { BOARDS } from './store.js';

const TOAST_MS = 2200;
const ARMED_MS = 2500;
const THEME_COLORS = { light: '#f2f2f0', dark: '#161719' };

const ICONS = {
  share: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V4M8 7.5L12 3.5l4 4M6 11.5H5.5A1.5 1.5 0 0 0 4 13v6a1.5 1.5 0 0 0 1.5 1.5h13A1.5 1.5 0 0 0 20 19v-6a1.5 1.5 0 0 0-1.5-1.5H18"/></svg>',
  remove: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h14M10 4h4M7 7l.8 11.2A2 2 0 0 0 9.8 20h4.4a2 2 0 0 0 2-1.8L17 7M10.5 11v5M13.5 11v5"/></svg>',
};

const $ = (id) => document.getElementById(id);

let actions = null;
let toastTimer = null;

// actions: newOnlineGame(), newAiGame(level), openGame(id), shareGame(id), removeGame(id),
//          refreshGames(), invite(), rename(alias), restyle({ appearance | board })
export function init(handlers) {
  actions = handlers;
  buildSwatches();

  each('[data-open]', (button) => {
    button.addEventListener('click', () => toggleSheet(button.getAttribute('data-open')));
  });
  each('[data-close]', (control) => control.addEventListener('click', closeSheets));
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') closeSheets();
  });

  $('opponent').addEventListener('click', () => {
    if ($('opponent').classList.contains('is-action')) actions.invite();
  });
  $('new-online').addEventListener('click', () => {
    closeSheets();
    actions.newOnlineGame();
  });
  $('levels').addEventListener('click', (event) => {
    const level = event.target.getAttribute('data-level');
    if (LEVEL_NAMES.indexOf(level) === -1) return;
    closeSheets();
    actions.newAiGame(level);
  });
  $('game-list').addEventListener('click', onGameListClick);
  $('game-list').setAttribute('data-empty', t('noGames'));

  $('alias').addEventListener('change', () => actions.rename($('alias').value.trim()));
  $('alias').addEventListener('keydown', (event) => {
    if (event.key === 'Enter') $('alias').blur();
  });
  $('appearance').addEventListener('click', (event) => {
    const appearance = event.target.getAttribute('data-value');
    if (appearance) actions.restyle({ appearance });
  });
  $('boards').addEventListener('click', (event) => {
    const swatch = event.target.closest('.swatch');
    if (swatch) actions.restyle({ board: swatch.getAttribute('data-value') });
  });
}

// --- Caption below the board --------------------------------------------------

// Shows who I am playing against, whose turn it is and how the game stands.
export function showGame(game, connected) {
  const rival = $('opponent');
  const top = game ? opponent(game.me || WHITE) : null;
  rival.textContent = '';
  rival.classList.remove('is-action');

  if (!game) {
    // an empty board: games are started from the Games sheet
  } else if (game.mode === 'online' && game.host && !game.players.b) {
    rival.classList.add('is-action');
    rival.innerHTML = ICONS.share;
    rival.appendChild(document.createTextNode(t('invite')));
  } else if (game.me) { // spectators only get the status line
    if (game.mode === 'online' && game.players[top]) {
      rival.appendChild(element('i', 'presence' + (game.players[top].online ? ' is-online' : '')));
    }
    rival.appendChild(document.createTextNode(seatName(game, top)));
  }

  $('status').textContent = game ? statusText(game, connected) : '';
  $('frame').setAttribute('data-turn', !game || game.state.winner ? '' : game.state.turn === top ? 'top' : 'bottom');
}

// The name shown for the player sitting on a seat.
function seatName(game, seat) {
  if (game.mode === 'ai') return t('ai') + ' · ' + t(game.level);
  const player = game.players[seat];
  if (player && player.alias) return player.alias;
  if (game.me) return player ? t('opponent') : '';
  return t(seat === WHITE ? 'white' : 'black');
}

function statusText(game, connected) {
  const state = game.state;
  const waiting = game.mode === 'online' && !game.players.b;
  if (connected === false && game.mode === 'online') return t('connecting');
  if (state.winner === DRAW) return t('draw');
  if (state.winner && game.me) return t(state.winner === game.me ? 'youWon' : 'youLost');
  if (state.winner) return t('winnerIs', { name: seatName(game, state.winner) });
  if (waiting) return t('waiting');
  if (state.turn === game.me) return t('yourTurn');
  if (game.mode === 'ai') return t('thinking');
  if (game.me) return t('theirTurn');
  return t('spectator') + ' · ' + t('turnOf', { name: seatName(game, state.turn) });
}

// True when the game is only waiting for my move.
export function isMyTurn(game) {
  const ready = game.mode === 'ai' || Boolean(game.players.b);
  return ready && !game.state.winner && game.state.turn === game.me;
}

// True when a friend is waiting for my move.
export function isAwaitingMe(game) {
  return game.mode === 'online' && isMyTurn(game);
}

// --- Sheets -------------------------------------------------------------------

function toggleSheet(name) {
  if ($(name).classList.contains('is-open')) closeSheets();
  else openSheet(name);
}

export function openSheet(name) {
  closeSheets();
  if (name === 'games') actions.refreshGames();
  $(name).classList.add('is-open');
  $(name).setAttribute('aria-hidden', 'false');
}

export function closeSheets() {
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  each('.overlay', (overlay) => {
    overlay.classList.remove('is-open');
    overlay.setAttribute('aria-hidden', 'true');
  });
}

// --- Games sheet ----------------------------------------------------------------

export function showGames(games, currentId) {
  const list = $('game-list');
  list.textContent = '';
  games.forEach((game) => {
    const item = element('li', 'row game');
    item.setAttribute('data-id', game.id);
    item.classList.toggle('is-current', game.id === currentId);
    item.classList.toggle('is-waiting-for-me', isAwaitingMe(game));

    const open = element('button', 'game__open');
    const text = element('span', 'game__text');
    text.appendChild(element('strong', '', gameTitle(game)));
    text.appendChild(element('small', '', statusText(game)));
    const playedAt = lastMoveTime(game);
    if (playedAt) text.appendChild(element('small', '', t('lastMove', { when: timeAgo(playedAt) })));
    open.appendChild(element('i', 'game__mark'));
    open.appendChild(text);
    open.setAttribute('data-action', 'open');
    item.appendChild(open);

    if (game.mode === 'online' && game.host && !game.players.b) item.appendChild(iconButton('share'));
    item.appendChild(iconButton('remove'));
    list.appendChild(item);
  });
}

// When the last move was made; games saved before this was recorded fall back to
// the last time their board changed on this device.
function lastMoveTime(game) {
  return game.playedAt || (game.state.lastMove ? game.updatedAt : null);
}

function gameTitle(game) {
  const name = seatName(game, opponent(game.me || WHITE));
  if (game.mode === 'ai') return name;
  if (!game.me && game.players.w) return seatName(game, WHITE) + ' – ' + seatName(game, opponent(WHITE));
  return name || t('opponent');
}

function iconButton(action) {
  const button = element('button', 'icon-button');
  button.innerHTML = ICONS[action];
  button.setAttribute('data-action', action);
  button.setAttribute('aria-label', t(action));
  return button;
}

function onGameListClick(event) {
  const control = event.target.closest('[data-action]');
  if (!control) return;
  const id = control.closest('.game').getAttribute('data-id');
  const action = control.getAttribute('data-action');

  if (action === 'share') return actions.shareGame(id);
  if (action === 'open') {
    closeSheets();
    return actions.openGame(id);
  }
  // Deleting takes two taps: the first one arms the button.
  if (control.classList.contains('is-armed')) return actions.removeGame(id);
  control.classList.add('is-armed');
  control.textContent = t('confirmRemove');
  setTimeout(() => {
    control.classList.remove('is-armed');
    control.innerHTML = ICONS.remove;
  }, ARMED_MS);
}

// A dot on the Games button: another game is waiting for my move.
export function showBadge(visible) {
  $('badge').hidden = !visible;
}

// --- Settings sheet ---------------------------------------------------------------

export function showSettings(settings) {
  const root = document.documentElement;
  root.setAttribute('data-appearance', settings.appearance);
  root.setAttribute('data-board', settings.board);
  setMeta('theme-color', THEME_COLORS[settings.appearance]);
  setMeta('apple-mobile-web-app-status-bar-style', settings.appearance === 'dark' ? 'black-translucent' : 'default');

  $('alias').value = settings.alias;
  each('#appearance button', (button) => {
    button.classList.toggle('is-on', button.getAttribute('data-value') === settings.appearance);
  });
  each('#boards .swatch', (swatch) => {
    swatch.classList.toggle('is-on', swatch.getAttribute('data-value') === settings.board);
  });
}

// The status bar tags are created by boot.js; here they follow a change of appearance.
function setMeta(name, content) {
  document.querySelector('meta[name="' + name + '"]').setAttribute('content', content);
}

// Every swatch is a tiny 2×2 board painted with its own theme.
function buildSwatches() {
  BOARDS.forEach((name) => {
    const swatch = element('button', 'swatch');
    swatch.setAttribute('data-board', name);
    swatch.setAttribute('data-value', name);
    swatch.setAttribute('aria-label', name);
    ['', 'square--dark', 'square--dark', ''].forEach((style) => swatch.appendChild(element('i', style)));
    $('boards').appendChild(swatch);
  });
}

// --- Toast and sharing ----------------------------------------------------------------

export function toast(text) {
  const box = $('toast');
  box.textContent = text;
  box.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => box.classList.remove('is-visible'), TOAST_MS);
}

// Phones get the native share sheet (WhatsApp, Mail…); elsewhere the link is copied.
export function share(url) {
  const touch = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  if (navigator.share && touch) {
    navigator.share({ title: 'Checkers Online', text: t('shareText'), url }).catch(() => {});
    return;
  }
  copy(url).then(() => toast(t('linkCopied')));
}

function copy(text) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    return navigator.clipboard.writeText(text).catch(() => copyWithSelection(text));
  }
  return Promise.resolve(copyWithSelection(text));
}

// Clipboard for browsers without the async API (iOS 12).
function copyWithSelection(text) {
  const field = element('textarea');
  field.value = text;
  field.contentEditable = 'true';
  field.readOnly = false;
  field.style.cssText = 'position:fixed;top:0;left:0;opacity:0;font-size:16px';
  document.body.appendChild(field);
  const range = document.createRange();
  range.selectNodeContents(field);
  const selection = window.getSelection();
  selection.removeAllRanges();
  selection.addRange(range);
  field.setSelectionRange(0, text.length);
  document.execCommand('copy');
  document.body.removeChild(field);
}

// --- Helpers ----------------------------------------------------------------------------

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  if (tag === 'button') node.type = 'button';
  return node;
}

function each(selector, action) {
  Array.prototype.forEach.call(document.querySelectorAll(selector), action);
}
