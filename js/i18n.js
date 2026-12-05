// Interface texts in Spanish and English, chosen from the browser language.

const TEXTS = {
  es: {
    games: 'Partidas',
    settings: 'Ajustes',
    close: 'Cerrar',
    newGame: 'Nueva partida',
    inviteFriend: 'Invitar a un amigo',
    inviteHint: 'Comparte el enlace y empezad a jugar',
    againstAi: 'Contra la IA',
    myGames: 'Mis partidas',
    noGames: 'Todavía no tienes partidas',
    easy: 'Fácil',
    medium: 'Media',
    hard: 'Difícil',
    expert: 'Experta',
    ai: 'IA',
    alias: 'Alias',
    aliasPlaceholder: 'Tu nombre',
    appearance: 'Apariencia',
    light: 'Claro',
    dark: 'Oscuro',
    boardTheme: 'Tablero',
    opponent: 'Rival',
    white: 'Blancas',
    black: 'Negras',
    invite: 'Invitar rival',
    waiting: 'Esperando rival',
    connecting: 'Conectando…',
    yourTurn: 'Tu turno',
    theirTurn: 'Su turno',
    thinking: 'Pensando…',
    turnOf: 'Turno de {name}',
    youWon: 'Has ganado',
    youLost: 'Has perdido',
    winnerIs: 'Gana {name}',
    draw: 'Tablas',
    spectator: 'Espectador',
    lastMove: 'Última jugada: {when}',
    justNow: 'ahora mismo',
    minutesAgo: 'hace {n} min',
    hoursAgo: 'hace {n} h',
    daysAgo: 'hace {n} d',
    share: 'Compartir enlace',
    remove: 'Borrar',
    confirmRemove: '¿Borrar?',
    linkCopied: 'Enlace copiado',
    shareText: 'Te reto a una partida de damas',
    gameNotFound: 'La partida ya no existe',
    onlineUnavailable: 'El juego online no está disponible',
  },
  en: {
    games: 'Games',
    settings: 'Settings',
    close: 'Close',
    newGame: 'New game',
    inviteFriend: 'Invite a friend',
    inviteHint: 'Share the link and start playing',
    againstAi: 'Against the AI',
    myGames: 'My games',
    noGames: 'You have no games yet',
    easy: 'Easy',
    medium: 'Medium',
    hard: 'Hard',
    expert: 'Expert',
    ai: 'AI',
    alias: 'Alias',
    aliasPlaceholder: 'Your name',
    appearance: 'Appearance',
    light: 'Light',
    dark: 'Dark',
    boardTheme: 'Board',
    opponent: 'Opponent',
    white: 'White',
    black: 'Black',
    invite: 'Invite opponent',
    waiting: 'Waiting for opponent',
    connecting: 'Connecting…',
    yourTurn: 'Your turn',
    theirTurn: 'Their turn',
    thinking: 'Thinking…',
    turnOf: '{name} to move',
    youWon: 'You won',
    youLost: 'You lost',
    winnerIs: '{name} wins',
    draw: 'Draw',
    spectator: 'Spectator',
    lastMove: 'Last move: {when}',
    justNow: 'just now',
    minutesAgo: '{n} min ago',
    hoursAgo: '{n} h ago',
    daysAgo: '{n} d ago',
    share: 'Share link',
    remove: 'Delete',
    confirmRemove: 'Delete?',
    linkCopied: 'Link copied',
    shareText: 'I challenge you to a game of checkers',
    gameNotFound: 'This game no longer exists',
    onlineUnavailable: 'Online play is not available',
  },
};

export const language = /^es\b/i.test(navigator.language || '') ? 'es' : 'en';

export function t(key, values) {
  const text = TEXTS[language][key] || key;
  return text.replace(/\{(\w+)\}/g, (match, name) => (values && values[name] != null ? values[name] : match));
}

// How long ago a moment was: minutes, hours and days at first, then the date.
export function timeAgo(time) {
  const minutes = Math.floor((Date.now() - time) / 60000);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);
  if (minutes < 1) return t('justNow');
  if (hours < 1) return t('minutesAgo', { n: minutes });
  if (days < 1) return t('hoursAgo', { n: hours });
  if (days < 7) return t('daysAgo', { n: days });
  return new Date(time).toLocaleDateString(language, { day: 'numeric', month: 'short' });
}

// Fills in the static markup: data-i18n sets the text, data-i18n-label the accessible name,
// data-i18n-placeholder the placeholder.
export function translatePage() {
  document.documentElement.lang = language;
  each('[data-i18n]', (node) => { node.textContent = t(node.getAttribute('data-i18n')); });
  each('[data-i18n-label]', (node) => { node.setAttribute('aria-label', t(node.getAttribute('data-i18n-label'))); });
  each('[data-i18n-placeholder]', (node) => { node.placeholder = t(node.getAttribute('data-i18n-placeholder')); });
}

function each(selector, action) {
  Array.prototype.forEach.call(document.querySelectorAll(selector), action);
}
