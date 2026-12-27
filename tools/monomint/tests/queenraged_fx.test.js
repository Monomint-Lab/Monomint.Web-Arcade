'use strict';
/* apps/19-queenraged/fx.js — 손맛 연출의 순수 로직. 실행: node --test tools/monomint/tests/queenraged_fx.test.js */
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const APP = path.join(__dirname, '../../../apps/19-queenraged');
const FX = require(path.join(APP, 'fx.js'));
const pack = require(path.join(APP, 'puzzles.json'));

test('unitCells is exactly the row, column and color region of the crown', () => {
  for (const p of pack.puzzles.slice(0, 20)) {
    const reg = p.regions, n = reg.length;
    for (let r = 0; r < n; r++) {
      const c = p.solution[r], got = FX.unitCells(reg, r, c);
      const keys = new Set(got.map((x) => x.r + ',' + x.c));
      assert.equal(keys.size, got.length);
      for (let x = 0; x < n; x++) {
        for (let y = 0; y < n; y++) {
          assert.equal(keys.has(x + ',' + y), x === r || y === c || reg[x][y] === reg[r][c]);
        }
      }
      assert.equal(got.find((x) => x.r === r && x.c === c).d, 0);
    }
  }
});

test('combo effects and notes escalate', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5, 9].map(FX.comboTier), [0, 0, 1, 2, 2, 3, 3]);
  assert.equal(FX.comboNotes(1).length, 0);
  let count = 0, top = 0;
  for (let n = 2; n <= 8; n++) {
    const notes = FX.comboNotes(n);
    assert.ok(notes.length >= count && notes[notes.length - 1] >= top);
    count = notes.length; top = notes[notes.length - 1];
  }
});

test('the queen only butts in at the right moments', () => {
  assert.equal(FX.queenMoment({ bad: true, hearts: 2 }), 'miss');
  assert.equal(FX.queenMoment({ bad: true, hearts: 0 }), 'out');
  assert.equal(FX.queenMoment({ combo: 4, left: 1 }), 'last');
  assert.equal(FX.queenMoment({ combo: 3, left: 4 }), 'combo');
  assert.equal(FX.queenMoment({ combo: 2, left: 4 }), null);
  assert.equal(FX.queenMoment({ combo: 0, left: 0 }), null);
});

test('win tier', () => {
  assert.equal(FX.winTier(0, 0), 'perfect');
  assert.equal(FX.winTier(0, 2), 'clean');
  assert.equal(FX.winTier(1, 0), 'done');
});

test('KO and EN lines match and a line is not repeated back to back', () => {
  const { ko, en } = FX.lines;
  assert.deepEqual(Object.keys(ko), Object.keys(en));
  for (const k of Object.keys(ko)) {
    assert.deepEqual(Object.keys(ko[k]), Object.keys(en[k]), k);
  }
  assert.notEqual(FX.quip('miss', 'ko', 0), FX.quip('miss', 'ko', 0));
});

test('live queen HUD: 8 moods with a fixed priority (1.11.0)', () => {
  const m = (e) => FX.hudMood(Object.assign({ hearts: 3, combo: 0, idle: 0 }, e));
  assert.equal(m({}), 'idle');
  assert.equal(m({ idle: FX.HUD_IDLE }), 'hesitate');
  assert.equal(m({ idle: FX.HUD_IDLE - 1 }), 'idle');
  assert.equal(m({ act: 'mark' }), 'mark');
  assert.equal(m({ act: 'place', combo: 2 }), 'place');
  assert.equal(m({ act: 'place', combo: 3 }), 'combo');
  assert.equal(m({ bad: true }), 'miss');
  assert.equal(m({ hearts: 1 }), 'danger');
  assert.equal(m({ hearts: 1, act: 'place', combo: 1 }), 'danger', 'last heart outranks a plain crown');
  assert.equal(m({ hearts: 1, act: 'place', combo: 4 }), 'combo', 'a combo still shows on the last heart');
  assert.equal(m({ hearts: 1, bad: true }), 'miss');
  assert.equal(m({ won: true, bad: true, hearts: 1 }), 'win');
  assert.equal(FX.HUD_IDLE, 12000);
  for (const lang of ['ko', 'en']) {
    for (const k of ['idle', 'hesitate', 'mark', 'place', 'danger', 'tip']) {
      assert.ok(FX.lines[lang][k].length >= 3, lang + ' ' + k);
      assert.equal(FX.lines[lang][k].length, FX.lines.ko[k].length, 'KO/EN pairs: ' + k);
    }
    assert.equal(FX.lines[lang].tip.length, 5);
  }
});

test('journey queen faces change only eyes and mouth by mood (1.11.0)', () => {
  const J = require(path.join(APP, 'journey.js'));
  for (let ch = 0; ch < J.CHAPTERS.length; ch++) {
    const base = J.faceSvg(ch);
    assert.equal(J.faceSvg(ch, 'idle'), base, 'idle is the chapter face');
    for (const mood of ['hesitate', 'place', 'combo', 'miss', 'danger', 'win']) {
      const svg = J.faceSvg(ch, mood);
      assert.match(svg, /^<svg class="jy-face"/);
      assert.ok(!svg.includes('undefined'), ch + ' ' + mood);
      assert.ok(svg.includes(J.CHAPTERS[ch].face[0]), 'keeps the skin color');
    }
    const moods = ['hesitate', 'place', 'combo', 'miss', 'danger', 'win'];
    assert.ok(moods.filter((m) => J.faceSvg(ch, m) !== base).length >= 4, 'most moods change the face: ' + ch);
  }
});

test('default queen has a face for every HUD mood (1.11.0)', () => {
  for (const mood of ['smug', 'bored', 'shock', 'grin', 'laugh', 'pout']) {
    const svg = FX.face(mood);
    assert.match(svg, /^<svg class="fx-face"/);
    assert.ok(!svg.includes('undefined'), mood);
  }
  assert.notEqual(FX.face('bored'), FX.face('smug'));
  assert.notEqual(FX.face('grin'), FX.face('smug'));
});
