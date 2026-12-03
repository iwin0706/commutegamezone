// Lantern Depths: invariant fuzz test + a simple bot for difficulty.
// Usage: node tools/test-lantern.js
'use strict';
var LD = require('../web/games/lantern/logic.js');

function check(s, where) {
  var i = LD.idx;
  if (s.map[i(s.px, s.py)] === 1) throw new Error('player in wall ' + where);
  var seen = {};
  s.mons.forEach(function (m) {
    var k = m.x + ',' + m.y;
    if (seen[k]) throw new Error('monsters overlap ' + where);
    seen[k] = 1;
    if (m.x === s.px && m.y === s.py) throw new Error('monster on player ' + where);
    if (!LD.MONSTERS[m.type].ghost && s.map[i(m.x, m.y)] === 1) throw new Error('monster in wall ' + where);
  });
  if (s.hp > s.maxHp) throw new Error('hp over max');
  if (s.map[i(s.exit.x, s.exit.y)] === 1) throw new Error('exit walled');
}

// 1) random play
var turns = 0;
for (var g = 0; g < 300; g++) {
  var s = LD.newGame(g + 1);
  var r = g * 7 + 3;
  for (var t = 0; t < 2000 && !s.over; t++) {
    r = (r * 1103515245 + 12345) & 0x7fffffff;
    if (s.upgrade) { LD.chooseUpgrade(s, s.upgrade[r % s.upgrade.length]); continue; }
    var k = r % 6, a;
    if (k < 4) a = { type: 'move', dx: [0, 1, 0, -1][k], dy: [-1, 0, 1, 0][k] };
    else if (k === 4) a = { type: 'wait' };
    else a = { type: 'potion' };
    LD.act(s, a);
    check(s, 'game ' + g + ' turn ' + t);
    turns++;
  }
}
console.log('fuzz ok: ' + turns + ' random turns, no invariant broken');

// 2) bot: walk to exit, fight what blocks, drink when low
var floors = [];
for (var b = 0; b < 300; b++) {
  var st = LD.newGame(1000 + b);
  for (var tt = 0; tt < 5000 && !st.over; tt++) {
    if (st.upgrade) { LD.chooseUpgrade(st, st.upgrade.indexOf('coat') >= 0 ? 'coat' : st.upgrade[0]); continue; }
    if (st.hp <= 4 && st.potions > 0) { LD.act(st, { type: 'potion' }); continue; }
    var adj = null;
    st.mons.forEach(function (m) { if (Math.abs(m.x - st.px) + Math.abs(m.y - st.py) === 1) adj = m; });
    var res;
    if (adj) res = LD.act(st, { type: 'move', dx: adj.x - st.px, dy: adj.y - st.py });
    else {
      var step = LD.stepToward(st, st.exit.x, st.exit.y);
      res = step ? LD.act(st, { type: 'move', dx: step.dx, dy: step.dy }) : LD.act(st, { type: 'wait' });
    }
    if (!res) LD.act(st, { type: 'wait' });
    check(st, 'bot ' + b);
  }
  floors.push(st.floor);
}
floors.sort(function (a, b2) { return a - b2; });
var mean = floors.reduce(function (a, b2) { return a + b2; }, 0) / floors.length;
console.log('bot floors: mean ' + mean.toFixed(1) + ' | p10 ' + floors[30] + ' | median ' + floors[150] + ' | p90 ' + floors[270]);
