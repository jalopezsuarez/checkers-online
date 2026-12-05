// Checkers Online API — routes every request to the Durable Object of its game.
//
//   GET    /games/:id?player=…      current room, as seen by that player
//   DELETE /games/:id?player=…      leave the game (resigns if it is in progress)
//   GET    /games/:id/ws?player=…   WebSocket: live play (alias=… and create=1 optional)

export { GameRoom } from './game-room.js';

const ROUTE = /^\/games\/([a-z0-9]{6,32})(\/ws)?$/;

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, DELETE, OPTIONS',
  'Access-Control-Max-Age': '86400',
};

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });

    const url = new URL(request.url);
    const match = ROUTE.exec(url.pathname);
    if (!match) return json({ error: 'not_found' }, 404);

    const room = env.GAMES.get(env.GAMES.idFromName(match[1]));
    const playerId = url.searchParams.get('player') || '';

    if (match[2]) {
      if (request.headers.get('Upgrade') !== 'websocket') return json({ error: 'expected_websocket' }, 426);
      return room.fetch(request);
    }
    if (request.method === 'GET') {
      const view = await room.view(playerId);
      return view ? json(view) : json({ error: 'not_found' }, 404);
    }
    if (request.method === 'DELETE') {
      await room.leave(playerId);
      return json({ ok: true });
    }
    return json({ error: 'method_not_allowed' }, 405);
  },
};

function json(body, status) {
  const headers = Object.assign({ 'Content-Type': 'application/json' }, CORS);
  return new Response(JSON.stringify(body), { status: status || 200, headers });
}
