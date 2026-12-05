// Everything the app remembers lives in one localStorage entry:
// who I am, how the app looks and the list of my games.
//
// A game is { id, mode: 'ai' | 'online', level, host, me, players, state, playedAt, updatedAt }:
// playedAt is when the last move was made, updatedAt orders the list.

const STORAGE_KEY = 'checkers-online';
const ID_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';

export const BOARDS = ['mono', 'slate', 'rose', 'ocean', 'sun'];

const saved = read();

// True the very first time the app is opened on this device.
export const firstVisit = !saved;

const data = Object.assign({
  playerId: randomId(24), // secret that proves which seat is mine in online games
  alias: '',
  appearance: document.documentElement.getAttribute('data-appearance') || 'light',
  board: BOARDS[0],
  games: [],
  currentId: null,
}, saved);

if (firstVisit) save();

export function randomId(length) {
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  return Array.from(bytes, (byte) => ID_ALPHABET[byte % ID_ALPHABET.length]).join('');
}

export function settings() {
  return data;
}

export function updateSettings(changes) {
  Object.assign(data, changes);
  save();
}

// Most recently played first.
export function games() {
  return data.games.slice().sort((a, b) => b.updatedAt - a.updatedAt);
}

export function game(id) {
  return data.games.find((item) => item.id === id) || null;
}

export function currentGame() {
  return game(data.currentId);
}

export function setCurrent(id) {
  data.currentId = id;
  save();
}

export function addGame(fields) {
  const added = Object.assign({ playedAt: null, updatedAt: Date.now() }, fields);
  data.games.push(added);
  save();
  return added;
}

export function updateGame(id, changes) {
  const target = game(id);
  if (!target) return null;
  if (changes.state && changes.state.board !== target.state.board) target.updatedAt = Date.now();
  Object.assign(target, changes);
  save();
  return target;
}

export function removeGame(id) {
  data.games = data.games.filter((item) => item.id !== id);
  if (data.currentId === id) data.currentId = null;
  save();
}

function read() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY));
  } catch (error) {
    return null;
  }
}

function save() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch (error) {
    // storage full or blocked: keep playing with what is in memory
  }
}
