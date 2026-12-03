/* Night Line - idle train company UI. Economy lives in logic.js. */
(function () {
  'use strict';
  var CGZ = window.CGZ, NL = window.NL, S = CGZ.store('nightline');
  var FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
  var NAMES = ['Moonrail', 'Lantern Transit', 'Owl & Co. Rail', 'Starlight Lines', 'Midnight Metro', 'Velvet Rail', 'Firefly Express', 'Quiet Hours Rail'];

  var s = null, qty = '1', structureKey = '';
  var canvas = document.getElementById('map'), ctx = canvas.getContext('2d');
  var W = 0, H = 0, DPR = 1, bg = null, fx = [], tapCool = {};
  var lastT = performance.now(), lastSave = 0, raf = 0, hidden = false;

  function $(id) { return document.getElementById(id); }
  function money(n) { return '$' + CGZ.fmtBig(n); }

  // ---------------------------------------------------------------- persistence
  function save() {
    s.lastSeen = Date.now();
    S.set('save', s);
    var lines = s.lines.filter(Boolean).length;
    CGZ.setSummary('nightline', money(NL.income(s, 0)) + '/s');
  }
  function load() {
    var d = S.get('save', null);
    if (d && d.v === 1) return d;
    var n = NL.newGame(Date.now());
    n.company = NAMES[Math.floor(Math.random() * NAMES.length)];
    return n;
  }

  // ---------------------------------------------------------------- map drawing
  function onResize(w, h, dpr) {
    W = w; H = h; DPR = dpr;
    bg = document.createElement('canvas');
    bg.width = Math.round(W * DPR);
    bg.height = Math.round(H * DPR);
    var b = bg.getContext('2d');
    b.scale(DPR, DPR);
    var sky = b.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#070d20');
    sky.addColorStop(1, '#14213d');
    b.fillStyle = sky;
    b.fillRect(0, 0, W, H);
    b.fillStyle = 'rgba(255,255,255,0.55)';
    var st = 12345;
    for (var i = 0; i < 45; i++) {
      st = (st * 1103515245 + 12345) & 0x7fffffff;
      var sx = st % 1000 / 1000 * W;
      st = (st * 1103515245 + 12345) & 0x7fffffff;
      b.fillRect(sx, st % 1000 / 1000 * H * 0.55, 1.5, 1.5);
    }
    b.fillStyle = 'rgba(255,240,200,0.9)';
    b.beginPath(); b.arc(W - 34, 26, 12, 0, Math.PI * 2); b.fill();
    b.fillStyle = '#14213d';
    b.beginPath(); b.arc(W - 29, 23, 11, 0, Math.PI * 2); b.fill();
    // skyline
    var x = 0, seed = 7;
    while (x < W) {
      seed = (seed * 9301 + 49297) % 233280;
      var bw = 18 + seed % 26, bh = 22 + (seed >> 3) % Math.max(20, H * 0.32);
      b.fillStyle = '#0c1630';
      b.fillRect(x, H - bh, bw, bh);
      b.fillStyle = 'rgba(255,209,102,0.35)';
      for (var wy = H - bh + 6; wy < H - 6; wy += 9) {
        for (var wx = x + 4; wx < x + bw - 4; wx += 7) {
          seed = (seed * 9301 + 49297) % 233280;
          if (seed % 5 === 0) b.fillRect(wx, wy, 3, 4);
        }
      }
      x += bw + 2;
    }
  }

  function loopRect(i) {
    var mx = 16 + i * 15, my = 14 + i * 12;
    return { x: mx, y: my, w: Math.max(30, W - mx * 2), h: Math.max(20, H - my * 2), r: Math.max(8, 34 - i * 3) };
  }
  function loopPoint(rc, f) {
    var r = rc.r, sw = rc.w - 2 * r, sh = rc.h - 2 * r, arc = Math.PI * r / 2;
    var per = 2 * sw + 2 * sh + 4 * arc, d = ((f % 1) + 1) % 1 * per;
    var segs = [
      ['l', rc.x + r, rc.y, 1, 0, sw], ['a', rc.x + rc.w - r, rc.y + r, -Math.PI / 2, arc],
      ['l', rc.x + rc.w, rc.y + r, 0, 1, sh], ['a', rc.x + rc.w - r, rc.y + rc.h - r, 0, arc],
      ['l', rc.x + rc.w - r, rc.y + rc.h, -1, 0, sw], ['a', rc.x + r, rc.y + rc.h - r, Math.PI / 2, arc],
      ['l', rc.x, rc.y + rc.h - r, 0, -1, sh], ['a', rc.x + r, rc.y + r, Math.PI, arc]
    ];
    for (var k = 0; k < segs.length; k++) {
      var g = segs[k], len = g[0] === 'l' ? g[5] : g[4];
      if (d <= len || k === segs.length - 1) {
        if (g[0] === 'l') return { x: g[1] + g[3] * d, y: g[2] + g[4] * d, a: Math.atan2(g[4], g[3]) };
        var ang = g[3] + d / r;
        return { x: g[1] + Math.cos(ang) * r, y: g[2] + Math.sin(ang) * r, a: ang + Math.PI / 2 };
      }
      d -= len;
    }
    return { x: rc.x, y: rc.y, a: 0 };
  }

  function drawMap(now) {
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    if (bg) ctx.drawImage(bg, 0, 0, W, H);
    var t = now / 1000;
    s.lines.forEach(function (l, i) {
      if (!l) return;
      var L = NL.LINES[i], rc = loopRect(i);
      ctx.strokeStyle = L.color;
      ctx.globalAlpha = 0.35;
      ctx.lineWidth = 5;
      CGZ.roundRect(ctx, rc.x, rc.y, rc.w, rc.h, rc.r);
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      var stations = Math.min(l.st, 18);
      for (var k = 0; k < stations; k++) {
        var p = loopPoint(rc, k / stations + i * 0.07);
        ctx.fillStyle = '#0e1424';
        ctx.beginPath(); ctx.arc(p.x, p.y, 3.6, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = L.color; ctx.lineWidth = 1.6; ctx.stroke();
      }
      var trains = Math.min(l.tr, 8), loopT = NL.tripTime(i, l) * 2.2;
      for (var j = 0; j < trains; j++) {
        var q = loopPoint(rc, t / loopT + j / trains);
        ctx.save();
        ctx.translate(q.x, q.y);
        ctx.rotate(q.a);
        ctx.fillStyle = L.color;
        CGZ.roundRect(ctx, -9, -4.5, 18, 9, 4);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.fillRect(4, -2.5, 3, 5);
        ctx.restore();
        if (now < s.boostUntil) {
          ctx.fillStyle = 'rgba(255,209,102,0.25)';
          ctx.beginPath(); ctx.arc(q.x, q.y, 11, 0, Math.PI * 2); ctx.fill();
        }
      }
    });
    fx = fx.filter(function (f) { return now - f.t < 900; });
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    fx.forEach(function (f) {
      var k = (now - f.t) / 900;
      ctx.globalAlpha = 1 - k;
      ctx.font = '800 15px ' + FONT;
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(5,8,18,0.9)';
      ctx.strokeText(f.text, f.x, f.y - k * 26);
      ctx.fillStyle = '#ffd166';
      ctx.fillText(f.text, f.x, f.y - k * 26);
    });
    ctx.globalAlpha = 1;
  }

  // tapping a train collects a small tip worth 3 seconds of that line's income
  canvas.addEventListener('pointerdown', function (e) {
    var r = canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, now = performance.now();
    var t = now / 1000, hit = null;
    s.lines.forEach(function (l, i) {
      if (!l) return;
      var rc = loopRect(i), trains = Math.min(l.tr, 8), loopT = NL.tripTime(i, l) * 2.2;
      for (var j = 0; j < trains; j++) {
        var q = loopPoint(rc, t / loopT + j / trains);
        var d = Math.hypot(q.x - x, q.y - y);
        if (d < 22 && (!hit || d < hit.d)) hit = { i: i, j: j, d: d, x: q.x, y: q.y };
      }
    });
    if (!hit) return;
    var key = hit.i + ':' + hit.j;
    if (tapCool[key] && now < tapCool[key]) return;
    tapCool[key] = now + 6000;
    var tip = Math.max(1, NL.lineIncome(s, hit.i, Date.now()) * 3);
    NL.earn(s, tip);
    fx.push({ text: '+' + money(tip), x: hit.x, y: hit.y - 10, t: now });
    CGZ.haptic('tap');
    update();
  });

  // ---------------------------------------------------------------- list
  function buildList() {
    var html = '';
    var shownLocked = false;
    s.lines.forEach(function (l, i) {
      var L = NL.LINES[i];
      if (l) {
        html += '<div class="line" style="--c:' + L.color + '">' +
          '<div class="lh"><strong>' + L.name + '</strong><span id="inc' + i + '"></span></div>' +
          '<div class="up"><div class="lbl" id="stl' + i + '"></div><button class="buy" data-b="st" data-i="' + i + '" id="stb' + i + '"></button></div>' +
          '<div class="up"><div class="lbl" id="trl' + i + '"></div><button class="buy" data-b="tr" data-i="' + i + '" id="trb' + i + '"></button></div>' +
          '<div class="up"><div class="lbl" id="spl' + i + '"></div><button class="buy" data-b="sp" data-i="' + i + '" id="spb' + i + '"></button></div>' +
          '</div>';
      } else if (!shownLocked) {
        shownLocked = true;
        html += '<div class="line locked" style="--c:' + L.color + '"><div class="lh"><strong>' + L.name + '</strong></div>' +
          '<p>A new line with fares ' + Math.round(L.fare / NL.LINES[i - 1].fare) + '× higher than the ' + NL.LINES[i - 1].name + '.</p>' +
          '<button class="buy" data-b="unlock" data-i="' + i + '" id="unb' + i + '"></button></div>';
      }
    });
    if (!shownLocked) html += '<p class="best">Every line is open. Keep growing, or rebrand for more reputation.</p>';
    html += '<div class="rebrand"><strong>Rebrand the company</strong><p id="rbText"></p><button class="btn secondary" id="rbBtn" data-b="rebrand">Rebrand</button></div>';
    $('list').innerHTML = html;
    structureKey = s.lines.map(function (l) { return l ? 1 : 0; }).join('') + ':' + s.rebrands;
  }

  function stationQty(i) {
    var l = s.lines[i];
    if (qty === 'max') return Math.max(1, NL.affordableStations(s, i));
    return +qty;
  }

  function update() {
    var now = Date.now();
    var key = s.lines.map(function (l) { return l ? 1 : 0; }).join('') + ':' + s.rebrands;
    if (key !== structureKey) buildList();
    $('money').textContent = money(s.money);
    $('rate').textContent = '+' + money(NL.income(s, now)) + '/s' + (now < s.boostUntil ? ' (rush ×2)' : '');
    $('company').textContent = s.company + (s.rep ? ' · reputation ' + s.rep + ' (+' + (s.rep * 10) + '%)' : '');
    s.lines.forEach(function (l, i) {
      if (!l) {
        var ub = $('unb' + i);
        if (ub) {
          ub.textContent = 'Open line for ' + money(NL.LINES[i].unlock);
          ub.disabled = s.money < NL.LINES[i].unlock;
        }
        return;
      }
      $('inc' + i).textContent = money(NL.lineIncome(s, i, now)) + '/s';
      var nm = NL.nextMilestone(l.st);
      $('stl' + i).innerHTML = 'Stations <b>' + l.st + '</b><small>' + (nm ? 'Income ×2 at ' + nm + ' stations' : 'All station bonuses earned') + '</small>';
      var n = stationQty(i), sc = NL.stationsCostN(i, l, n);
      $('stb' + i).textContent = '+' + n + ' · ' + money(sc);
      $('stb' + i).disabled = sc > s.money;
      var mt = NL.maxTrains(l);
      $('trl' + i).innerHTML = 'Trains <b>' + l.tr + '</b> / ' + mt + '<small>' + (l.tr >= mt ? 'Add stations to run more trains' : 'More trains, more trips') + '</small>';
      var tc = NL.trainCost(i, l);
      $('trb' + i).textContent = l.tr >= mt ? 'Line full' : '+1 · ' + money(tc);
      $('trb' + i).disabled = l.tr >= mt || tc > s.money;
      $('spl' + i).innerHTML = 'Speed <b>' + l.sp + '</b> / ' + NL.MAX_SPEED + '<small>Trip ' + NL.tripTime(i, l).toFixed(1) + 's</small>';
      var pc = NL.speedCost(i, l);
      $('spb' + i).textContent = l.sp >= NL.MAX_SPEED ? 'Top speed' : '+1 · ' + money(pc);
      $('spb' + i).disabled = l.sp >= NL.MAX_SPEED || pc > s.money;
    });
    var pr = NL.pendingRep(s);
    $('rbText').innerHTML = 'Start over under a new name, keep your <b>reputation</b>. Each point adds 10% to all income forever. ' +
      (pr ? 'Rebranding now gives <b>+' + pr + '</b> reputation.' : 'You earn reputation once this company has made about ' + money(1e7) + ' in total.');
    $('rbBtn').disabled = pr < 1;
    var rush = $('rush');
    if (now < s.boostUntil) {
      rush.className = 'rush on';
      rush.disabled = true;
      rush.textContent = 'Rush hour! ×2 for ' + Math.ceil((s.boostUntil - now) / 1000) + 's';
    } else if (now < s.boostReadyAt) {
      rush.className = 'rush';
      rush.disabled = true;
      rush.textContent = 'Next rush hour in ' + CGZ.fmtTime((s.boostReadyAt - now) / 1000);
    } else {
      rush.className = 'rush';
      rush.disabled = false;
      rush.textContent = 'Start rush hour: ×2 income for 60s';
    }
  }

  $('list').addEventListener('click', function (e) {
    var b = e.target.closest('[data-b]');
    if (!b || b.disabled) return;
    var i = +b.getAttribute('data-i'), k = b.getAttribute('data-b'), ok = false;
    if (k === 'st') ok = NL.buyStations(s, i, stationQty(i));
    else if (k === 'tr') ok = NL.buyTrain(s, i);
    else if (k === 'sp') ok = NL.buySpeed(s, i);
    else if (k === 'unlock') { ok = NL.unlock(s, i); if (ok) CGZ.toast(NL.LINES[i].name + ' is open!'); }
    else if (k === 'rebrand') return confirmRebrand();
    if (ok) { CGZ.haptic('tap'); save(); update(); }
  });
  $('qty').addEventListener('click', function (e) {
    var b = e.target.closest('[data-q]');
    if (!b) return;
    qty = b.getAttribute('data-q');
    Array.prototype.forEach.call($('qty').children, function (c) { c.classList.toggle('on', c === b); });
    update();
  });
  $('rush').addEventListener('click', function () {
    if (NL.startBoost(s, Date.now())) { CGZ.haptic('tap'); save(); update(); }
  });

  function confirmRebrand() {
    var pr = NL.pendingRep(s);
    CGZ.card('<h2>Rebrand ' + s.company + '?</h2>' +
      '<p class="sub">Your lines, stations, trains and money reset. You keep reputation: <b>' + s.rep + ' → ' + (s.rep + pr) + '</b>, which means +' + ((s.rep + pr) * 10) + '% income on everything.</p>' +
      '<button class="btn" data-act="yes">Rebrand</button><button class="btn secondary" data-act="no">Not yet</button>',
      {
        yes: function () {
          NL.rebrand(s, Date.now());
          s.company = NAMES[(NAMES.indexOf(s.company) + 1 + Math.floor(Math.random() * (NAMES.length - 1))) % NAMES.length];
          CGZ.hideCard();
          CGZ.toast('Welcome to ' + s.company);
          save();
          buildList();
          update();
        },
        no: CGZ.hideCard
      });
  }

  // ---------------------------------------------------------------- loop
  function frame(now) {
    raf = 0;
    if (hidden) return;
    var dt = Math.min(1, (now - lastT) / 1000);
    lastT = now;
    NL.tick(s, dt, Date.now());
    drawMap(now);
    if (now - lastSave > 3000) { lastSave = now; save(); }
    raf = requestAnimationFrame(frame);
  }
  var uiTimer = setInterval(function () { if (!hidden) update(); }, 250);

  function welcomeBack(r) {
    if (!r.gain) return;
    CGZ.card('<h2>While you were away</h2>' +
      '<p class="sub">Your trains kept running for ' + CGZ.fmtTime(r.secs) + (r.secs >= NL.OFFLINE_CAP ? ' (the most they can run alone)' : '') + '.</p>' +
      '<div class="stats" style="grid-template-columns:1fr"><div><strong>+' + money(r.gain) + '</strong><span>EARNED WHILE AWAY</span></div></div>' +
      '<button class="btn" data-act="ok">Collect</button>',
      { ok: function () { CGZ.hideCard(); CGZ.haptic('tap'); } });
  }

  function showMenu() {
    CGZ.card('<h2>Night Line</h2><p class="sub">' + s.company + ' · started ' + new Date(s.created).toLocaleDateString() + '</p><ul>' +
      '<li>Lines earn money every second, even when the app is closed (75% rate, up to 8 hours).</li>' +
      '<li><b>Stations</b> raise fares on a line. 10, 25, 50, 100, 150 and 200 stations each double that line\'s income.</li>' +
      '<li><b>Trains</b> run more trips. You can run one train for every 3 stations.</li>' +
      '<li><b>Speed</b> makes every trip shorter.</li>' +
      '<li>Tap a moving train on the map for a small tip. Start <b>Rush hour</b> for double income.</li>' +
      '</ul><button class="btn" data-act="close">Back to my trains</button>' +
      '<button class="btn secondary" data-act="home">Back to Game Zone</button>',
      { close: CGZ.hideCard, home: function () { save(); CGZ.goHome(); } });
  }

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) {
      hidden = true;
      save();
    } else {
      hidden = false;
      welcomeBack(NL.offline(s, Date.now()));
      lastT = performance.now();
      update();
      if (!raf) raf = requestAnimationFrame(frame);
    }
  });
  window.addEventListener('pagehide', function () { save(); });

  $('menuBtn').innerHTML = CGZ.ICONS.pause;
  $('menuBtn').addEventListener('click', showMenu);
  CGZ.onBack(function () {
    if (CGZ.cardOpen()) { CGZ.hideCard(); return true; }
    save();
    return false;
  });

  // ---------------------------------------------------------------- boot
  s = load();
  var first = !S.get('seen', false);
  var away = NL.offline(s, Date.now());
  CGZ.fitCanvas(canvas, onResize);
  buildList();
  update();
  save();
  if (first) { S.set('seen', true); showMenu(); }
  else welcomeBack(away);
  raf = requestAnimationFrame(frame);

  window.__nl = { get s() { return s; }, update: update, NL: NL };
})();
