/* Commute Run - rules engine. No DOM; Node can fuzz it (tools/test-commuterun.js). */
(function (root) {
  'use strict';
  var D = (typeof module !== 'undefined' && module.exports) ? require('./data.js') : root.CR_DATA;
  var STATIONS = 10, HAND_MAX = 10, BASE_ENERGY = 3, BASE_DRAW = 5;

  // ---------------------------------------------------------------- rng
  function rand(s) {
    s.rng = (s.rng + 0x6D2B79F5) | 0;
    var t = s.rng;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  function ri(s, n) { return Math.floor(rand(s) * n); }
  function pick(s, arr) { return arr[ri(s, arr.length)]; }
  function shuffle(s, arr) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = ri(s, i + 1), t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  }

  function cardCost(c) {
    var d = D.CARDS[c.c];
    return c.u && d.costUp !== undefined ? d.costUp : d.cost;
  }

  // ---------------------------------------------------------------- run
  function newRun(mode, seed) {
    var s = {
      v: 1, mode: mode, seed: seed >>> 0, rng: seed | 0,
      station: 1, hp: 42, maxHp: 42, coins: 40,
      deck: [], trinkets: [], screen: 'map', options: [],
      combat: null, reward: null, shop: null, event: null,
      kills: 0, won: false, lostTo: ''
    };
    var start = ['elbow', 'elbow', 'elbow', 'elbow', 'elbow', 'brace', 'brace', 'brace', 'brace', 'excuse'];
    start.forEach(function (c) { s.deck.push({ c: c, u: 0 }); });
    genOptions(s);
    return s;
  }

  function encounter(s, kind) {
    var table = kind === 'elite' ? D.ENCOUNTERS.elite : kind === 'boss' ? D.ENCOUNTERS.boss :
      s.station <= 3 ? D.ENCOUNTERS.early : s.station <= 6 ? D.ENCOUNTERS.mid : D.ENCOUNTERS.late;
    return pick(s, table).slice();
  }

  function genOptions(s) {
    s.options = [];
    if (s.station === 1) { s.options.push({ type: 'fight', enemies: encounter(s, 'fight') }); return; }
    if (s.station === STATIONS) { s.options.push({ type: 'boss', enemies: encounter(s, 'boss') }); return; }
    var pool = [['fight', 40], ['event', 22], ['shop', s.station >= 3 ? 16 : 0], ['rest', s.station >= 3 ? 16 : 0], ['elite', s.station >= 3 ? 14 : 0]];
    var types = ['fight'];
    if (s.station === STATIONS - 1) types.push('rest');
    while (types.length < 3) {
      var total = 0, i;
      var avail = pool.filter(function (p) { return p[1] > 0 && types.indexOf(p[0]) < 0; });
      if (!avail.length) break;
      avail.forEach(function (p) { total += p[1]; });
      var x = rand(s) * total;
      for (i = 0; i < avail.length; i++) { x -= avail[i][1]; if (x < 0) break; }
      types.push(avail[Math.min(i, avail.length - 1)][0]);
    }
    shuffle(s, types);
    types.forEach(function (t) {
      var o = { type: t };
      if (t === 'fight' || t === 'elite') o.enemies = encounter(s, t);
      if (t === 'event') o.event = pick(s, Object.keys(D.EVENTS));
      s.options.push(o);
    });
  }

  function choose(s, i) {
    var o = s.options[i];
    if (!o || s.screen !== 'map') return false;
    if (o.type === 'fight' || o.type === 'elite' || o.type === 'boss') startCombat(s, o.enemies, o.type);
    else if (o.type === 'shop') { s.shop = genShop(s); s.screen = 'shop'; }
    else if (o.type === 'rest') s.screen = 'rest';
    else if (o.type === 'event') { s.event = { key: o.event, result: '' }; s.screen = 'event'; }
    return true;
  }

  function nextStation(s) {
    s.station++;
    s.combat = s.reward = s.shop = s.event = null;
    genOptions(s);
    s.screen = 'map';
  }

  // ---------------------------------------------------------------- combat
  function makeEnemy(s, key, kind) {
    var d = D.ENEMIES[key];
    var hp = d.hp[0] + ri(s, d.hp[1] - d.hp[0] + 1);
    if (kind === 'fight') hp = Math.round(hp * (1 + (s.station - 1) * 0.06));
    if (kind === 'elite' && s.station >= 7) hp = Math.round(hp * 1.12);
    return { key: key, name: d.name, hp: hp, maxHp: hp, block: 0, str: 0, weak: 0, vuln: 0, mi: 0, dead: false };
  }
  function intentOf(e) {
    var m = D.ENEMIES[e.key].moves;
    return m[e.mi % m.length];
  }

  function startCombat(s, keys, kind) {
    var c = {
      kind: kind,
      enemies: keys.map(function (k) { return makeEnemy(s, k, kind); }),
      draw: shuffle(s, s.deck.map(function (d) { return { c: d.c, u: d.u }; })),
      hand: [], discard: [], exhaust: [],
      energy: 0, block: 0, str: 0, weak: 0, vuln: 0, armor: 0, extraDraw: 0,
      turn: 0, target: 0
    };
    if (has(s, 'scarf')) c.str = 1;
    s.combat = c;
    s.screen = 'combat';
    startTurn(s);
  }

  function has(s, t) { return s.trinkets.indexOf(t) >= 0; }

  function drawCards(s, n) {
    var c = s.combat;
    for (var i = 0; i < n; i++) {
      if (c.hand.length >= HAND_MAX) return;
      if (!c.draw.length) {
        if (!c.discard.length) return;
        c.draw = shuffle(s, c.discard);
        c.discard = [];
      }
      c.hand.push(c.draw.pop());
    }
  }

  function startTurn(s) {
    var c = s.combat;
    c.turn++;
    c.block = 0;
    if (c.turn === 1 && has(s, 'earbuds')) c.block += 6;
    c.block += c.armor;
    c.energy = BASE_ENERGY + (c.turn === 1 && has(s, 'pass') ? 1 : 0);
    drawCards(s, BASE_DRAW + c.extraDraw + (c.turn === 1 && has(s, 'powerbank') ? 2 : 0));
    fixTarget(c);
  }

  function alive(c) { return c.enemies.filter(function (e) { return !e.dead; }); }
  function fixTarget(c) {
    if (!c.enemies[c.target] || c.enemies[c.target].dead) {
      for (var i = 0; i < c.enemies.length; i++) if (!c.enemies[i].dead) { c.target = i; return; }
    }
  }

  function calcDamage(base, attacker, defender) {
    var d = base + (attacker.str || 0);
    if (attacker.weak > 0) d = Math.floor(d * 0.75);
    if (defender.vuln > 0) d = Math.floor(d * 1.5);
    return Math.max(0, d);
  }
  // returns {dealt, blocked}
  function applyDamage(target, dmg) {
    var blocked = Math.min(target.block, dmg);
    target.block -= blocked;
    var dealt = dmg - blocked;
    target.hp -= dealt;
    return { dealt: dealt, blocked: blocked };
  }

  function canPlay(s, i) {
    var c = s.combat;
    if (!c || s.screen !== 'combat') return false;
    var card = c.hand[i];
    return !!card && cardCost(card) <= c.energy;
  }

  function playCard(s, i, targetIdx) {
    var c = s.combat, ev = [];
    if (!canPlay(s, i)) return null;
    if (targetIdx !== undefined && c.enemies[targetIdx] && !c.enemies[targetIdx].dead) c.target = targetIdx;
    fixTarget(c);
    var card = c.hand.splice(i, 1)[0], def = D.CARDS[card.c], player = { str: c.str, weak: c.weak };
    c.energy -= cardCost(card);
    function hitOne(e, n) {
      if (!e || e.dead) return;
      var r = applyDamage(e, calcDamage(n, player, e));
      ev.push({ kind: 'dmg', who: c.enemies.indexOf(e), amount: r.dealt, blocked: r.blocked });
      if (e.hp <= 0) { e.hp = 0; e.dead = true; s.kills++; ev.push({ kind: 'kill', who: c.enemies.indexOf(e) }); }
    }
    var f = {
      hit: function (n) { fixTarget(c); hitOne(c.enemies[c.target], n); },
      hitAll: function (n) { c.enemies.forEach(function (e) { hitOne(e, n); }); },
      block: function (n) { c.block += n; ev.push({ kind: 'block', amount: n }); },
      draw: function (n) { drawCards(s, n); },
      energy: function (n) { c.energy += n; },
      heal: function (n) { var h = Math.min(n, s.maxHp - s.hp); s.hp += h; ev.push({ kind: 'heal', amount: h }); },
      apply: function (st, n) { fixTarget(c); var e = c.enemies[c.target]; if (e && !e.dead) { e[st] += n; ev.push({ kind: 'status', who: c.target, st: st, n: n }); } },
      applyAll: function (st, n) { c.enemies.forEach(function (e, k) { if (!e.dead) { e[st] += n; ev.push({ kind: 'status', who: k, st: st, n: n }); } }); },
      power: function (k, n) { c[k] += n; if (k === 'str') player.str = c.str; },
      targetHas: function (st) { fixTarget(c); var e = c.enemies[c.target]; return !!e && e[st] > 0; }
    };
    def.play(f, card.u);
    if (def.type === 'pwr') { /* powers stay in play */ }
    else if (def.exhaust) c.exhaust.push(card);
    else c.discard.push(card);
    fixTarget(c);
    if (!alive(c).length) winCombat(s, ev);
    return ev;
  }

  function endTurn(s) {
    var c = s.combat, ev = [];
    if (!c || s.screen !== 'combat') return null;
    c.discard = c.discard.concat(c.hand);
    c.hand = [];
    if (c.weak > 0) c.weak--;
    if (c.vuln > 0) c.vuln--;
    var me = { block: c.block, hp: s.hp, vuln: c.vuln };
    for (var i = 0; i < c.enemies.length; i++) {
      var e = c.enemies[i];
      if (e.dead) continue;
      var m = intentOf(e);
      e.block = 0;
      if (m.block) e.block += m.block;
      if (m.buff) e.str += m.buff;
      if (m.atk) {
        var times = m.times || 1;
        for (var t = 0; t < times; t++) {
          me.vuln = c.vuln;
          var r = applyDamage(me, calcDamage(m.atk, e, me));
          ev.push({ kind: 'hurt', from: i, amount: r.dealt, blocked: r.blocked });
          if (me.hp <= 0) break;
        }
      }
      if (m.debuff) { c[m.debuff] += m.n; ev.push({ kind: 'debuff', st: m.debuff, n: m.n }); }
      if (e.weak > 0) e.weak--;
      if (e.vuln > 0) e.vuln--;
      e.mi++;
      if (me.hp <= 0) break;
    }
    c.block = me.block;
    s.hp = Math.max(0, me.hp);
    if (s.hp <= 0) {
      s.screen = 'over';
      s.lostTo = alive(c).map(function (e) { return e.name; }).join(' and ');
      ev.push({ kind: 'lose' });
      return ev;
    }
    startTurn(s);
    return ev;
  }

  var RARITY = { common: 60, uncommon: 30, rare: 10 };
  function randomCard(s, rareBoost) {
    var keys = Object.keys(D.CARDS).filter(function (k) { return D.CARDS[k].rar !== 'start'; });
    var total = 0;
    var w = keys.map(function (k) {
      var r = D.CARDS[k].rar, v = RARITY[r] * (r === 'rare' ? rareBoost : 1);
      total += v;
      return v;
    });
    var x = rand(s) * total;
    for (var i = 0; i < keys.length; i++) { x -= w[i]; if (x < 0) return keys[i]; }
    return keys[0];
  }
  function cardChoices(s, n, rareBoost) {
    var out = [];
    var guard = 0;
    while (out.length < n && guard++ < 100) {
      var k = randomCard(s, rareBoost);
      if (out.indexOf(k) < 0) out.push(k);
    }
    return out;
  }
  function randomTrinket(s) {
    var free = Object.keys(D.TRINKETS).filter(function (t) { return !has(s, t); });
    return free.length ? pick(s, free) : null;
  }
  function gainTrinket(s, t) {
    if (!t || has(s, t)) return;
    s.trinkets.push(t);
    if (t === 'shoes') { s.maxHp += 8; s.hp += 8; }
  }

  function winCombat(s, ev) {
    var c = s.combat;
    ev.push({ kind: 'win' });
    if (c.kind === 'boss') {
      s.won = true;
      s.screen = 'won';
      return;
    }
    var coins = c.kind === 'elite' ? 30 + ri(s, 11) : 12 + ri(s, 9);
    if (has(s, 'keychain')) coins = Math.round(coins * 1.5);
    s.coins += coins;
    var healed = 0;
    if (has(s, 'thermos')) { healed = Math.min(4, s.maxHp - s.hp); s.hp += healed; }
    s.reward = {
      coins: coins, healed: healed,
      cards: cardChoices(s, 3, c.kind === 'elite' ? 3 : 1),
      trinket: c.kind === 'elite' ? randomTrinket(s) : null
    };
    s.screen = 'reward';
  }

  function takeReward(s, cardKey) {
    if (s.screen !== 'reward') return false;
    if (cardKey && s.reward.cards.indexOf(cardKey) >= 0) s.deck.push({ c: cardKey, u: 0 });
    if (s.reward.trinket) gainTrinket(s, s.reward.trinket);
    nextStation(s);
    return true;
  }

  // ---------------------------------------------------------------- shop / rest / events
  var PRICE = { common: 45, uncommon: 65, rare: 95 };
  function genShop(s) {
    return {
      cards: cardChoices(s, 3, 1.5).map(function (k) { return { c: k, price: PRICE[D.CARDS[k].rar] + ri(s, 11) - 5, sold: false }; }),
      trinket: (function () { var t = randomTrinket(s); return t ? { t: t, price: 110 + ri(s, 21), sold: false } : null; })(),
      removePrice: 60, removed: false, healPrice: 30, healed: false
    };
  }
  function buyCard(s, i) {
    var it = s.shop && s.shop.cards[i];
    if (!it || it.sold || s.coins < it.price) return false;
    s.coins -= it.price;
    it.sold = true;
    s.deck.push({ c: it.c, u: 0 });
    return true;
  }
  function buyTrinket(s) {
    var it = s.shop && s.shop.trinket;
    if (!it || it.sold || s.coins < it.price) return false;
    s.coins -= it.price;
    it.sold = true;
    gainTrinket(s, it.t);
    return true;
  }
  function removeCard(s, deckIdx) {
    if (!s.shop || s.shop.removed || s.coins < s.shop.removePrice || s.deck.length <= 5 || !s.deck[deckIdx]) return false;
    s.coins -= s.shop.removePrice;
    s.shop.removed = true;
    s.deck.splice(deckIdx, 1);
    return true;
  }
  function buyHeal(s) {
    if (!s.shop || s.shop.healed || s.coins < s.shop.healPrice || s.hp >= s.maxHp) return false;
    s.coins -= s.shop.healPrice;
    s.shop.healed = true;
    s.hp = Math.min(s.maxHp, s.hp + 12);
    return true;
  }
  function leaveShop(s) {
    if (s.screen !== 'shop') return false;
    nextStation(s);
    return true;
  }
  function restHeal(s) {
    if (s.screen !== 'rest') return false;
    s.hp = Math.min(s.maxHp, s.hp + Math.ceil(s.maxHp * 0.3));
    nextStation(s);
    return true;
  }
  function restUpgrade(s, deckIdx) {
    if (s.screen !== 'rest' || !s.deck[deckIdx] || s.deck[deckIdx].u) return false;
    s.deck[deckIdx].u = 1;
    nextStation(s);
    return true;
  }

  function eventHelpers(s) {
    return {
      heal: function (n) { s.hp = Math.min(s.maxHp, s.hp + n); },
      hurt: function (n) { s.hp = Math.max(1, s.hp - n); },
      coins: function (n) { s.coins = Math.max(0, s.coins + n); },
      chance: function (p) { return rand(s) < p; },
      addCard: function (k, u) { s.deck.push({ c: k, u: u || 0 }); },
      upgradeRandom: function (n) {
        var idx = [];
        s.deck.forEach(function (d, i) { if (!d.u) idx.push(i); });
        shuffle(s, idx);
        idx.slice(0, n).forEach(function (i) { s.deck[i].u = 1; });
        return Math.min(n, idx.length);
      },
      removeStarter: function () {
        var idx = [];
        s.deck.forEach(function (d, i) { if (D.CARDS[d.c].rar === 'start') idx.push(i); });
        if (!idx.length || s.deck.length <= 5) return '';
        var i = pick(s, idx), name = D.CARDS[s.deck[i].c].name;
        s.deck.splice(i, 1);
        return name;
      },
      addTrinket: function () {
        var t = randomTrinket(s);
        if (!t) return '';
        gainTrinket(s, t);
        return D.TRINKETS[t].name;
      }
    };
  }
  function eventOptions(s) {
    var e = D.EVENTS[s.event.key];
    return e.options.map(function (o) { return { label: o.label, hint: o.hint, ok: !o.when || o.when(s) }; });
  }
  function eventChoose(s, i) {
    if (s.screen !== 'event' || s.event.result) return false;
    var o = D.EVENTS[s.event.key].options[i];
    if (!o || (o.when && !o.when(s))) return false;
    s.event.result = o.run(s, eventHelpers(s));
    return true;
  }
  function eventLeave(s) {
    if (s.screen !== 'event' || !s.event.result) return false;
    nextStation(s);
    return true;
  }

  function score(s) {
    return (s.station - 1) * 100 + s.kills * 10 + s.coins + (s.won ? 1000 + s.hp * 5 : 0);
  }

  var api = {
    STATIONS: STATIONS, newRun: newRun, choose: choose, intentOf: intentOf, cardCost: cardCost,
    canPlay: canPlay, playCard: playCard, endTurn: endTurn, takeReward: takeReward,
    buyCard: buyCard, buyTrinket: buyTrinket, removeCard: removeCard, buyHeal: buyHeal, leaveShop: leaveShop,
    restHeal: restHeal, restUpgrade: restUpgrade,
    eventOptions: eventOptions, eventChoose: eventChoose, eventLeave: eventLeave,
    calcDamage: calcDamage, score: score, D: D
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.CR = api;
})(this);
