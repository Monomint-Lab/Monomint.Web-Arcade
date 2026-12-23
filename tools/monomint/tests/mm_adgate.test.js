'use strict';
/* assets/mm-adgate.js — 보상형 광고 훅(제공자 없음·보상·중단·실패·시간 초과·상한·새 판).
   실행: node --test tools/monomint/tests/mm_adgate.test.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

function fresh() {
  const file = path.join(__dirname, '..', '..', '..', 'assets', 'mm-adgate.js');
  delete require.cache[require.resolve(file)];
  const events = [];
  globalThis.gtag = (_, name, p) => events.push([name, p]);
  return { gate: require(file), events };
}
const provider = show => ({ ready: () => true, show });
const ask = (gate, extra) => {
  const seen = { rewards: 0, closed: [] };
  const p = gate.offer(Object.assign({
    app: 'a', placement: 'bomb', limit: 1,
    onReward: () => { seen.rewards++; }, onClose: r => seen.closed.push(r)
  }, extra));
  return p.then(result => Object.assign(seen, { result }));
};

test('no provider: unavailable, button hidden, no event', async () => {
  const { gate, events } = fresh();
  assert.equal(gate.available('a', 'bomb', 1), false);
  assert.equal(gate.state('bomb'), 'unavailable');
  assert.deepEqual(await ask(gate), { rewards: 0, closed: ['unavailable'], result: 'unavailable' });
  assert.deepEqual(events, []);
});

test('rewarded pays once, then the limit holds until resetRound', async () => {
  const { gate, events } = fresh();
  gate.setProvider(provider(() => Promise.resolve('rewarded')));
  assert.deepEqual(await ask(gate), { rewards: 1, closed: ['rewarded'], result: 'rewarded' });
  assert.equal(gate.available('a', 'bomb', 1), false);
  assert.equal((await ask(gate)).result, 'limit');
  assert.equal(gate.available('b', 'bomb', 1), true, 'another app has its own count');
  gate.resetRound('a');
  assert.equal((await ask(gate)).result, 'rewarded');
  assert.deepEqual(events[0], ['ad_offer', { app: 'a', app_id: 'a', placement: 'bomb' }]);
  assert.deepEqual(events[1], ['ad_reward', { app: 'a', app_id: 'a', placement: 'bomb' }]);
});

test('skipped, failed and a throwing provider pay nothing and keep the count', async () => {
  const { gate, events } = fresh();
  for (const [show, want] of [
    [() => Promise.resolve('skipped'), 'skipped'],
    [() => Promise.resolve('failed'), 'failed'],
    [() => Promise.reject(new Error('x')), 'failed'],
    [() => { throw new Error('x'); }, 'failed']
  ]) {
    gate.setProvider(provider(show));
    const r = await ask(gate);
    assert.equal(r.result, want);
    assert.equal(r.rewards, 0);
    assert.equal(gate.available('a', 'bomb', 1), true);
  }
  assert.equal(events.filter(e => e[0] === 'ad_fail').length, 3);
});

test('8 s without an ad fails; a late answer is ignored', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { gate } = fresh();
  let answer;
  gate.setProvider(provider(() => new Promise(r => { answer = r; })));
  const p = ask(gate);
  assert.equal(gate.state('bomb'), 'loading');
  t.mock.timers.tick(8000);
  const r = await p;
  answer('rewarded');
  await Promise.resolve();
  assert.equal(r.result, 'failed');
  assert.equal(r.rewards, 0);
});

test('started() stops the load timer, so a long ad still pays', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { gate } = fresh();
  let answer;
  gate.setProvider(provider((_, started) => { started(); return new Promise(r => { answer = r; }); }));
  const p = ask(gate);
  t.mock.timers.tick(30000);
  answer('rewarded');
  assert.equal((await p).result, 'rewarded');
});

test('one offer at a time, and resetRound closes the open one unpaid', async () => {
  const { gate } = fresh();
  gate.setProvider(provider(() => new Promise(() => {})));
  const first = ask(gate);
  assert.equal((await ask(gate, { placement: 'revive' })).result, 'unavailable');
  gate.resetRound('a');
  const r = await first;
  assert.equal(r.result, 'skipped');
  assert.equal(r.rewards, 0);
});
