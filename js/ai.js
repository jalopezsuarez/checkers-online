// Computer opponent: iterative-deepening negamax with alpha-beta pruning.

import { BLACK, DRAW_PLIES, EMPTY, WHITE, advance, isKing, legalMoves } from './engine.js';

// depth: plies searched · time: thinking budget in ms · blunder: chance of a random move
export const LEVELS = {
  easy: { depth: 1, time: 150, blunder: 0.3 },
  medium: { depth: 3, time: 300, blunder: 0.05 },
  hard: { depth: 6, time: 600, blunder: 0 },
  expert: { depth: 14, time: 1000, blunder: 0 },
};

export const LEVEL_NAMES = Object.keys(LEVELS);

const WIN = 100000;
const MAN = 100;
const KING = 330;

export function chooseMove(state, level) {
  const config = LEVELS[level] || LEVELS.medium;
  const moves = shuffle(legalMoves(state));
  if (moves.length < 2 || Math.random() < config.blunder) return moves[0] || null;

  const search = { deadline: Date.now() + config.time, nodes: 0, expired: false };
  let best = moves[0];

  for (let depth = 1; depth <= config.depth; depth++) {
    let alpha = -Infinity;
    let candidate = null;
    for (let i = 0; i < moves.length && !search.expired; i++) {
      const score = -negamax(advance(state, moves[i]), depth - 1, -Infinity, -alpha, 1, search);
      if (score > alpha) {
        alpha = score;
        candidate = moves[i];
      }
    }
    if (search.expired) break; // an unfinished iteration cannot be trusted
    best = candidate;
    moves.splice(moves.indexOf(best), 1);
    moves.unshift(best); // search the best move first on the next iteration
    if (Math.abs(alpha) > WIN - 100) break; // forced result found
  }
  return best;
}

function negamax(state, depth, alpha, beta, ply, search) {
  if (state.quiet >= DRAW_PLIES) return 0;
  const moves = legalMoves(state);
  if (!moves.length) return ply - WIN;
  // Never judge a position in the middle of an exchange: forced captures are played out.
  if (depth <= 0 && !moves[0].captures.length) return evaluate(state);
  if (++search.nodes % 256 === 0 && Date.now() > search.deadline) search.expired = true;
  if (search.expired) return 0;

  for (let i = 0; i < moves.length; i++) {
    const score = -negamax(advance(state, moves[i]), depth - 1, -beta, -alpha, ply + 1, search);
    if (score > alpha) alpha = score;
    if (alpha >= beta) break;
  }
  return alpha;
}

// Material, advancement of men, a guarded home row and a slight pull to the centre,
// from the point of view of the side to move.
function evaluate(state) {
  let score = 0;
  for (let square = 0; square < state.board.length; square++) {
    const piece = state.board[square];
    if (piece === EMPTY) continue;
    const white = piece === 'w' || piece === 'W';
    const row = square >> 3;
    const col = square & 7;
    let value = KING;
    if (!isKing(piece)) {
      const advanced = white ? 7 - row : row;
      value = MAN + advanced * 4 + (advanced === 0 ? 12 : 0);
    }
    if (col > 1 && col < 6) value += 3;
    score += white ? value : -value;
  }
  return state.turn === WHITE ? score : state.turn === BLACK ? -score : 0;
}

function shuffle(items) {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const held = items[i];
    items[i] = items[j];
    items[j] = held;
  }
  return items;
}
