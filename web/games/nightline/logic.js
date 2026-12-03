/* Night Line - idle economy. No DOM; tools/sim-nightline.js checks pacing. */
(function (root) {
  'use strict';

  var LINES = [
    { name: 'Harbor Line',     color: '#5cc0ff', unlock: 0,     fare: 2,     trip: 6 },
    { name: 'Market Line',     color: '#ffd15c', unlock: 3000,  fare: 15,    trip: 8 },
    { name: 'Hill Line',       color: '#7fd88a', unlock: 1.5e5, fare: 120,   trip: 10 },
    { name: 'Airport Express', color: '#ff7a7a', unlock: 4e7,   fare: 1000,   trip: 12 },
    { name: 'Night Owl',       color: '#a48bff', unlock: 4e9,   fare: 8500,  trip: 14 },
    { name: 'Coastal Loop',    color: '#ffa25c', unlock: 7e10,  fare: 72000, trip: 16 }
  ];
  var MILESTONES = [10, 25, 50, 100, 150, 200];
  var MAX_SPEED = 8;
  var OFFLINE_RATE = 0.75, OFFLINE_CAP = 8 * 3600;
  var BOOST_LEN = 60, BOOST_COOLDOWN = 240;

  function newGame(now) {
    return {
      v: 1, money: 25, earned: 0, allTime: 0, rep: 0, rebrands: 0,
      lines: [{ st: 2, tr: 1, sp: 0 }, null, null, null, null, null],
      boostUntil: 0, boostReadyAt: 0, lastSeen: now, created: now
    };
  }

  function milestoneMult(st) {
    var m = 1;
    MILESTONES.forEach(function (t) { if (st >= t) m *= 2; });
    return m;
  }
  function nextMilestone(st) {
    for (var i = 0; i < MILESTONES.length; i++) if (st < MILESTONES[i]) return MILESTONES[i];
    return 0;
  }
  function tripTime(i, l) { return LINES[i].trip * Math.pow(0.85, l.sp); }
  function repMult(s) { return 1 + s.rep * 0.1; }
  function boostMult(s, now) { return now < s.boostUntil ? 2 : 1; }

  function lineIncome(s, i, now) {
    var l = s.lines[i];
    if (!l) return 0;
    return l.tr / tripTime(i, l) * LINES[i].fare * l.st * milestoneMult(l.st) * repMult(s) * (now ? boostMult(s, now) : 1);
  }
  function income(s, now) {
    var t = 0;
    for (var i = 0; i < LINES.length; i++) t += lineIncome(s, i, now);
    return t;
  }

  function stationCost(i, l) { return LINES[i].fare * 6 * Math.pow(1.2, l.st - 2); }
  function trainCost(i, l) { return LINES[i].fare * 10 * Math.pow(1.55, l.tr - 1); }
  function speedCost(i, l) { return LINES[i].fare * 50 * Math.pow(3.2, l.sp); }
  function maxTrains(l) { return Math.max(1, Math.ceil(l.st / 3)); }

  // cost of buying n stations in a row, and how many fit in the budget
  function stationsCostN(i, l, n) {
    var r = 1.2, a = stationCost(i, l);
    return a * (Math.pow(r, n) - 1) / (r - 1);
  }
  function affordableStations(s, i) {
    var l = s.lines[i];
    if (!l) return 0;
    var n = 0;
    while (n < 1000 && stationsCostN(i, l, n + 1) <= s.money) n++;
    return n;
  }

  function buyStations(s, i, n) {
    var l = s.lines[i];
    if (!l || n < 1) return false;
    var cost = stationsCostN(i, l, n);
    if (cost > s.money) return false;
    s.money -= cost;
    l.st += n;
    return true;
  }
  function buyTrain(s, i) {
    var l = s.lines[i];
    if (!l || l.tr >= maxTrains(l)) return false;
    var c = trainCost(i, l);
    if (c > s.money) return false;
    s.money -= c;
    l.tr++;
    return true;
  }
  function buySpeed(s, i) {
    var l = s.lines[i];
    if (!l || l.sp >= MAX_SPEED) return false;
    var c = speedCost(i, l);
    if (c > s.money) return false;
    s.money -= c;
    l.sp++;
    return true;
  }
  function unlock(s, i) {
    if (s.lines[i] || i === 0 || !s.lines[i - 1]) return false;
    if (s.money < LINES[i].unlock) return false;
    s.money -= LINES[i].unlock;
    s.lines[i] = { st: 2, tr: 1, sp: 0 };
    return true;
  }

  function earn(s, amount) {
    s.money += amount;
    s.earned += amount;
    s.allTime += amount;
  }
  function tick(s, dt, now) {
    earn(s, income(s, now) * dt);
  }

  // Earnings while the app was closed. Boost does not count offline.
  function offline(s, now) {
    var secs = Math.min(OFFLINE_CAP, Math.max(0, (now - s.lastSeen) / 1000));
    var gain = income(s, 0) * secs * OFFLINE_RATE;
    s.lastSeen = now;
    if (secs < 30 || gain <= 0) return { secs: secs, gain: 0 };
    earn(s, gain);
    return { secs: secs, gain: gain };
  }

  function startBoost(s, now) {
    if (now < s.boostReadyAt) return false;
    s.boostUntil = now + BOOST_LEN * 1000;
    s.boostReadyAt = now + (BOOST_LEN + BOOST_COOLDOWN) * 1000;
    return true;
  }

  // Rebrand: reset the company, keep reputation (+10% income each).
  function repTotal(earned) { return Math.floor(10 * Math.sqrt(earned / 1e9)); }
  function pendingRep(s) { return Math.max(0, repTotal(s.earned)); }
  function rebrand(s, now) {
    var gain = pendingRep(s);
    if (gain < 1) return false;
    var keep = { rep: s.rep + gain, rebrands: s.rebrands + 1, allTime: s.allTime, created: s.created };
    var fresh = newGame(now);
    fresh.rep = keep.rep;
    fresh.rebrands = keep.rebrands;
    fresh.allTime = keep.allTime;
    fresh.created = keep.created;
    for (var k in fresh) s[k] = fresh[k];
    return true;
  }

  var api = {
    LINES: LINES, MILESTONES: MILESTONES, MAX_SPEED: MAX_SPEED, BOOST_LEN: BOOST_LEN,
    OFFLINE_RATE: OFFLINE_RATE, OFFLINE_CAP: OFFLINE_CAP,
    newGame: newGame, income: income, lineIncome: lineIncome, tripTime: tripTime,
    milestoneMult: milestoneMult, nextMilestone: nextMilestone, repMult: repMult, boostMult: boostMult,
    stationCost: stationCost, stationsCostN: stationsCostN, affordableStations: affordableStations,
    trainCost: trainCost, speedCost: speedCost, maxTrains: maxTrains,
    buyStations: buyStations, buyTrain: buyTrain, buySpeed: buySpeed, unlock: unlock,
    tick: tick, earn: earn, offline: offline, startBoost: startBoost,
    pendingRep: pendingRep, rebrand: rebrand
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.NL = api;
})(this);
