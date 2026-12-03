// Commute Run: crash fuzz + a greedy bot for balance.
// Usage: node tools/test-commuterun.js
'use strict';
var CR = require('../web/games/commuterun/logic.js');
var D = CR.D;

function incoming(s) {
  var c = s.combat, sum = 0;
  c.enemies.forEach(function (e) {
    if (e.dead) return;
    var m = CR.intentOf(e);
    if (m.atk) sum += CR.calcDamage(m.atk, e, { vuln: c.vuln }) * (m.times || 1);
  });
  return sum;
}

function playCombat(s, r, greedy) {
  var guard = 0;
  while (s.screen === 'combat' && guard++ < 400) {
    var c = s.combat, played = false;
    var need = incoming(s) - c.block;
    var order = c.hand.map(function (card, i) { return i; });
    if (greedy) {
      order.sort(function (a, b) {
        var ca = D.CARDS[c.hand[a].c], cb = D.CARDS[c.hand[b].c];
        function pr(d) { if (d.type === 'pwr') return 0; if (d.type === 'skl') return need > 0 ? 1 : 3; return need > 0 ? 2 : 1; }
        return pr(ca) - pr(cb);
      });
    } else {
      order.sort(function () { return r() - 0.5; });
    }
    for (var k = 0; k < order.length; k++) {
      if (CR.canPlay(s, order[k])) {
        var low = 0;
        c.enemies.forEach(function (e, i) { if (!e.dead && (c.enemies[low].dead || e.hp < c.enemies[low].hp)) low = i; });
        CR.playCard(s, order[k], low);
        played = true;
        break;
      }
    }
    if (!played && s.screen === 'combat') CR.endTurn(s);
  }
}

function run(seed, greedy) {
  var x = seed;
  function r() { x = (x * 1103515245 + 12345) & 0x7fffffff; return x / 0x7fffffff; }
  var s = CR.newRun('random', seed);
  var guard = 0;
  while (guard++ < 200 && s.screen !== 'over' && s.screen !== 'won') {
    if (s.screen === 'map') {
      var i = Math.floor(r() * s.options.length);
      if (greedy) {
        var restI = s.options.findIndex(function (o) { return o.type === 'rest'; });
        var fightI = s.options.findIndex(function (o) { return o.type === 'fight'; });
        if (s.hp < s.maxHp * 0.5 && restI >= 0) i = restI;
        else if (fightI >= 0) i = fightI;
      }
      CR.choose(s, i);
    } else if (s.screen === 'combat') playCombat(s, r, greedy);
    else if (s.screen === 'reward') CR.takeReward(s, s.reward.cards[Math.floor(r() * 4)]);
    else if (s.screen === 'shop') {
      CR.buyCard(s, 0); CR.buyHeal(s); CR.buyTrinket(s); CR.removeCard(s, 0);
      CR.leaveShop(s);
    } else if (s.screen === 'rest') {
      if (s.hp < s.maxHp * 0.7) CR.restHeal(s); else CR.restUpgrade(s, s.deck.findIndex(function (d) { return !d.u; }));
    } else if (s.screen === 'event') {
      var opts = CR.eventOptions(s);
      var j = opts.findIndex(function (o) { return o.ok; });
      CR.eventChoose(s, j);
      CR.eventLeave(s);
    }
    if (s.hp > s.maxHp || s.hp < 0) throw new Error('hp out of range');
  }
  return s;
}

var wins = 0, stations = [], N = 400;
for (var i = 0; i < N; i++) {
  var s = run(i + 1, false);
  if (!(s.screen === 'over' || s.screen === 'won')) throw new Error('run did not finish: ' + s.screen);
}
console.log('random bot: ' + N + ' runs finished without errors');
for (var g = 0; g < N; g++) {
  var t = run(5000 + g, true);
  if (t.won) wins++;
  stations.push(t.station);
}
stations.sort(function (a, b) { return a - b; });
console.log('greedy bot: win rate ' + (100 * wins / N).toFixed(1) + '% | median station ' + stations[N / 2] + ' | p90 ' + stations[Math.floor(N * 0.9)]);
