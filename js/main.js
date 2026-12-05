// Checkers Online — wires the board, the saved games, the AI and the online rooms together.

import { chooseMove } from './ai.js';
import { createBoard } from './board.js';
import { WHITE, applyMove, newGame } from './engine.js';
import { t, translatePage } from './i18n.js';
import * as online from './online.js';
import * as store from './store.js';
import * as ui from './ui.js';

const INVITE_PARAM = 'g';
const GAME_ID = /^[a-z0-9]{6,32}$/;
const GAME_ID_LENGTH = 10;
const AI_PAUSE = 350; // breathing room between my move landing and the reply
const HOP_MS = 200; // duration of one hop on the board

const board = createBoard(document.getElementById('board'), play);

let link = null; // live connection of the open online game
let connected = false;
let aiTimer = null;

start();

function start() {
  translatePage();
  ui.init({
    newOnlineGame, newAiGame, openGame, shareGame, removeGame, refreshGames, rename, restyle,
    invite: () => shareGame(store.currentGame().id),
  });
  ui.showSettings(store.settings());
  fitBoard();
  window.addEventListener('resize', fitBoard);
  window.addEventListener('orientationchange', fitBoard);

  const invitation = takeInvitation();
  const recent = store.currentGame() || store.games()[0];
  if (invitation) joinGame(invitation);
  else if (recent) openGame(recent.id);
  else if (store.firstVisit) newAiGame('medium');
  else show();
  refreshGames();
}

// --- Showing ------------------------------------------------------------------

function show() {
  const game = store.currentGame();
  board.render({
    state: game ? game.state : newGame(),
    me: (game && game.me) || WHITE,
    interactive: Boolean(game) && ui.isMyTurn(game) && (game.mode === 'ai' || connected),
  });
  ui.showGame(game, connected);
  ui.showGames(store.games(), game && game.id);
  ui.showBadge(store.games().some((other) => other !== game && ui.isAwaitingMe(other)));
}

// The board is as large as the window allows while leaving room for the dock,
// either below it (phones) or beside it (wide screens and phones held sideways,
// where the stylesheet shrinks the dock to a narrow column).
function fitBoard() {
  const width = window.innerWidth;
  const height = window.innerHeight;
  const dockWidth = width > height && height <= 500 ? 72 : 272;
  const stacked = Math.min(width, height - 2 * 76);
  const beside = Math.min(height - 2 * 52, width - 2 * dockWidth);
  const size = Math.floor(Math.max(stacked, beside, 160));
  document.documentElement.style.setProperty('--board-size', size + 'px');
}

// --- Games ----------------------------------------------------------------------

function openGame(id) {
  clearTimeout(aiTimer);
  if (link) link.close();
  link = null;
  connected = false;
  store.setCurrent(id);

  const game = store.currentGame();
  if (game && game.mode === 'online') connect(game);
  show();
  think(0);
}

function newAiGame(level) {
  const game = store.addGame({ id: store.randomId(GAME_ID_LENGTH), mode: 'ai', level, me: WHITE, state: newGame() });
  openGame(game.id);
}

// The id is made up here, so the invitation can be shared within the same tap;
// the server creates the room when the host connects.
function newOnlineGame() {
  if (!online.available) return ui.toast(t('onlineUnavailable'));
  const game = store.addGame({
    id: store.randomId(GAME_ID_LENGTH),
    mode: 'online',
    host: true,
    me: WHITE,
    players: { w: { alias: store.settings().alias, online: true }, b: null },
    state: newGame(),
  });
  openGame(game.id);
  shareGame(game.id);
}

function joinGame(id) {
  if (!online.available) return ui.toast(t('onlineUnavailable'));
  if (!store.game(id)) {
    store.addGame({ id, mode: 'online', host: false, me: null, players: { w: null, b: null }, state: newGame() });
  }
  openGame(id);
}

function removeGame(id) {
  const game = store.game(id);
  if (!game) return;
  const wasOpen = game === store.currentGame();
  if (game.mode === 'online' && game.me && online.available) online.leaveRoom(id, store.settings().playerId);
  store.removeGame(id);
  if (wasOpen) openGame(store.games().length ? store.games()[0].id : null);
  else show();
}

function shareGame(id) {
  ui.share(location.origin + location.pathname + '?' + INVITE_PARAM + '=' + id);
}

// Reads the game id of an invitation link and cleans the address bar.
function takeInvitation() {
  const match = new RegExp('[?&]' + INVITE_PARAM + '=([^&]+)').exec(location.search);
  if (!match) return null;
  history.replaceState(null, '', location.pathname);
  return GAME_ID.test(match[1]) ? match[1] : null;
}

// --- Playing ----------------------------------------------------------------------

// Called by the board when I complete a move.
function play(move) {
  const game = store.currentGame();
  store.updateGame(game.id, { state: applyMove(game.state, move), playedAt: Date.now() });
  if (link) link.move(move);
  show();
  think(move.path.length);
}

// Lets the computer answer once the move on screen (of `hops` hops) has landed.
function think(hops) {
  clearTimeout(aiTimer);
  const game = store.currentGame();
  if (!game || game.mode !== 'ai' || game.state.winner || game.state.turn === game.me) return;
  aiTimer = setTimeout(() => {
    const move = chooseMove(game.state, game.level);
    store.updateGame(game.id, { state: applyMove(game.state, move), playedAt: Date.now() });
    show();
  }, hops * HOP_MS + AI_PAUSE);
}

// --- Online -------------------------------------------------------------------------

function connect(game) {
  if (!online.available) return;
  const settings = store.settings();
  const isOpen = () => store.currentGame() === game;

  link = online.connect(game.id, { id: settings.playerId, alias: settings.alias, host: game.host }, {
    onStatus: (up) => {
      if (!isOpen()) return;
      connected = up;
      show();
    },
    onRoom: (room) => {
      if (!isOpen()) return;
      syncGame(game.id, room);
      show();
    },
    onGone: () => {
      ui.toast(t('gameNotFound'));
      removeGame(game.id);
    },
  });
}

// Copies what the server says about a room into my saved game.
function syncGame(id, room) {
  store.updateGame(id, { state: room.state, players: room.players, me: room.you, playedAt: room.playedAt });
}

// Brings the list of games up to date: the times shown in it and, asking the server
// about my other online games, where it is my turn.
function refreshGames() {
  show();
  if (!online.available) return;
  const open = store.currentGame();
  store.games()
    .filter((game) => game.mode === 'online' && game !== open)
    .forEach((game) => {
      online.fetchRoom(game.id, store.settings().playerId).then((room) => {
        if (!room || !store.game(game.id)) return;
        syncGame(game.id, room);
        show();
      }).catch(() => {});
    });
}

// --- Settings -----------------------------------------------------------------------

function rename(alias) {
  store.updateSettings({ alias });
  if (link) link.rename(alias);
}

function restyle(changes) {
  store.updateSettings(changes);
  ui.showSettings(store.settings());
}
