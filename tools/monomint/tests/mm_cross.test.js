// node --test tools/monomint/tests/mm_cross.test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const X = require(path.join(__dirname, '..', '..', '..', 'assets', 'mm-cross.js'));

const DAYS = Array.from({ length: 14 }, (_, i) => new Date(2026, 11, 1 + i, 12));

test('normPath strips index.html, query and hash', () => {
  assert.strictEqual(X.normPath('/Monomint.Web-Arcade/apps/03-five-sec/index.html?lang=en#x'), '/Monomint.Web-Arcade/apps/03-five-sec/');
  assert.strictEqual(X.normPath('/Monomint.Tools'), '/Monomint.Tools/');
  assert.strictEqual(X.findSelf('/Monomint.Web-Arcade/apps/08-dodge-rush/').ko, '닷지 러시');
  assert.strictEqual(X.findSelf('/somewhere/else/'), null);
});

test('pick never suggests the page itself and gives at most two', () => {
  for (const it of X.LIST) {
    for (const d of DAYS) {
      for (const lang of ['ko', 'en']) {
        const got = X.pick(it.path + 'index.html', lang, d, 2);
        assert.ok(got.length >= 1 && got.length <= 2);
        assert.ok(got.every(g => g.path !== it.path), it.path);
        assert.strictEqual(new Set(got.map(g => g.path)).size, got.length);
      }
    }
  }
});

test('games suggest tools, English leaves out Korea-only tools', () => {
  for (const d of DAYS) {
    const ko = X.pick('/Monomint.Web-Arcade/apps/01-orbit-merge/', 'ko', d, 2);
    assert.ok(ko.every(g => g.kind === 'tool'));
    const en = X.pick('/Monomint.Web-Arcade/apps/01-orbit-merge/', 'en', d, 2);
    assert.ok(en.every(g => !g.kr && g.kind === 'tool'));
  }
  assert.strictEqual(X.pick('/x/', 'ko', DAYS[0], 1).length, 1);
});

test('data-mm-cross-kind="game" suggests other games, never the page itself', () => {
  for (const d of DAYS) {
    for (const lang of ['ko', 'en']) {
      const got = X.pick('/Monomint.Web-Arcade/apps/15-samguk-march/', lang, d, 2, 'game');
      assert.ok(got.length === 2 && got.every(g => g.kind === 'game' && !g.path.includes('15-samguk')), lang + ' ' + got.map(g => g.path));
    }
  }
});

test('the pair rotates by day', () => {
  const seen = new Set(DAYS.map(d => X.pick('/Monomint.Web-Arcade/apps/03-five-sec/', 'ko', d, 2).map(g => g.path).join('|')));
  assert.ok(seen.size >= 3);
});

test('every entry has both names and a hub path', () => {
  assert.strictEqual(X.LIST.length, 19);
  for (const it of X.LIST) {
    assert.ok(it.ko && it.en, it.path);
    assert.match(it.path, /^\/[A-Za-z0-9.-]+\/(apps\/[0-9a-z-]+\/)?$/);
    assert.ok(['game', 'tool'].includes(it.kind));
  }
  assert.match(X.HUB, /^https:\/\/monomint-lab\.github\.io$/);
});
