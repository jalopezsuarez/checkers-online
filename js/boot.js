// Applies the saved look before the first paint (loaded synchronously, before the modules).
// The status bar of the installed web app is coloured here too: iOS reads these tags
// while the page loads, so they must carry the right values from the start.
(function () {
  var saved = {};
  try {
    saved = JSON.parse(localStorage.getItem('checkers-online')) || {};
  } catch (error) {
    // nothing saved yet
  }
  var prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  var dark = saved.appearance ? saved.appearance === 'dark' : prefersDark;
  var root = document.documentElement;
  root.setAttribute('data-appearance', dark ? 'dark' : 'light');
  root.setAttribute('data-board', saved.board || 'mono');

  function meta(name, content) {
    var tag = document.createElement('meta');
    tag.name = name;
    tag.content = content;
    document.head.appendChild(tag);
  }
  // Keep both colours in sync with --bg in the stylesheet and THEME_COLORS in ui.js.
  meta('theme-color', dark ? '#161719' : '#f2f2f0');
  // Dark: the page itself shows behind the status bar. Light: a bar in the page colour.
  meta('apple-mobile-web-app-status-bar-style', dark ? 'black-translucent' : 'default');
})();
