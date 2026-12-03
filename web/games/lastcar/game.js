/* Last Car Packing - canvas UI, input and animation. Rules live in logic.js. */
(function () {
  'use strict';

  var L = window.LCP;
  var SAVE_KEY = 'lastcar.save.v1';
  var BEST_KEY = 'lastcar.best.v1';
  var HELP_KEY = 'lastcar.help.v1';
  var FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

  var C = {
    bg: '#0e1424', panel: '#161f35', panel2: '#121a2e', line: '#34426a',
    wall: '#33426a', floor: '#1b2540', seat: '#26324f', seatTop: '#2f3d60',
    window: '#4a77a8', door: '#c9a227',
    text: '#e9eefc', dim: '#8b97b8',
    accent: '#ffd166', danger: '#ff6b6b', ok: '#7ee0a3'
  };
  // index = stops until the group gets off; warm colors leave soon
  var RIDE = ['#cfd8ef', '#ff7a7a', '#ffa25c', '#ffd15c', '#7fd88a', '#5cc0ff', '#a48bff', '#f08fd0'];

  var MOVE = 700, LEAVE = 450, SPAWN = 350;

  var canvas = document.getElementById('game');
  var ctx = canvas.getContext('2d');
  var overlay = document.getElementById('overlay');
  var card = document.getElementById('card');

  var W = 0, H = 0, DPR = 1, lay = null;
  var state = null, undo = [], best = { score: 0, stop: 0 };
  var press = null, drag = null, transit = null;
  var popups = [], placed = null, shake = null;
  var raf = 0, overlayOpen = false;

  // ---------------------------------------------------------------- helpers
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function easeOut(t) { return 1 - Math.pow(1 - t, 3); }
  function fmt(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function rideColor(r) { return RIDE[clamp(r, 0, RIDE.length - 1)]; }
  function inR(p, r, pad) {
    pad = pad || 0;
    return p.x >= r.x - pad && p.x <= r.x + r.w + pad && p.y >= r.y - pad && p.y <= r.y + r.h + pad;
  }
  function shade(hex, amt) {
    var n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
    if (amt < 0) { r *= 1 + amt; g *= 1 + amt; b *= 1 + amt; }
    else { r += (255 - r) * amt; g += (255 - g) * amt; b += (255 - b) * amt; }
    return 'rgb(' + (r | 0) + ',' + (g | 0) + ',' + (b | 0) + ')';
  }
  function rr(x, y, w, h, r) {
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function fitText(t, x, y, max) {
    if (max > 0 && ctx.measureText(t).width > max) {
      while (t.length > 1 && ctx.measureText(t + '…').width > max) t = t.slice(0, -1);
      t += '…';
    }
    ctx.fillText(t, x, y);
  }
  function haptic(kind) { window.CGZ.haptic(kind); }
  function updateSummary() {
    var parts = [];
    if (best.score) parts.push('Best ' + fmt(best.score));
    if (state && !state.over && (state.stop > 1 || state.seated.length)) parts.push('riding, stop ' + state.stop);
    window.CGZ.setSummary('lastcar', parts.join(' · '));
  }

  // ---------------------------------------------------------------- storage
  function save() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify({ state: state, undo: undo })); } catch (e) { /* full or blocked */ }
    updateSummary();
  }
  function load() {
    try {
      var d = JSON.parse(localStorage.getItem(SAVE_KEY));
      if (d && d.state && d.state.v === 1) { state = d.state; undo = d.undo || []; return true; }
    } catch (e) { /* corrupt save: start fresh */ }
    return false;
  }
  function loadBest() {
    try {
      var b = JSON.parse(localStorage.getItem(BEST_KEY));
      if (b && typeof b.score === 'number') return b;
    } catch (e) { /* ignore */ }
    return { score: 0, stop: 0 };
  }
  function recordBest() {
    var isNew = state.score > best.score;
    if (isNew) best.score = state.score;
    best.stop = Math.max(best.stop, state.stop - 1);
    try { localStorage.setItem(BEST_KEY, JSON.stringify(best)); } catch (e) { /* ignore */ }
    return isNew;
  }
  function getFlag(k) { try { return localStorage.getItem(k) === '1'; } catch (e) { return false; } }
  function setFlag(k) { try { localStorage.setItem(k, '1'); } catch (e) { /* ignore */ } }

  // ---------------------------------------------------------------- layout
  function resize() {
    var r = canvas.getBoundingClientRect();
    W = r.width;
    H = r.height;
    DPR = Math.min(window.devicePixelRatio || 1, 3);
    canvas.width = Math.round(W * DPR);
    canvas.height = Math.round(H * DPR);
    lay = computeLayout();
    render();
  }

  function computeLayout() {
    var pad = 12, gap = 10, hudH = 64, wall = 10, standH = 52, ctrlH = 50;
    var trayMin = 120, trayMax = 190;
    var fixedH = pad + hudH + gap + wall * 2 + gap + standH + gap + ctrlH + gap + trayMin + pad;
    var cell = Math.floor(Math.min((W - pad * 2 - wall * 2) / L.COLS, (H - fixedH) / L.ROWS, 70));
    cell = Math.max(cell, 22);
    var carW = cell * L.COLS + wall * 2, carH = cell * L.ROWS + wall * 2;
    var trayH = clamp(H - (fixedH - trayMin) - cell * L.ROWS, trayMin, trayMax);
    var total = fixedH - trayMin + trayH + cell * L.ROWS;
    var top = Math.max(0, Math.floor((H - total) / 2));
    var x0 = Math.round((W - carW) / 2);
    var y = top + pad;
    var o = { cell: cell, wall: wall };

    o.hud = { x: x0, y: y, w: carW, h: hudH };
    o.menu = { x: x0 + carW - 40, y: y + 8, w: 40, h: 40 };
    y += hudH + gap;
    o.car = { x: x0, y: y, w: carW, h: carH };
    o.board = { x: x0 + wall, y: y + wall, w: cell * L.COLS, h: cell * L.ROWS, cell: cell };
    y += carH + gap;
    o.stand = { x: x0, y: y, w: carW, h: standH };
    y += standH + gap;
    var undoW = Math.min(100, Math.round(carW * 0.3));
    var departW = Math.min(180, Math.round(carW * 0.56));
    o.undo = { x: x0, y: y, w: undoW, h: ctrlH };
    o.depart = { x: x0 + carW - departW, y: y, w: departW, h: ctrlH };
    y += ctrlH + gap;
    var trayW = Math.min(W - pad * 2, Math.max(carW, 340));
    o.tray = { x: Math.round((W - trayW) / 2), y: y, w: trayW, h: trayH };
    o.standHits = [];
    return o;
  }

  function slotRect(slot) {
    var n = Math.max(3, state.trayN || 3), t = lay.tray, w = t.w / n;
    return { x: t.x + slot * w, y: t.y, w: w, h: t.h };
  }

  // ---------------------------------------------------------------- pieces
  function pieceBody(shape, x, y, cs, color) {
    var inset = Math.max(1.5, cs * 0.07), rad = Math.max(2, cs * 0.2);
    var has = {};
    shape.forEach(function (p) { has[p[0] + ',' + p[1]] = 1; });
    ctx.fillStyle = color;
    shape.forEach(function (p) {
      var cx = x + p[1] * cs, cy = y + p[0] * cs;
      rr(cx + inset, cy + inset, cs - 2 * inset, cs - 2 * inset, rad);
      ctx.fill();
      var right = has[p[0] + ',' + (p[1] + 1)], down = has[(p[0] + 1) + ',' + p[1]];
      var j = inset + rad;
      if (right) ctx.fillRect(cx + cs - j, cy + inset, 2 * j, cs - 2 * inset);
      if (down) ctx.fillRect(cx + inset, cy + cs - j, cs - 2 * inset, 2 * j);
      if (right && down && has[(p[0] + 1) + ',' + (p[1] + 1)]) ctx.fillRect(cx + cs - j, cy + cs - j, 2 * j, 2 * j);
    });
  }

  function faces(shape, x, y, cs, color) {
    var body = shade(color, -0.28), head = shade(color, 0.55);
    shape.forEach(function (p) {
      var cx = x + p[1] * cs + cs / 2, cy = y + p[0] * cs + cs / 2;
      ctx.fillStyle = body;
      ctx.beginPath();
      ctx.ellipse(cx, cy + cs * 0.26, cs * 0.25, cs * 0.16, 0, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = head;
      ctx.beginPath();
      ctx.arc(cx, cy - cs * 0.05, cs * 0.16, 0, Math.PI * 2);
      ctx.fill();
      if (cs >= 22) {
        ctx.fillStyle = 'rgba(20,24,40,0.75)';
        var er = Math.max(0.9, cs * 0.024);
        ctx.beginPath();
        ctx.arc(cx - cs * 0.055, cy - cs * 0.06, er, 0, Math.PI * 2);
        ctx.arc(cx + cs * 0.055, cy - cs * 0.06, er, 0, Math.PI * 2);
        ctx.fill();
      }
    });
  }

  function badge(shape, x, y, cs, ride, check) {
    var p = shape[0];
    var inset = Math.max(1.5, cs * 0.07);
    var br = Math.max(6.5, cs * 0.2);
    var bx = x + p[1] * cs + inset + br * 0.55, by = y + p[0] * cs + inset + br * 0.55;
    var urgent = ride === 1 || check;
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fillStyle = urgent ? '#ffffff' : 'rgba(14,20,36,0.88)';
    ctx.fill();
    if (check) {
      ctx.strokeStyle = '#2b8a3e';
      ctx.lineWidth = Math.max(1.5, br * 0.28);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(bx - br * 0.45, by + br * 0.02);
      ctx.lineTo(bx - br * 0.1, by + br * 0.38);
      ctx.lineTo(bx + br * 0.48, by - br * 0.35);
      ctx.stroke();
      return;
    }
    ctx.fillStyle = urgent ? '#c92a2a' : '#ffffff';
    ctx.font = '800 ' + Math.round(br * 1.25) + 'px ' + FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(ride), bx, by + br * 0.06);
  }

  function drawPiece(shape, x, y, cs, ride, o) {
    o = o || {};
    var color = o.color || rideColor(ride);
    ctx.save();
    if (o.alpha != null) ctx.globalAlpha = clamp(o.alpha, 0, 1);
    if (o.scale && o.scale !== 1) {
      var d = L.dims(shape), mx = x + d.cols * cs / 2, my = y + d.rows * cs / 2;
      ctx.translate(mx, my);
      ctx.scale(o.scale, o.scale);
      ctx.translate(-mx, -my);
    }
    if (!o.flat) {
      ctx.save();
      ctx.translate(0, Math.max(1, cs * 0.05));
      pieceBody(shape, x, y, cs, 'rgba(0,0,0,0.35)');
      ctx.restore();
    }
    pieceBody(shape, x, y, cs, color);
    if (cs >= 13) faces(shape, x, y, cs, color);
    if (o.badge !== false) badge(shape, x, y, cs, ride, o.check);
    ctx.restore();
  }

  // ---------------------------------------------------------------- drawing
  function render() {
    if (!raf) raf = requestAnimationFrame(frame);
  }
  function frame() {
    raf = 0;
    var now = performance.now();
    draw(now);
    if (animating(now)) render();
  }
  function busy(now) {
    return !!transit && now < transit.start + MOVE + LEAVE + SPAWN;
  }
  function animating(now) {
    return !!drag || busy(now) || popups.length > 0 ||
      (placed && now < placed.t + 200) || (shake && now < shake.t + 320);
  }

  function draw(now) {
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.fillStyle = C.bg;
    ctx.fillRect(0, 0, W, H);
    if (!state || !lay) return;

    drawHud();
    var moving = transit && now < transit.start + MOVE;
    ctx.save();
    if (moving) ctx.translate(Math.sin((now - transit.start) / 55) * 1.2, 0);
    drawCar(now, moving);
    drawSeated(now);
    drawLeaving(now, 'seat');
    ctx.restore();
    drawGhost();
    drawStanding(now);
    drawLeaving(now, 'stand');
    drawControls(now);
    drawTray(now);
    drawBanner(now);
    if (drag) drawPiece(drag.shape, drag.px, drag.py, lay.cell, drag.ride, { alpha: 0.95 });
    drawPopups(now);
  }

  function drawHud() {
    var h = lay.hud, m = lay.menu;
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'left';
    ctx.fillStyle = C.dim;
    ctx.font = '700 11px ' + FONT;
    var stopTxt = 'STOP ' + state.stop;
    ctx.fillText(stopTxt, h.x + 2, h.y + 14);
    var mx = h.x + 2 + ctx.measureText(stopTxt).width + 14;
    ctx.fillText('MISSED', mx, h.y + 14);
    mx += ctx.measureText('MISSED').width + 9;
    for (var i = 0; i < L.MAX_STRIKES; i++) {
      ctx.beginPath();
      ctx.arc(mx + i * 12 + 4, h.y + 10, 4, 0, Math.PI * 2);
      if (i < state.strikes) { ctx.fillStyle = C.danger; ctx.fill(); }
      else { ctx.strokeStyle = C.dim; ctx.lineWidth = 1.2; ctx.stroke(); }
    }

    var nameMax = m.x - h.x - 112;
    ctx.fillStyle = C.text;
    ctx.font = '800 21px ' + FONT;
    fitText(L.stationName(state, state.stop), h.x + 2, h.y + 39, nameMax);
    ctx.fillStyle = C.dim;
    ctx.font = '500 12px ' + FONT;
    fitText('next: ' + L.stationName(state, state.stop + 1), h.x + 2, h.y + 58, nameMax);

    ctx.textAlign = 'right';
    ctx.fillStyle = C.accent;
    ctx.font = '800 24px ' + FONT;
    ctx.fillText(fmt(state.score), m.x - 10, h.y + 33);
    ctx.fillStyle = C.dim;
    ctx.font = '700 11px ' + FONT;
    ctx.fillText('BEST ' + fmt(Math.max(best.score, state.score)), m.x - 10, h.y + 51);

    ctx.fillStyle = C.panel;
    rr(m.x, m.y, m.w, m.h, 10);
    ctx.fill();
    ctx.fillStyle = C.text;
    ctx.fillRect(m.x + 14, m.y + 12, 4, 16);
    ctx.fillRect(m.x + 22, m.y + 12, 4, 16);
  }

  function drawCar(now, moving) {
    var car = lay.car, b = lay.board, cs = b.cell, wl = lay.wall, r, c;
    ctx.fillStyle = C.wall;
    rr(car.x, car.y, car.w, car.h, 14);
    ctx.fill();

    for (r = 0; r < L.ROWS; r++) {
      var y = b.y + r * cs, door = (r === 2 || r === 5), inset = door ? 3 : 7;
      ctx.fillStyle = door ? C.door : C.window;
      ctx.globalAlpha = door ? 0.9 : 0.55;
      ctx.fillRect(car.x + 3, y + inset, wl - 6, cs - inset * 2);
      ctx.fillRect(car.x + car.w - wl + 3, y + inset, wl - 6, cs - inset * 2);
    }
    ctx.globalAlpha = 1;
    if (moving) {
      var t = now - transit.start;
      ctx.save();
      ctx.beginPath();
      ctx.rect(car.x, b.y, car.w, b.h);
      ctx.clip();
      ctx.fillStyle = 'rgba(255,255,255,0.6)';
      for (var i = 0; i < 6; i++) {
        var yy = b.y + ((i * b.h / 6 + t * 0.9) % b.h);
        ctx.fillRect(car.x + 3, yy, wl - 6, Math.max(6, cs * 0.25));
        ctx.fillRect(car.x + car.w - wl + 3, yy, wl - 6, Math.max(6, cs * 0.25));
      }
      ctx.restore();
    }

    ctx.fillStyle = C.floor;
    ctx.fillRect(b.x, b.y, b.w, b.h);
    var si = Math.max(2, cs * 0.06), sr = cs * 0.18, sw = cs - 2 * si;
    for (r = 0; r < L.ROWS; r++) {
      for (c = 0; c < L.COLS; c++) {
        var sx = b.x + c * cs + si, sy = b.y + r * cs + si;
        ctx.fillStyle = C.seat;
        rr(sx, sy, sw, sw, sr);
        ctx.fill();
        ctx.fillStyle = C.seatTop;
        rr(sx, sy, sw, sw * 0.26, sr * 0.8);
        ctx.fill();
      }
    }
  }

  function drawSeated(now) {
    var b = lay.board, cs = b.cell;
    state.seated.forEach(function (g) {
      var o = {};
      if (placed && placed.id === g.id) {
        var t = (now - placed.t) / 200;
        if (t < 1) o.scale = 1 + 0.1 * Math.sin(t * Math.PI);
      }
      drawPiece(g.shape, b.x + g.c * cs, b.y + g.r * cs, cs, g.ride, o);
    });
  }

  function drawLeaving(now, where) {
    if (!transit) return;
    var t = now - transit.start;
    if (t > MOVE + LEAVE) return;
    var k = t < MOVE ? 0 : easeOut((t - MOVE) / LEAVE);
    transit.leaving.forEach(function (lv) {
      if (lv.where !== where) return;
      drawPiece(lv.shape, lv.x, lv.y, lv.cs, 1, { alpha: 1 - k, scale: 1 - 0.35 * k, check: true });
    });
  }

  function drawGhost() {
    if (!drag || !drag.target || drag.target.type !== 'seat') return;
    var t = drag.target, b = lay.board, cs = b.cell;
    var x = b.x + t.c * cs, y = b.y + t.r * cs;
    if (t.ok) {
      // rows this placement would complete
      var g = L.buildGrid(state);
      drag.shape.forEach(function (p) { g[(t.r + p[0]) * L.COLS + (t.c + p[1])] = -1; });
      ctx.fillStyle = 'rgba(126,224,163,0.16)';
      for (var r = 0; r < L.ROWS; r++) {
        var full = true;
        for (var c = 0; c < L.COLS; c++) if (!g[r * L.COLS + c]) { full = false; break; }
        if (full) ctx.fillRect(b.x, b.y + r * cs, b.w, cs);
      }
      drawPiece(drag.shape, x, y, cs, drag.ride, { alpha: 0.4, flat: true, badge: false });
    } else {
      ctx.strokeStyle = C.danger;
      ctx.lineWidth = 2;
      drag.shape.forEach(function (p) {
        var r2 = t.r + p[0], c2 = t.c + p[1];
        if (r2 < 0 || r2 >= L.ROWS || c2 < 0 || c2 >= L.COLS) return;
        rr(x + p[1] * cs + 5, y + p[0] * cs + 5, cs - 10, cs - 10, 7);
        ctx.stroke();
      });
    }
  }

  function drawStanding(now) {
    var s = lay.stand;
    ctx.fillStyle = C.panel;
    rr(s.x, s.y, s.w, s.h, 12);
    ctx.fill();
    if (drag && drag.target && drag.target.type === 'stand') {
      ctx.strokeStyle = drag.target.ok ? C.accent : C.danger;
      ctx.lineWidth = 2;
      rr(s.x + 1, s.y + 1, s.w - 2, s.h - 2, 12);
      ctx.stroke();
    }

    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = C.dim;
    ctx.font = '700 11px ' + FONT;
    ctx.fillText('STANDING', s.x + 12, s.y + 21);
    var used = L.standingUsed(state);
    for (var i = 0; i < L.STAND_CAP; i++) {
      ctx.beginPath();
      ctx.arc(s.x + 16 + i * 10, s.y + s.h - 15, 3.3, 0, Math.PI * 2);
      ctx.fillStyle = i < used ? C.text : 'rgba(233,238,252,0.16)';
      ctx.fill();
    }

    var gx = s.x + 90;
    lay.standHits = [];
    state.standing.forEach(function (p, idx) {
      var d = L.dims(p.shape);
      var ms = Math.min(24, (s.h - 12) / d.rows);
      var pw = d.cols * ms, ph = d.rows * ms, py = s.y + (s.h - ph) / 2;
      if (!(drag && drag.id === p.id)) {
        var o = {};
        if (shake && shake.id === p.id) o.alpha = 1;
        drawPiece(p.shape, gx, py, ms, p.ride, o);
      }
      lay.standHits.push({ x: gx - 5, y: s.y, w: pw + 10, h: s.h, idx: idx, id: p.id, px: gx, py: py, ms: ms });
      gx += pw + 12;
    });
    if (!state.standing.length) {
      ctx.fillStyle = 'rgba(139,151,184,0.6)';
      ctx.font = '500 12px ' + FONT;
      ctx.textBaseline = 'middle';
      fitText('no seat fits? drop the group here', gx, s.y + s.h / 2, s.x + s.w - gx - 10);
    }
  }

  function departMode() {
    if (state.over) return 'wait';
    if (!L.canDepart(state)) return 'wait';
    return state.tray.length ? 'leave' : 'go';
  }

  function drawControls(now) {
    var u = lay.undo, d = lay.depart, isBusy = busy(now);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.globalAlpha = (undo.length && !isBusy && !state.over) ? 1 : 0.35;
    ctx.strokeStyle = C.line;
    ctx.lineWidth = 1.5;
    rr(u.x + 0.75, u.y + 0.75, u.w - 1.5, u.h - 1.5, 12);
    ctx.stroke();
    ctx.fillStyle = C.text;
    ctx.font = '700 15px ' + FONT;
    ctx.fillText('Undo', u.x + u.w / 2, u.y + u.h / 2 + 1);
    ctx.globalAlpha = 1;

    var mode = departMode();
    var label = mode === 'go' ? 'Depart' : mode === 'leave' ? 'Leave ' + state.tray.length + ', depart' : 'Seat everyone';
    ctx.globalAlpha = isBusy ? 0.4 : 1;
    ctx.fillStyle = mode === 'go' ? C.accent : mode === 'leave' ? C.danger : 'rgba(233,238,252,0.07)';
    rr(d.x, d.y, d.w, d.h, 12);
    ctx.fill();
    ctx.fillStyle = mode === 'go' ? '#1a1405' : mode === 'leave' ? '#ffffff' : C.dim;
    ctx.font = '800 15px ' + FONT;
    var tx = d.x + d.w / 2 - (mode === 'wait' ? 0 : 8);
    ctx.fillText(label, tx, d.y + d.h / 2 + 1);
    if (mode !== 'wait') {
      var ax = tx + ctx.measureText(label).width / 2 + 10, ay = d.y + d.h / 2;
      ctx.beginPath();
      ctx.moveTo(ax, ay - 6);
      ctx.lineTo(ax + 9, ay);
      ctx.lineTo(ax, ay + 6);
      ctx.closePath();
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawTray(now) {
    var t = lay.tray;
    ctx.fillStyle = C.panel2;
    rr(t.x, t.y, t.w, t.h, 16);
    ctx.fill();
    if (state.over) return;

    var spawnAt = transit ? transit.start + MOVE + LEAVE : -1;
    if (transit && now < spawnAt) return;
    var ek = transit ? easeOut(clamp((now - spawnAt) / SPAWN, 0, 1)) : 1;

    ctx.textAlign = 'center';
    if (!state.tray.length) {
      ctx.textBaseline = 'middle';
      ctx.fillStyle = C.dim;
      ctx.font = '600 14px ' + FONT;
      ctx.fillText('Everyone is aboard. Tap Depart.', t.x + t.w / 2, t.y + t.h / 2);
      return;
    }

    var g = L.buildGrid(state);
    state.tray.forEach(function (p) {
      var s = slotRect(p.slot);
      if (drag && drag.id === p.id) {
        ctx.strokeStyle = 'rgba(233,238,252,0.12)';
        ctx.setLineDash([5, 5]);
        ctx.lineWidth = 1.5;
        rr(s.x + 8, s.y + 10, s.w - 16, s.h - 20, 12);
        ctx.stroke();
        ctx.setLineDash([]);
        return;
      }
      var d = L.dims(p.shape);
      var ts = Math.min(lay.cell * 0.72, (s.w - 16) / d.cols, (s.h - 36) / d.rows);
      var px = s.x + (s.w - d.cols * ts) / 2;
      var py = s.y + (s.h - 18 - d.rows * ts) / 2 + (1 - ek) * 40;
      if (shake && shake.id === p.id) {
        var st = now - shake.t;
        if (st < 320) px += Math.sin(st / 22) * 6 * (1 - st / 320);
      }
      var ok = L.canBoard(state, p, g);
      drawPiece(p.shape, px, py, ts, p.ride, ok ? { alpha: ek } : { alpha: ek, color: '#3a4566' });
      var caption = !ok ? 'no room' : state.stop <= 3 ? 'tap to turn' : '';
      if (caption) {
        ctx.globalAlpha = ek;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'alphabetic';
        ctx.font = '600 11px ' + FONT;
        ctx.fillStyle = ok ? C.dim : C.danger;
        ctx.fillText(caption, s.x + s.w / 2, s.y + s.h - 11);
        ctx.globalAlpha = 1;
      }
    });
  }

  function drawBanner(now) {
    if (!transit) return;
    var t = now - transit.start;
    if (t > MOVE) return;
    var a = clamp(Math.min(t / 120, (MOVE - t) / 180), 0, 1);
    var b = lay.board, w = Math.min(b.w - 24, 260), h = 66;
    var x = b.x + (b.w - w) / 2, y = b.y + b.h / 2 - h / 2;
    ctx.globalAlpha = a;
    ctx.fillStyle = 'rgba(10,14,26,0.92)';
    rr(x, y, w, h, 14);
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = C.dim;
    ctx.font = '700 11px ' + FONT;
    ctx.fillText(transit.ev.over ? 'LAST STOP' : 'NEXT STOP', x + w / 2, y + 23);
    ctx.fillStyle = C.text;
    ctx.font = '800 20px ' + FONT;
    fitText(L.stationName(state, state.stop), x + w / 2, y + 50, w - 20);
    ctx.globalAlpha = 1;
  }

  function drawPopups(now) {
    popups = popups.filter(function (p) { return now < p.t0 + p.dur; });
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    popups.forEach(function (p) {
      if (now < p.t0) return;
      var k = (now - p.t0) / p.dur;
      ctx.globalAlpha = k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4;
      ctx.font = '800 ' + (p.size || 16) + 'px ' + FONT;
      var y = p.y - 28 * easeOut(k);
      ctx.lineWidth = 4;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(8,12,22,0.85)';
      ctx.strokeText(p.text, p.x, y);
      ctx.fillStyle = p.color;
      ctx.fillText(p.text, p.x, y);
    });
    ctx.globalAlpha = 1;
  }

  // ---------------------------------------------------------------- input
  function pt(e) {
    var r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }
  function listOf(src) { return src === 'standing' ? state.standing : state.tray; }
  function indexOfId(src, id) {
    var arr = listOf(src);
    for (var i = 0; i < arr.length; i++) if (arr[i].id === id) return i;
    return -1;
  }

  function hitPiece(p) {
    for (var i = 0; i < state.tray.length; i++) {
      if (inR(p, slotRect(state.tray[i].slot))) return { src: 'tray', id: state.tray[i].id };
    }
    var hs = lay.standHits || [];
    for (var j = 0; j < hs.length; j++) {
      if (inR(p, hs[j])) return { src: 'standing', id: hs[j].id };
    }
    return null;
  }

  // Where would the dragged group go? The piece floats above the finger,
  // so the decision follows the piece, not the fingertip.
  function computeTarget(d) {
    var b = lay.board, cs = b.cell, dm = L.dims(d.shape);
    var cy = d.mouse ? d.y : d.y - cs * 1.15;
    d.px = d.x - dm.cols * cs / 2;
    d.py = cy - dm.rows * cs / 2;
    var center = { x: d.x, y: cy };
    if (inR(center, lay.stand, 8)) {
      if (d.src !== 'tray') return { type: 'none' };
      return { type: 'stand', ok: d.shape.length <= L.standFree(state) };
    }
    if (!inR(center, b, cs * 0.6)) return { type: 'none' };

    var fr = (d.py - b.y) / cs, fc = (d.px - b.x) / cs;
    var maxR = L.ROWS - dm.rows, maxC = L.COLS - dm.cols;
    var g = L.buildGrid(state), pick = null;
    [Math.floor(fr), Math.ceil(fr)].forEach(function (r) {
      [Math.floor(fc), Math.ceil(fc)].forEach(function (c) {
        r = clamp(r, 0, maxR);
        c = clamp(c, 0, maxC);
        if (!L.canPlace(g, d.shape, r, c)) return;
        var dist = (r - fr) * (r - fr) + (c - fc) * (c - fc);
        if (!pick || dist < pick.dist) pick = { r: r, c: c, dist: dist };
      });
    });
    if (pick) return { type: 'seat', ok: true, r: pick.r, c: pick.c };
    return { type: 'seat', ok: false, r: clamp(Math.round(fr), 0, maxR), c: clamp(Math.round(fc), 0, maxC) };
  }

  function onDown(e) {
    if (!state || overlayOpen || press) return;
    var p = pt(e), now = performance.now();
    if (inR(p, lay.menu, 6)) press = { kind: 'btn', btn: 'menu' };
    else if (busy(now) || state.over) return;
    else if (inR(p, lay.undo)) press = { kind: 'btn', btn: 'undo' };
    else if (inR(p, lay.depart)) press = { kind: 'btn', btn: 'depart' };
    else {
      var hit = hitPiece(p);
      if (hit) press = { kind: 'piece', src: hit.src, id: hit.id, x0: p.x, y0: p.y, mouse: e.pointerType === 'mouse' };
    }
    if (!press) return;
    press.pid = e.pointerId;
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
  }

  function onMove(e) {
    if (!press || press.pid !== e.pointerId || press.kind !== 'piece') return;
    var p = pt(e);
    if (!drag) {
      if (Math.abs(p.x - press.x0) + Math.abs(p.y - press.y0) < 9) return;
      var idx = indexOfId(press.src, press.id);
      if (idx < 0) { press = null; return; }
      var piece = listOf(press.src)[idx];
      drag = { src: press.src, id: piece.id, shape: piece.shape, ride: piece.ride, mouse: press.mouse };
    }
    drag.x = p.x;
    drag.y = p.y;
    drag.target = computeTarget(drag);
    render();
  }

  function onUp(e) {
    if (!press || press.pid !== e.pointerId) return;
    var p = pt(e), now = performance.now(), pr = press;
    press = null;
    if (drag) {
      drop(now);
      drag = null;
      render();
      return;
    }
    if (pr.kind === 'piece') {
      var idx = indexOfId(pr.src, pr.id);
      if (idx >= 0) {
        L.rotatePiece(state, pr.src, idx);
        haptic('tap');
        save();
        render();
      }
    } else if (pr.kind === 'btn' && inR(p, lay[pr.btn], 10)) {
      button(pr.btn, now);
    }
  }

  function onCancel() {
    press = null;
    drag = null;
    render();
  }

  function drop(now) {
    var t = drag.target, idx = indexOfId(drag.src, drag.id);
    if (idx < 0 || !t) return;
    if (t.type === 'seat' && t.ok) {
      pushUndo();
      L.seat(state, drag.src, idx, t.r, t.c);
      placed = { id: drag.id, t: now };
      haptic('tap');
      save();
    } else if (t.type === 'stand' && t.ok) {
      pushUndo();
      L.stand(state, idx);
      haptic('tap');
      save();
    } else {
      shake = { id: drag.id, t: now };
      if (t.type === 'stand') {
        popups.push({ text: 'Standing is full', x: lay.stand.x + lay.stand.w / 2, y: lay.stand.y + lay.stand.h / 2, t0: now, dur: 900, color: C.danger, size: 14 });
      }
    }
  }

  function pushUndo() {
    undo.push(JSON.stringify(state));
    if (undo.length > 40) undo.shift();
  }

  function button(btn, now) {
    if (btn === 'menu') { showMenu(); return; }
    if (busy(now) || state.over) return;
    if (btn === 'undo') {
      if (!undo.length) return;
      state = JSON.parse(undo.pop());
      haptic('tap');
      save();
      render();
    } else if (btn === 'depart') {
      if (!L.canDepart(state)) {
        popups.push({ text: 'Seat everyone first', x: lay.depart.x + lay.depart.w / 2, y: lay.depart.y - 4, t0: now, dur: 900, color: C.text, size: 13 });
        render();
        return;
      }
      depart(now);
    }
  }

  function depart(now) {
    var b = lay.board, cs = b.cell, standPos = {};
    lay.standHits.forEach(function (h) { standPos[h.id] = h; });

    var ev = L.depart(state);
    undo = [];
    var leaving = ev.leaving.map(function (lv) {
      var g = lv.group;
      if (lv.where === 'seat') {
        return { where: 'seat', shape: g.shape, x: b.x + g.c * cs, y: b.y + g.r * cs, cs: cs, points: lv.points };
      }
      var h = standPos[g.id] || { px: lay.stand.x + 90, py: lay.stand.y + 10, ms: 14 };
      return { where: 'stand', shape: g.shape, x: h.px, y: h.py, cs: h.ms, points: lv.points };
    });
    transit = { start: now, leaving: leaving, ev: ev };

    leaving.forEach(function (lv) {
      var d = L.dims(lv.shape);
      popups.push({ text: '+' + lv.points, x: lv.x + d.cols * lv.cs / 2, y: lv.y + d.rows * lv.cs / 2, t0: now + MOVE, dur: 900, color: C.accent });
    });
    if (ev.rowPoints) {
      var rowTxt = ev.fullCar ? 'FULL CAR +' + ev.rowPoints : ev.fullRows + (ev.fullRows > 1 ? ' full rows +' : ' full row +') + ev.rowPoints;
      popups.push({ text: rowTxt, x: b.x + b.w / 2, y: b.y + 28, t0: now, dur: 1200, color: C.ok, size: 17 });
    }
    if (ev.leftBehind) {
      popups.push({ text: ev.leftBehind + (ev.leftBehind > 1 ? ' groups' : ' group') + ' left behind', x: lay.tray.x + lay.tray.w / 2, y: lay.tray.y + lay.tray.h / 2, t0: now, dur: 1400, color: C.danger, size: 16 });
    }
    haptic(ev.leftBehind ? 'heavy' : 'tap');

    if (ev.over) {
      var isNew = recordBest();
      setTimeout(function () { showGameOver(ev, isNew); }, MOVE + LEAVE + 300);
    }
    save();
    render();
  }

  // ---------------------------------------------------------------- overlays
  function logo() {
    return '<div class="logo">' + [1, 1, 3, 5, 5, 2].map(function (r) {
      return '<i style="background:' + RIDE[r] + '"></i>';
    }).join('') + '</div>';
  }

  function showCard(html, actions) {
    card.innerHTML = html;
    overlay.classList.remove('hidden');
    overlayOpen = true;
    press = null;
    drag = null;
    card.onclick = function (e) {
      var el = e.target.closest('[data-act]');
      if (!el) return;
      var fn = actions[el.getAttribute('data-act')];
      if (fn) fn();
    };
  }
  function hideCard() {
    overlay.classList.add('hidden');
    overlayOpen = false;
    render();
  }

  function startNew() {
    state = L.newGame();
    undo = [];
    transit = null;
    popups = [];
    save();
    hideCard();
  }

  function showMenu() {
    var inRide = state && !state.over;
    var started = inRide && (state.stop > 1 || state.seated.length || state.standing.length);
    var html = logo() +
      '<h1>Last Car Packing</h1>' +
      '<p class="sub">Pack the commuter car, one stop at a time.</p>' +
      (inRide ? '<button class="btn" data-act="resume">Continue ride (stop ' + state.stop + ')</button>' : '') +
      '<button class="btn' + (inRide ? ' secondary' : '') + '" data-act="new">New ride</button>' +
      '<button class="btn secondary" data-act="help">How to play</button>' +
      '<button class="btn secondary" data-act="home">Back to Game Zone</button>' +
      (best.score ? '<p class="best">Best: ' + fmt(best.score) + ' points, reached stop ' + best.stop + '</p>' : '');
    showCard(html, {
      resume: hideCard,
      new: function () { if (started) confirmNew(); else startNew(); },
      help: function () { showHelp(false); },
      home: window.CGZ.goHome
    });
  }

  function confirmNew() {
    showCard(
      '<h2>Start a new ride?</h2>' +
      '<p class="sub">Your ride ends at stop ' + state.stop + ' with ' + fmt(state.score) + ' points.</p>' +
      '<button class="btn danger" data-act="yes">Start new ride</button>' +
      '<button class="btn secondary" data-act="no">Keep riding</button>',
      {
        yes: function () { recordBest(); startNew(); },
        no: showMenu
      });
  }

  function showHelp(first) {
    var chips = '<span class="chips">' + RIDE.slice(1, 7).map(function (c) {
      return '<i style="background:' + c + '"></i>';
    }).join('') + '</span>';
    showCard(
      '<h2>How to play</h2><ul>' +
      '<li>At every stop a few groups get on. <b>Drag</b> each group onto free seats. <b>Tap</b> a group to turn it.</li>' +
      '<li>The number on a group is how many stops until they get off. The color says the same: ' + chips + ' for 1 to 6.</li>' +
      '<li>No seat fits? Drop the group on <b>Standing</b> (6 spots). Drag them to seats later, when space opens up.</li>' +
      '<li>Tap <b>Depart</b> once everyone is on. A group with no room anywhere stays on the platform. <b>3 missed groups</b> end the ride.</li>' +
      '<li>Points: 10 per seated rider dropped off, 4 per standing rider, 5 for each full row when the train leaves, 100 for a full car.</li>' +
      '<li>Made a bad move? <b>Undo</b> works until you depart.</li>' +
      '</ul><button class="btn" data-act="ok">' + (first ? 'Start riding' : 'Got it') + '</button>',
      {
        ok: function () {
          setFlag(HELP_KEY);
          if (first) hideCard(); else showMenu();
        }
      });
  }

  function showGameOver(ev, isNew) {
    var where = ev ? L.stationName(state, ev.from) : '';
    showCard(
      '<h2>End of the line</h2>' +
      '<p class="sub">' + (where ? 'Too many groups were left on the platform. The last ones waved goodbye at ' + where + '.' : 'Too many groups were left on the platform.') + '</p>' +
      (isNew ? '<div class="newbest">New best score!</div>' : '') +
      '<div class="stats">' +
      '<div><strong>' + fmt(state.score) + '</strong><span>SCORE</span></div>' +
      '<div><strong>' + (state.stop - 1) + '</strong><span>STOPS</span></div>' +
      '<div><strong>' + fmt(state.delivered) + '</strong><span>RIDERS</span></div>' +
      '</div>' +
      '<button class="btn" data-act="new">New ride</button>' +
      '<button class="btn secondary" data-act="menu">Menu</button>' +
      '<button class="btn secondary" data-act="home">Back to Game Zone</button>',
      { new: startNew, menu: showMenu, home: window.CGZ.goHome });
  }

  // ---------------------------------------------------------------- boot
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onCancel);
  canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  window.addEventListener('resize', resize);
  document.addEventListener('visibilitychange', function () { if (document.hidden && state) save(); });

  best = loadBest();
  if (!load()) {
    state = L.newGame();
    save();
  }
  resize();
  if (!getFlag(HELP_KEY)) showHelp(true);
  else if (state.over) showGameOver(null, false);

  // test hook for automated checks
  window.__lcp = {
    get state() { return state; },
    get layout() { return lay; },
    newRide: startNew
  };
})();
