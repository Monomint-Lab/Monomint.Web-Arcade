/* NO.16 세계 신화 카드 — every card has its own picture (v2.7.0).
   The person asked that no two of the 400 cards look alike, down to the details
   ("same body with wings added" is not allowed). These checks keep it that way. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const dir = path.join(__dirname, '..', '..', '..', 'apps', '16-card-album');
const C = require(path.join(dir, 'cards.js'));
const A = require(path.join(dir, 'art.js'));

const cards = C.ALL.filter(function (c) { return !c.keep; });
/* features that change the whole body or face, not just a detail */
const MAJOR = { kind: 1, pose: 1, head: 1, lower: 1, shape: 1, upper: 1, heads: 1, dress: 1, hair: 1 };

test('400 cards, each one draws a picture', function () {
  assert.strictEqual(cards.length, 400);
  cards.forEach(function (c) {
    const svg = A.draw(c, true);
    assert.ok(svg.length > 1500, c.id + ' has an empty picture');
    assert.ok(!/NaN|undefined/.test(svg), c.id + ' has a broken path');
  });
});

test('no two cards share a body plan and the same features', function () {
  const seen = {};
  cards.forEach(function (c) {
    const k = c.a + '|' + c.f;
    assert.ok(!seen[k], c.id + ' looks like ' + seen[k] + ' (' + k + ')');
    seen[k] = c.id;
  });
});

test('no two pictures are the same once the colours are taken out', function () {
  const seen = {};
  cards.forEach(function (c) {
    const shape = A.draw(c, true).replace(/#[0-9a-fA-F]{3,8}/g, '').replace(/url\(#[^)]*\)/g, '').replace(/id="[^"]*"/g, '');
    assert.ok(!seen[shape], c.id + ' draws the same shape as ' + seen[shape]);
    seen[shape] = c.id;
  });
});

test('cards with the same body plan differ in more than one small detail', function () {
  const L = cards.map(function (c) { return { id: c.id, a: c.a, f: A.feats(c.f) }; });
  const near = [];
  for (let i = 0; i < L.length; i++) {
    for (let j = i + 1; j < L.length; j++) {
      const x = L[i], y = L[j];
      if (x.a !== y.a) continue;
      const keys = new Set(Object.keys(x.f).concat(Object.keys(y.f)));
      let diff = 0;
      keys.forEach(function (k) { if (String(x.f[k]) !== String(y.f[k])) diff += MAJOR[k] ? 2 : 1; });
      if (diff < 2) near.push(x.id + '~' + y.id);
    }
  }
  assert.deepStrictEqual(near, []);
});
