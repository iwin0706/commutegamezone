/* Signal Box - route colored trains through a tree of switches. */
(function () {
  'use strict';
  var CGZ = window.CGZ, S = CGZ.store('signalbox');
  var MAX_LEVEL = 60;
  var COLORS = [
    { c: '#ff7a7a', sym: 'circle' },
    { c: '#5cc0ff', sym: 'square' },
    { c: '#ffd15c', sym: 'triangle' },
    { c: '#7fd88a', sym: 'diamond' },
    { c: '#a48bff', sym: 'star' },
    { c: '#ffa25c', sym: 'ring' }
  ];
  var TRAIN_GAP = 46;

  var progress = S.get('progress', { unlocked: 1, stars: {} });

  var canvas = document.getElementById('c');
  var ctx = canvas.getContext('2d');
  var W = 0, H = 0, DPR = 1, bd = null;
  var lv = null, raf = 0, lastT = 0, paused = true;
  var applySize = null;

  // ---------------------------------------------------------------- levels
  function spec(n) {
    return {
      n: n,
      stations: Math.min(2 + Math.floor(n / 2), 6),
      entries: n >= 8 ? 2 : 1,
      trains: Math.min(6 + n * 2, 34),
      speed: Math.min(0.095 + n * 0.006, 0.21),     // board heights per second
      interval: Math.max(1.2, 3.6 - n * 0.17),       // seconds between trains
      maxDepth: n < 4 ? 2 : 3
    };
  }

  function buildTree(r, n, depth, maxDepth) {
    if (n === 1) return { leaf: true };
    var cap = Math.pow(2, maxDepth - depth - 1);
    var lo = Math.max(1, n - cap), hi = Math.min(n - 1, cap);
    var a = r.range(lo, hi);
    return {
      leaf: false,
      state: r.int(2),
      kids: [buildTree(r, a, depth + 1, maxDepth), buildTree(r, n - a, depth + 1, maxDepth)]
    };
  }
  function leavesOf(node, out) {
    if (node.leaf) out.push(node);
    else { leavesOf(node.kids[0], out); leavesOf(node.kids[1], out); }
    return out;
  }
  function switchesOf(node, out) {
    if (!node.leaf) { out.push(node); switchesOf(node.kids[0], out); switchesOf(node.kids[1], out); }
    return out;
  }

  function startLevel(n) {
    var sp = spec(n);
    var r = CGZ.rng(CGZ.seedFromString('signalbox-map-' + n));
    var roots = [];
    if (sp.entries === 1) {
      roots.push(buildTree(r, sp.stations, 0, sp.maxDepth));
    } else {
      var a = Math.floor(sp.stations / 2);
      roots.push(buildTree(r, a, 0, 2));
      roots.push(buildTree(r, sp.stations - a, 0, 2));
    }
    var leaves = [];
    roots.forEach(function (t) { leavesOf(t, leaves); });
    var cols = r.shuffle(COLORS.map(function (_, i) { return i; })).slice(0, leaves.length);
    leaves.forEach(function (l, i) { l.color = cols[i]; });
    var switches = [];
    roots.forEach(function (t) {
      t.colors = leavesOf(t, []).map(function (l) { return l.color; });
      switchesOf(t, switches);
    });
    lv = {
      n: n, sp: sp, roots: roots, leaves: leaves, switches: switches,
      trains: [], spawned: 0, done: 0, ok: 0, bad: 0,
      timer: 1.0, fx: [], over: false,
      rng: CGZ.rng((Date.now() ^ (n * 7919)) >>> 0)
    };
    show('play');
    applySize();
    updateHud();
    if (n === 1 && !S.get('tutorialSeen', false)) {
      showHelp(function () { S.set('tutorialSeen', true); CGZ.hideCard(); resume(); });
    } else {
      resume();
    }
  }

  // ---------------------------------------------------------------- layout
  function onResize(w, h, dpr) {
    W = w; H = h; DPR = dpr;
    bd = { x: 14, y: 8, w: Math.max(10, W - 28), h: Math.max(10, H - 8 - 62) };
    if (lv) layoutLevel();
    draw(performance.now());
  }

  function setEdge(e, pts, to) {
    var oldLen = e.len || 0;
    e.pts = pts;
    e.to = to;
    e.cum = [0];
    var len = 0;
    for (var i = 1; i < pts.length; i++) {
      len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      e.cum.push(len);
    }
    e.len = len;
    // rails and sleepers are cached because they only change on resize
    e.railA = [];
    e.railB = [];
    for (var j = 0; j < pts.length; j++) {
      var a = pts[Math.max(0, j - 1)], b = pts[Math.min(pts.length - 1, j + 1)];
      var dx = b[0] - a[0], dy = b[1] - a[1], m = Math.hypot(dx, dy) || 1;
      var nx = -dy / m * 4, ny = dx / m * 4;
      e.railA.push([pts[j][0] + nx, pts[j][1] + ny]);
      e.railB.push([pts[j][0] - nx, pts[j][1] - ny]);
    }
    e.sleepers = [];
    for (var s = 6; s < len; s += 11) {
      var p = pointAt(e, s);
      var sx = -Math.sin(p.a) * 8, sy = Math.cos(p.a) * 8;
      e.sleepers.push([p.x - sx, p.y - sy, p.x + sx, p.y + sy]);
    }
    return oldLen;
  }

  function curve(x0, y0, x1, y1) {
    var h = Math.min(y1 - y0, bd.h * 0.17), pts = [];
    for (var i = 0; i <= 20; i++) {
      var t = i / 20, u = 1 - t;
      // cubic with vertical tangents at both ends
      var x = u * u * u * x0 + 3 * u * u * t * x0 + 3 * u * t * t * x1 + t * t * t * x1;
      var y = u * u * u * y0 + 3 * u * u * t * (y0 + h / 2) + 3 * u * t * t * (y0 + h / 2) + t * t * t * (y0 + h);
      pts.push([x, y]);
    }
    if (y0 + h < y1 - 0.5) pts.push([x1, y1]);
    return pts;
  }

  function layoutLevel() {
    var n = lv.leaves.length, D = 0;
    lv.leaves.forEach(function (l, i) { l.nx = (i + 0.5) / n; });
    function pass(node, d) {
      node.depth = d;
      if (!node.leaf) {
        D = Math.max(D, d);
        pass(node.kids[0], d + 1);
        pass(node.kids[1], d + 1);
        node.nx = (node.kids[0].nx + node.kids[1].nx) / 2;
      }
    }
    lv.roots.forEach(function (r) { pass(r, 0); });
    var scale = {};
    function place(node) {
      node.px = bd.x + node.nx * bd.w;
      node.py = bd.y + (node.leaf ? bd.h : bd.h * (0.17 + node.depth * (D ? 0.5 / D : 0)));
      if (!node.leaf) {
        node.kids.forEach(place);
        node.kidEdges = node.kidEdges || [{}, {}];
        node.kids.forEach(function (k, i) {
          var old = setEdge(node.kidEdges[i], curve(node.px, node.py, k.px, k.py), k);
          scale[edgeKey(node.kidEdges[i])] = old ? node.kidEdges[i].len / old : 1;
        });
      }
    }
    lv.roots.forEach(function (r) {
      place(r);
      r.inEdge = r.inEdge || {};
      var old = setEdge(r.inEdge, [[r.px, bd.y], [r.px, r.py]], r);
      r.inEdge.isEntry = true;
      scale[edgeKey(r.inEdge)] = old ? r.inEdge.len / old : 1;
    });
    lv.trains.forEach(function (t) { t.d *= scale[edgeKey(t.edge)] || 1; });
    lv.stationW = Math.min(66, bd.w / n * 0.8);
  }
  var edgeIds = 0;
  function edgeKey(e) { if (!e.key) e.key = 'e' + (++edgeIds); return e.key; }

  function pointAt(e, d) {
    var pts = e.pts, cum = e.cum, i = 1;
    d = Math.max(0, Math.min(d, e.len));
    while (i < cum.length - 1 && cum[i] < d) i++;
    var a = pts[i - 1], b = pts[i], seg = (cum[i] - cum[i - 1]) || 1, k = (d - cum[i - 1]) / seg;
    return { x: a[0] + (b[0] - a[0]) * k, y: a[1] + (b[1] - a[1]) * k, a: Math.atan2(b[1] - a[1], b[0] - a[0]) };
  }

  // ---------------------------------------------------------------- simulation
  function entryClear(root) {
    for (var i = 0; i < lv.trains.length; i++) {
      var t = lv.trains[i];
      if (t.edge === root.inEdge && t.d < TRAIN_GAP) return false;
    }
    return true;
  }

  function update(dt, now) {
    var sp = lv.sp, speed = sp.speed * bd.h;
    if (lv.spawned < sp.trains) {
      lv.timer -= dt;
      if (lv.timer <= 0) {
        var free = lv.roots.filter(entryClear);
        if (free.length) {
          var root = lv.rng.pick(free);
          lv.trains.push({ color: lv.rng.pick(root.colors), edge: root.inEdge, d: 0 });
          lv.spawned++;
          lv.timer = sp.interval * (0.8 + lv.rng.next() * 0.45);
        }
      }
    }
    for (var i = lv.trains.length - 1; i >= 0; i--) {
      var tr = lv.trains[i];
      tr.d += speed * dt;
      while (tr.d >= tr.edge.len) {
        var node = tr.edge.to;
        tr.d -= tr.edge.len;
        if (node.leaf) {
          deliver(tr, node, now);
          lv.trains.splice(i, 1);
          break;
        }
        tr.edge = node.kidEdges[node.state];
      }
    }
    var allowed = Math.floor(sp.trains * 0.3);
    if (!lv.over && (lv.done >= sp.trains || lv.bad > allowed)) finish();
  }

  function deliver(tr, node, now) {
    var ok = node.color === tr.color;
    lv.done++;
    if (ok) lv.ok++; else lv.bad++;
    lv.fx.push({ x: node.px, y: node.py + 22, ok: ok, t: now });
    node.flash = { ok: ok, t: now };
    CGZ.haptic(ok ? 'tap' : 'heavy');
    updateHud();
  }

  function finish() {
    lv.over = true;
    var sp = lv.sp, pct = lv.ok / sp.trains;
    var stars = lv.bad === 0 && lv.done >= sp.trains ? 3 : pct >= 0.85 ? 2 : pct >= 0.7 && lv.done >= sp.trains ? 1 : 0;
    if (stars > 0) {
      progress.stars[lv.n] = Math.max(progress.stars[lv.n] || 0, stars);
      progress.unlocked = Math.min(MAX_LEVEL, Math.max(progress.unlocked, lv.n + 1));
      S.set('progress', progress);
    }
    updateSummary();
    var n = lv.n, ok = lv.ok, total = sp.trains;
    setTimeout(function () {
      paused = true;
      var starTxt = '<div style="font-size:34px;text-align:center;letter-spacing:6px;margin:4px 0 10px;color:#ffd166">' +
        '★★★'.slice(0, stars) + '<span style="color:#34426a">' + '★★★'.slice(0, 3 - stars) + '</span></div>';
      if (stars > 0) {
        CGZ.card(
          '<h2>Level ' + n + ' cleared</h2>' + starTxt +
          '<p class="sub" style="text-align:center">' + ok + ' of ' + total + ' trains reached the right station.' +
          (stars < 3 ? ' Clear it with no mistakes for 3 stars.' : '') + '</p>' +
          (n < MAX_LEVEL ? '<button class="btn" data-act="next">Next level</button>' : '<p class="sub" style="text-align:center">That was the final level. Well routed!</p>') +
          '<button class="btn secondary" data-act="retry">Play again</button>' +
          '<button class="btn secondary" data-act="levels">All levels</button>',
          {
            next: function () { CGZ.hideCard(); startLevel(n + 1); },
            retry: function () { CGZ.hideCard(); startLevel(n); },
            levels: function () { CGZ.hideCard(); showLevels(); }
          });
      } else {
        CGZ.card(
          '<h2>Signal failure</h2>' + starTxt +
          '<p class="sub" style="text-align:center">Too many trains went to the wrong station. Get at least 70% right to clear the level.</p>' +
          '<button class="btn" data-act="retry">Try again</button>' +
          '<button class="btn secondary" data-act="levels">All levels</button>',
          {
            retry: function () { CGZ.hideCard(); startLevel(n); },
            levels: function () { CGZ.hideCard(); showLevels(); }
          });
      }
    }, 700);
  }

  // ---------------------------------------------------------------- loop
  function loop(now) {
    raf = 0;
    if (!lv) return;
    var dt = Math.min(0.05, (now - lastT) / 1000);
    lastT = now;
    if (!paused && !lv.over) update(dt, now);
    draw(now);
    if (!paused || lv.fx.length) raf = requestAnimationFrame(loop);
  }
  function resume() {
    paused = false;
    lastT = performance.now();
    if (!raf) raf = requestAnimationFrame(loop);
  }
  function pause() {
    if (!lv || lv.over || paused) return;
    paused = true;
    CGZ.card(
      '<h2>Paused</h2><p class="sub">Level ' + lv.n + ' · ' + lv.done + ' of ' + lv.sp.trains + ' trains done</p>' +
      '<button class="btn" data-act="resume">Resume</button>' +
      '<button class="btn secondary" data-act="restart">Restart level</button>' +
      '<button class="btn secondary" data-act="levels">All levels</button>' +
      '<button class="btn secondary" data-act="home">Back to Game Zone</button>',
      {
        resume: function () { CGZ.hideCard(); resume(); },
        restart: function () { CGZ.hideCard(); startLevel(lv.n); },
        levels: function () { CGZ.hideCard(); showLevels(); },
        home: CGZ.goHome
      });
  }

  // ---------------------------------------------------------------- drawing
  function path(pts) {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (var i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  }

  function drawEdge(e, lit) {
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    path(e.pts);
    ctx.strokeStyle = '#18213a';
    ctx.lineWidth = 20;
    ctx.stroke();
    ctx.strokeStyle = lit ? '#4a5a85' : '#2a3452';
    ctx.lineWidth = 3;
    ctx.lineCap = 'butt';
    ctx.beginPath();
    e.sleepers.forEach(function (s) { ctx.moveTo(s[0], s[1]); ctx.lineTo(s[2], s[3]); });
    ctx.stroke();
    ctx.lineCap = 'round';
    ctx.strokeStyle = lit ? '#d5ddf3' : '#4b5675';
    ctx.lineWidth = 2;
    path(e.railA); ctx.stroke();
    path(e.railB); ctx.stroke();
  }

  function drawSymbol(sym, x, y, r, color) {
    ctx.fillStyle = color;
    ctx.strokeStyle = color;
    ctx.beginPath();
    if (sym === 'circle') { ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); }
    else if (sym === 'square') { ctx.rect(x - r * 0.85, y - r * 0.85, r * 1.7, r * 1.7); ctx.fill(); }
    else if (sym === 'triangle') { ctx.moveTo(x, y - r); ctx.lineTo(x + r, y + r * 0.8); ctx.lineTo(x - r, y + r * 0.8); ctx.closePath(); ctx.fill(); }
    else if (sym === 'diamond') { ctx.moveTo(x, y - r * 1.1); ctx.lineTo(x + r, y); ctx.lineTo(x, y + r * 1.1); ctx.lineTo(x - r, y); ctx.closePath(); ctx.fill(); }
    else if (sym === 'star') {
      for (var i = 0; i < 10; i++) {
        var a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r * 1.1;
        if (i) ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); else ctx.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
      }
      ctx.closePath();
      ctx.fill();
    } else { ctx.lineWidth = Math.max(1.5, r * 0.45); ctx.arc(x, y, r * 0.8, 0, Math.PI * 2); ctx.stroke(); }
  }

  function draw(now) {
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.fillStyle = '#0e1424';
    ctx.fillRect(0, 0, W, H);
    if (!lv || !bd) return;

    // tracks: inactive branches first so lit ones sit on top
    lv.switches.forEach(function (s) { drawEdge(s.kidEdges[1 - s.state], false); });
    lv.switches.forEach(function (s) { drawEdge(s.kidEdges[s.state], true); });
    lv.roots.forEach(function (r) { drawEdge(r.inEdge, true); });

    // tunnel mouths
    lv.roots.forEach(function (r) {
      ctx.fillStyle = '#05080f';
      CGZ.roundRect(ctx, r.px - 20, bd.y - 4, 40, 20, 8);
      ctx.fill();
      ctx.strokeStyle = '#3a4870';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(r.px, bd.y + 12, 20, Math.PI, 0);
      ctx.stroke();
    });

    // stations
    var sw = lv.stationW;
    lv.leaves.forEach(function (l) {
      var col = COLORS[l.color], x = l.px - sw / 2, y = l.py + 2;
      ctx.fillStyle = '#0a0f1c';
      ctx.fillRect(l.px - sw / 2 - 4, y + 42, sw + 8, 4);
      ctx.fillStyle = col.c;
      CGZ.roundRect(ctx, x, y, sw, 40, 10);
      ctx.fill();
      drawSymbol(col.sym, l.px, y + 20, 9, '#121a2e');
      if (l.flash) {
        var k = (now - l.flash.t) / 600;
        if (k < 1) {
          ctx.strokeStyle = l.flash.ok ? 'rgba(126,224,163,' + (1 - k) + ')' : 'rgba(255,107,107,' + (1 - k) + ')';
          ctx.lineWidth = 4;
          CGZ.roundRect(ctx, x - 4 - k * 6, y - 4 - k * 6, sw + 8 + k * 12, 48 + k * 12, 13);
          ctx.stroke();
        }
      }
    });

    // trains
    lv.trains.forEach(function (t) {
      var p = pointAt(t.edge, t.d), col = COLORS[t.color];
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.a);
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      CGZ.roundRect(ctx, -16, -9, 34, 21, 7);
      ctx.fill();
      ctx.fillStyle = col.c;
      CGZ.roundRect(ctx, -17, -10, 34, 20, 7);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      CGZ.roundRect(ctx, 9, -7, 5, 14, 2);
      ctx.fill();
      ctx.restore();
      drawSymbol(col.sym, p.x - Math.cos(p.a) * 3, p.y - Math.sin(p.a) * 3, 5, '#121a2e');
    });

    // switches
    lv.switches.forEach(function (s) {
      var e = s.kidEdges[s.state], tip = pointAt(e, 26);
      var a = Math.atan2(tip.y - s.py, tip.x - s.px);
      ctx.beginPath();
      ctx.arc(s.px, s.py, 22, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,209,102,0.16)';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(s.px, s.py, 15, 0, Math.PI * 2);
      ctx.fillStyle = '#ffd166';
      ctx.fill();
      ctx.save();
      ctx.translate(s.px, s.py);
      ctx.rotate(a);
      ctx.fillStyle = '#1a1405';
      ctx.beginPath();
      ctx.moveTo(10, 0);
      ctx.lineTo(-4, -7);
      ctx.lineTo(-1, 0);
      ctx.lineTo(-4, 7);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      if (s.pulse) {
        var k = (now - s.pulse) / 300;
        if (k < 1) {
          ctx.strokeStyle = 'rgba(255,209,102,' + (1 - k) + ')';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(s.px, s.py, 16 + k * 14, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
    });

    // floating ticks and crosses
    lv.fx = lv.fx.filter(function (f) { return now - f.t < 800; });
    lv.fx.forEach(function (f) {
      var k = (now - f.t) / 800;
      ctx.globalAlpha = 1 - k;
      ctx.font = '800 22px ' + 'system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = f.ok ? '#7ee0a3' : '#ff6b6b';
      ctx.fillText(f.ok ? '+1' : 'X', f.x, f.y - 40 - k * 26);
      ctx.globalAlpha = 1;
    });

    // spawn progress bar along the bottom
    var frac = lv.done / lv.sp.trains;
    ctx.fillStyle = '#161f35';
    CGZ.roundRect(ctx, bd.x, H - 10, bd.w, 5, 2.5);
    ctx.fill();
    ctx.fillStyle = '#5cc0ff';
    CGZ.roundRect(ctx, bd.x, H - 10, Math.max(5, bd.w * frac), 5, 2.5);
    ctx.fill();
  }

  // ---------------------------------------------------------------- input
  canvas.addEventListener('pointerdown', function (e) {
    if (!lv || paused || lv.over) return;
    var r = canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    var best = null, bestD = 52;
    lv.switches.forEach(function (s) {
      var d = Math.hypot(s.px - x, s.py - y);
      if (d < bestD) { bestD = d; best = s; }
    });
    if (best) {
      best.state = 1 - best.state;
      best.pulse = performance.now();
      CGZ.haptic('tap');
    }
  });

  // ---------------------------------------------------------------- screens
  function show(id) {
    document.getElementById('levels').classList.toggle('hidden', id !== 'levels');
    document.getElementById('play').classList.toggle('hidden', id !== 'play');
  }

  function updateHud() {
    if (!lv) return;
    document.getElementById('lvTitle').innerHTML = 'Level ' + lv.n + '<small>' + lv.leaves.length + ' stations · ' + lv.sp.trains + ' trains</small>';
    document.getElementById('hud').innerHTML =
      '<b>' + lv.done + '</b> / ' + lv.sp.trains + '<br><span class="ok">✓ ' + lv.ok + '</span>  <span class="bad">✕ ' + lv.bad + '</span>';
  }

  function totalStars() {
    var t = 0;
    for (var k in progress.stars) t += progress.stars[k];
    return t;
  }
  function updateSummary() {
    var ts = totalStars();
    CGZ.setSummary('signalbox', 'Level ' + progress.unlocked + (ts ? ' · ' + ts + '★' : ''));
  }

  function showLevels() {
    paused = true;
    lv = null;
    show('levels');
    var grid = document.getElementById('grid');
    grid.innerHTML = '';
    for (var i = 1; i <= MAX_LEVEL; i++) {
      var b = document.createElement('button');
      b.className = 'lv' + (i === progress.unlocked ? ' next' : '');
      b.disabled = i > progress.unlocked;
      var st = progress.stars[i] || 0;
      b.innerHTML = '<strong>' + i + '</strong><span>' + '★★★'.slice(0, st) + '</span>';
      b.setAttribute('data-n', i);
      grid.appendChild(b);
    }
    document.getElementById('totals').innerHTML = 'Stars collected: <b>' + totalStars() + '</b> of ' + (MAX_LEVEL * 3);
    var next = grid.querySelector('.next');
    if (next) next.scrollIntoView({ block: 'center' });
  }
  document.getElementById('grid').addEventListener('click', function (e) {
    var b = e.target.closest('.lv');
    if (!b || b.disabled) return;
    CGZ.haptic('tap');
    startLevel(parseInt(b.getAttribute('data-n'), 10));
  });

  function showHelp(onDone) {
    var chips = COLORS.slice(0, 4).map(function (c) { return '<i style="background:' + c.c + '"></i>'; }).join('');
    CGZ.card(
      '<h2>How to play</h2><ul>' +
      '<li>Trains come out of the tunnel at the top and follow the bright rails.</li>' +
      '<li><b>Tap a yellow switch</b> to flip which way it points. The arrow shows the way.</li>' +
      '<li>Send each train to the station with the same color and symbol <span class="chips">' + chips + '</span></li>' +
      '<li>Get at least 70% right to clear a level. A perfect run earns 3 stars.</li>' +
      '<li>From level 8 there are two tunnels to watch.</li>' +
      '</ul><button class="btn" data-act="ok">Let\'s go</button>',
      { ok: onDone || CGZ.hideCard });
  }

  // ---------------------------------------------------------------- boot
  document.getElementById('homeBtn').innerHTML = CGZ.ICONS.back;
  document.getElementById('helpBtn').innerHTML = CGZ.ICONS.help;
  document.getElementById('pauseBtn').innerHTML = CGZ.ICONS.pause;
  document.getElementById('homeBtn').addEventListener('click', CGZ.goHome);
  document.getElementById('helpBtn').addEventListener('click', function () { showHelp(); });
  document.getElementById('pauseBtn').addEventListener('click', pause);
  CGZ.onHidden(pause);
  CGZ.onBack(function () {
    if (lv && !lv.over) {
      if (CGZ.cardOpen()) { CGZ.hideCard(); showLevels(); return true; }
      pause();
      return true;
    }
    if (CGZ.cardOpen()) { CGZ.hideCard(); if (lv) showLevels(); return true; }
    if (!document.getElementById('play').classList.contains('hidden')) { showLevels(); return true; }
    return false;
  });

  applySize = CGZ.fitCanvas(canvas, onResize);
  updateSummary();
  showLevels();

  window.__sb = { get lv() { return lv; }, start: startLevel, get progress() { return progress; }, finish: function () { finish(); } };
})();
