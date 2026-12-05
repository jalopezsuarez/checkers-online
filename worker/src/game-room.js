// One Durable Object per game: it owns the state (persisted in its SQLite storage),
// validates every move with the shared rules engine and relays it to both players.
// WebSockets use the Hibernation API, so an idle game costs nothing.

import { DurableObject } from 'cloudflare:workers';

import { BLACK, WHITE, applyMove, findMove, newGame, opponent } from '../../js/engine.js';

const STORAGE_KEY = 'room';
const ALIAS_MAX = 20;
const IDLE_TTL = 30 * 24 * 60 * 60 * 1000; // forgotten games are erased after 30 days
const CLOSE_GONE = 4004;

export class GameRoom extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    // room = { state, playedAt, players: { w: { id, alias }, b: { id, alias } | null } }
    // playedAt is the time of the last move (ms since 1970), null before the first one.
    this.room = ctx.storage.kv.get(STORAGE_KEY) || null;
    // Keep-alive pings are answered without waking the object up.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  // --- Called by the Worker -------------------------------------------------

  // The room as one player sees it, or null when the game does not exist.
  view(playerId, leaving) {
    if (!this.room) return null;
    const online = this.onlineSeats(leaving);
    const describe = (seat) => {
      const player = this.room.players[seat];
      return player ? { alias: player.alias, online: online.indexOf(seat) !== -1 } : null;
    };
    return {
      state: this.room.state,
      playedAt: this.room.playedAt || null,
      players: { w: describe(WHITE), b: describe(BLACK) },
      you: this.seatOf(playerId),
    };
  }

  // A player deletes the game: resign if it is being played, erase it if nobody joined.
  leave(playerId) {
    const seat = this.seatOf(playerId);
    if (!seat) return;
    if (!this.room.players.b) return this.erase();
    if (this.room.state.winner) return;
    this.room.state = Object.assign({}, this.room.state, { winner: opponent(seat) });
    this.commit();
  }

  // Opens the WebSocket of a player (or spectator). The host creates the game.
  fetch(request) {
    const params = new URL(request.url).searchParams;
    const playerId = params.get('player') || '';
    const alias = cleanAlias(params.get('alias'));
    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];
    this.ctx.acceptWebSocket(server);

    if (!this.room && playerId && params.get('create') === '1') {
      this.room = { state: newGame(), playedAt: null, players: { w: { id: playerId, alias }, b: null } };
    }
    if (!this.room) {
      dismiss(server);
      return new Response(null, { status: 101, webSocket: client });
    }

    const seat = this.join(playerId, alias);
    server.serializeAttachment({ playerId, seat });
    this.commit();
    return new Response(null, { status: 101, webSocket: client });
  }

  // --- WebSocket events -----------------------------------------------------

  webSocketMessage(socket, data) {
    const { seat } = socket.deserializeAttachment() || {};
    const message = parse(data);
    if (!this.room || !seat || !message) return;

    if (message.type === 'move') {
      const state = this.room.state;
      const move = state.turn === seat ? findMove(state, message.from, message.path) : null;
      if (!move) return this.send(socket); // out of sync: show that client the real board
      this.room.state = applyMove(state, move);
      this.room.playedAt = Date.now();
      this.commit();
    } else if (message.type === 'alias') {
      this.room.players[seat].alias = cleanAlias(message.alias);
      this.commit();
    }
  }

  webSocketClose(socket) {
    try {
      socket.close();
    } catch (error) {
      // already closed
    }
    this.broadcast(socket);
  }

  webSocketError(socket) {
    this.broadcast(socket);
  }

  alarm() {
    this.erase();
  }

  // --- Internals ------------------------------------------------------------

  seatOf(playerId) {
    const players = this.room ? this.room.players : {};
    if (!playerId) return null;
    if (players.w && players.w.id === playerId) return WHITE;
    if (players.b && players.b.id === playerId) return BLACK;
    return null;
  }

  // Returns the seat of a player, giving the free one to the first guest. Others just watch.
  join(playerId, alias) {
    const players = this.room.players;
    let seat = this.seatOf(playerId);
    if (!seat && playerId && !players.b) {
      players.b = { id: playerId, alias };
      seat = BLACK;
    }
    if (seat && alias) players[seat].alias = alias;
    return seat;
  }

  onlineSeats(leaving) {
    return this.ctx.getWebSockets()
      .filter((socket) => socket !== leaving)
      .map((socket) => (socket.deserializeAttachment() || {}).seat);
  }

  commit() {
    this.ctx.storage.kv.put(STORAGE_KEY, this.room);
    this.ctx.storage.setAlarm(Date.now() + IDLE_TTL);
    this.broadcast();
  }

  broadcast(leaving) {
    this.ctx.getWebSockets().forEach((socket) => {
      if (socket !== leaving) this.send(socket, leaving);
    });
  }

  send(socket, leaving) {
    const { playerId } = socket.deserializeAttachment() || {};
    const room = this.view(playerId, leaving);
    if (!room) return;
    try {
      socket.send(JSON.stringify({ type: 'room', room }));
    } catch (error) {
      // the socket is closing
    }
  }

  erase() {
    this.room = null;
    this.ctx.getWebSockets().forEach(dismiss);
    return this.ctx.storage.deleteAll();
  }
}

// Tells a client that the game does not exist (any more) and hangs up.
function dismiss(socket) {
  socket.send(JSON.stringify({ type: 'gone' }));
  socket.close(CLOSE_GONE, 'gone');
}

function cleanAlias(value) {
  return typeof value === 'string' ? value.trim().slice(0, ALIAS_MAX) : '';
}

function parse(data) {
  try {
    return typeof data === 'string' ? JSON.parse(data) : null;
  } catch (error) {
    return null;
  }
}
