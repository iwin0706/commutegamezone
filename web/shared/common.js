/* My Commute Game Zone - helpers shared by the hub and every game.
 * Exposes window.CGZ. Nothing here touches the network. */
(function () {
  'use strict';

  var HUB_URL = '../../index.html';

  // ---------------------------------------------------------------- storage
  function load(key, def) {
    try {
      var v = localStorage.getItem(key);
      return v == null ? def : JSON.parse(v);
    } catch (e) { return def; }
  }
  function save(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) { /* storage full or blocked */ }
  }
  function remove(key) {
    try { localStorage.removeItem(key); } catch (e) { /* ignore */ }
  }
  function store(id) {
    var p = 'cgz.' + id + '.';
    return {
      get: function (k, d) { return load(p + k, d); },
      set: function (k, v) { save(p + k, v); },
      del: function (k) { remove(p + k); }
    };
  }
  function settings() { return load('cgz.settings', { haptics: true }); }
  function setSettings(s) { save('cgz.settings', s); }
  // One-line progress text the hub shows under each game card.
  function setSummary(id, text) { save('cgz.summary.' + id, text); }
  function getSummary(id) { return load('cgz.summary.' + id, ''); }

  // ---------------------------------------------------------------- haptics
  function haptic(kind) {
    if (!settings().haptics) return;
    try {
      if (window.AndroidHost) {
        if (kind === 'heavy') window.AndroidHost.heavy(); else window.AndroidHost.tap();
      } else if (navigator.vibrate) {
        navigator.vibrate(kind === 'heavy' ? 35 : 8);
      }
    } catch (e) { /* optional */ }
  }

  // ---------------------------------------------------------------- numbers
  function fmt(n) {
    return String(Math.floor(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }
  var SUFFIX = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc'];
  function fmtBig(n) {
    if (!isFinite(n)) return '∞';
    if (n < 0) return '-' + fmtBig(-n);
    if (n < 1000) return n < 10 && n % 1 ? n.toFixed(1) : String(Math.floor(n));
    var i = 0;
    while (n >= 1000 && i < SUFFIX.length - 1) { n /= 1000; i++; }
    return (n >= 100 ? n.toFixed(0) : n >= 10 ? n.toFixed(1) : n.toFixed(2)) + SUFFIX[i];
  }
  function fmtTime(sec) {
    sec = Math.max(0, Math.floor(sec));
    var h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    if (h) return h + 'h ' + m + 'm';
    if (m) return m + 'm ' + (s < 10 ? '0' : '') + s + 's';
    return s + 's';
  }

  // ---------------------------------------------------------------- RNG
  // mulberry32; the state is a plain int so it can be saved and resumed.
  function rng(seed) {
    var st = { s: seed | 0 };
    function next() {
      st.s = (st.s + 0x6D2B79F5) | 0;
      var t = st.s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
    return {
      next: next,
      int: function (n) { return Math.floor(next() * n); },
      range: function (a, b) { return a + Math.floor(next() * (b - a + 1)); },
      pick: function (arr) { return arr[Math.floor(next() * arr.length)]; },
      chance: function (p) { return next() < p; },
      shuffle: function (arr) {
        for (var i = arr.length - 1; i > 0; i--) {
          var j = Math.floor(next() * (i + 1));
          var t = arr[i]; arr[i] = arr[j]; arr[j] = t;
        }
        return arr;
      },
      getState: function () { return st.s; },
      setState: function (v) { st.s = v | 0; }
    };
  }
  function seedFromString(str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }
  function todayKey() {
    var d = new Date();
    return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
  }

  // ---------------------------------------------------------------- overlay card
  var overlayEl = null, cardEl = null, cardActions = {};
  function ensureOverlay() {
    if (overlayEl) return;
    overlayEl = document.createElement('div');
    overlayEl.className = 'overlay hidden';
    cardEl = document.createElement('div');
    cardEl.className = 'card';
    overlayEl.appendChild(cardEl);
    document.body.appendChild(overlayEl);
    cardEl.addEventListener('click', function (e) {
      var t = e.target.closest('[data-act]');
      if (!t || t.disabled) return;
      var fn = cardActions[t.getAttribute('data-act')];
      if (fn) fn(t);
    });
  }
  // html is always built from fixed strings and numbers inside the app.
  function card(html, actions) {
    ensureOverlay();
    cardActions = actions || {};
    cardEl.innerHTML = html;
    cardEl.scrollTop = 0;
    overlayEl.classList.remove('hidden');
  }
  function hideCard() {
    if (overlayEl) overlayEl.classList.add('hidden');
  }
  function cardOpen() {
    return !!overlayEl && !overlayEl.classList.contains('hidden');
  }

  var toastEl = null, toastTimer = 0;
  function toast(text, ms) {
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.className = 'toast';
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = text;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('show'); }, ms || 1600);
  }

  // ---------------------------------------------------------------- navigation
  function goHome() { location.replace(HUB_URL); }
  var backHandler = null;
  function onBack(fn) { backHandler = fn; }
  // Called by the Android wrapper on the system back gesture.
  // Return 'exit' to let the app close; anything else means handled.
  window.cgzBack = function () {
    if (backHandler) {
      var r = backHandler();
      if (r === 'exit') return 'exit';
      if (r) return 'ok';
    }
    goHome();
    return 'ok';
  };

  // ---------------------------------------------------------------- canvas
  // Keeps a canvas sized to its CSS box at device resolution.
  function fitCanvas(canvas, onResize) {
    function apply() {
      var r = canvas.getBoundingClientRect();
      var dpr = Math.min(window.devicePixelRatio || 1, 3);
      canvas.width = Math.max(1, Math.round(r.width * dpr));
      canvas.height = Math.max(1, Math.round(r.height * dpr));
      onResize(r.width, r.height, dpr);
    }
    window.addEventListener('resize', apply);
    apply();
    return apply;
  }
  function roundRect(ctx, x, y, w, h, r) {
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  // Pause real-time games when the phone locks or the app goes to background.
  function onHidden(fn) {
    document.addEventListener('visibilitychange', function () { if (document.hidden) fn(); });
    window.addEventListener('pagehide', fn);
  }

  var ICONS = {
    pause: '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>',
    back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>',
    help: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M9.2 9a3 3 0 1 1 4.2 2.8c-.9.4-1.4 1.1-1.4 2.1v.6"/><circle cx="12" cy="18" r="0.6" fill="currentColor"/></svg>'
  };

  window.CGZ = {
    store: store, load: load, save: save, remove: remove,
    settings: settings, setSettings: setSettings,
    setSummary: setSummary, getSummary: getSummary,
    haptic: haptic, fmt: fmt, fmtBig: fmtBig, fmtTime: fmtTime,
    rng: rng, seedFromString: seedFromString, todayKey: todayKey,
    card: card, hideCard: hideCard, cardOpen: cardOpen, toast: toast,
    goHome: goHome, onBack: onBack, fitCanvas: fitCanvas, roundRect: roundRect,
    onHidden: onHidden, ICONS: ICONS
  };
})();
