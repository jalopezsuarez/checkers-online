// Client of the Cloudflare Worker: one WebSocket per open game, plus two plain requests.

import { API_URL } from './config.js';

const PING_EVERY = 25000;
const RETRY_MIN = 1000;
const RETRY_MAX = 15000;

export const available = Boolean(API_URL);

function gameUrl(gameId, playerId) {
  return API_URL + '/games/' + gameId + '?player=' + encodeURIComponent(playerId);
}

// The room as the server has it now, or null when the game does not exist.
export function fetchRoom(gameId, playerId) {
  return fetch(gameUrl(gameId, playerId)).then((response) => (response.ok ? response.json() : null));
}

// Leaves a game for good (the server counts it as resigning).
export function leaveRoom(gameId, playerId) {
  return fetch(gameUrl(gameId, playerId), { method: 'DELETE' }).catch(() => {});
}

// Opens a live connection that reconnects by itself until close() is called.
// handlers: onRoom(room), onStatus(connected), onGone()
export function connect(gameId, player, handlers) {
  let socket = null;
  let retries = 0;
  let retryTimer = null;
  let pingTimer = null;
  let finished = false;

  function open() {
    clearTimeout(retryTimer);
    const query = '/ws?player=' + encodeURIComponent(player.id) +
      '&alias=' + encodeURIComponent(player.alias) + (player.host ? '&create=1' : '');
    socket = new WebSocket(API_URL.replace(/^http/, 'ws') + '/games/' + gameId + query);
    socket.onopen = () => {
      retries = 0;
      pingTimer = setInterval(() => send('ping'), PING_EVERY);
      handlers.onStatus(true);
    };
    socket.onmessage = (event) => {
      if (event.data === 'pong') return;
      const message = JSON.parse(event.data);
      if (message.type === 'room') handlers.onRoom(message.room);
      if (message.type === 'gone') {
        close();
        handlers.onGone();
      }
    };
    socket.onclose = () => {
      clearInterval(pingTimer);
      if (finished) return;
      handlers.onStatus(false);
      retryTimer = setTimeout(open, Math.min(RETRY_MAX, RETRY_MIN * Math.pow(2, retries++)));
    };
  }

  function send(text) {
    if (socket.readyState === WebSocket.OPEN) socket.send(text);
  }

  // Phones drop sockets in the background: come back as soon as the page is visible again.
  function wake() {
    if (!document.hidden && socket.readyState === WebSocket.CLOSED) open();
  }

  function close() {
    finished = true;
    clearTimeout(retryTimer);
    clearInterval(pingTimer);
    document.removeEventListener('visibilitychange', wake);
    socket.close();
  }

  document.addEventListener('visibilitychange', wake);
  open();

  return {
    move: (move) => send(JSON.stringify({ type: 'move', from: move.from, path: move.path })),
    rename: (alias) => send(JSON.stringify({ type: 'alias', alias })),
    close,
  };
}
