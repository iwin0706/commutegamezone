/* Window Words - letters scroll past like scenery; swipe neighbors into words. */
(function () {
  'use strict';
  var CGZ = window.CGZ, S = CGZ.store('windowwords');
  var FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
  var DICT = new Set(window.WW_WORDS.split(' '));
  window.WW_WORDS = null;

  var ROWS = 6, VIS = 6, START_TIME = 60, MAX_TIME = 99;
  var POINTS = [0, 0, 0, 100, 200, 350, 550, 800, 1100];
  var BONUS_TIME = [0, 0, 0, 2, 4, 7, 10, 14, 18];
  var BAG = (function () {
    var spec = 'E12A9I9O8N6R6T6L4S4U4D4G3B2C2M2P2F2H2V2W2Y2K1J1X1Q1Z1', bag = [];
    spec.replace(/([A-Z])(\d+)/g, function (_, ch, n) { for (var i = 0; i < +n; i++) bag.push(ch); });
    return bag;
  })();
  var VOWELS = 'AEIOU';

  var canvas = document.getElementById('c');
  var ctx = canvas.getContext('2d');
  var W = 0, H = 0, DPR = 1, cell = 50, left = 0, top = 0, fr = { x: 0, y: 0, w: 0, h: 0 };
  var g = null;           // the running ride
  var best = S.get('best', { score: 0, word: '' });
  var path = [], pointerId = null;
  var raf = 0, lastT = 0, paused = true;
  var fx = [];

  // ---------------------------------------------------------------- ride
  function newRide() {
    g = {
      v: 1, scroll: -0.5, cols: [], nextCol: 0, time: START_TIME, elapsed: 0,
      score: 0, found: [], used: {}, longest: '', rng: (Date.now() ^ 0x5bd1e995) | 0
    };
    fill();
  }
  function rnd() {
    g.rng = (g.rng + 0x6D2B79F5) | 0;
    var t = g.rng;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  function randomTile() {
    var r = rnd();
    return { ch: BAG[Math.floor(rnd() * BAG.length)], sp: r < 0.06 ? 'gold' : r < 0.11 ? 'ticket' : '', born: 0 };
  }
  function makeCol() {
    var tiles = [], vowels = 0, i;
    for (i = 0; i < ROWS; i++) {
      tiles.push(randomTile());
      if (VOWELS.indexOf(tiles[i].ch) >= 0) vowels++;
    }
    while (vowels < 2) {
      i = Math.floor(rnd() * ROWS);
      if (VOWELS.indexOf(tiles[i].ch) < 0) { tiles[i].ch = VOWELS[Math.floor(rnd() * 5)]; vowels++; }
    }
    return { id: g.nextCol++, tiles: tiles };
  }
  function fill() {
    while (g.nextCol - g.scroll < VIS + 1.5) g.cols.push(makeCol());
    while (g.cols.length && g.cols[0].id - g.scroll < -1.2) g.cols.shift();
  }
  function colById(id) {
    for (var i = 0; i < g.cols.length; i++) if (g.cols[i].id === id) return g.cols[i];
    return null;
  }
  function tileAt(p) { var c = colById(p.col); return c ? c.tiles[p.row] : null; }
  function letters(t) { return t.ch === 'Q' ? 'QU' : t.ch; }
  function currentWord() {
    return path.map(function (p) { var t = tileAt(p); return t ? letters(t) : ''; }).join('');
  }

  function speed() { return Math.min(0.34, 0.13 + g.elapsed * 0.0011); } // columns per second

  function update(dt) {
    g.elapsed += dt;
    g.time -= dt;
    g.scroll += speed() * dt;
    fill();
    // a selected tile drifting out of the window cancels the swipe
    if (path.length && path.some(function (p) { return p.col - g.scroll < -0.55; })) {
      path = [];
      showWord();
    }
    if (g.time <= 0) {
      g.time = 0;
      endRide();
    }
  }

  function submit() {
    var word = currentWord().toLowerCase(), now = performance.now();
    var el = document.getElementById('word');
    if (word.length < 3) { path = []; showWord(); return; }
    if (!DICT.has(word) || word.length > 8) {
      el.classList.remove('bad');
      void el.offsetWidth;
      el.classList.add('bad');
      CGZ.haptic('heavy');
      path = [];
      setTimeout(showWord, 300);
      return;
    }
    if (g.used[word]) {
      CGZ.toast('Already found "' + word.toUpperCase() + '"');
      path = [];
      showWord();
      return;
    }
    var len = Math.min(word.length, 8), mult = 1, extra = 0;
    path.forEach(function (p) {
      var t = tileAt(p);
      if (t.sp === 'gold') mult *= 2;
      if (t.sp === 'ticket') extra += 5;
    });
    var pts = POINTS[len] * mult, secs = BONUS_TIME[len] + extra;
    g.score += pts;
    g.time = Math.min(MAX_TIME, g.time + secs);
    g.used[word] = 1;
    g.found.unshift({ w: word, p: pts });
    if (word.length > g.longest.length) g.longest = word;
    var mid = path[Math.floor(path.length / 2)];
    fx.push({ text: '+' + pts, sub: '+' + secs + 's', col: mid.col, row: mid.row, t: now });
    path.forEach(function (p) {
      var c = colById(p.col);
      if (c) { c.tiles[p.row] = randomTile(); c.tiles[p.row].born = now; }
    });
    CGZ.haptic('tap');
    path = [];
    showWord();
    showFound();
    hud();
  }

  function endRide() {
    paused = true;
    var isBest = g.score > best.score;
    if (isBest) best.score = g.score;
    if (g.longest.length > (best.word || '').length) best.word = g.longest;
    S.set('best', best);
    S.del('run');
    CGZ.setSummary('windowwords', 'Best ' + CGZ.fmt(best.score));
    var done = g;
    g = null;
    CGZ.card(
      '<h2>End of the line</h2>' +
      '<p class="sub">The ride is over. ' + (done.found.length ? 'Your longest word was <b>' + done.longest.toUpperCase() + '</b>.' : 'No words this time. Try short ones like CAT or RIDE.') + '</p>' +
      (isBest ? '<div class="newbest">New best score!</div>' : '') +
      '<div class="stats"><div><strong>' + CGZ.fmt(done.score) + '</strong><span>POINTS</span></div>' +
      '<div><strong>' + done.found.length + '</strong><span>WORDS</span></div>' +
      '<div><strong>' + Math.round(done.elapsed) + 's</strong><span>RIDE</span></div></div>' +
      '<button class="btn" data-act="again">Ride again</button>' +
      '<button class="btn secondary" data-act="home">Back to Game Zone</button>' +
      '<p class="best">Best: ' + CGZ.fmt(best.score) + (best.word ? ' · longest word ' + best.word.toUpperCase() : '') + '</p>',
      { again: start, home: CGZ.goHome });
    hud();
  }

  // ---------------------------------------------------------------- DOM
  function hud() {
    document.getElementById('sub').textContent = 'Best ' + CGZ.fmt(best.score);
    document.getElementById('score').textContent = g ? CGZ.fmt(g.score) : '0';
    var t = g ? g.time : 0;
    document.getElementById('timeTxt').textContent = Math.ceil(t) + 's';
    document.getElementById('timeBar').style.width = Math.min(100, t / 60 * 100) + '%';
    document.getElementById('meter').classList.toggle('low', t < 10);
  }
  function showWord() {
    var el = document.getElementById('word');
    var w = currentWord();
    el.classList.remove('valid', 'used', 'bad');
    if (!w) { el.textContent = g ? 'SWIPE LETTERS' : ''; return; }
    el.textContent = w;
    var lw = w.toLowerCase();
    if (lw.length >= 3 && DICT.has(lw)) el.classList.add(g.used[lw] ? 'used' : 'valid');
  }
  function showFound() {
    var el = document.getElementById('found');
    el.innerHTML = '';
    if (!g || !g.found.length) {
      el.innerHTML = '<span class="hint">Words you find show up here.</span>';
      return;
    }
    g.found.slice(0, 12).forEach(function (f) {
      var s = document.createElement('span');
      s.textContent = f.w.toUpperCase();
      var em = document.createElement('em');
      em.textContent = '+' + f.p;
      s.appendChild(em);
      el.appendChild(s);
    });
  }

  // ---------------------------------------------------------------- layout & draw
  function onResize(w, h, dpr) {
    W = w; H = h; DPR = dpr;
    cell = Math.floor(Math.min((W - 28) / VIS, (H - 40) / ROWS, 72));
    left = Math.round((W - cell * VIS) / 2);
    fr = { x: left - 8, y: 10, w: cell * VIS + 16, h: Math.max(cell * ROWS + 16, H - 20) };
    top = Math.round(fr.y + (fr.h - cell * ROWS) * 0.62);
    draw(performance.now());
  }

  function tileCenter(colId, row) {
    return { x: left + (colId - g.scroll + 0.5) * cell, y: top + (row + 0.5) * cell };
  }

  function drawScenery(now) {
    var off = g ? g.scroll * cell : now / 60;
    var span = fr.w, base = fr.y + fr.h;
    ctx.save();
    CGZ.roundRect(ctx, fr.x, fr.y, fr.w, fr.h, 20);
    ctx.clip();
    var sky = ctx.createLinearGradient(0, fr.y, 0, base);
    sky.addColorStop(0, '#081028');
    sky.addColorStop(1, '#1c2c4e');
    ctx.fillStyle = sky;
    ctx.fillRect(fr.x, fr.y, fr.w, fr.h);
    // moon and stars stay put
    ctx.fillStyle = 'rgba(255,240,200,0.85)';
    ctx.beginPath(); ctx.arc(fr.x + span * 0.8, fr.y + Math.min(56, fr.h * 0.09), 17, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    for (var s = 0; s < 22; s++) {
      ctx.fillRect(fr.x + ((s * 97 + 13) % span), fr.y + 8 + ((s * 53) % (fr.h * 0.28)), 1.5, 1.5);
    }
    // far hills
    ctx.fillStyle = '#16233f';
    ctx.beginPath();
    ctx.moveTo(fr.x, base);
    for (var x = 0; x <= span; x += 8) {
      var wx = x + off * 0.15;
      ctx.lineTo(fr.x + x, fr.y + fr.h * 0.4 + Math.sin(wx / 90) * 24 + Math.sin(wx / 37) * 8);
    }
    ctx.lineTo(fr.x + span, base);
    ctx.fill();
    // near hills
    ctx.fillStyle = '#1d2c4d';
    ctx.beginPath();
    ctx.moveTo(fr.x, base);
    for (var x2 = 0; x2 <= span; x2 += 8) {
      var wx2 = x2 + off * 0.45;
      ctx.lineTo(fr.x + x2, fr.y + fr.h * 0.6 + Math.sin(wx2 / 70) * 15);
    }
    ctx.lineTo(fr.x + span, base);
    ctx.fill();
    // poles and wire rushing by
    ctx.fillStyle = '#26365c';
    var gap = cell * 2.3, p0 = -((off * 0.9) % gap), poleTop = fr.y + fr.h * 0.27;
    for (var px = p0; px < span + gap; px += gap) {
      ctx.fillRect(fr.x + px, poleTop, 4, base - poleTop);
      ctx.fillRect(fr.x + px - 10, poleTop + 4, 24, 3);
    }
    ctx.strokeStyle = '#26365c';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(fr.x, poleTop + 10);
    ctx.lineTo(fr.x + span, poleTop + 10);
    ctx.stroke();
    ctx.restore();
  }

  function drawTile(t, cx, cy, sel, now) {
    var s = cell * 0.84, x = cx - s / 2, y = cy - s / 2;
    var pop = t.born ? Math.min(1, (now - t.born) / 220) : 1;
    if (pop < 1) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(pop, pop);
      ctx.translate(-cx, -cy);
    }
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    CGZ.roundRect(ctx, x, y + 3, s, s, s * 0.22);
    ctx.fill();
    ctx.fillStyle = sel ? '#5cc0ff' : t.sp === 'gold' ? '#ffd166' : t.sp === 'ticket' ? '#a8ebb3' : 'rgba(238,242,251,0.95)';
    CGZ.roundRect(ctx, x, y, s, s, s * 0.22);
    ctx.fill();
    ctx.fillStyle = '#14203a';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    var txt = t.ch === 'Q' ? 'Qu' : t.ch;
    ctx.font = '800 ' + Math.round(s * (txt.length > 1 ? 0.42 : 0.52)) + 'px ' + FONT;
    ctx.fillText(txt, cx, cy + s * 0.03);
    if (t.sp) {
      ctx.font = '800 ' + Math.round(s * 0.2) + 'px ' + FONT;
      ctx.fillStyle = t.sp === 'gold' ? '#7a5200' : '#1f6b2c';
      ctx.fillText(t.sp === 'gold' ? 'x2' : '+5s', x + s * 0.78, y + s * 0.18);
    }
    if (pop < 1) ctx.restore();
  }

  function draw(now) {
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.fillStyle = '#0e1424';
    ctx.fillRect(0, 0, W, H);
    if (!W) return;
    drawScenery(now);

    if (g) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(fr.x, fr.y, fr.w, fr.h);
      ctx.clip();
      var selKeys = {};
      path.forEach(function (p) { selKeys[p.col + ':' + p.row] = 1; });
      g.cols.forEach(function (c) {
        c.tiles.forEach(function (t, r) {
          var p = tileCenter(c.id, r);
          drawTile(t, p.x, p.y, selKeys[c.id + ':' + r], now);
        });
      });
      if (path.length > 1) {
        ctx.strokeStyle = 'rgba(92,192,255,0.55)';
        ctx.lineWidth = cell * 0.16;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        path.forEach(function (p, i) {
          var c = tileCenter(p.col, p.row);
          if (i) ctx.lineTo(c.x, c.y); else ctx.moveTo(c.x, c.y);
        });
        ctx.stroke();
      }
      ctx.restore();

      fx = fx.filter(function (f) { return now - f.t < 1000; });
      fx.forEach(function (f) {
        var k = (now - f.t) / 1000, c = tileCenter(f.col, f.row);
        ctx.globalAlpha = k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '800 26px ' + FONT;
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(8,12,22,0.9)';
        ctx.strokeText(f.text, c.x, c.y - 20 - k * 40);
        ctx.fillStyle = '#ffd166';
        ctx.fillText(f.text, c.x, c.y - 20 - k * 40);
        ctx.font = '800 16px ' + FONT;
        ctx.strokeText(f.sub, c.x, c.y + 10 - k * 40);
        ctx.fillStyle = '#7fd88a';
        ctx.fillText(f.sub, c.x, c.y + 10 - k * 40);
        ctx.globalAlpha = 1;
      });
    }

    // window frame
    ctx.strokeStyle = '#3a4870';
    ctx.lineWidth = 8;
    CGZ.roundRect(ctx, fr.x - 2, fr.y - 2, fr.w + 4, fr.h + 4, 22);
    ctx.stroke();
    ctx.strokeStyle = '#4b5b88';
    ctx.lineWidth = 2;
    CGZ.roundRect(ctx, fr.x - 6, fr.y - 6, fr.w + 12, fr.h + 12, 24);
    ctx.stroke();
  }

  function loop(now) {
    raf = 0;
    var dt = Math.min(0.05, (now - lastT) / 1000);
    lastT = now;
    if (g && !paused) {
      update(dt);
      hud();
    }
    draw(now);
    if (g && !paused) raf = requestAnimationFrame(loop);
  }
  function resume() {
    paused = false;
    lastT = performance.now();
    if (!raf) raf = requestAnimationFrame(loop);
  }

  // ---------------------------------------------------------------- input
  function hit(x, y, strict) {
    if (!g) return null;
    var c = Math.floor((x - left) / cell + g.scroll), r = Math.floor((y - top) / cell);
    if (r < 0 || r >= ROWS || !colById(c)) return null;
    var ctr = tileCenter(c, r);
    if (strict && Math.hypot(x - ctr.x, y - ctr.y) > cell * 0.4) return null;
    return { col: c, row: r };
  }
  function pt(e) {
    var r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }
  canvas.addEventListener('pointerdown', function (e) {
    if (!g || paused || pointerId !== null) return;
    var p = pt(e), h = hit(p.x, p.y, false);
    if (!h) return;
    pointerId = e.pointerId;
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    path = [h];
    CGZ.haptic('tap');
    showWord();
  });
  canvas.addEventListener('pointermove', function (e) {
    if (e.pointerId !== pointerId || !path.length) return;
    var p = pt(e), h = hit(p.x, p.y, true);
    if (!h) return;
    var last = path[path.length - 1];
    if (h.col === last.col && h.row === last.row) return;
    var prev = path[path.length - 2];
    if (prev && prev.col === h.col && prev.row === h.row) { path.pop(); showWord(); return; }
    if (path.some(function (q) { return q.col === h.col && q.row === h.row; })) return;
    if (Math.abs(h.col - last.col) > 1 || Math.abs(h.row - last.row) > 1) return;
    if (currentWord().length >= 8) return;
    path.push(h);
    CGZ.haptic('tap');
    showWord();
  });
  function release(e) {
    if (e.pointerId !== pointerId) return;
    pointerId = null;
    if (g && !paused) submit();
  }
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', function (e) {
    if (e.pointerId !== pointerId) return;
    pointerId = null;
    path = [];
    showWord();
  });

  // ---------------------------------------------------------------- menus
  function saveRun() { if (g) S.set('run', g); }
  function pause() {
    if (!g || paused) return;
    paused = true;
    path = [];
    showWord();
    saveRun();
    CGZ.card(
      '<h2>Paused</h2><p class="sub">' + Math.ceil(g.time) + ' seconds of ride left · ' + CGZ.fmt(g.score) + ' points</p>' +
      '<button class="btn" data-act="resume">Resume</button>' +
      '<button class="btn secondary" data-act="help">How to play</button>' +
      '<button class="btn secondary" data-act="restart">Restart ride</button>' +
      '<button class="btn secondary" data-act="home">Back to Game Zone</button>',
      {
        resume: function () { CGZ.hideCard(); resume(); },
        help: function () { showHelp(function () { pausedMenuAgain(); }); },
        restart: start,
        home: CGZ.goHome
      });
  }
  function pausedMenuAgain() { paused = false; pause(); }

  function showHelp(after) {
    CGZ.card(
      '<h2>How to play</h2><ul>' +
      '<li>Letters drift past the window. <b>Swipe</b> across touching letters (sideways, up, down or diagonal) to spell a word of 3 to 8 letters.</li>' +
      '<li>Every word adds ride time. Longer words add much more.</li>' +
      '<li><b>Gold</b> tiles double the word score. <b>Green</b> tiles add 5 extra seconds.</li>' +
      '<li>Each word counts once per ride. Swipe back over a letter to undo it.</li>' +
      '<li>The train speeds up as you go. The ride ends when the time runs out.</li>' +
      '</ul><button class="btn" data-act="ok">' + (after ? 'Back' : 'Start the ride') + '</button>',
      { ok: function () { S.set('helpSeen', true); if (after) after(); else start(); } });
  }

  function start() {
    CGZ.hideCard();
    S.del('run');
    newRide();
    fx = [];
    path = [];
    showWord();
    showFound();
    hud();
    resume();
  }

  function startScreen() {
    var run = S.get('run', null);
    if (run && run.v === 1 && run.time > 0) {
      CGZ.card(
        '<h2>Window Words</h2><p class="sub">You have a ride in progress: ' + CGZ.fmt(run.score) + ' points, ' + Math.ceil(run.time) + ' seconds left.</p>' +
        '<button class="btn" data-act="cont">Continue ride</button>' +
        '<button class="btn secondary" data-act="new">New ride</button>' +
        '<button class="btn secondary" data-act="home">Back to Game Zone</button>',
        {
          cont: function () { CGZ.hideCard(); g = run; S.del('run'); fill(); showFound(); showWord(); hud(); resume(); },
          new: start,
          home: CGZ.goHome
        });
    } else if (!S.get('helpSeen', false)) {
      showHelp();
    } else {
      CGZ.card(
        '<h2>Window Words</h2><p class="sub">Spell words from the letters passing your window before the ride ends.</p>' +
        '<button class="btn" data-act="go">Start the ride</button>' +
        '<button class="btn secondary" data-act="help">How to play</button>' +
        '<button class="btn secondary" data-act="home">Back to Game Zone</button>' +
        (best.score ? '<p class="best">Best: ' + CGZ.fmt(best.score) + (best.word ? ' · longest word ' + best.word.toUpperCase() : '') + '</p>' : ''),
        { go: start, help: function () { showHelp(startScreen); }, home: CGZ.goHome });
    }
  }

  // ---------------------------------------------------------------- boot
  document.getElementById('pauseBtn').innerHTML = CGZ.ICONS.pause;
  document.getElementById('pauseBtn').addEventListener('click', function () { if (g) pause(); else startScreen(); });
  CGZ.onHidden(function () { if (g && !paused) pause(); else saveRun(); });
  CGZ.onBack(function () {
    if (g && !paused) { pause(); return true; }
    saveRun();
    return false;
  });
  CGZ.fitCanvas(canvas, onResize);
  hud();
  startScreen();

  window.__ww = { get g() { return g; }, dict: DICT, submitPath: function (p) { path = p; submit(); }, end: function () { g.time = 0.01; } };
})();
