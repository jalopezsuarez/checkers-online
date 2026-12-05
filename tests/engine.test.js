// Run with: npm test

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { chooseMove } from '../js/ai.js';
import { BLACK, DRAW, EMPTY, WHITE, applyMove, findMove, legalMoves, newGame } from '../js/engine.js';

// Builds a state from eight text rows, top to bottom.
function position(rows, turn) {
  return { board: rows.join(''), turn, quiet: 0, winner: null, lastMove: null };
}

function square(row, col) {
  return row * 8 + col;
}

test('the opening position has 12 men per side and 7 moves for white', () => {
  const state = newGame();
  assert.equal(state.board.split('w').length - 1, 12);
  assert.equal(state.board.split('b').length - 1, 12);
  assert.equal(state.board[square(7, 0)], WHITE);
  assert.equal(state.board[square(0, 1)], BLACK);
  assert.equal(legalMoves(state).length, 7);
});

test('capturing is mandatory', () => {
  const state = position([
    '........',
    '........',
    '........',
    '..b.....',
    '.w...w..',
    '........',
    '........',
    '........',
  ], WHITE);
  const moves = legalMoves(state);
  assert.equal(moves.length, 1);
  assert.deepEqual(moves[0], { from: square(4, 1), path: [square(2, 3)], captures: [square(3, 2)] });
});

test('men do not capture backwards', () => {
  const state = position([
    '........',
    '........',
    '........',
    '..w.....',
    '.b......',
    '........',
    '........',
    '........',
  ], WHITE);
  assert.ok(legalMoves(state).every((move) => move.captures.length === 0));
});

test('the longest capture must be played (ley de cantidad)', () => {
  const state = position([
    '........',
    '..b.....',
    '........',
    '..b...b.',
    '.w...w..',
    '........',
    '........',
    '........',
  ], WHITE);
  const moves = legalMoves(state);
  assert.equal(moves.length, 1);
  assert.deepEqual(moves[0].path, [square(2, 3), square(0, 1)]);
  assert.deepEqual(moves[0].captures, [square(3, 2), square(1, 2)]);
});

test('among equal captures the one taking more kings wins (ley de calidad)', () => {
  const state = position([
    '........',
    '........',
    '........',
    '..B...b.',
    '.w...w..',
    '........',
    '........',
    '........',
  ], WHITE);
  const moves = legalMoves(state);
  assert.equal(moves.length, 1);
  assert.deepEqual(moves[0].captures, [square(3, 2)]);
});

test('kings fly: they slide, capture from afar and choose where to land', () => {
  const state = position([
    '........',
    '........',
    '........',
    '....b...',
    '........',
    '........',
    '.W......',
    '........',
  ], WHITE);
  const landings = legalMoves(state).map((move) => move.path[0]).sort((a, b) => a - b);
  assert.deepEqual(landings, [square(0, 7), square(1, 6), square(2, 5)]);
});

test('a king cannot jump two pieces in a row nor the same piece twice', () => {
  const blocked = position([
    '........',
    '........',
    '.....b..',
    '....b...',
    '........',
    '........',
    '.W......',
    '........',
  ], WHITE);
  assert.ok(legalMoves(blocked).every((move) => move.captures.length === 0));

  const loop = position([
    '........',
    '........',
    '.b.b....',
    '........',
    '.b.b....',
    '..W.....',
    '........',
    '........',
  ], WHITE);
  const moves = legalMoves(loop);
  assert.equal(moves.length, 6); // the loop in both directions, with three landings each
  moves.forEach((move) => {
    assert.equal(move.captures.length, 4);
    assert.equal(new Set(move.captures).size, 4);
  });
});

test('a man reaching the last row is crowned', () => {
  const state = position([
    '........',
    '..w.....',
    '........',
    '........',
    '........',
    '.....b..',
    '........',
    '........',
  ], WHITE);
  const next = applyMove(state, findMove(state, square(1, 2), [square(0, 1)]));
  assert.equal(next.board[square(0, 1)], 'W');
  assert.equal(next.turn, BLACK);
});

test('a player without moves loses', () => {
  const state = position([
    '........',
    '........',
    '........',
    '..b.....',
    '.w......',
    '........',
    '........',
    '........',
  ], WHITE);
  const next = applyMove(state, legalMoves(state)[0]);
  assert.equal(next.winner, WHITE);
  assert.deepEqual(legalMoves(next), []);
});

test('illegal moves are rejected', () => {
  const state = newGame();
  assert.equal(findMove(state, square(5, 0), [square(3, 2)]), null);
  assert.equal(findMove(state, square(2, 1), [square(3, 0)]), null);
  assert.equal(findMove(state, square(5, 0), 'nonsense'), null);
  assert.ok(findMove(state, square(5, 0), [square(4, 1)]));
});

test('the AI always plays legal moves and every game ends', () => {
  const levels = [['easy', 'medium'], ['medium', 'easy'], ['hard', 'medium']];
  levels.forEach((pair) => {
    let state = newGame();
    let plies = 0;
    while (!state.winner) {
      const move = chooseMove(state, pair[state.turn === WHITE ? 0 : 1]);
      assert.ok(findMove(state, move.from, move.path), 'legal move');
      state = applyMove(state, move);
      assert.equal(state.board.length, 64);
      assert.ok(++plies < 1000, 'game terminates');
    }
    assert.ok([WHITE, BLACK, DRAW].indexOf(state.winner) !== -1);
    assert.ok(state.board.indexOf(EMPTY) !== -1);
  });
});
