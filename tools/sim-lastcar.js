// Balance check: a greedy bot plays N rides and reports how far it gets.
// Usage: node tools/sim-lastcar.js [games=400]
'use strict';
var L = require('../web/games/lastcar/logic.js');

function contactScore(g, shape, r0, c0, rideOf, ride) {
  var own = {};
  shape.forEach(function (p) { own[(p[0] + r0) + ',' + (p[1] + c0)] = 1; });
  var score = 0;
  shape.forEach(function (p) {
    var r = p[0] + r0, c = p[1] + c0;
    [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (d) {
      var rr = r + d[0], cc = c + d[1];
      if (own[rr + ',' + cc]) return;
      if (rr < 0 || rr >= L.ROWS || cc < 0 || cc >= L.COLS) { score += 1; return; }
      var id = g[rr * L.COLS + cc];
      if (id) score += rideOf[id] === ride ? 1.5 : 1;
    });
  });
  return score;
}

function bestSpot(s, piece) {
  var g = L.buildGrid(s);
  var rideOf = {};
  s.seated.forEach(function (x) { rideOf[x.id] = x.ride; });
  var best = null, sh = piece.shape;
  for (var k = 0; k < 4; k++) {
    var d = L.dims(sh);
    for (var r = 0; r <= L.ROWS - d.rows; r++) {
      for (var c = 0; c <= L.COLS - d.cols; c++) {
        if (!L.canPlace(g, sh, r, c)) continue;
        var sc = contactScore(g, sh, r, c, rideOf, piece.ride);
        if (!best || sc > best.sc) best = { sc: sc, r: r, c: c, shape: sh };
      }
    }
    sh = L.rotate(sh);
  }
  return best;
}

function playStop(s) {
  // sit standing riders first
  for (var i = s.standing.length - 1; i >= 0; i--) {
    var spot = bestSpot(s, s.standing[i]);
    if (spot) { s.standing[i].shape = spot.shape; L.seat(s, 'standing', i, spot.r, spot.c); }
  }
  var progress = true;
  while (progress && s.tray.length) {
    progress = false;
    s.tray.sort(function (a, b) { return b.shape.length - a.shape.length; });
    for (var j = 0; j < s.tray.length; j++) {
      var p = s.tray[j];
      var sp = bestSpot(s, p);
      if (sp) { p.shape = sp.shape; L.seat(s, 'tray', j, sp.r, sp.c); progress = true; break; }
      if (L.stand(s, j)) { progress = true; break; }
    }
  }
  if (!L.canDepart(s)) throw new Error('bot stuck at stop ' + s.stop);
  L.depart(s);
}

var N = parseInt(process.argv[2] || '400', 10);
var stops = [], scores = [];
for (var n = 0; n < N; n++) {
  var s = L.newGame(n + 1);
  while (!s.over && s.stop < 500) playStop(s);
  stops.push(s.stop);
  scores.push(s.score);
}
function stat(a) {
  var b = a.slice().sort(function (x, y) { return x - y; });
  var mean = b.reduce(function (x, y) { return x + y; }, 0) / b.length;
  return 'mean ' + mean.toFixed(1) + ' | p10 ' + b[Math.floor(b.length * 0.1)] +
    ' | median ' + b[Math.floor(b.length / 2)] + ' | p90 ' + b[Math.floor(b.length * 0.9)];
}
console.log('games  ' + N);
console.log('stops  ' + stat(stops));
console.log('score  ' + stat(scores));
