/* Commute Run - DOM UI. Rules in logic.js, content in data.js. */
(function () {
  'use strict';
  var CGZ = window.CGZ, CR = window.CR, D = window.CR_DATA, S = CGZ.store('commuterun');
  var main = document.getElementById('main');
  var s = null;
  var best = S.get('best', { score: 0, wins: 0, runs: 0 });
  var selected = -1, busy = false;

  // ---------------------------------------------------------------- art
  var ART = {
    talker: '<svg viewBox="0 0 64 64"><circle cx="30" cy="26" r="15" fill="#f2c9a0"/><rect x="14" y="40" width="32" height="22" rx="10" fill="#e76f51"/><rect x="42" y="16" width="9" height="16" rx="2" fill="#2a3658"/><path d="M22 32q8 6 16 0" stroke="#7a3b2e" stroke-width="3" fill="none"/><circle cx="25" cy="23" r="2" fill="#222"/><circle cx="35" cy="23" r="2" fill="#222"/><path d="M52 12l6-4M53 20h7M52 28l6 4" stroke="#ffd166" stroke-width="2.5" stroke-linecap="round"/></svg>',
    hog: '<svg viewBox="0 0 64 64"><rect x="6" y="34" width="52" height="26" rx="12" fill="#6b8f71"/><circle cx="32" cy="24" r="14" fill="#d9a77c"/><circle cx="27" cy="22" r="2" fill="#222"/><circle cx="37" cy="22" r="2" fill="#222"/><path d="M26 30h12" stroke="#7a3b2e" stroke-width="3" stroke-linecap="round"/><rect x="2" y="50" width="60" height="6" rx="3" fill="#2a3658"/></svg>',
    poker: '<svg viewBox="0 0 64 64"><circle cx="24" cy="24" r="13" fill="#c99f7a"/><rect x="10" y="38" width="28" height="24" rx="10" fill="#3d6fa8"/><circle cx="20" cy="22" r="2" fill="#222"/><circle cx="29" cy="22" r="2" fill="#222"/><path d="M44 6v46" stroke="#555" stroke-width="3"/><path d="M30 18a14 12 0 0 1 28 0z" fill="#e63946"/><path d="M44 52q0 6 -5 4" stroke="#555" stroke-width="3" fill="none"/></svg>',
    jam: '<svg viewBox="0 0 64 64"><rect x="8" y="22" width="14" height="38" rx="3" fill="#8a96b8"/><rect x="42" y="22" width="14" height="38" rx="3" fill="#8a96b8"/><path d="M22 36h20" stroke="#ff6b6b" stroke-width="5" stroke-linecap="round"/><rect x="10" y="26" width="10" height="6" rx="1" fill="#ff6b6b"/><rect x="44" y="26" width="10" height="6" rx="1" fill="#ff6b6b"/><circle cx="32" cy="14" r="8" fill="#ffd166"/><path d="M29 12l6 4M35 12l-6 4" stroke="#1a1405" stroke-width="2"/></svg>',
    pigeon: '<svg viewBox="0 0 64 64"><ellipse cx="30" cy="40" rx="20" ry="14" fill="#8e9bb5"/><circle cx="42" cy="24" r="10" fill="#9aa7c2"/><path d="M50 24l9 3-9 3z" fill="#e9a23b"/><circle cx="44" cy="22" r="2.2" fill="#c0392b"/><path d="M36 32q-6 10 -18 8" stroke="#6b7895" stroke-width="3" fill="none"/><path d="M26 54v6M34 54v6" stroke="#e9a23b" stroke-width="3"/></svg>',
    inspector: '<svg viewBox="0 0 64 64"><circle cx="32" cy="28" r="14" fill="#e0b48c"/><path d="M16 20h32l-4-10H20z" fill="#1f2d4d"/><rect x="14" y="19" width="36" height="5" rx="2" fill="#13203a"/><circle cx="32" cy="15" r="3" fill="#ffd166"/><circle cx="27" cy="28" r="2" fill="#222"/><circle cx="37" cy="28" r="2" fill="#222"/><path d="M26 35h12" stroke="#7a3b2e" stroke-width="3" stroke-linecap="round"/><rect x="14" y="42" width="36" height="20" rx="9" fill="#1f2d4d"/><rect x="40" y="46" width="12" height="9" rx="2" fill="#e9eefc"/></svg>',
    crowd: '<svg viewBox="0 0 64 64"><circle cx="16" cy="26" r="10" fill="#c99f7a"/><circle cx="48" cy="26" r="10" fill="#e0b48c"/><circle cx="32" cy="22" r="11" fill="#d9a77c"/><rect x="4" y="36" width="24" height="26" rx="10" fill="#e76f51"/><rect x="36" y="36" width="24" height="26" rx="10" fill="#3d6fa8"/><rect x="20" y="34" width="24" height="28" rx="10" fill="#6b8f71"/><circle cx="28" cy="21" r="1.8" fill="#222"/><circle cx="36" cy="21" r="1.8" fill="#222"/></svg>',
    delay: '<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="27" fill="#2a1f45" stroke="#a48bff" stroke-width="4"/><circle cx="32" cy="32" r="3" fill="#ffd166"/><path d="M32 32V14M32 32l12 8" stroke="#ffd166" stroke-width="4" stroke-linecap="round"/><path d="M20 10l-6-5M44 10l6-5" stroke="#ff6b6b" stroke-width="4" stroke-linecap="round"/><circle cx="22" cy="44" r="3" fill="#ff6b6b"/><circle cx="42" cy="44" r="3" fill="#ff6b6b"/></svg>'
  };
  var OPT_ICON = {
    fight: '<svg viewBox="0 0 24 24" fill="none" stroke="#ff8f8f" stroke-width="2.2" stroke-linecap="round"><path d="M5 19L19 5M14 5h5v5M5 5l14 14M5 14v5h5"/></svg>',
    elite: '<svg viewBox="0 0 24 24" fill="#ffd166"><path d="M12 2l3 7h7l-5.5 4.5L18.5 21 12 16.5 5.5 21l2-7.5L2 9h7z"/></svg>',
    boss: '<svg viewBox="0 0 24 24" fill="none" stroke="#a48bff" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
    shop: '<svg viewBox="0 0 24 24" fill="none" stroke="#7fd88a" stroke-width="2.2" stroke-linejoin="round"><path d="M4 9h16l-1.5 11h-13z"/><path d="M8 9V7a4 4 0 0 1 8 0v2"/></svg>',
    rest: '<svg viewBox="0 0 24 24" fill="none" stroke="#5cc0ff" stroke-width="2.2" stroke-linecap="round"><path d="M3 14h18M5 14v5M19 14v5M5 10h14v4H5z"/></svg>',
    event: '<svg viewBox="0 0 24 24" fill="none" stroke="#ffa25c" stroke-width="2.2" stroke-linecap="round"><path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6V14"/><circle cx="12" cy="18" r="0.6" fill="#ffa25c"/><circle cx="12" cy="12" r="10"/></svg>'
  };
  var STATUS = { weak: 'Tired', vuln: 'Flustered', str: 'Focus' };

  // ---------------------------------------------------------------- helpers
  function esc(t) { return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function cardHtml(card, extra, cls) {
    var d = D.CARDS[card.c], cost = CR.cardCost(card);
    return '<div class="card-ui ' + d.type + (card.u ? ' up' : '') + (cls ? ' ' + cls : '') + '" ' + (extra || '') + '>' +
      '<div class="cost">' + cost + '</div>' +
      '<div class="nm">' + esc(d.name) + (card.u ? '+' : '') + '</div>' +
      '<div class="tx">' + esc(d.text(card.u)) + '</div>' +
      '<div class="ty">' + { atk: 'attack', skl: 'skill', pwr: 'power' }[d.type] + '</div></div>';
  }
  function save() {
    if (s) S.set('run', s);
    CGZ.setSummary('commuterun', best.wins ? 'Won ' + best.wins + '× · best ' + CGZ.fmt(best.score) : best.score ? 'Best ' + CGZ.fmt(best.score) : '');
  }
  function header() {
    var t = document.getElementById('ttl');
    if (!s) {
      t.innerHTML = 'Commute Run<small>A card battle across 10 stations</small>';
      document.getElementById('hpPill').style.display = 'none';
      document.getElementById('coinPill').style.display = 'none';
      document.getElementById('track').innerHTML = '';
      return;
    }
    t.innerHTML = 'Commute Run<small>' + (s.mode === 'daily' ? 'Daily ride' : 'Random ride') + ' · station ' + Math.min(s.station, CR.STATIONS) + ' of ' + CR.STATIONS + '</small>';
    var hp = document.getElementById('hpPill'), coin = document.getElementById('coinPill');
    hp.style.display = coin.style.display = '';
    hp.textContent = s.hp + '/' + s.maxHp;
    coin.textContent = s.coins;
    var tr = '';
    for (var i = 1; i <= CR.STATIONS; i++) {
      if (i > 1) tr += '<i class="' + (i <= s.station ? 'done' : '') + '"></i>';
      tr += '<b class="' + (i < s.station ? 'done' : i === s.station ? 'now' : '') + (i === CR.STATIONS ? ' boss' : '') + '"></b>';
    }
    document.getElementById('track').innerHTML = tr;
  }
  function floatAt(el, text, color) {
    if (!el) return;
    var f = document.createElement('div');
    f.className = 'float';
    f.style.color = color;
    f.textContent = text;
    el.appendChild(f);
    setTimeout(function () { f.remove(); }, 950);
  }
  function shake(el) {
    if (!el) return;
    el.classList.remove('shake');
    void el.offsetWidth;
    el.classList.add('shake');
  }

  // ---------------------------------------------------------------- screens
  function render() {
    header();
    main.className = '';
    if (!s) return renderTitle();
    switch (s.screen) {
      case 'map': return renderMap();
      case 'combat': return renderCombat();
      case 'reward': return renderReward();
      case 'shop': return renderShop();
      case 'rest': return renderRest();
      case 'event': return renderEvent();
      case 'over': case 'won': return renderEnd();
    }
  }

  function renderTitle() {
    var daily = S.get('daily', {});
    var today = CGZ.todayKey();
    main.innerHTML =
      '<h3>Ten stations to the office</h3>' +
      '<p class="lead">Fight your way through the morning commute with a small deck of cards. Pick your stops, grow your deck, and beat the final delay at station 10. A run takes about 15 minutes and saves after every move.</p>' +
      '<button class="opt" data-a="daily"><div class="ico">' + OPT_ICON.elite + '</div><div><strong>Daily ride</strong><span>' +
      (daily.day === today ? 'Already played today. Score ' + CGZ.fmt(daily.score) + '. You can ride it again for fun.' : 'Same stations, enemies and rewards for everyone today.') + '</span></div></button>' +
      '<button class="opt" data-a="random"><div class="ico">' + OPT_ICON.event + '</div><div><strong>Random ride</strong><span>A fresh commute every time.</span></div></button>' +
      '<button class="btn secondary" data-a="help">How to play</button>' +
      '<p class="best">Runs ' + best.runs + ' · wins ' + best.wins + ' · best score ' + CGZ.fmt(best.score) + '</p>';
  }

  function optText(o) {
    var names = (o.enemies || []).map(function (k) { return D.ENEMIES[k].name; });
    var uniq = names.filter(function (n, i) { return names.indexOf(n) === i; }).map(function (n) {
      var c = names.filter(function (x) { return x === n; }).length;
      return c > 1 ? c + ' × ' + n : n;
    }).join(' and ');
    switch (o.type) {
      case 'fight': return ['Fight: ' + uniq, 'Win coins and pick a new card.'];
      case 'elite': return ['Hard fight: ' + uniq, 'Tough. Win a trinket, more coins and rarer cards.'];
      case 'boss': return ['Final stop: ' + uniq, 'Beat it to reach the office.'];
      case 'shop': return ['Station kiosk', 'Buy cards or a trinket, or remove a card.'];
      case 'rest': return ['Quiet bench', 'Heal 30% of your health or upgrade a card.'];
      case 'event': return ['Something is happening', D.EVENTS[o.event].title + '. Make a choice.'];
    }
    return ['', ''];
  }

  function renderMap() {
    var html = '<h3>' + (s.station === CR.STATIONS ? 'Last station' : 'Station ' + s.station) + '</h3>' +
      '<p class="lead">' + (s.options.length > 1 ? 'Choose your next stop.' : s.station === 1 ? 'The doors open. Someone is already in your way.' : 'The final stop. Deep breath.') + '</p>';
    s.options.forEach(function (o, i) {
      var t = optText(o);
      html += '<button class="opt" data-a="opt" data-i="' + i + '"><div class="ico">' + OPT_ICON[o.type] + '</div><div><strong>' + esc(t[0]) + '</strong><span>' + esc(t[1]) + '</span></div></button>';
    });
    html += '<div class="row"><button class="chip" data-a="deck">Deck <small>' + s.deck.length + ' cards</small></button>';
    s.trinkets.forEach(function (t) { html += '<button class="chip" data-a="trinkets">' + esc(D.TRINKETS[t].name) + '</button>'; });
    html += '</div>';
    main.innerHTML = html;
  }

  function intentHtml(e) {
    var m = CR.intentOf(e), parts = [], cls = 'b';
    if (m.atk) {
      var dmg = CR.calcDamage(m.atk, e, { vuln: s.combat.vuln });
      parts.push('Attack ' + dmg + (m.times ? '×' + m.times : ''));
      cls = 'a';
    }
    if (m.block) parts.push('Block ' + m.block);
    if (m.buff) { parts.push('Focus +' + m.buff); if (cls !== 'a') cls = 's'; }
    if (m.debuff) { parts.push(STATUS[m.debuff] + ' ' + m.n); if (cls !== 'a') cls = 's'; }
    return '<div class="intent ' + cls + '">' + parts.join(' · ') + '</div>';
  }
  function badges(o) {
    var h = '';
    if (o.block) h += '<span class="bdg blk">Block ' + o.block + '</span>';
    if (o.str) h += '<span class="bdg str">Focus ' + o.str + '</span>';
    if (o.weak) h += '<span class="bdg weak">Tired ' + o.weak + '</span>';
    if (o.vuln) h += '<span class="bdg vuln">Flustered ' + o.vuln + '</span>';
    return h;
  }

  function renderCombat() {
    var c = s.combat;
    main.className = 'combat';
    var html = '<div class="foes' + (c.enemies.length > 1 ? ' two' : '') + '">';
    c.enemies.forEach(function (e, i) {
      html += '<div class="foe' + (e.dead ? ' dead' : '') + (i === c.target && !e.dead && c.enemies.length > 1 ? ' target' : '') + '" data-a="foe" data-i="' + i + '" id="foe' + i + '">' +
        (e.dead ? '<div class="intent b">Gone</div>' : intentHtml(e)) +
        '<div class="art">' + ART[D.ENEMIES[e.key].art] + '</div>' +
        '<div class="nm">' + esc(e.name) + '</div>' +
        '<div class="hpbar"><i style="width:' + (100 * e.hp / e.maxHp) + '%"></i><span>' + e.hp + '/' + e.maxHp + '</span></div>' +
        '<div class="badges">' + badges(e) + '</div></div>';
    });
    html += '</div>';
    var info = 'Tap a card to read it. Tap it again to play.';
    if (selected >= 0 && c.hand[selected]) {
      var sc = c.hand[selected], d = D.CARDS[sc.c];
      info = '<span><b>' + esc(d.name) + (sc.u ? '+' : '') + '</b> (' + CR.cardCost(sc) + ' energy): ' + esc(d.text(sc.u)) +
        (CR.canPlay(s, selected) ? '<br>Tap again to play' + (c.enemies.filter(function (e) { return !e.dead; }).length > 1 && d.type === 'atk' ? ', or tap an enemy to aim.' : '.') : '<br>Not enough energy.') + '</span>';
    }
    html += '<div class="info">' + info + '</div>';
    var orbs = '';
    for (var k = 0; k < Math.max(3, c.energy); k++) orbs += '<b class="' + (k < c.energy ? '' : 'used') + '"></b>';
    html += '<div class="me" id="me"><div class="energy" title="Energy">' + orbs + '</div>' +
      '<div class="hpwrap"><div class="hpbar"><i style="width:' + (100 * s.hp / s.maxHp) + '%"></i><span>You ' + s.hp + '/' + s.maxHp + '</span></div>' +
      '<div class="badges" style="justify-content:flex-start">' + badges(c) + (c.armor ? '<span class="bdg blk">+' + c.armor + ' block/turn</span>' : '') + '</div></div>' +
      '<div class="piles">Draw ' + c.draw.length + '<br>Discard ' + c.discard.length + '</div></div>';
    var n = c.hand.length;
    html += '<div class="hand' + (n > 5 ? ' many' : '') + '" style="--n:' + n + '">';
    c.hand.forEach(function (card, i) {
      html += cardHtml(card, 'data-a="card" data-i="' + i + '"', (CR.canPlay(s, i) ? '' : 'off') + (i === selected ? ' sel' : ''));
    });
    html += '</div><button class="btn endbtn" data-a="end">End turn</button>';
    main.innerHTML = html;
  }

  function renderReward() {
    var r = s.reward;
    var html = '<h3>You made it through</h3><p class="lead">+' + r.coins + ' coins' + (r.healed ? ', +' + r.healed + ' health from your Thermos' : '') + '.' +
      (r.trinket ? ' You also found a trinket: <b>' + esc(D.TRINKETS[r.trinket].name) + '</b> (' + esc(D.TRINKETS[r.trinket].text) + ')' : '') + '</p>' +
      '<p class="lead" style="margin-bottom:4px">Pick a card to add to your deck:</p><div class="cards3">';
    r.cards.forEach(function (k) { html += '<div>' + cardHtml({ c: k, u: 0 }, 'data-a="take" data-k="' + k + '"') + '</div>'; });
    html += '</div><button class="btn secondary" data-a="skip">Skip the card</button>';
    main.innerHTML = html;
  }

  function renderShop() {
    var sh = s.shop;
    var html = '<h3>Station kiosk</h3><p class="lead">You have ' + s.coins + ' coins.</p><div class="cards3">';
    sh.cards.forEach(function (it, i) {
      html += '<div class="' + (it.sold ? 'sold' : '') + '">' + cardHtml({ c: it.c, u: 0 }, 'data-a="buy" data-i="' + i + '"', s.coins < it.price ? 'off' : '') +
        '<div class="price">' + (it.sold ? 'Sold' : it.price + ' coins') + '</div></div>';
    });
    html += '</div>';
    if (sh.trinket) {
      var t = D.TRINKETS[sh.trinket.t];
      html += '<button class="opt" data-a="trinket"' + (sh.trinket.sold || s.coins < sh.trinket.price ? ' disabled style="opacity:.45"' : '') + '><div class="ico">' + OPT_ICON.elite +
        '</div><div><strong>' + esc(t.name) + ' · ' + (sh.trinket.sold ? 'Sold' : sh.trinket.price + ' coins') + '</strong><span>' + esc(t.text) + '</span></div></button>';
    }
    html += '<button class="opt" data-a="remove"' + (sh.removed || s.coins < sh.removePrice || s.deck.length <= 5 ? ' disabled style="opacity:.45"' : '') + '><div class="ico">' + OPT_ICON.fight +
      '</div><div><strong>Remove a card · ' + (sh.removed ? 'Done' : sh.removePrice + ' coins') + '</strong><span>A thinner deck draws your best cards more often.</span></div></button>';
    html += '<button class="opt" data-a="heal"' + (sh.healed || s.coins < sh.healPrice || s.hp >= s.maxHp ? ' disabled style="opacity:.45"' : '') + '><div class="ico">' + OPT_ICON.rest +
      '</div><div><strong>Energy drink · ' + (sh.healed ? 'Done' : sh.healPrice + ' coins') + '</strong><span>Heal 12 health.</span></div></button>';
    html += '<button class="btn" data-a="leave">Leave the kiosk</button>';
    main.innerHTML = html;
  }

  function renderRest() {
    var heal = Math.min(s.maxHp - s.hp, Math.ceil(s.maxHp * 0.3));
    main.innerHTML = '<h3>A quiet bench</h3><p class="lead">The platform is calm for a moment. What do you do?</p>' +
      '<button class="opt" data-a="restheal"><div class="ico">' + OPT_ICON.rest + '</div><div><strong>Rest</strong><span>Heal ' + heal + ' health.</span></div></button>' +
      '<button class="opt" data-a="restup"' + (s.deck.some(function (d) { return !d.u; }) ? '' : ' disabled style="opacity:.45"') + '><div class="ico">' + OPT_ICON.elite + '</div><div><strong>Practice</strong><span>Upgrade one card in your deck.</span></div></button>';
  }

  function renderEvent() {
    var e = D.EVENTS[s.event.key];
    var html = '<h3>' + esc(e.title) + '</h3><p class="lead">' + esc(e.text) + '</p>';
    if (s.event.result) {
      html += '<div class="result">' + esc(s.event.result) + '</div><button class="btn" data-a="evleave">Continue</button>';
    } else {
      CR.eventOptions(s).forEach(function (o, i) {
        html += '<button class="opt" data-a="evopt" data-i="' + i + '"' + (o.ok ? '' : ' disabled style="opacity:.45"') + '><div class="ico">' + OPT_ICON.event + '</div><div><strong>' + esc(o.label) + '</strong><span>' + esc(o.hint) + '</span></div></button>';
      });
    }
    main.innerHTML = html;
  }

  function renderEnd() {
    main.innerHTML = '';
    var sc = CR.score(s), won = s.screen === 'won';
    if (!s.recorded) {
      s.recorded = true;
      best.runs++;
      if (won) best.wins++;
      s.newBest = sc > best.score;
      if (s.newBest) best.score = sc;
      S.set('best', best);
      if (s.mode === 'daily' && s.day === CGZ.todayKey()) {
        var d = S.get('daily', {});
        if (d.day !== s.day || sc > d.score) S.set('daily', { day: s.day, score: sc });
      }
      S.del('run');
      save();
    }
    CGZ.card(
      '<h2>' + (won ? 'You made it to work!' : 'Missed your stop') + '</h2>' +
      '<p class="sub">' + (won ? 'The Endless Delay finally ends. You walk in at 8:59 with ' + s.hp + ' health to spare.' : 'The ' + esc(s.lostTo) + ' wore you down at station ' + s.station + '. There is always tomorrow\'s train.') + '</p>' +
      (s.newBest ? '<div class="newbest">New best score!</div>' : '') +
      '<div class="stats"><div><strong>' + CGZ.fmt(sc) + '</strong><span>SCORE</span></div>' +
      '<div><strong>' + s.station + '</strong><span>STATION</span></div>' +
      '<div><strong>' + s.kills + '</strong><span>DEFEATED</span></div></div>' +
      '<button class="btn" data-act="again">New run</button>' +
      '<button class="btn secondary" data-act="home">Back to Game Zone</button>',
      { again: function () { CGZ.hideCard(); s = null; render(); }, home: CGZ.goHome });
  }

  // ---------------------------------------------------------------- deck pickers
  function showDeck(mode) {
    var html = '<h2>' + (mode === 'upgrade' ? 'Upgrade a card' : mode === 'remove' ? 'Remove a card' : 'Your deck') + '</h2>' +
      (mode === 'upgrade' ? '<p class="sub">Cards are shown upgraded. Tap the one to keep.</p>' : mode === 'remove' ? '<p class="sub">Tap the card to remove for ' + s.shop.removePrice + ' coins.</p>' : '<p class="sub">' + s.deck.length + ' cards</p>') +
      '<div class="deckgrid">';
    var order = s.deck.map(function (d, i) { return i; }).sort(function (a, b) {
      return D.CARDS[s.deck[a].c].name.localeCompare(D.CARDS[s.deck[b].c].name);
    });
    order.forEach(function (i) {
      var d = s.deck[i];
      if (mode === 'upgrade' && d.u) return;
      html += cardHtml(mode === 'upgrade' ? { c: d.c, u: 1 } : d, 'data-act="pick" data-i="' + i + '"');
    });
    html += '</div><button class="btn secondary" data-act="close">' + (mode ? 'Cancel' : 'Close') + '</button>';
    CGZ.card(html, {
      close: CGZ.hideCard,
      pick: function (el) {
        var i = +el.getAttribute('data-i');
        if (mode === 'upgrade') { CR.restUpgrade(s, i); CGZ.hideCard(); CGZ.toast(D.CARDS[s.deck[i].c].name + ' upgraded'); after(); }
        else if (mode === 'remove') { var nm = D.CARDS[s.deck[i].c].name; CR.removeCard(s, i); CGZ.hideCard(); CGZ.toast(nm + ' removed'); after(); }
      }
    });
  }
  function showTrinkets() {
    var html = '<h2>Trinkets</h2><div class="tr-list">';
    s.trinkets.forEach(function (t) { html += '<div class="tr-item"><b>' + esc(D.TRINKETS[t].name) + '</b><br>' + esc(D.TRINKETS[t].text) + '</div>'; });
    CGZ.card(html + '</div><button class="btn secondary" data-act="close">Close</button>', { close: CGZ.hideCard });
  }

  function after() { save(); render(); }

  // ---------------------------------------------------------------- combat actions
  function playSelected(target) {
    if (busy) return;
    var c = s.combat, i = selected;
    if (i < 0 || !CR.canPlay(s, i)) return;
    var ev = CR.playCard(s, i, target);
    selected = -1;
    CGZ.haptic('tap');
    after();
    showEvents(ev);
  }
  function showEvents(ev) {
    (ev || []).forEach(function (e) {
      if (e.kind === 'dmg') {
        var el = document.getElementById('foe' + e.who);
        shake(el);
        floatAt(el, e.amount ? '-' + e.amount : 'Blocked', e.amount ? '#ff8f8f' : '#9fd6ff');
      } else if (e.kind === 'block') floatAt(document.getElementById('me'), '+' + e.amount + ' block', '#9fd6ff');
      else if (e.kind === 'heal' && e.amount) floatAt(document.getElementById('me'), '+' + e.amount, '#7ee0a3');
    });
  }
  function endTurn() {
    if (busy) return;
    busy = true;
    selected = -1;
    var ev = CR.endTurn(s);
    var total = 0, blocked = 0;
    (ev || []).forEach(function (e) { if (e.kind === 'hurt') { total += e.amount; blocked += e.blocked; } });
    if (total) CGZ.haptic('heavy');
    after();
    if (s.screen === 'combat') {
      var me = document.getElementById('me');
      if (total || blocked) { shake(me); floatAt(me, total ? '-' + total : 'All blocked', total ? '#ff6b6b' : '#9fd6ff'); }
    }
    setTimeout(function () { busy = false; }, 250);
  }

  // ---------------------------------------------------------------- clicks
  main.addEventListener('click', function (e) {
    var t = e.target.closest('[data-a]');
    if (!t || t.disabled) return;
    var a = t.getAttribute('data-a'), i = +t.getAttribute('data-i');
    if (a === 'daily' || a === 'random') {
      var seed = a === 'daily' ? CGZ.seedFromString('commuterun-' + CGZ.todayKey()) : (Date.now() ^ Math.floor(Math.random() * 1e9));
      s = CR.newRun(a, seed);
      s.day = CGZ.todayKey();
      CGZ.haptic('tap');
      return after();
    }
    if (a === 'help') return showHelp();
    if (!s) return;
    if (a === 'opt') { CR.choose(s, i); selected = -1; CGZ.haptic('tap'); return after(); }
    if (a === 'deck') return showDeck('');
    if (a === 'trinkets') return showTrinkets();
    if (a === 'card') {
      if (busy) return;
      if (selected === i) return playSelected();
      selected = i;
      CGZ.haptic('tap');
      return renderCombat();
    }
    if (a === 'foe') {
      s.combat.target = i;
      var sc = selected >= 0 ? s.combat.hand[selected] : null;
      if (sc && D.CARDS[sc.c].type === 'atk' && CR.canPlay(s, selected)) return playSelected(i);
      return renderCombat();
    }
    if (a === 'end') return endTurn();
    if (a === 'take') { CR.takeReward(s, t.getAttribute('data-k')); return after(); }
    if (a === 'skip') { CR.takeReward(s, null); return after(); }
    if (a === 'buy') { if (CR.buyCard(s, i)) CGZ.toast('Added to your deck'); return after(); }
    if (a === 'trinket') { CR.buyTrinket(s); return after(); }
    if (a === 'remove') return showDeck('remove');
    if (a === 'heal') { CR.buyHeal(s); return after(); }
    if (a === 'leave') { CR.leaveShop(s); return after(); }
    if (a === 'restheal') { CR.restHeal(s); CGZ.toast('You feel rested'); return after(); }
    if (a === 'restup') return showDeck('upgrade');
    if (a === 'evopt') { CR.eventChoose(s, i); return after(); }
    if (a === 'evleave') { CR.eventLeave(s); return after(); }
  });

  // ---------------------------------------------------------------- menus
  function showHelp(back) {
    CGZ.card(
      '<h2>How to play</h2><ul>' +
      '<li>Each turn you get <b>3 energy</b> and draw 5 cards. A card\'s cost is in its yellow circle.</li>' +
      '<li><b>Tap a card</b> to read it, <b>tap again</b> to play it. With two enemies, tap one to aim your attacks.</li>' +
      '<li>Enemies show what they will do next. Block absorbs damage and resets each turn.</li>' +
      '<li><b>Focus</b> adds damage to every hit. <b>Tired</b> means 25% less damage. <b>Flustered</b> means 50% more damage taken.</li>' +
      '<li>Between fights, pick your next stop: fights, kiosks, benches and surprises. Beat the boss at station 10.</li>' +
      '</ul><button class="btn" data-act="ok">Got it</button>',
      { ok: function () { if (back) back(); else CGZ.hideCard(); } });
  }
  function showMenu() {
    if (!s || s.screen === 'over' || s.screen === 'won') {
      CGZ.card('<h2>Commute Run</h2>' +
        '<button class="btn secondary" data-act="help">How to play</button>' +
        '<button class="btn secondary" data-act="home">Back to Game Zone</button>' +
        '<button class="btn secondary" data-act="close">Close</button>',
        { help: function () { showHelp(showMenu); }, home: CGZ.goHome, close: CGZ.hideCard });
      return;
    }
    CGZ.card('<h2>Paused</h2><p class="sub">Station ' + s.station + ' · ' + s.hp + ' health · ' + s.deck.length + ' cards. Your run is saved.</p>' +
      '<button class="btn" data-act="close">Resume</button>' +
      '<button class="btn secondary" data-act="deck">View deck</button>' +
      '<button class="btn secondary" data-act="help">How to play</button>' +
      '<button class="btn secondary" data-act="abandon">Abandon run</button>' +
      '<button class="btn secondary" data-act="home">Back to Game Zone</button>',
      {
        close: CGZ.hideCard,
        deck: function () { showDeck(''); },
        help: function () { showHelp(showMenu); },
        abandon: function () {
          CGZ.card('<h2>Abandon this run?</h2><p class="sub">It counts as a loss at station ' + s.station + '.</p>' +
            '<button class="btn danger" data-act="yes">Abandon</button><button class="btn secondary" data-act="no">Keep going</button>',
            { yes: function () { CGZ.hideCard(); s.screen = 'over'; s.lostTo = 'morning rush'; render(); }, no: showMenu });
        },
        home: CGZ.goHome
      });
  }

  document.getElementById('menuBtn').innerHTML = CGZ.ICONS.pause;
  document.getElementById('menuBtn').addEventListener('click', showMenu);
  CGZ.onBack(function () {
    if (CGZ.cardOpen()) { CGZ.hideCard(); return true; }
    return false;
  });

  var saved = S.get('run', null);
  if (saved && saved.v === 1 && saved.screen !== 'over' && saved.screen !== 'won') s = saved;
  save();
  render();
  if (!S.get('helpSeen', false)) { S.set('helpSeen', true); showHelp(); }

  window.__cr = { get s() { return s; }, render: render };
})();
