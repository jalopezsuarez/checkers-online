// Applies the saved look before the first paint (loaded synchronously, before the modules).
(function () {
  var saved = {};
  try {
    saved = JSON.parse(localStorage.getItem('checkers-online')) || {};
  } catch (error) {
    // nothing saved yet
  }
  var prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  var root = document.documentElement;
  root.setAttribute('data-appearance', saved.appearance || (prefersDark ? 'dark' : 'light'));
  root.setAttribute('data-board', saved.board || 'mono');
})();
