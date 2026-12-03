// Night Line pacing: a greedy player who checks in every 10 seconds.
// Prints when each line unlocks and when the first rebrand is worth it.
// Usage: node tools/sim-nightline.js
'use strict';
var NL = require('../web/games/nightline/logic.js');

var s = NL.newGame(0), t = 0, step = 10, log = [];
function fmtT(sec) { var h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60); return h + 'h' + (m < 10 ? '0' : '') + m + 'm'; }
var unlocked = 1, rebrandAt = 0;
while (t < 12 * 3600) {
  NL.tick(s, step, 0);
  t += step;
  // unlock next line as soon as possible
  var nxt = s.lines.indexOf(null);
  if (nxt > 0 && NL.unlock(s, nxt)) { log.push(fmtT(t) + '  unlocked ' + NL.LINES[nxt].name); unlocked++; }
  // spend on the best income per coin
  for (var guard = 0; guard < 200; guard++) {
    var best = null;
    s.lines.forEach(function (l, i) {
      if (!l) return;
      var base = NL.lineIncome(s, i, 0);
      var opts = [
        ['st', NL.stationCost(i, l), function () { l.st++; }, function () { l.st--; }],
        ['tr', l.tr < NL.maxTrains(l) ? NL.trainCost(i, l) : Infinity, function () { l.tr++; }, function () { l.tr--; }],
        ['sp', l.sp < NL.MAX_SPEED ? NL.speedCost(i, l) : Infinity, function () { l.sp++; }, function () { l.sp--; }]
      ];
      opts.forEach(function (o) {
        if (!isFinite(o[1])) return;
        o[2](); var gain = NL.lineIncome(s, i, 0) - base; o[3]();
        var roi = gain / o[1];
        if (!best || roi > best.roi) best = { roi: roi, i: i, k: o[0], cost: o[1] };
      });
    });
    // keep saving toward the next unlock when it is close
    var target = nxt > 0 && s.lines[nxt] === null ? NL.LINES[nxt].unlock : Infinity;
    if (!best || best.cost > s.money || (s.money - best.cost < target * 0.5 && s.money > target * 0.3)) break;
    if (best.k === 'st') NL.buyStations(s, best.i, 1);
    else if (best.k === 'tr') NL.buyTrain(s, best.i);
    else NL.buySpeed(s, best.i);
  }
  if (!rebrandAt && NL.pendingRep(s) >= 10) { rebrandAt = t; log.push(fmtT(t) + '  rebrand worth 10 reputation (+100% income)'); }
}
log.forEach(function (l) { console.log(l); });
console.log('after 12h: income ' + NL.income(s, 0).toExponential(2) + '/s, lines ' + unlocked);
