/* Lantern Depths - canvas view, input and messages. Rules live in logic.js. */
(function () {
  'use strict';
  var CGZ = window.CGZ, LD = window.LD, S = CGZ.store('lantern');
  var FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
  var ANIM = 120;

  var canvas = document.getElementById('c');
  var ctx = canvas.getContext('2d');
  var W = 0, H = 0, DPR = 1, cell = 40, ox = 0, oy = 0;
  var state = null, best = S.get('best', { score: 0, floor: 0 });
  var prev = null, animStart = 0, fadeStart = 0, shakeT = 0;
  var fx = [], raf = 0, vis = null;

  // ---------------------------------------------------------------- persistence
  function save() {
    S.set('save', state);
    var sc = LD.score(state);
    var changed = false;
    if (sc > best.score) { best.score = sc; changed = true; }
    if (state.floor > best.floor) { best.floor = state.floor; changed = true; }
    if (changed) S.set('best', best);
    CGZ.setSummary('lantern', best.floor ? 'Best floor ' + best.floor : '');
  }
  function load() {
    var s = S.get('save', null);
    return s && s.v === 1 ? s : null;
  }

  // ---------------------------------------------------------------- layout
  function onResize(w, h, dpr) {
    W = w; H = h; DPR = dpr;
    cell = Math.floor(Math.min((W - 16) / LD.W, (H - 8) / LD.H));
    ox = Math.round((W - cell * LD.W) / 2);
    oy = Math.round((H - cell * LD.H) / 2);
    render();
  }

  // ---------------------------------------------------------------- drawing
  function render() { if (!raf) raf = requestAnimationFrame(frame); }
  function frame() {
    raf = 0;
    var now = performance.now();
    draw(now);
    if (now - animStart < ANIM || now - fadeStart < 300 || fx.length || now - shakeT < 250) render();
  }
  function lerpPos(id, x, y, now) {
    var k = Math.min(1, (now - animStart) / ANIM);
    if (k >= 1 || !prev || !prev[id]) return { x: x, y: y };
    var p = prev[id], e = 1 - Math.pow(1 - k, 2);
    return { x: p.x + (x - p.x) * e, y: p.y + (y - p.y) * e };
  }

  function drawFloor(x, y) {
    var px = ox + x * cell, py = oy + y * cell, v = (x * 7 + y * 13) % 3;
    ctx.fillStyle = ['#1a2236', '#1c253a', '#182033'][v];
    ctx.fillRect(px, py, cell, cell);
    ctx.strokeStyle = 'rgba(0,0,0,0.25)';
    ctx.lineWidth = 1;
    ctx.strokeRect(px + 0.5, py + 0.5, cell - 1, cell - 1);
  }
  function drawWall(x, y) {
    var px = ox + x * cell, py = oy + y * cell;
    ctx.fillStyle = '#323d5f';
    ctx.fillRect(px, py, cell, cell);
    ctx.fillStyle = '#3b4870';
    ctx.fillRect(px, py, cell, cell * 0.72);
    ctx.strokeStyle = 'rgba(14,20,36,0.55)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(px, py + cell * 0.36); ctx.lineTo(px + cell, py + cell * 0.36);
    ctx.moveTo(px + cell * 0.5, py); ctx.lineTo(px + cell * 0.5, py + cell * 0.36);
    ctx.moveTo(px + cell * 0.25, py + cell * 0.36); ctx.lineTo(px + cell * 0.25, py + cell * 0.72);
    ctx.moveTo(px + cell * 0.75, py + cell * 0.36); ctx.lineTo(px + cell * 0.75, py + cell * 0.72);
    ctx.stroke();
  }
  function drawExit(x, y, now) {
    var px = ox + x * cell, py = oy + y * cell;
    ctx.fillStyle = '#05070c';
    CGZ.roundRect(ctx, px + cell * 0.12, py + cell * 0.12, cell * 0.76, cell * 0.76, cell * 0.12);
    ctx.fill();
    for (var i = 0; i < 4; i++) {
      ctx.fillStyle = 'rgba(164,139,255,' + (0.75 - i * 0.16) + ')';
      ctx.fillRect(px + cell * (0.2 + i * 0.05), py + cell * (0.22 + i * 0.15), cell * (0.6 - i * 0.1), cell * 0.08);
    }
    var g = 0.25 + 0.15 * Math.sin(now / 400);
    ctx.strokeStyle = 'rgba(164,139,255,' + g + ')';
    ctx.lineWidth = 2;
    CGZ.roundRect(ctx, px + cell * 0.1, py + cell * 0.1, cell * 0.8, cell * 0.8, cell * 0.14);
    ctx.stroke();
  }

  function drawItem(it) {
    var cx = ox + (it.x + 0.5) * cell, cy = oy + (it.y + 0.5) * cell, r = cell * 0.2;
    if (it.kind === 'gold') {
      ctx.fillStyle = '#c99a1e';
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffd166';
      ctx.beginPath(); ctx.arc(cx, cy - 1, r * 0.82, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#c99a1e';
      ctx.fillRect(cx - r * 0.12, cy - r * 0.5, r * 0.24, r * 0.9);
    } else if (it.kind === 'potion') {
      ctx.fillStyle = '#c9d3ee';
      ctx.fillRect(cx - r * 0.3, cy - r * 1.25, r * 0.6, r * 0.6);
      ctx.fillStyle = '#ff6b6b';
      ctx.beginPath(); ctx.arc(cx, cy + r * 0.2, r * 0.95, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.6)';
      ctx.beginPath(); ctx.arc(cx - r * 0.35, cy - r * 0.05, r * 0.22, 0, Math.PI * 2); ctx.fill();
    } else if (it.kind === 'oil') {
      ctx.fillStyle = '#ffb84d';
      ctx.beginPath();
      ctx.moveTo(cx, cy - r * 1.3);
      ctx.quadraticCurveTo(cx + r * 1.1, cy + r * 0.1, cx, cy + r);
      ctx.quadraticCurveTo(cx - r * 1.1, cy + r * 0.1, cx, cy - r * 1.3);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.beginPath(); ctx.arc(cx - r * 0.3, cy + r * 0.15, r * 0.2, 0, Math.PI * 2); ctx.fill();
    }
  }

  function eyes(cx, cy, r, color) {
    ctx.fillStyle = color || '#0e1424';
    ctx.beginPath();
    ctx.arc(cx - r * 0.35, cy - r * 0.1, Math.max(1.4, r * 0.13), 0, Math.PI * 2);
    ctx.arc(cx + r * 0.35, cy - r * 0.1, Math.max(1.4, r * 0.13), 0, Math.PI * 2);
    ctx.fill();
  }

  function drawMonster(m, p, now) {
    var cx = ox + (p.x + 0.5) * cell, cy = oy + (p.y + 0.5) * cell, r = cell * 0.3;
    var bob = Math.sin(now / 300 + m.id) * cell * 0.02;
    cy += bob;
    ctx.save();
    if (m.type === 'rat') {
      ctx.strokeStyle = '#8a7f8f'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(cx + r * 0.8, cy + r * 0.4); ctx.quadraticCurveTo(cx + r * 1.4, cy + r * 0.9, cx + r * 1.2, cy - r * 0.2); ctx.stroke();
      ctx.fillStyle = '#a69bab';
      ctx.beginPath(); ctx.ellipse(cx, cy + r * 0.2, r * 0.9, r * 0.65, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(cx - r * 0.5, cy - r * 0.45, r * 0.28, 0, Math.PI * 2); ctx.arc(cx + r * 0.3, cy - r * 0.45, r * 0.28, 0, Math.PI * 2); ctx.fill();
      eyes(cx - r * 0.1, cy + r * 0.1, r * 0.8, '#ff6b6b');
    } else if (m.type === 'bat') {
      var flap = Math.sin(now / 90 + m.id) * 0.35;
      ctx.fillStyle = '#7d63d6';
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx - r * 1.3, cy - r * (0.5 + flap));
      ctx.lineTo(cx - r * 0.7, cy + r * 0.3);
      ctx.lineTo(cx + r * 0.7, cy + r * 0.3);
      ctx.lineTo(cx + r * 1.3, cy - r * (0.5 + flap));
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#a48bff';
      ctx.beginPath(); ctx.arc(cx, cy, r * 0.55, 0, Math.PI * 2); ctx.fill();
      eyes(cx, cy, r * 0.55, '#ffd166');
    } else if (m.type === 'slime') {
      ctx.fillStyle = '#5fbf6b';
      ctx.beginPath();
      ctx.moveTo(cx - r, cy + r * 0.7);
      ctx.quadraticCurveTo(cx - r * 1.05, cy - r * 0.9, cx, cy - r * 0.85);
      ctx.quadraticCurveTo(cx + r * 1.05, cy - r * 0.9, cx + r, cy + r * 0.7);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.beginPath(); ctx.arc(cx - r * 0.45, cy - r * 0.35, r * 0.18, 0, Math.PI * 2); ctx.fill();
      eyes(cx, cy, r);
    } else if (m.type === 'skeleton') {
      ctx.fillStyle = '#e7e2d4';
      ctx.beginPath(); ctx.arc(cx, cy - r * 0.25, r * 0.75, 0, Math.PI * 2); ctx.fill();
      ctx.fillRect(cx - r * 0.45, cy + r * 0.3, r * 0.9, r * 0.5);
      ctx.fillStyle = '#0e1424';
      ctx.beginPath(); ctx.arc(cx - r * 0.3, cy - r * 0.3, r * 0.2, 0, Math.PI * 2); ctx.arc(cx + r * 0.3, cy - r * 0.3, r * 0.2, 0, Math.PI * 2); ctx.fill();
      ctx.fillRect(cx - r * 0.3, cy + r * 0.45, r * 0.08, r * 0.3);
      ctx.fillRect(cx - r * 0.04, cy + r * 0.45, r * 0.08, r * 0.3);
      ctx.fillRect(cx + r * 0.22, cy + r * 0.45, r * 0.08, r * 0.3);
    } else if (m.type === 'ghost') {
      ctx.globalAlpha = 0.78;
      ctx.fillStyle = '#cfe6ff';
      ctx.beginPath();
      ctx.arc(cx, cy - r * 0.2, r * 0.85, Math.PI, 0);
      ctx.lineTo(cx + r * 0.85, cy + r * 0.8);
      for (var i = 0; i < 4; i++) ctx.lineTo(cx + r * (0.85 - (i + 0.5) * 0.425), cy + r * (i % 2 ? 0.8 : 0.5));
      ctx.lineTo(cx - r * 0.85, cy + r * 0.8);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 1;
      eyes(cx, cy - r * 0.1, r);
    } else if (m.type === 'brute') {
      r = cell * 0.38;
      ctx.fillStyle = '#c4473f';
      CGZ.roundRect(ctx, cx - r, cy - r * 0.8, r * 2, r * 1.7, r * 0.5);
      ctx.fill();
      ctx.fillStyle = '#e9eefc';
      ctx.beginPath(); ctx.moveTo(cx - r * 0.7, cy - r * 0.8); ctx.lineTo(cx - r * 0.5, cy - r * 1.2); ctx.lineTo(cx - r * 0.3, cy - r * 0.8); ctx.fill();
      ctx.beginPath(); ctx.moveTo(cx + r * 0.7, cy - r * 0.8); ctx.lineTo(cx + r * 0.5, cy - r * 1.2); ctx.lineTo(cx + r * 0.3, cy - r * 0.8); ctx.fill();
      eyes(cx, cy - r * 0.1, r, '#ffd166');
    }
    ctx.restore();
    if (m.hp < m.maxHp) {
      var bw = cell * 0.6, bx = cx - bw / 2, by = oy + p.y * cell + cell * 0.06;
      ctx.fillStyle = '#0b1020';
      ctx.fillRect(bx, by, bw, 4);
      ctx.fillStyle = '#ff6b6b';
      ctx.fillRect(bx, by, bw * m.hp / m.maxHp, 4);
    }
  }

  function drawPlayer(p, now) {
    var cx = ox + (p.x + 0.5) * cell, cy = oy + (p.y + 0.5) * cell, r = cell * 0.3;
    ctx.fillStyle = '#2f6fb3';
    ctx.beginPath();
    ctx.moveTo(cx, cy - r * 1.15);
    ctx.quadraticCurveTo(cx + r * 1.1, cy - r * 0.6, cx + r * 0.85, cy + r * 0.9);
    ctx.lineTo(cx - r * 0.85, cy + r * 0.9);
    ctx.quadraticCurveTo(cx - r * 1.1, cy - r * 0.6, cx, cy - r * 1.15);
    ctx.fill();
    ctx.fillStyle = '#f3d6b6';
    ctx.beginPath(); ctx.arc(cx, cy - r * 0.25, r * 0.42, 0, Math.PI * 2); ctx.fill();
    eyes(cx, cy - r * 0.2, r * 0.45);
    // lantern
    var lx = cx + r * 0.95, ly = cy + r * 0.2, flick = 1 + Math.sin(now / 110) * 0.08;
    ctx.strokeStyle = '#c9d3ee';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(lx, ly - r * 0.55); ctx.lineTo(lx, ly - r * 0.3); ctx.stroke();
    ctx.fillStyle = state.oil > 0 ? '#ffd166' : '#8a6a2a';
    ctx.beginPath(); ctx.arc(lx, ly, r * 0.3 * flick, 0, Math.PI * 2); ctx.fill();
  }

  function draw(now) {
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.fillStyle = '#05070c';
    ctx.fillRect(0, 0, W, H);
    if (!state) return;
    if (now - shakeT < 250) {
      var a = (1 - (now - shakeT) / 250) * 4;
      ctx.translate((Math.random() - 0.5) * a, (Math.random() - 0.5) * a);
    }
    vis = vis || LD.visible(state);
    var r = LD.lightRadius(state);
    var pp = lerpPos('player', state.px, state.py, now);

    for (var y = 0; y < LD.H; y++) {
      for (var x = 0; x < LD.W; x++) {
        var i = LD.idx(x, y);
        if (!state.seen[i]) continue;
        if (state.map[i] === 1) drawWall(x, y); else drawFloor(x, y);
        if (x === state.exit.x && y === state.exit.y) drawExit(x, y, now);
      }
    }
    state.items.forEach(function (it) { if (vis[LD.idx(it.x, it.y)]) drawItem(it); });
    state.mons.forEach(function (m) {
      if (vis[LD.idx(m.x, m.y)]) drawMonster(m, lerpPos(m.id, m.x, m.y, now), now);
    });
    drawPlayer(pp, now);

    // darkness: fully dark where unseen, dim where remembered, falloff in the light
    for (var yy = 0; yy < LD.H; yy++) {
      for (var xx = 0; xx < LD.W; xx++) {
        var j = LD.idx(xx, yy), alpha;
        if (!state.seen[j]) continue;
        if (vis[j]) {
          var d = Math.hypot(xx - pp.x, yy - pp.y) / (r + 0.8);
          alpha = Math.min(0.7, Math.pow(d, 1.7) * 0.6);
        } else {
          alpha = 0.8;
        }
        ctx.fillStyle = 'rgba(4,6,12,' + alpha.toFixed(3) + ')';
        ctx.fillRect(ox + xx * cell, oy + yy * cell, cell, cell);
      }
    }
    // warm glow
    var gx = ox + (pp.x + 0.5) * cell, gy = oy + (pp.y + 0.5) * cell;
    var grad = ctx.createRadialGradient(gx, gy, cell * 0.2, gx, gy, cell * (r + 0.6));
    grad.addColorStop(0, state.oil > 0 ? 'rgba(255,190,90,0.22)' : 'rgba(255,190,90,0.08)');
    grad.addColorStop(1, 'rgba(255,190,90,0)');
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = grad;
    ctx.fillRect(ox, oy, cell * LD.W, cell * LD.H);
    ctx.globalCompositeOperation = 'source-over';

    // new floor fade-in
    var fk = (now - fadeStart) / 300;
    if (fk < 1) {
      ctx.fillStyle = 'rgba(5,7,12,' + (1 - fk) + ')';
      ctx.fillRect(0, 0, W, H);
    }

    // floating numbers
    fx = fx.filter(function (f) { return now - f.t < 800; });
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    fx.forEach(function (f) {
      var k = (now - f.t) / 800;
      ctx.globalAlpha = k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4;
      ctx.font = '800 ' + Math.round(cell * 0.36) + 'px ' + FONT;
      var tx = ox + (f.x + 0.5) * cell, ty = oy + (f.y + 0.2) * cell - k * cell * 0.6;
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(5,7,12,0.9)';
      ctx.strokeText(f.text, tx, ty);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, tx, ty);
    });
    ctx.globalAlpha = 1;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }

  // ---------------------------------------------------------------- HUD
  function hud() {
    document.getElementById('title').innerHTML = 'Floor ' + state.floor + '<small>Score ' + CGZ.fmt(LD.score(state)) + ' · best ' + CGZ.fmt(best.score) + '</small>';
    document.getElementById('gold').textContent = state.gold + ' gold';
    document.getElementById('hpTxt').textContent = state.hp + '/' + state.maxHp;
    document.getElementById('hpBar').style.width = (100 * state.hp / state.maxHp) + '%';
    document.getElementById('oilTxt').textContent = state.oil > 0 ? state.oil : 'empty';
    document.getElementById('oilBar').style.width = (100 * state.oil / LD.MAX_OIL) + '%';
    document.getElementById('potTxt').textContent = state.potions + '/' + state.maxPotions;
    document.getElementById('potionBtn').disabled = state.potions <= 0 || state.hp >= state.maxHp || state.over;
  }
  function msg(t) { document.getElementById('msg').textContent = t; }

  var NAMES = { rat: 'rat', bat: 'bat', slime: 'slime', skeleton: 'skeleton', ghost: 'ghost', brute: 'brute' };
  var FLAVOR = [
    'The stairs creak behind you.', 'Water drips somewhere close.', 'The air grows colder.',
    'Something skitters in the dark.', 'Old carvings line the walls.', 'Your lantern hisses softly.'
  ];

  // ---------------------------------------------------------------- actions
  function snapshot() {
    var p = { player: { x: state.px, y: state.py } };
    state.mons.forEach(function (m) { p[m.id] = { x: m.x, y: m.y }; });
    return p;
  }

  function doAction(a) {
    if (!state || state.over || state.upgrade || CGZ.cardOpen()) return;
    var before = snapshot(), floorBefore = state.floor;
    var ev = LD.act(state, a);
    if (!ev) {
      if (a.type === 'potion') msg(state.potions ? 'You are already at full health.' : 'No potions left.');
      return;
    }
    var now = performance.now();
    prev = state.floor === floorBefore ? before : null;
    animStart = now;
    vis = null;
    var lines = [];
    ev.forEach(function (e) {
      if (e.kind === 'hit') {
        fx.push({ x: e.x, y: e.y, text: '-' + e.amount, color: '#ffffff', t: now });
        lines.push('You hit the ' + NAMES[e.type] + '.');
        CGZ.haptic('tap');
      } else if (e.kind === 'kill') {
        lines.push('The ' + NAMES[e.type] + ' is gone.');
      } else if (e.kind === 'hurt') {
        fx.push({ x: state.px, y: state.py, text: '-' + e.amount, color: '#ff6b6b', t: now });
        lines.push('The ' + NAMES[e.by] + ' hits you for ' + e.amount + '.');
        shakeT = now;
        CGZ.haptic('heavy');
      } else if (e.kind === 'pickup') {
        if (e.item === 'gold') { fx.push({ x: e.x, y: e.y, text: '+' + e.amount, color: '#ffd166', t: now }); lines.push('You found ' + e.amount + ' gold.'); }
        if (e.item === 'oil') { fx.push({ x: e.x, y: e.y, text: '+oil', color: '#ffb84d', t: now }); lines.push('Lamp oil. The light grows.'); }
        if (e.item === 'potion') { fx.push({ x: e.x, y: e.y, text: '+potion', color: '#ff8f8f', t: now }); lines.push('You pick up a potion.'); }
      } else if (e.kind === 'full') {
        lines.push('Your potion bag is full.');
      } else if (e.kind === 'heal') {
        fx.push({ x: e.x, y: e.y, text: '+' + e.amount, color: '#7ee0a3', t: now });
        lines.push('You drink a potion. +' + e.amount + ' health.');
      } else if (e.kind === 'descend') {
        fadeStart = now;
        lines.push('Floor ' + e.floor + '. ' + FLAVOR[e.floor % FLAVOR.length]);
        CGZ.haptic('tap');
      }
    });
    if (!lines.length) {
      if (state.oil === 0) lines.push('Your lantern is out. Find oil.');
      else if (state.oil === 20) lines.push('Your lantern is running low.');
      else if (a.type === 'wait') lines.push('You wait and listen.');
    }
    if (lines.length) msg(lines.join(' '));
    save();
    hud();
    render();
    if (state.over) setTimeout(showDeath, 650);
    else if (state.upgrade) setTimeout(showUpgrade, 350);
  }
  function monName(x, y) {
    for (var i = 0; i < state.mons.length; i++) if (state.mons[i].x === x && state.mons[i].y === y) return NAMES[state.mons[i].type];
    return '';
  }

  // ---------------------------------------------------------------- cards
  function showUpgrade() {
    var html = '<h2>A quiet shrine</h2><p class="sub">You rest a moment before floor ' + state.floor + '. Choose one blessing.</p><div class="ups">';
    state.upgrade.forEach(function (k) {
      var u = LD.UPGRADES[k];
      html += '<button class="btn secondary" data-act="' + k + '">' + u.title + '<small>' + u.text + '</small></button>';
    });
    html += '</div>';
    var acts = {};
    state.upgrade.forEach(function (k) {
      acts[k] = function () {
        LD.chooseUpgrade(state, k);
        vis = null;
        CGZ.hideCard();
        msg(LD.UPGRADES[k].title + '. ' + FLAVOR[state.floor % FLAVOR.length]);
        save();
        hud();
        render();
      };
    });
    CGZ.card(html, acts);
  }

  function showDeath() {
    var sc = LD.score(state), isBest = sc > (state.prevBest || 0);
    CGZ.card(
      '<h2>Your lantern goes dark</h2>' +
      '<p class="sub">A ' + state.killer + ' got you on floor ' + state.floor + '.</p>' +
      (isBest ? '<div class="newbest">New best score!</div>' : '') +
      '<div class="stats"><div><strong>' + CGZ.fmt(sc) + '</strong><span>SCORE</span></div>' +
      '<div><strong>' + state.floor + '</strong><span>FLOOR</span></div>' +
      '<div><strong>' + state.kills + '</strong><span>DEFEATED</span></div></div>' +
      '<button class="btn" data-act="again">New descent</button>' +
      '<button class="btn secondary" data-act="home">Back to Game Zone</button>' +
      '<p class="best">Best: ' + CGZ.fmt(best.score) + ' points · deepest floor ' + best.floor + '</p>',
      { again: newRun, home: CGZ.goHome });
  }

  function showMenu() {
    CGZ.card(
      '<h2>Lantern Depths</h2><p class="sub">Floor ' + state.floor + ' · ' + CGZ.fmt(LD.score(state)) + ' points so far</p>' +
      '<button class="btn" data-act="resume">Resume</button>' +
      '<button class="btn secondary" data-act="help">How to play</button>' +
      '<button class="btn secondary" data-act="new">Start a new descent</button>' +
      '<button class="btn secondary" data-act="home">Back to Game Zone</button>',
      {
        resume: CGZ.hideCard,
        help: function () { showHelp(showMenu); },
        new: function () {
          CGZ.card('<h2>Start over?</h2><p class="sub">This descent ends on floor ' + state.floor + '.</p>' +
            '<button class="btn danger" data-act="yes">Start a new descent</button><button class="btn secondary" data-act="no">Keep exploring</button>',
            { yes: newRun, no: showMenu });
        },
        home: CGZ.goHome
      });
  }

  function showHelp(after) {
    CGZ.card(
      '<h2>How to play</h2><ul>' +
      '<li><b>Swipe</b> on the map, use the arrows, or <b>tap a tile</b> to walk toward it. Each step is one turn.</li>' +
      '<li>Monsters move only after you do. Walk into a monster to attack it. Waiting lets one come to you, so you hit first.</li>' +
      '<li>Find the <b>purple stairs</b> to go deeper. Every 3 floors a shrine gives you a blessing.</li>' +
      '<li>Your lantern burns 1 oil per turn. With no oil you only see one tile around you. Pick up oil drops.</li>' +
      '<li>Gold, depth and defeated monsters add to your score. The game saves after every step.</li>' +
      '</ul><button class="btn" data-act="ok">Got it</button>',
      { ok: function () { S.set('helpSeen', true); if (after) after(); else CGZ.hideCard(); } });
  }

  function newRun() {
    state = LD.newGame();
    state.prevBest = best.score;
    prev = null;
    vis = null;
    fadeStart = performance.now();
    fx = [];
    CGZ.hideCard();
    msg('You light your lantern and step down. Find the stairs.');
    save();
    hud();
    render();
  }

  // ---------------------------------------------------------------- input
  var down = null;
  canvas.addEventListener('pointerdown', function (e) {
    var r = canvas.getBoundingClientRect();
    down = { x: e.clientX - r.left, y: e.clientY - r.top, id: e.pointerId };
  });
  canvas.addEventListener('pointerup', function (e) {
    if (!down || down.id !== e.pointerId || !state) return;
    var r = canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    var dx = x - down.x, dy = y - down.y;
    down = null;
    if (Math.abs(dx) > 24 || Math.abs(dy) > 24) {
      if (Math.abs(dx) > Math.abs(dy)) doAction({ type: 'move', dx: dx > 0 ? 1 : -1, dy: 0 });
      else doAction({ type: 'move', dx: 0, dy: dy > 0 ? 1 : -1 });
      return;
    }
    var tx = Math.floor((x - ox) / cell), ty = Math.floor((y - oy) / cell);
    var step = LD.stepToward(state, tx, ty);
    if (step) doAction({ type: 'move', dx: step.dx, dy: step.dy });
  });
  canvas.addEventListener('pointercancel', function () { down = null; });

  document.querySelectorAll('.pad button').forEach(function (b) {
    b.addEventListener('click', function () {
      var d = b.getAttribute('data-d').split(',');
      doAction({ type: 'move', dx: +d[0], dy: +d[1] });
    });
  });
  document.getElementById('waitBtn').addEventListener('click', function () { doAction({ type: 'wait' }); });
  document.getElementById('potionBtn').addEventListener('click', function () { doAction({ type: 'potion' }); });
  document.getElementById('pauseBtn').innerHTML = CGZ.ICONS.pause;
  document.getElementById('pauseBtn').addEventListener('click', showMenu);
  window.addEventListener('keydown', function (e) {
    var k = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key];
    if (k) { e.preventDefault(); doAction({ type: 'move', dx: k[0], dy: k[1] }); }
    else if (e.key === ' ') doAction({ type: 'wait' });
  });
  CGZ.onBack(function () {
    if (CGZ.cardOpen() && state && !state.over && !state.upgrade) { CGZ.hideCard(); return true; }
    return false;
  });

  // ---------------------------------------------------------------- boot
  state = load();
  if (!state) {
    state = LD.newGame();
    state.prevBest = best.score;
    msg('You light your lantern and step down. Find the stairs.');
    save();
  } else {
    msg(state.over ? '' : 'Welcome back. Floor ' + state.floor + '.');
  }
  fadeStart = performance.now();
  CGZ.fitCanvas(canvas, onResize);
  hud();
  if (!S.get('helpSeen', false)) showHelp();
  else if (state.over) showDeath();
  else if (state.upgrade) showUpgrade();

  window.__ld = { get state() { return state; }, act: doAction };
})();
