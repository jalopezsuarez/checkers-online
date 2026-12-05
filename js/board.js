// Draws the board, animates the moves and turns taps into moves.
//
//   const board = createBoard(element, onMove);
//   board.render({ state, me, interactive });
//
// `me` is the colour shown at the bottom; `interactive` lets the player on turn move.

import { BLACK, EMPTY, advance, colorOf, isKing, legalMoves } from './engine.js';

const STEP_MS = 200; // one hop of a piece; keep in sync with --step in the stylesheet
const FADE_MS = 400;
const HINT_MS = 700;

const PIECE = '<svg viewBox="0 0 100 100" aria-hidden="true">' +
  '<circle class="piece__shadow" cx="50" cy="54.5" r="40"/>' +
  '<circle class="piece__edge" cx="50" cy="50" r="40"/>' +
  '<circle class="piece__body" cx="50" cy="50" r="32"/>' +
  '<circle class="piece__ring" cx="50" cy="50" r="18"/>' +
  '<path class="piece__crown" d="M33 63 L29 40 L41 49 L50 34 L59 49 L71 40 L67 63 Z"/>' +
  '</svg>';

export function createBoard(root, onMove) {
  const squares = []; // square elements by board index
  const pieces = {}; // piece elements by the square they stand on
  let layer = null; // container of the pieces
  let timers = []; // pending steps of the running animation
  let leaving = []; // captured pieces still fading out
  let flipped = null; // black at the bottom?
  let view = null; // what render() was last asked to show
  let shown = null; // the state currently on screen
  let moves = []; // legal moves of the local player
  let selection = null; // { from, steps }: the piece being moved and the landings chosen so far
  let rehearsed = null; // { move, steps }: landings already shown while choosing a capture

  root.addEventListener('click', (event) => {
    const square = event.target.closest('.square');
    if (square) tap(Number(square.getAttribute('data-index')));
  });

  function render(next) {
    view = next;
    const state = next.state;
    if (flipped !== (next.me === BLACK)) {
      flipped = next.me === BLACK;
      build();
    }
    if (!shown || shown.board !== state.board) {
      settle();
      if (shown && state.lastMove && leadsTo(shown.board, state.lastMove, state.board)) animate(state.lastMove);
      else sync(state.board);
      selection = null;
    }
    shown = state;
    rehearsed = null;
    moves = next.interactive ? legalMoves(state) : [];
    if (!moves.length) deselect();
    paint();
  }

  // --- Drawing --------------------------------------------------------------

  function build() {
    timers.forEach(clearTimeout);
    timers = [];
    leaving = [];
    root.textContent = '';
    Object.keys(pieces).forEach((index) => delete pieces[index]);
    for (let position = 0; position < 64; position++) {
      const index = flipped ? 63 - position : position;
      const square = document.createElement('div');
      const dark = ((index >> 3) + (index & 7)) % 2 === 1;
      square.className = 'square ' + (dark ? 'square--dark' : 'square--light');
      square.setAttribute('data-index', index);
      squares[index] = square;
      root.appendChild(square);
    }
    layer = document.createElement('div');
    layer.className = 'pieces';
    root.appendChild(layer);
    shown = null;
  }

  function place(element, index) {
    const position = flipped ? 63 - index : index;
    element.style.transform = 'translate(' + (position & 7) * 100 + '%,' + (position >> 3) * 100 + '%)';
  }

  function dress(element, piece) {
    element.className = 'piece piece--' + colorOf(piece) + (isKing(piece) ? ' piece--king' : '');
  }

  // Makes the pieces match a board, without animation.
  function sync(board) {
    for (let index = 0; index < board.length; index++) {
      const piece = board[index];
      let element = pieces[index];
      if (piece === EMPTY) {
        if (element) layer.removeChild(element);
        delete pieces[index];
        continue;
      }
      if (!element) {
        element = document.createElement('div');
        element.innerHTML = PIECE;
        layer.appendChild(element);
        pieces[index] = element;
      }
      dress(element, piece);
      place(element, index);
    }
  }

  function leadsTo(board, move, result) {
    const turn = colorOf(board[move.from]);
    return Boolean(turn) && advance({ board, turn, quiet: 0 }, move).board === result;
  }

  // Plays a move hop by hop, removing each captured piece as it is jumped.
  function animate(move) {
    const skip = rehearsed && sameMove(rehearsed.move, move) ? rehearsed.steps : 0;
    const to = move.path[move.path.length - 1];
    const mover = pieces[move.from];
    const victims = move.captures.map((index) => pieces[index]);

    delete pieces[move.from];
    move.captures.forEach((index) => delete pieces[index]);
    pieces[to] = mover;
    leaving = leaving.concat(victims);
    mover.classList.add('piece--moving');

    move.path.forEach((index, step) => {
      later(Math.max(0, step - skip) * STEP_MS, () => {
        place(mover, index);
        if (victims[step]) victims[step].classList.add('piece--captured');
      });
    });
    later((move.path.length - skip) * STEP_MS, () => {
      dress(mover, view.state.board[to]);
      later(FADE_MS, () => {
        removeCaptured();
        timers = [];
      });
    });
  }

  function later(delay, action) {
    timers.push(setTimeout(action, delay));
  }

  function removeCaptured() {
    leaving.forEach((element) => layer.removeChild(element));
    leaving = [];
  }

  // Finishes at once whatever animation is still running.
  function settle() {
    if (!timers.length) return;
    timers.forEach(clearTimeout);
    timers = [];
    removeCaptured();
    sync(shown.board);
  }

  function paint() {
    const last = shown.lastMove;
    const targets = selection ? nextLandings() : [];
    squares.forEach((square, index) => {
      const isLast = Boolean(last) && (index === last.from || index === last.path[last.path.length - 1]);
      const isSelected = Boolean(selection) && (index === selection.from || selection.steps.indexOf(index) !== -1);
      square.classList.toggle('square--last', isLast && !selection);
      square.classList.toggle('square--selected', isSelected);
      square.classList.toggle('square--target', targets.indexOf(index) !== -1);
    });
  }

  // --- Playing --------------------------------------------------------------

  function tap(index) {
    if (!moves.length) return;
    if (selection && nextLandings().indexOf(index) !== -1) return land(index);

    const movable = moves.some((move) => move.from === index);
    deselect();
    if (movable) selection = { from: index, steps: [] };
    else if (colorOf(shown.board[index]) === shown.turn) hint();
    paint();
  }

  // Moves of the selected piece that agree with the landings chosen so far.
  function candidates() {
    return moves.filter((move) => move.from === selection.from &&
      selection.steps.every((index, step) => move.path[step] === index));
  }

  function nextLandings() {
    return candidates().map((move) => move.path[selection.steps.length]);
  }

  function land(index) {
    const options = candidates().filter((move) => move.path[selection.steps.length] === index);
    if (options.length > 1) { // a capture that forks later: show this hop and ask again
      selection.steps.push(index);
      pieces[selection.from].classList.add('piece--moving');
      place(pieces[selection.from], index);
      return paint();
    }
    rehearsed = { move: options[0], steps: selection.steps.length };
    selection = null;
    onMove(options[0]);
  }

  function deselect() {
    if (selection && selection.steps.length) place(pieces[selection.from], selection.from);
    selection = null;
  }

  // Tapped a piece that cannot move: flash the ones that can (captures are mandatory).
  function hint() {
    moves.forEach((move) => {
      const square = squares[move.from];
      square.classList.add('square--hint');
      setTimeout(() => square.classList.remove('square--hint'), HINT_MS);
    });
  }

  return { render };
}

function sameMove(a, b) {
  return a.from === b.from && a.path.join() === b.path.join();
}
