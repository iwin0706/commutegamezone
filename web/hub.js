/* My Commute Game Zone - game picker */
(function () {
  'use strict';
  var CGZ = window.CGZ;

  var GAMES = [
    {
      id: 'lastcar', name: 'Last Car Packing', tint: '#ff7a7a', len: '10–20 min',
      tag: 'Seat every group in the car before the doors close.',
      icon: '<svg viewBox="0 0 36 36"><rect x="4" y="3" width="28" height="30" rx="5" fill="#33426a"/>' +
        '<rect x="7" y="6" width="22" height="7" rx="2" fill="#ff7a7a"/><rect x="7" y="15" width="10" height="15" rx="2" fill="#5cc0ff"/>' +
        '<rect x="19" y="15" width="10" height="6.5" rx="2" fill="#ffd15c"/><rect x="19" y="23.5" width="10" height="6.5" rx="2" fill="#7fd88a"/></svg>'
    },
    {
      id: 'signalbox', name: 'Signal Box', tint: '#5cc0ff', len: '1 min levels',
      tag: 'Flip the switches and send every train to its own station.',
      icon: '<svg viewBox="0 0 36 36" fill="none" stroke-linecap="round" stroke-linejoin="round">' +
        '<path d="M18 3v10M18 13l-9 9v10M18 13l9 9v10" stroke="#4a5a85" stroke-width="4"/>' +
        '<path d="M18 13l9 9v10" stroke="#5cc0ff" stroke-width="4"/>' +
        '<circle cx="18" cy="13" r="4" fill="#ffd166" stroke="none"/><rect x="5" y="28" width="8" height="5" rx="1.5" fill="#ff7a7a" stroke="none"/>' +
        '<rect x="23" y="28" width="8" height="5" rx="1.5" fill="#5cc0ff" stroke="none"/></svg>'
    },
    {
      id: 'commuterun', name: 'Commute Run', tint: '#a48bff', len: '~15 min run',
      tag: 'A card battle across 10 stations. One run, one ride.',
      icon: '<svg viewBox="0 0 36 36"><rect x="5" y="8" width="15" height="22" rx="3" fill="#5c4a9e" transform="rotate(-12 12 19)"/>' +
        '<rect x="15" y="6" width="16" height="23" rx="3" fill="#a48bff"/><path d="M23 11l2.2 4.6 5 .6-3.7 3.4 1 5-4.5-2.5-4.5 2.5 1-5-3.7-3.4 5-.6z" fill="#fff" transform="translate(0 -0.5) scale(1) "/></svg>'
    },
    {
      id: 'windowwords', name: 'Window Words', tint: '#7fd88a', len: '2–4 min',
      tag: 'Letters drift past the window. Swipe them into words.',
      icon: '<svg viewBox="0 0 36 36"><rect x="3" y="6" width="30" height="24" rx="5" fill="#33426a"/>' +
        '<rect x="6" y="10" width="11" height="11" rx="2.5" fill="#7fd88a"/><rect x="19" y="10" width="11" height="11" rx="2.5" fill="#e9eefc"/>' +
        '<text x="11.5" y="19" font-size="9" font-weight="800" text-anchor="middle" fill="#123" font-family="sans-serif">W</text>' +
        '<text x="24.5" y="19" font-size="9" font-weight="800" text-anchor="middle" fill="#123" font-family="sans-serif">O</text>' +
        '<rect x="6" y="23" width="24" height="3" rx="1.5" fill="#4a5a85"/></svg>'
    },
    {
      id: 'lantern', name: 'Lantern Depths', tint: '#ffa25c', len: 'stop anytime',
      tag: 'A one-screen dungeon. Nothing moves until you do.',
      icon: '<svg viewBox="0 0 36 36"><circle cx="18" cy="20" r="14" fill="#ffa25c" opacity="0.18"/>' +
        '<path d="M14 9h8M18 5v4" stroke="#c9d3ee" stroke-width="2.4" stroke-linecap="round"/>' +
        '<rect x="12" y="10" width="12" height="17" rx="3" fill="#2a3658" stroke="#c9d3ee" stroke-width="2"/>' +
        '<path d="M18 14c2.5 3 2.5 5.5 0 8-2.5-2.5-2.5-5 0-8z" fill="#ffd166"/><rect x="11" y="27" width="14" height="3" rx="1.5" fill="#c9d3ee"/></svg>'
    },
    {
      id: 'nightline', name: 'Night Line', tint: '#ffd15c', len: '2 min check-in',
      tag: 'Run a train company that keeps earning while you are away.',
      icon: '<svg viewBox="0 0 36 36"><path d="M26 5a9 9 0 1 0 5 13A7 7 0 0 1 26 5z" fill="#ffd15c"/>' +
        '<path d="M3 30h30" stroke="#4a5a85" stroke-width="3" stroke-linecap="round"/>' +
        '<rect x="5" y="20" width="18" height="8" rx="3" fill="#5cc0ff"/><rect x="8" y="22" width="4" height="3" rx="1" fill="#0e1424"/>' +
        '<rect x="14" y="22" width="4" height="3" rx="1" fill="#0e1424"/></svg>'
    }
  ];

  function render() {
    var grid = document.getElementById('grid');
    grid.innerHTML = '';
    GAMES.forEach(function (g) {
      var b = document.createElement('button');
      b.className = 'game';
      b.style.setProperty('--tint', g.tint);
      b.setAttribute('data-id', g.id);
      var prog = CGZ.getSummary(g.id);
      b.innerHTML =
        '<div class="icon">' + g.icon + '</div>' +
        '<h2></h2><p class="tag"></p>' +
        '<div class="meta"><span class="len"></span><span class="prog"></span></div>';
      b.querySelector('h2').textContent = g.name;
      b.querySelector('.tag').textContent = g.tag;
      b.querySelector('.len').textContent = g.len;
      b.querySelector('.prog').textContent = prog || 'New';
      b.addEventListener('click', function () {
        CGZ.haptic('tap');
        location.replace('games/' + g.id + '/index.html');
      });
      grid.appendChild(b);
    });
  }

  function showSettings() {
    var s = CGZ.settings();
    CGZ.card(
      '<h2>Settings</h2>' +
      '<div class="setting"><div>Vibration<small>Short buzz on taps and moves</small></div>' +
      '<button class="switch' + (s.haptics ? ' on' : '') + '" data-act="haptics" aria-label="Vibration"></button></div>' +
      '<div class="setting"><div>Reset progress<small>Clears saves and best scores for all six games</small></div></div>' +
      '<button class="btn danger" data-act="reset">Reset everything</button>' +
      '<button class="btn secondary" data-act="close">Close</button>' +
      '<p class="best">My Commute Game Zone 1.0 · fully offline</p>',
      {
        haptics: function (el) {
          var cur = CGZ.settings();
          cur.haptics = !cur.haptics;
          CGZ.setSettings(cur);
          el.classList.toggle('on', cur.haptics);
          CGZ.haptic('tap');
        },
        reset: confirmReset,
        close: CGZ.hideCard
      });
  }

  function confirmReset() {
    CGZ.card(
      '<h2>Reset everything?</h2>' +
      '<p class="sub">All saved rides, levels, companies and best scores will be deleted. This cannot be undone.</p>' +
      '<button class="btn danger" data-act="yes">Delete all progress</button>' +
      '<button class="btn secondary" data-act="no">Cancel</button>',
      {
        yes: function () {
          var keep = CGZ.settings();
          var keys = [];
          for (var i = 0; i < localStorage.length; i++) keys.push(localStorage.key(i));
          keys.forEach(function (k) {
            if (k.indexOf('cgz.') === 0 || k.indexOf('lastcar.') === 0) localStorage.removeItem(k);
          });
          CGZ.setSettings(keep);
          CGZ.hideCard();
          render();
          CGZ.toast('Progress cleared');
        },
        no: showSettings
      });
  }

  document.getElementById('settingsBtn').addEventListener('click', showSettings);
  CGZ.onBack(function () {
    if (CGZ.cardOpen()) { CGZ.hideCard(); return true; }
    return 'exit';
  });
  render();
})();
