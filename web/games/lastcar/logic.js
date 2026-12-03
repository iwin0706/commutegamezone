/* Last Car Packing - game rules.
 * No DOM access here, so the same file runs in the browser, the Android
 * WebView and Node (for tests and balance simulation). */
(function (root) {
  'use strict';

  var COLS = 6;
  var ROWS = 8;
  var STAND_CAP = 6;
  var MAX_STRIKES = 3;
  var PTS = { seat: 10, stand: 4, row: 5, fullCar: 100 };

  // Group shapes by size. Mirror images are listed separately because
  // pieces can only be rotated, never flipped.
  var SHAPES = {
    1: [[[0, 0]]],
    2: [[[0, 0], [0, 1]]],
    3: [
      [[0, 0], [0, 1], [0, 2]],
      [[0, 0], [1, 0], [1, 1]]
    ],
    4: [
      [[0, 0], [0, 1], [0, 2], [0, 3]],
      [[0, 0], [0, 1], [1, 0], [1, 1]],
      [[0, 0], [1, 0], [2, 0], [2, 1]],
      [[0, 1], [1, 1], [2, 1], [2, 0]],
      [[0, 0], [0, 1], [0, 2], [1, 1]],
      [[0, 1], [0, 2], [1, 0], [1, 1]],
      [[0, 0], [0, 1], [1, 1], [1, 2]]
    ],
    5: [
      [[0, 0], [0, 1], [1, 0], [1, 1], [2, 0]],
      [[0, 0], [0, 2], [1, 0], [1, 1], [1, 2]]
    ]
  };

  var STATIONS = [
    'Kenari', 'Maple Gate', 'Harbor Road', 'Pine Hill', 'Lantern Square',
    'Old Mill', 'Riverside', 'Copper Street', 'Sunset Park', 'Glass Market',
    'Bamboo Lane', 'Clock Tower', 'North Pier', 'Willow End', 'Cempaka',
    'Melati Raya', 'Orchard', 'Foundry', 'Kite Field', 'Salt Bridge',
    'Paper Mill', 'Jasmine Court', 'Teak Hollow', 'Coral Bay', 'Ferry Point',
    'Granary', 'Mango Grove', 'Beacon Hill', 'Rain Garden', 'Silver Creek',
    'Tamarind', 'Kopi Corner', 'Lotus Pond', 'Signal Yard', 'Iron Gate',
    'Hilltop', 'Seaview', 'Market Hall', 'Stone Arch', 'Tea House'
  ];

  // ---- seeded RNG (mulberry32); state lives in s.rng so saves resume exactly
  function rand(s) {
    s.rng = (s.rng + 0x6D2B79F5) | 0;
    var t = s.rng;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  function randInt(s, n) { return Math.floor(rand(s) * n); }
  function pickWeighted(s, weights) {
    var total = 0, i;
    for (i = 0; i < weights.length; i++) total += weights[i];
    var x = rand(s) * total;
    for (i = 0; i < weights.length; i++) {
      x -= weights[i];
      if (x < 0) return i;
    }
    for (i = weights.length - 1; i >= 0; i--) if (weights[i] > 0) return i;
    return 0;
  }

  // ---- shapes
  function normalize(cells) {
    var minR = Infinity, minC = Infinity;
    cells.forEach(function (p) {
      if (p[0] < minR) minR = p[0];
      if (p[1] < minC) minC = p[1];
    });
    var out = cells.map(function (p) { return [p[0] - minR, p[1] - minC]; });
    out.sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; });
    return out;
  }
  // 90 degrees clockwise on screen (row grows downward)
  function rotate(cells) {
    return normalize(cells.map(function (p) { return [p[1], -p[0]]; }));
  }
  function dims(cells) {
    var r = 0, c = 0;
    cells.forEach(function (p) {
      if (p[0] > r) r = p[0];
      if (p[1] > c) c = p[1];
    });
    return { rows: r + 1, cols: c + 1 };
  }

  // ---- board queries
  function buildGrid(s) {
    var g = [];
    for (var i = 0; i < ROWS * COLS; i++) g.push(0);
    s.seated.forEach(function (grp) {
      grp.cells.forEach(function (p) { g[p[0] * COLS + p[1]] = grp.id; });
    });
    return g;
  }
  function canPlace(g, shape, r0, c0) {
    for (var i = 0; i < shape.length; i++) {
      var r = r0 + shape[i][0], c = c0 + shape[i][1];
      if (r < 0 || r >= ROWS || c < 0 || c >= COLS) return false;
      if (g[r * COLS + c]) return false;
    }
    return true;
  }
  function fitsSomewhere(g, shape) {
    var sh = shape;
    for (var k = 0; k < 4; k++) {
      var d = dims(sh);
      for (var r = 0; r <= ROWS - d.rows; r++) {
        for (var c = 0; c <= COLS - d.cols; c++) {
          if (canPlace(g, sh, r, c)) return true;
        }
      }
      sh = rotate(sh);
    }
    return false;
  }
  function standingUsed(s) {
    var n = 0;
    s.standing.forEach(function (p) { n += p.shape.length; });
    return n;
  }
  function standFree(s) { return STAND_CAP - standingUsed(s); }
  function canBoard(s, piece, g) {
    g = g || buildGrid(s);
    return fitsSomewhere(g, piece.shape) || piece.shape.length <= standFree(s);
  }
  // Departure is allowed once nobody left on the platform can still get on.
  function canDepart(s) {
    if (s.over) return false;
    var g = buildGrid(s);
    for (var i = 0; i < s.tray.length; i++) {
      if (canBoard(s, s.tray[i], g)) return false;
    }
    return true;
  }
  function fullRows(s) {
    var g = buildGrid(s), n = 0;
    for (var r = 0; r < ROWS; r++) {
      var full = true;
      for (var c = 0; c < COLS; c++) if (!g[r * COLS + c]) { full = false; break; }
      if (full) n++;
    }
    return n;
  }

  // ---- actions
  function list(s, src) { return src === 'standing' ? s.standing : s.tray; }

  function seat(s, src, idx, r0, c0) {
    var arr = list(s, src);
    var p = arr[idx];
    if (!p) return false;
    if (!canPlace(buildGrid(s), p.shape, r0, c0)) return false;
    arr.splice(idx, 1);
    s.seated.push({
      id: p.id, ride: p.ride, shape: p.shape, r: r0, c: c0,
      cells: p.shape.map(function (q) { return [q[0] + r0, q[1] + c0]; })
    });
    return true;
  }
  function stand(s, idx) {
    var p = s.tray[idx];
    if (!p || p.shape.length > standFree(s)) return false;
    s.tray.splice(idx, 1);
    s.standing.push(p);
    return true;
  }
  function rotatePiece(s, src, idx) {
    var p = list(s, src)[idx];
    if (p) p.shape = rotate(p.shape);
  }

  // ---- difficulty curve (tuned with tools/sim-lastcar.js)
  function groupCount(s, k) {
    if (k <= 2) return 3;
    if (k <= 8) return rand(s) < 0.35 ? 4 : 3;
    if (k <= 16) return rand(s) < 0.7 ? 4 : 3;
    return 4;
  }
  function sizeWeights(k) {
    //       0   1   2   3   4   5
    if (k <= 3) return [0, 30, 40, 30, 0, 0];
    if (k <= 8) return [0, 18, 32, 32, 18, 0];
    if (k <= 16) return [0, 14, 26, 32, 25, 3];
    if (k <= 28) return [0, 10, 22, 33, 29, 6];
    return [0, 8, 18, 34, 32, 8];
  }
  function maxRide(k) {
    if (k <= 3) return 3;
    if (k <= 8) return 4;
    if (k <= 16) return 5;
    if (k <= 30) return 6;
    return 7;
  }

  function spawn(s) {
    var k = s.stop;
    var n = groupCount(s, k);
    for (var i = 0; i < n; i++) {
      var size = pickWeighted(s, sizeWeights(k));
      var opts = SHAPES[size];
      var shape = normalize(opts[randInt(s, opts.length)]);
      var turns = randInt(s, 4);
      while (turns-- > 0) shape = rotate(shape);
      s.tray.push({ id: s.nextId++, shape: shape, ride: 1 + randInt(s, maxRide(k)), slot: i });
    }
    s.trayN = n;
  }

  function newGame(seed) {
    if (seed === undefined) seed = (Date.now() ^ Math.floor(Math.random() * 1e9));
    seed = seed >>> 0;
    var s = {
      v: 1, seed: seed, rng: seed | 0,
      stop: 1, score: 0, delivered: 0, strikes: 0, nextId: 1,
      seated: [], standing: [], tray: [], trayN: 0,
      stations: [], over: false
    };
    var order = STATIONS.map(function (_, i) { return i; });
    for (var i = order.length - 1; i > 0; i--) {
      var j = randInt(s, i + 1);
      var t = order[i]; order[i] = order[j]; order[j] = t;
    }
    s.stations = order;
    spawn(s);
    return s;
  }

  function stationName(s, stop) {
    var n = s.stations.length;
    var name = STATIONS[s.stations[(stop - 1) % n]];
    var lap = Math.floor((stop - 1) / n);
    return lap ? name + ' ' + (lap + 1) : name;
  }

  // Leave the current stop: score full rows, count groups left on the
  // platform, tick every ride down, drop off whoever reached their stop,
  // then board the next stop's groups.
  function depart(s) {
    var ev = {
      from: s.stop, leftBehind: s.tray.length, fullRows: fullRows(s),
      rowPoints: 0, fullCar: false, leaving: [], points: 0, riders: 0, over: false
    };
    ev.rowPoints = ev.fullRows * PTS.row;
    if (ev.fullRows === ROWS) {
      ev.fullCar = true;
      ev.rowPoints += PTS.fullCar;
    }
    s.score += ev.rowPoints;
    s.strikes += ev.leftBehind;
    s.tray = [];
    s.stop += 1;

    var keep = [];
    s.seated.forEach(function (g) {
      g.ride -= 1;
      if (g.ride <= 0) {
        var pts = g.cells.length * PTS.seat;
        ev.points += pts;
        ev.riders += g.cells.length;
        ev.leaving.push({ where: 'seat', group: g, points: pts });
      } else {
        keep.push(g);
      }
    });
    s.seated = keep;

    keep = [];
    s.standing.forEach(function (p) {
      p.ride -= 1;
      if (p.ride <= 0) {
        var pts = p.shape.length * PTS.stand;
        ev.points += pts;
        ev.riders += p.shape.length;
        ev.leaving.push({ where: 'stand', group: p, points: pts });
      } else {
        keep.push(p);
      }
    });
    s.standing = keep;

    s.score += ev.points;
    s.delivered += ev.riders;
    if (s.strikes >= MAX_STRIKES) {
      s.over = true;
      ev.over = true;
    } else {
      spawn(s);
    }
    return ev;
  }

  var api = {
    COLS: COLS, ROWS: ROWS, STAND_CAP: STAND_CAP, MAX_STRIKES: MAX_STRIKES, PTS: PTS,
    newGame: newGame, depart: depart, seat: seat, stand: stand, rotatePiece: rotatePiece,
    canPlace: canPlace, buildGrid: buildGrid, fitsSomewhere: fitsSomewhere,
    canBoard: canBoard, canDepart: canDepart, standFree: standFree,
    standingUsed: standingUsed, fullRows: fullRows,
    dims: dims, rotate: rotate, normalize: normalize, stationName: stationName
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.LCP = api;
})(this);
