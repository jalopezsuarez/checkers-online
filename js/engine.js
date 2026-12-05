// Rules of Spanish draughts (damas españolas) as pure functions.
// Shared by the browser and the Cloudflare Worker, which validates every online move.
//
// A game state is plain JSON:
//   board    64 characters, row by row from the top: '.', 'w', 'W' (white king), 'b', 'B'
//   turn     'w' | 'b'
//   quiet    plies played since the last capture or man move (draw counter)
//   winner   null while playing, then 'w' | 'b' | 'draw'
//   lastMove { from, path, captures } | null
//
// A move is { from, path, captures }: the origin square, every square the piece lands on,
// and the squares of the pieces it takes (one per landing when capturing, none otherwise).

export const EMPTY = '.';
export const WHITE = 'w';
export const BLACK = 'b';
export const DRAW = 'draw';
export const DRAW_PLIES = 50;

const SIZE = 8;
const DIAGONALS = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
const COLORS = { w: WHITE, W: WHITE, b: BLACK, B: BLACK };

export function colorOf(piece) {
  return COLORS[piece] || null;
}

export function isKing(piece) {
  return piece === 'W' || piece === 'B';
}

export function opponent(color) {
  return color === WHITE ? BLACK : WHITE;
}

export function newGame() {
  let board = '';
  for (let square = 0; square < SIZE * SIZE; square++) {
    const row = square >> 3;
    const playable = (row + (square & 7)) % 2 === 1;
    board += !playable ? EMPTY : row < 3 ? BLACK : row > 4 ? WHITE : EMPTY;
  }
  return { board, turn: WHITE, quiet: 0, winner: null, lastMove: null };
}

export function legalMoves(state) {
  if (state.winner) return [];
  const captures = [];
  const quiet = [];
  for (let square = 0; square < state.board.length; square++) {
    if (colorOf(state.board[square]) !== state.turn) continue;
    collectCaptures(state.board, square, captures);
    if (!captures.length) collectQuietMoves(state.board, square, quiet);
  }
  return captures.length ? strongestCaptures(state.board, captures) : quiet;
}

export function findMove(state, from, path) {
  if (!Array.isArray(path)) return null;
  const wanted = path.join();
  return legalMoves(state).find((move) => move.from === from && move.path.join() === wanted) || null;
}

// Plays a legal move and settles the outcome of the game.
export function applyMove(state, move) {
  const next = advance(state, move);
  if (!legalMoves(next).length) next.winner = state.turn;
  else if (next.quiet >= DRAW_PLIES) next.winner = DRAW;
  return next;
}

// Plays a move without checking whether the game is over (used by the AI search).
export function advance(state, move) {
  const cells = state.board.split('');
  const piece = cells[move.from];
  const to = move.path[move.path.length - 1];
  const lastRow = colorOf(piece) === WHITE ? 0 : SIZE - 1;
  const crowned = !isKing(piece) && to >> 3 === lastRow;

  cells[move.from] = EMPTY;
  for (let i = 0; i < move.captures.length; i++) cells[move.captures[i]] = EMPTY;
  cells[to] = crowned ? piece.toUpperCase() : piece;

  const progress = move.captures.length > 0 || !isKing(piece);
  return {
    board: cells.join(''),
    turn: opponent(state.turn),
    quiet: progress ? 0 : state.quiet + 1,
    winner: null,
    lastMove: { from: move.from, path: move.path, captures: move.captures },
  };
}

function inside(row, col) {
  return row >= 0 && row < SIZE && col >= 0 && col < SIZE;
}

function forwardOf(piece) {
  return colorOf(piece) === WHITE ? -1 : 1;
}

// Men step one square forward; kings slide any distance along a diagonal.
function collectQuietMoves(board, from, out) {
  const piece = board[from];
  const king = isKing(piece);
  for (let d = 0; d < DIAGONALS.length; d++) {
    const dr = DIAGONALS[d][0];
    const dc = DIAGONALS[d][1];
    if (!king && dr !== forwardOf(piece)) continue;
    let row = (from >> 3) + dr;
    let col = (from & 7) + dc;
    while (inside(row, col) && board[row * SIZE + col] === EMPTY) {
      out.push({ from, path: [row * SIZE + col], captures: [] });
      if (!king) break;
      row += dr;
      col += dc;
    }
  }
}

// Collects every complete capture sequence of the piece on `from`.
// Men capture forward only; kings capture from a distance and may land on any free
// square behind the taken piece. Taken pieces stay on the board until the move ends,
// so they cannot be jumped twice and still block the way.
function collectCaptures(board, from, out) {
  const piece = board[from];
  const king = isKing(piece);
  const enemy = opponent(colorOf(piece));
  const isFree = (square) => board[square] === EMPTY || square === from;

  const explore = (square, path, captures) => {
    let extended = false;
    for (let d = 0; d < DIAGONALS.length; d++) {
      const dr = DIAGONALS[d][0];
      const dc = DIAGONALS[d][1];
      if (!king && dr !== forwardOf(piece)) continue;
      let row = (square >> 3) + dr;
      let col = (square & 7) + dc;
      if (king) {
        while (inside(row, col) && isFree(row * SIZE + col)) {
          row += dr;
          col += dc;
        }
      }
      if (!inside(row, col)) continue;
      const victim = row * SIZE + col;
      if (colorOf(board[victim]) !== enemy || captures.indexOf(victim) !== -1) continue;
      row += dr;
      col += dc;
      while (inside(row, col) && isFree(row * SIZE + col)) {
        const landing = row * SIZE + col;
        extended = true;
        explore(landing, path.concat(landing), captures.concat(victim));
        if (!king) break;
        row += dr;
        col += dc;
      }
    }
    if (!extended && captures.length) out.push({ from, path, captures });
  };

  explore(from, [], []);
}

// Capturing is mandatory: take the most pieces (ley de cantidad) and,
// among equals, the most kings (ley de calidad).
function strongestCaptures(board, moves) {
  const kingsTaken = (move) => move.captures.filter((square) => isKing(board[square])).length;
  const most = Math.max.apply(null, moves.map((move) => move.captures.length));
  const longest = moves.filter((move) => move.captures.length === most);
  const quality = Math.max.apply(null, longest.map(kingsTaken));
  return longest.filter((move) => kingsTaken(move) === quality);
}
