/* Lantern Depths - rules. Turn-based: monsters act only after the player.
 * No DOM here so Node can fuzz-test it (tools/test-lantern.js). */
(function (root) {
  'use strict';

  var W = 7, H = 9;
  var MAX_OIL = 100;

  var MONSTERS = {
    rat:      { name: 'rat',      hp: 1, atk: 1, sense: 5, slow: false, erratic: 0,   ghost: false, minFloor: 1, weight: 5 },
    bat:      { name: 'bat',      hp: 1, atk: 1, sense: 6, slow: false, erratic: 0.5, ghost: false, minFloor: 2, weight: 3 },
    slime:    { name: 'slime',    hp: 2, atk: 1, sense: 6, slow: true,  erratic: 0,   ghost: false, minFloor: 1, weight: 3 },
    skeleton: { name: 'skeleton', hp: 3, atk: 2, sense: 7, slow: false, erratic: 0,   ghost: false, minFloor: 4, weight: 3 },
    ghost:    { name: 'ghost',    hp: 2, atk: 1, sense: 6, slow: false, erratic: 0.2, ghost: true,  minFloor: 6, weight: 2 },
    brute:    { name: 'brute',    hp: 6, atk: 3, sense: 6, slow: true,  erratic: 0,   ghost: false, minFloor: 8, weight: 2 }
  };

  var UPGRADES = {
    coat:    { title: 'Thicker coat',  text: '+3 max health and heal fully' },
    blade:   { title: 'Sharper blade', text: '+1 attack damage' },
    wick:    { title: 'Bigger wick',   text: '+1 light radius and a full lantern' },
    pockets: { title: 'Deeper pockets', text: '+1 potion slot and a free potion' }
  };

  // ---------------------------------------------------------------- rng
  function rand(s) {
    s.rng = (s.rng + 0x6D2B79F5) | 0;
    var t = s.rng;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  function ri(s, n) { return Math.floor(rand(s) * n); }

  function idx(x, y) { return y * W + x; }
  function inside(x, y) { return x >= 0 && y >= 0 && x < W && y < H; }
  function wall(s, x, y) { return !inside(x, y) || s.map[idx(x, y)] === 1; }
  function monAt(s, x, y) {
    for (var i = 0; i < s.mons.length; i++) if (s.mons[i].x === x && s.mons[i].y === y) return s.mons[i];
    return null;
  }
  function itemAt(s, x, y) {
    for (var i = 0; i < s.items.length; i++) if (s.items[i].x === x && s.items[i].y === y) return i;
    return -1;
  }
  var DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];

  // BFS distances over floor tiles from (sx, sy)
  function distMap(s, sx, sy) {
    var d = [], q = [[sx, sy]], i;
    for (i = 0; i < W * H; i++) d.push(-1);
    d[idx(sx, sy)] = 0;
    for (var h = 0; h < q.length; h++) {
      var c = q[h];
      for (i = 0; i < 4; i++) {
        var nx = c[0] + DIRS[i][0], ny = c[1] + DIRS[i][1];
        if (!inside(nx, ny) || s.map[idx(nx, ny)] === 1 || d[idx(nx, ny)] >= 0) continue;
        d[idx(nx, ny)] = d[idx(c[0], c[1])] + 1;
        q.push([nx, ny]);
      }
    }
    return d;
  }

  // ---------------------------------------------------------------- floors
  function genFloor(s) {
    var f = s.floor, map, start, exit, dist, tries = 0;
    var density = Math.min(0.3, 0.2 + f * 0.006);
    do {
      tries++;
      map = [];
      for (var i = 0; i < W * H; i++) map.push(0);
      // a few wall clumps plus scattered pillars
      var clumps = 2 + ri(s, 3);
      for (var c = 0; c < clumps; c++) {
        var cx = ri(s, W), cy = 1 + ri(s, H - 2), len = 2 + ri(s, 3), horiz = rand(s) < 0.5;
        for (var k = 0; k < len; k++) {
          var x = cx + (horiz ? k : 0), y = cy + (horiz ? 0 : k);
          if (inside(x, y)) map[idx(x, y)] = 1;
        }
      }
      for (var j = 0; j < W * H; j++) if (rand(s) < density * 0.55) map[j] = 1;
      start = [ri(s, W), H - 1];
      exit = [ri(s, W), 0];
      map[idx(start[0], start[1])] = 0;
      map[idx(exit[0], exit[1])] = 0;
      s.map = map;
      dist = distMap(s, start[0], start[1]);
      var floorCount = 0, reach = 0;
      for (var m = 0; m < W * H; m++) {
        if (!map[m]) { floorCount++; if (dist[m] >= 0) reach++; }
      }
      var ok = dist[idx(exit[0], exit[1])] >= 0 && reach >= floorCount * 0.85 && reach >= 34;
    } while (!ok && tries < 80);
    if (!ok) {
      // fallback: open room with pillars, always solvable
      for (var n = 0; n < W * H; n++) s.map[n] = 0;
      for (var p = 0; p < 5; p++) s.map[idx(1 + 2 * ri(s, 3), 2 + 2 * ri(s, 3))] = 1;
      s.map[idx(start[0], start[1])] = 0;
      s.map[idx(exit[0], exit[1])] = 0;
      dist = distMap(s, start[0], start[1]);
    }
    // seal pockets the player can never reach
    for (var q = 0; q < W * H; q++) if (!s.map[q] && dist[q] < 0) s.map[q] = 1;

    s.px = start[0];
    s.py = start[1];
    s.exit = { x: exit[0], y: exit[1] };
    s.seen = [];
    for (var z = 0; z < W * H; z++) s.seen.push(0);
    s.mons = [];
    s.items = [];

    var free = [];
    for (var y2 = 0; y2 < H; y2++) {
      for (var x2 = 0; x2 < W; x2++) {
        if (s.map[idx(x2, y2)] || (x2 === s.exit.x && y2 === s.exit.y)) continue;
        if (dist[idx(x2, y2)] <= 0) continue;
        free.push([x2, y2, dist[idx(x2, y2)]]);
      }
    }
    // shuffle
    for (var a = free.length - 1; a > 0; a--) {
      var b = ri(s, a + 1), t = free[a]; free[a] = free[b]; free[b] = t;
    }
    var far = free.filter(function (c) { return c[2] >= 4; });
    var monCount = Math.min(9, 2 + Math.floor(f * 0.6));
    var bonusHp = Math.floor((f - 1) / 6);
    for (var mi = 0; mi < monCount && far.length; mi++) {
      var cell = far.pop();
      var type = pickMonster(s, f);
      var def = MONSTERS[type];
      s.mons.push({ id: s.nextId++, type: type, x: cell[0], y: cell[1], hp: def.hp + bonusHp, maxHp: def.hp + bonusHp, tick: ri(s, 2) });
      removeCell(free, cell);
    }
    function drop(kind) {
      var cell2 = free.pop();
      if (cell2) {
        removeCell(far, cell2);
        s.items.push({ x: cell2[0], y: cell2[1], kind: kind });
      }
    }
    var golds = 1 + ri(s, 3);
    for (var g = 0; g < golds; g++) drop('gold');
    if (rand(s) < 0.45) drop('potion');
    if (rand(s) < 0.7 || s.oil < 35) drop('oil');
    reveal(s);
  }
  function removeCell(arr, cell) {
    for (var i = 0; i < arr.length; i++) {
      if (arr[i][0] === cell[0] && arr[i][1] === cell[1]) { arr.splice(i, 1); return; }
    }
  }
  function pickMonster(s, f) {
    var pool = [], total = 0;
    Object.keys(MONSTERS).forEach(function (k) {
      if (MONSTERS[k].minFloor <= f) { pool.push(k); total += MONSTERS[k].weight; }
    });
    var x = rand(s) * total;
    for (var i = 0; i < pool.length; i++) {
      x -= MONSTERS[pool[i]].weight;
      if (x < 0) return pool[i];
    }
    return pool[0];
  }

  // ---------------------------------------------------------------- light
  function lightRadius(s) { return s.oil > 0 ? s.radius : 1; }
  function lineClear(s, x0, y0, x1, y1) {
    var dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1, err = dx - dy;
    var x = x0, y = y0;
    while (!(x === x1 && y === y1)) {
      var e2 = 2 * err;
      if (e2 > -dy) { err -= dy; x += sx; }
      if (e2 < dx) { err += dx; y += sy; }
      if (x === x1 && y === y1) return true;
      if (wall(s, x, y)) return false;
    }
    return true;
  }
  function visible(s) {
    var r = lightRadius(s), out = [];
    for (var y = 0; y < H; y++) {
      for (var x = 0; x < W; x++) {
        var d = Math.hypot(x - s.px, y - s.py);
        out.push(d <= r + 0.3 && lineClear(s, s.px, s.py, x, y) ? 1 : 0);
      }
    }
    return out;
  }
  function reveal(s) {
    var v = visible(s);
    for (var i = 0; i < v.length; i++) if (v[i]) s.seen[i] = 1;
  }

  // ---------------------------------------------------------------- game
  function newGame(seed) {
    if (seed === undefined) seed = (Date.now() ^ Math.floor(Math.random() * 1e9));
    var s = {
      v: 1, rng: seed | 0, floor: 1, turn: 0,
      hp: 10, maxHp: 10, atk: 1, radius: 3, oil: MAX_OIL, potions: 1, maxPotions: 3,
      gold: 0, kills: 0, nextId: 1, over: false, upgrade: null, killer: '',
      map: [], seen: [], mons: [], items: [], px: 0, py: 0, exit: null
    };
    genFloor(s);
    return s;
  }

  function score(s) { return s.gold + (s.floor - 1) * 50 + s.kills * 5; }

  function offerUpgrade(s) {
    var keys = Object.keys(UPGRADES);
    for (var i = keys.length - 1; i > 0; i--) {
      var j = ri(s, i + 1), t = keys[i]; keys[i] = keys[j]; keys[j] = t;
    }
    s.upgrade = keys.slice(0, 3);
  }
  function chooseUpgrade(s, key) {
    if (!s.upgrade || s.upgrade.indexOf(key) < 0) return false;
    if (key === 'coat') { s.maxHp += 3; s.hp = s.maxHp; }
    else if (key === 'blade') s.atk += 1;
    else if (key === 'wick') { s.radius += 1; s.oil = MAX_OIL; reveal(s); }
    else if (key === 'pockets') { s.maxPotions += 1; s.potions = Math.min(s.maxPotions, s.potions + 1); }
    s.upgrade = null;
    return true;
  }

  // One player action, then the monsters answer. Returns event list,
  // or null if the action did not use a turn (bumping a wall, etc).
  function act(s, a) {
    if (s.over || s.upgrade) return null;
    var ev = [];
    if (a.type === 'move') {
      var nx = s.px + a.dx, ny = s.py + a.dy;
      if (wall(s, nx, ny)) return null;
      var m = monAt(s, nx, ny);
      if (m) {
        m.hp -= s.atk;
        ev.push({ kind: 'hit', x: m.x, y: m.y, amount: s.atk, type: m.type });
        if (m.hp <= 0) {
          s.mons.splice(s.mons.indexOf(m), 1);
          s.kills++;
          ev.push({ kind: 'kill', x: m.x, y: m.y, type: m.type });
        }
      } else {
        s.px = nx;
        s.py = ny;
        var it = itemAt(s, nx, ny);
        if (it >= 0) {
          var item = s.items[it];
          if (item.kind === 'gold') {
            var amt = 5 + ri(s, 6) + s.floor * 2;
            s.gold += amt;
            s.items.splice(it, 1);
            ev.push({ kind: 'pickup', item: 'gold', amount: amt, x: nx, y: ny });
          } else if (item.kind === 'oil') {
            s.oil = Math.min(MAX_OIL, s.oil + 30);
            s.items.splice(it, 1);
            ev.push({ kind: 'pickup', item: 'oil', amount: 30, x: nx, y: ny });
          } else if (item.kind === 'potion') {
            if (s.potions < s.maxPotions) {
              s.potions++;
              s.items.splice(it, 1);
              ev.push({ kind: 'pickup', item: 'potion', x: nx, y: ny });
            } else {
              ev.push({ kind: 'full', x: nx, y: ny });
            }
          }
        }
        if (nx === s.exit.x && ny === s.exit.y) {
          s.floor++;
          s.turn++;
          genFloor(s);
          if ((s.floor - 1) % 3 === 0) offerUpgrade(s);
          ev.push({ kind: 'descend', floor: s.floor });
          return ev;
        }
      }
    } else if (a.type === 'potion') {
      if (s.potions <= 0 || s.hp >= s.maxHp) return null;
      s.potions--;
      var heal = Math.min(5, s.maxHp - s.hp);
      s.hp += heal;
      ev.push({ kind: 'heal', amount: heal, x: s.px, y: s.py });
    } else if (a.type !== 'wait') {
      return null;
    }

    s.turn++;
    s.oil = Math.max(0, s.oil - 1);
    monstersAct(s, ev);
    reveal(s);
    return ev;
  }

  function monstersAct(s, ev) {
    var dist = distMap(s, s.px, s.py);
    for (var i = 0; i < s.mons.length; i++) {
      var m = s.mons[i], def = MONSTERS[m.type];
      m.tick = (m.tick + 1) % 2;
      if (def.slow && m.tick === 1) continue;
      var md = def.ghost ? Math.abs(m.x - s.px) + Math.abs(m.y - s.py) : dist[idx(m.x, m.y)];
      var adjacent = Math.abs(m.x - s.px) + Math.abs(m.y - s.py) === 1;
      if (adjacent && !(def.erratic && rand(s) < def.erratic * 0.4)) {
        s.hp -= def.atk;
        ev.push({ kind: 'hurt', amount: def.atk, by: m.type, x: m.x, y: m.y });
        if (s.hp <= 0) {
          s.hp = 0;
          s.over = true;
          s.killer = def.name;
          ev.push({ kind: 'death' });
          return;
        }
        continue;
      }
      var hunting = md >= 0 && md <= def.sense;
      var options = [];
      for (var d = 0; d < 4; d++) {
        var nx = m.x + DIRS[d][0], ny = m.y + DIRS[d][1];
        if (!inside(nx, ny)) continue;
        if (!def.ghost && s.map[idx(nx, ny)] === 1) continue;
        if (monAt(s, nx, ny) || (nx === s.px && ny === s.py)) continue;
        if (nx === s.exit.x && ny === s.exit.y) continue;
        var score2 = def.ghost ? Math.abs(nx - s.px) + Math.abs(ny - s.py) : dist[idx(nx, ny)];
        if (score2 < 0) score2 = 99;
        options.push({ x: nx, y: ny, d: score2 });
      }
      if (!options.length) continue;
      var pick;
      if (hunting && !(def.erratic && rand(s) < def.erratic)) {
        options.sort(function (a, b) { return a.d - b.d; });
        var bestD = options[0].d;
        if (bestD >= (def.ghost ? Math.abs(m.x - s.px) + Math.abs(m.y - s.py) : md)) continue;
        var best = options.filter(function (o) { return o.d === bestD; });
        pick = best[ri(s, best.length)];
      } else {
        if (rand(s) < 0.5) continue; // idle monsters shuffle about half the time
        pick = options[ri(s, options.length)];
      }
      m.x = pick.x;
      m.y = pick.y;
    }
  }

  // First step of a shortest path to (tx, ty), for tap-to-walk.
  function stepToward(s, tx, ty) {
    if (!inside(tx, ty) || (tx === s.px && ty === s.py)) return null;
    if (Math.abs(tx - s.px) + Math.abs(ty - s.py) === 1) return { dx: tx - s.px, dy: ty - s.py };
    if (s.map[idx(tx, ty)] === 1) return null;
    var d = distMap(s, tx, ty), best = null;
    for (var i = 0; i < 4; i++) {
      var nx = s.px + DIRS[i][0], ny = s.py + DIRS[i][1];
      if (wall(s, nx, ny)) continue;
      var v = d[idx(nx, ny)];
      if (v < 0) continue;
      if (!best || v < best.v) best = { dx: DIRS[i][0], dy: DIRS[i][1], v: v };
    }
    return best ? { dx: best.dx, dy: best.dy } : null;
  }

  var api = {
    W: W, H: H, MAX_OIL: MAX_OIL, MONSTERS: MONSTERS, UPGRADES: UPGRADES,
    newGame: newGame, act: act, chooseUpgrade: chooseUpgrade, visible: visible,
    lightRadius: lightRadius, stepToward: stepToward, score: score, idx: idx
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.LD = api;
})(this);
