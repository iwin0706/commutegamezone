/* Commute Run - content: cards, enemies, trinkets, events. */
(function (root) {
  'use strict';

  // play(f, up): f is the combat API from logic.js, up = upgraded
  var CARDS = {
    elbow: {
      name: 'Elbow', cost: 1, type: 'atk', rar: 'start',
      text: function (u) { return 'Deal ' + (u ? 9 : 6) + ' damage.'; },
      play: function (f, u) { f.hit(u ? 9 : 6); }
    },
    brace: {
      name: 'Brace', cost: 1, type: 'skl', rar: 'start',
      text: function (u) { return 'Gain ' + (u ? 8 : 5) + ' block.'; },
      play: function (f, u) { f.block(u ? 8 : 5); }
    },
    excuse: {
      name: 'Excuse Me', cost: 1, type: 'atk', rar: 'common',
      text: function (u) { return 'Deal ' + (u ? 7 : 5) + ' damage. Apply ' + (u ? 3 : 2) + ' Flustered.'; },
      play: function (f, u) { f.hit(u ? 7 : 5); f.apply('vuln', u ? 3 : 2); }
    },
    jab: {
      name: 'Umbrella Jab', cost: 1, type: 'atk', rar: 'common',
      text: function (u) { return 'Deal ' + (u ? 4 : 3) + ' damage twice.'; },
      play: function (f, u) { f.hit(u ? 4 : 3); f.hit(u ? 4 : 3); }
    },
    swing: {
      name: 'Backpack Swing', cost: 2, type: 'atk', rar: 'common',
      text: function (u) { return 'Deal ' + (u ? 14 : 10) + ' damage to every enemy.'; },
      play: function (f, u) { f.hitAll(u ? 14 : 10); }
    },
    pitch: {
      name: 'Elevator Pitch', cost: 0, type: 'atk', rar: 'common',
      text: function (u) { return 'Deal ' + (u ? 6 : 4) + ' damage. Draw 1 card.'; },
      play: function (f, u) { f.hit(u ? 6 : 4); f.draw(1); }
    },
    shoulder: {
      name: 'Shoulder Through', cost: 2, type: 'atk', rar: 'common',
      text: function (u) { return 'Deal ' + (u ? 12 : 9) + ' damage. Gain ' + (u ? 8 : 6) + ' block.'; },
      play: function (f, u) { f.hit(u ? 12 : 9); f.block(u ? 8 : 6); }
    },
    noise: {
      name: 'Noise Cancelling', cost: 2, type: 'skl', rar: 'common',
      text: function (u) { return 'Gain ' + (u ? 17 : 12) + ' block.'; },
      play: function (f, u) { f.block(u ? 17 : 12); }
    },
    breath: {
      name: 'Deep Breath', cost: 1, type: 'skl', rar: 'common',
      text: function (u) { return 'Gain ' + (u ? 6 : 4) + ' block. Draw 2 cards.'; },
      play: function (f, u) { f.block(u ? 6 : 4); f.draw(2); }
    },
    sideeye: {
      name: 'Side Eye', cost: 0, type: 'skl', rar: 'common',
      text: function (u) { return 'Apply ' + (u ? 2 : 1) + ' Tired.'; },
      play: function (f, u) { f.apply('weak', u ? 2 : 1); }
    },
    sprint: {
      name: 'Platform Sprint', cost: 1, type: 'atk', rar: 'uncommon',
      text: function (u) { return 'Deal ' + (u ? 10 : 7) + ' damage. If the enemy is Flustered, gain 1 energy.'; },
      play: function (f, u) { var v = f.targetHas('vuln'); f.hit(u ? 10 : 7); if (v) f.energy(1); }
    },
    coffee: {
      name: 'Coffee', cost: 0, type: 'skl', rar: 'uncommon', exhaust: true,
      text: function (u) { return 'Gain ' + (u ? 2 : 1) + ' energy. Draw 1 card. Used up.'; },
      play: function (f, u) { f.energy(u ? 2 : 1); f.draw(1); }
    },
    smile: {
      name: 'Polite Smile', cost: 1, type: 'skl', rar: 'uncommon',
      text: function (u) { return 'Apply ' + (u ? 3 : 2) + ' Tired to every enemy. Gain ' + (u ? 5 : 3) + ' block.'; },
      play: function (f, u) { f.applyAll('weak', u ? 3 : 2); f.block(u ? 5 : 3); }
    },
    snack: {
      name: 'Snack', cost: 1, type: 'skl', rar: 'uncommon', exhaust: true,
      text: function (u) { return 'Heal ' + (u ? 7 : 5) + ' health. Used up.'; },
      play: function (f, u) { f.heal(u ? 7 : 5); }
    },
    timetable: {
      name: 'Timetable', cost: 1, costUp: 0, type: 'skl', rar: 'uncommon',
      text: function (u) { return 'Draw 3 cards.'; },
      play: function (f) { f.draw(3); }
    },
    routine: {
      name: 'Morning Routine', cost: 1, type: 'pwr', rar: 'uncommon',
      text: function (u) { return 'Gain ' + (u ? 3 : 2) + ' Focus for this fight.'; },
      play: function (f, u) { f.power('str', u ? 3 : 2); }
    },
    heavy: {
      name: 'Heavy Suitcase', cost: 3, type: 'atk', rar: 'rare',
      text: function (u) { return 'Deal ' + (u ? 32 : 24) + ' damage.'; },
      play: function (f, u) { f.hit(u ? 32 : 24); }
    },
    seasoned: {
      name: 'Seasoned Commuter', cost: 2, type: 'pwr', rar: 'rare',
      text: function (u) { return 'At the start of each turn, gain ' + (u ? 5 : 3) + ' block.'; },
      play: function (f, u) { f.power('armor', u ? 5 : 3); }
    },
    podcast: {
      name: 'Podcast', cost: 1, costUp: 0, type: 'pwr', rar: 'rare',
      text: function (u) { return 'Draw 1 extra card each turn.'; },
      play: function (f) { f.power('extraDraw', 1); }
    },
    stare: {
      name: 'Long Stare', cost: 2, costUp: 1, type: 'skl', rar: 'rare',
      text: function (u) { return 'Apply 3 Tired and 3 Flustered.'; },
      play: function (f) { f.apply('weak', 3); f.apply('vuln', 3); }
    }
  };

  // moves: atk (x times), block, buff (Focus), debuff on the player
  var ENEMIES = {
    talker: { name: 'Loud Talker', hp: [24, 28], art: 'talker',
      moves: [{ atk: 6 }, { atk: 4, debuff: 'weak', n: 1 }, { atk: 8 }] },
    hog: { name: 'Seat Hog', hp: [30, 34], art: 'hog',
      moves: [{ block: 8, atk: 4 }, { atk: 9 }, { atk: 5, buff: 1 }] },
    poker: { name: 'Umbrella Poker', hp: [18, 22], art: 'poker',
      moves: [{ atk: 3, times: 2 }, { atk: 7 }, { atk: 3, debuff: 'vuln', n: 1 }] },
    jam: { name: 'Turnstile Jam', hp: [36, 40], art: 'jam',
      moves: [{ block: 12 }, { atk: 11 }, { atk: 6, debuff: 'weak', n: 1 }] },
    pigeon: { name: 'Station Pigeon', hp: [11, 14], art: 'pigeon',
      moves: [{ atk: 4 }, { atk: 2, times: 3 }] },
    inspector: { name: 'Ticket Inspector', hp: [50, 54], elite: true, art: 'inspector',
      moves: [{ atk: 9 }, { buff: 2, block: 8 }, { atk: 5, times: 2 }, { atk: 6, debuff: 'vuln', n: 2 }] },
    crowd: { name: 'Rush-Hour Crowd', hp: [62, 66], elite: true, art: 'crowd',
      moves: [{ atk: 13 }, { block: 10, buff: 2 }, { atk: 4, times: 3 }] },
    delay: { name: 'The Endless Delay', hp: [104, 104], boss: true, art: 'delay',
      moves: [{ atk: 9 }, { block: 12, debuff: 'weak', n: 1 }, { atk: 5, times: 3 }, { buff: 2, block: 6 }, { atk: 16 }] }
  };

  var ENCOUNTERS = {
    early: [['talker'], ['poker'], ['hog'], ['pigeon', 'pigeon']],
    mid: [['jam'], ['talker', 'pigeon'], ['hog'], ['poker', 'pigeon'], ['talker']],
    late: [['jam', 'pigeon'], ['talker', 'poker'], ['hog', 'poker'], ['jam']],
    elite: [['inspector'], ['crowd']],
    boss: [['delay']]
  };

  var TRINKETS = {
    thermos: { name: 'Thermos', text: 'Heal 4 health after each fight.' },
    earbuds: { name: 'Earbuds', text: 'Start each fight with 6 block.' },
    pass: { name: 'Monthly Pass', text: 'Gain 1 extra energy on the first turn of each fight.' },
    shoes: { name: 'Comfy Shoes', text: '+8 max health.' },
    keychain: { name: 'Lucky Keychain', text: 'Fights give 50% more coins.' },
    powerbank: { name: 'Power Bank', text: 'Draw 2 extra cards on the first turn of each fight.' },
    scarf: { name: 'Warm Scarf', text: 'Start each fight with 1 Focus.' }
  };

  // Each option: label, hint, when(s) optional, run(s, h) returns result text.
  // h is the helper object from logic.js.
  var EVENTS = {
    wallet: {
      title: 'A lost wallet',
      text: 'A fat wallet sits on the empty seat beside you. Nobody seems to notice.',
      options: [
        { label: 'Hand it to the conductor', hint: 'Heal 6 and get a Coffee card',
          run: function (s, h) { h.heal(6); h.addCard('coffee', 0); return 'The conductor thanks you and hands you a coffee voucher.'; } },
        { label: 'Keep the cash', hint: '+45 coins',
          run: function (s, h) { h.coins(45); return 'You pocket the cash. It feels heavier than it should.'; } }
      ]
    },
    busker: {
      title: 'A busker on the platform',
      text: 'A busker plays a song you half remember from school.',
      options: [
        { label: 'Tip 20 coins', hint: 'Upgrade 2 random cards', when: function (s) { return s.coins >= 20; },
          run: function (s, h) { h.coins(-20); var n = h.upgradeRandom(2); return n ? 'The song sticks with you. ' + n + ' card' + (n > 1 ? 's' : '') + ' upgraded.' : 'The song is lovely, but you have nothing left to improve.'; } },
        { label: 'Ask for a slow one', hint: 'Heal 10',
          run: function (s, h) { h.heal(10); return 'You close your eyes for a minute. Heal 10.'; } },
        { label: 'Walk on', hint: 'Nothing happens',
          run: function () { return 'You hum the tune all the way to the next stop.'; } }
      ]
    },
    vending: {
      title: 'A vending machine',
      text: 'A vending machine hums. One snack hangs halfway out of its coil.',
      options: [
        { label: 'Pay 15 coins', hint: 'Get an upgraded Snack card', when: function (s) { return s.coins >= 15; },
          run: function (s, h) { h.coins(-15); h.addCard('snack', 1); return 'Two snacks drop. Lucky you.'; } },
        { label: 'Give it a shake', hint: 'Coins or a sore arm',
          run: function (s, h) {
            if (h.chance(0.5)) { h.coins(35); return 'Coins rattle out of the return slot. +35 coins.'; }
            h.hurt(7); return 'The machine does not move. Your shoulder does. Lose 7 health.';
          } },
        { label: 'Leave it', hint: 'Nothing happens', run: function () { return 'Some things are not meant to be.'; } }
      ]
    },
    signal: {
      title: 'Signal failure',
      text: 'The board flickers: DELAYED. Everyone sighs at once.',
      options: [
        { label: 'Wait on the bench', hint: 'Heal 12', run: function (s, h) { h.heal(12); return 'You rest while the board makes up its mind. Heal 12.'; } },
        { label: 'Run for the other line', hint: 'Upgrade a random card, lose 5 health',
          run: function (s, h) { h.hurt(5); var n = h.upgradeRandom(1); return 'You make the connection, out of breath.' + (n ? ' One card upgraded.' : ''); } }
      ]
    },
    newspaper: {
      title: 'A free newspaper',
      text: 'Someone left a newspaper folded open on the seat.',
      options: [
        { label: 'Read the advice column', hint: 'Remove a starter card from your deck',
          run: function (s, h) { var name = h.removeStarter(); return name ? 'Good advice. You let go of one ' + name + '.' : 'Nothing in there for you today.'; } },
        { label: 'Do the crossword', hint: 'Get a Timetable card',
          run: function (s, h) { h.addCard('timetable', 0); return 'You finish it in one stop. A Timetable joins your deck.'; } }
      ]
    },
    lostfound: {
      title: 'Lost and found',
      text: 'The lost and found box is open, and the office is empty.',
      options: [
        { label: 'Borrow something useful', hint: 'Get a trinket, lose 8 health',
          run: function (s, h) { var t = h.addTrinket(); h.hurt(8); return t ? 'You take the ' + t + '. The guilt costs you 8 health.' : 'The box is empty after all.'; } },
        { label: 'Close the box', hint: 'Nothing happens', run: function () { return 'You close the lid and move on.'; } }
      ]
    }
  };

  var api = { CARDS: CARDS, ENEMIES: ENEMIES, ENCOUNTERS: ENCOUNTERS, TRINKETS: TRINKETS, EVENTS: EVENTS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.CR_DATA = api;
})(this);
