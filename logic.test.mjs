import assert from 'node:assert/strict';
import * as L from './logic.js';

const r = (nous, eux, contract = null, coinche = false) => ({ nous, eux, contract, coinche });
const play = (rounds) => rounds.reduce((s, x) => { const o = L.addRound(s, x); assert.ok(!o.error, JSON.stringify(o)); return o.state; }, L.newMatch());

// totals
assert.equal(L.roundTotal('bik', false), 16);
assert.equal(L.roundTotal('trf', true), 32);
assert.equal(L.roundTotal('san', false), 26);
assert.equal(L.roundTotal('tou', true), 52);
assert.equal(L.roundTotal(null, false), null);
assert.equal(L.capotTotal('kir'), 25);
assert.equal(L.capotTotal('san'), 35);

// validation
assert.deepEqual(L.validSums('bik', false), [16, 25]);
assert.deepEqual(L.validSums('bik', true), [32]);
assert.deepEqual(L.validSums('tou', false), [26, 35]);
assert.deepEqual(L.validSums('san', true), [52]);
assert.deepEqual(L.validSums(null, false), [16, 25, 26, 35, 32, 52]);
assert.ok(L.validateRound(r(10, 6, 'bik')).ok);
assert.ok(L.validateRound(r(25, 0, 'bik')).ok);
assert.ok(!L.validateRound(r(10, 6, 'san')).ok);
assert.ok(!L.validateRound(r(16, 0, 'bik', true)).ok);
assert.ok(L.validateRound(r(40, 12, null)).ok);
assert.ok(!L.validateRound(r(10, 8)).ok);
assert.equal(L.validateRound(r(10, 8)).sum, 18);
assert.ok(!L.validateRound(r(-1, 17)).ok);
assert.ok(!L.validateRound(r(1.5, 14.5)).ok);
assert.ok(!L.validateRound(r(NaN, 16)).ok);

// autofill
assert.equal(L.autofill(10, 'bik', false), 6);
assert.equal(L.autofill(25, 'bik', false), 0);
assert.equal(L.autofill(35, 'san', false), 0);
assert.equal(L.autofill(20, 'san', false), 6);
assert.equal(L.autofill(30, 'karo', true), 2);
assert.equal(L.autofill(20, 'san', true), 32);
assert.equal(L.autofill(10, null, false), null);
assert.equal(L.autofill(20, 'bik', false), null); // exceeds total

// win / tie / masha
let s = play(Array(6).fill(r(16, 0, 'bik')));
assert.equal(L.winner(s), null); // 96 vs 0
s = play([...Array(6).fill(r(16, 0, 'bik')), r(0, 16, 'bik')]);
assert.equal(L.winner(s), null); // 96 vs 16
s = play([...Array(6).fill(r(16, 0, 'bik')), r(10, 6, 'bik')]);
assert.equal(L.winner(s), 'nous'); // 106 vs 6
assert.equal(L.totals(s).nous, 106);
// finished match refuses more rounds
assert.equal(L.addRound(s, r(16, 0, 'bik')).error, 'finished');
// invalid sum not saved
const bad = L.addRound(L.newMatch(), r(10, 8));
assert.equal(bad.error, 'sum');
assert.equal(bad.state.rounds.length, 0);
// both >=100: higher wins, tie keeps playing, next round decides
const S = (n, e) => ({ rounds: [r(n, e)], ended: null }); // seed score (no validation)
s = L.addRound(S(96, 90), r(10, 16)).state; // 106 vs 106
assert.equal(L.winner(s), null);
assert.equal(L.winner(L.addRound(s, r(16, 0, 'bik')).state), 'nous');
assert.equal(L.winner(L.addRound(s, r(0, 16, 'bik')).state), 'eux');
assert.equal(L.winner(L.addRound(S(96, 96), r(10, 6, 'bik')).state), 'nous'); // 106 vs 102
assert.equal(L.winner(L.addRound(S(96, 96), r(6, 10, 'bik')).state), 'eux');
// masha
s = L.endMatch(L.newMatch(), 'eux');
assert.equal(L.winner(s), 'eux');
assert.equal(L.winner(L.undo(s)), null);
s = play([r(16, 0, 'bik')]);
assert.equal(L.undo(s).rounds.length, 0);
assert.equal(L.undo(L.newMatch()).rounds.length, 0);
console.log('all tests passed');

// capot totals need one team at 0
import { validateRound as vr } from './logic.js';
assert.equal(vr({ nous: 20, eux: 5, contract: null, coinche: false }).ok, false);
assert.equal(vr({ nous: 25, eux: 0, contract: null, coinche: false }).ok, true);
assert.equal(vr({ nous: 30, eux: 5, contract: 'san', coinche: false }).ok, false);
assert.equal(vr({ nous: 0, eux: 35, contract: 'tou', coinche: false }).ok, true);
console.log('capot checks passed');

// one score typed, no contract
import { fillOther } from './logic.js';
for (const v of [25, 26, 32, 35, 52]) assert.equal(fillOther(v, null, false), 0);
assert.equal(fillOther(16, null, false), undefined);   // ask: قبيلة -> 0, صان/تو -> 10
assert.equal(fillOther(16, 'suit', false), 0);
assert.equal(fillOther(16, 'santou', false), 10);
assert.equal(fillOther(20, 'suit', false), null);      // impossible in a suit round
console.log('fill checks passed');

// kreek: both teams start with it
{
  const m = L.newMatch(26);
  assert.deepEqual(L.totals(m), { nous: 26, eux: 26 });
  let s = L.addRound(m, { nous: 16, eux: 0, contract: 'suit' }).state;
  assert.deepEqual(L.totals(s), { nous: 42, eux: 26 });
  assert.deepEqual(L.totals(L.newMatch()), { nous: 0, eux: 0 });
  console.log('kreek checks passed');
}

// dozen tally
{
  let dz = L.newDozen();
  for (let i = 0; i < 11; i++) dz = L.recordWin(dz, 'eux');
  assert.equal(L.dozenWinner(dz), null);
  dz = L.recordWin(dz, 'eux');
  assert.equal(L.dozenWinner(dz), 'eux');
  console.log('dozen checks passed');
}

// tisa deltas
assert.deepEqual(L.tisaDelta('p2m2', null), { maker: 2, other: -2 });
assert.deepEqual(L.tisaDelta('p2m2', true), { maker: 3, other: -2 });
assert.deepEqual(L.tisaDelta('p2m2', false), { maker: 2, other: -1 });
assert.deepEqual(L.tisaDelta('p7', null), { maker: 7, other: 0 });
assert.deepEqual(L.tisaDelta('p7', true), { maker: 8, other: 0 });
assert.deepEqual(L.tisaDelta('p7', false, 'a'), { maker: 6, other: 0 });
assert.deepEqual(L.tisaDelta('p7', false, 'b'), { maker: 7, other: 1 });
assert.deepEqual(L.applyDelta({ nous: 0, eux: 1 }, 'eux', L.tisaDelta('p2m2', null)), { nous: -2, eux: 3 });
// DBB
{
  let m = L.newMatch(0, true);
  m = L.addRound(m, { nous: 16, eux: 0 }).state;
  assert.equal(L.winner(m), null);
  m = L.addRound(m, { nous: 26, eux: 0 }).state;
  assert.equal(L.winner(m), 'nous');
  let n = L.newMatch(0, false);
  n = L.addRound(L.addRound(n, { nous: 16, eux: 0 }).state, { nous: 26, eux: 0 }).state;
  assert.equal(L.winner(n), null);
}
console.log('tisa and dbb checks passed');

// 50 rule
{
  let m = L.newMatch(0, false, true);
  m = L.addRound(m, { nous: 0, eux: 25 }).state; // nous capoted at 0 <= 50
  assert.equal(L.winner(m), 'eux');
  let n = L.newMatch(0, false, true);
  n = L.addRound(n, { nous: 52, eux: 0 }).state;
  n = L.addRound(n, { nous: 0, eux: 35 }).state;   // nous at 52 > 50: no end
  assert.equal(L.winner(n), null);
  let k = L.newMatch(0, false, false);
  k = L.addRound(k, { nous: 0, eux: 25 }).state;
  assert.equal(L.winner(k), null);
  console.log('50 rule checks passed');
}

// kreek lost after two zero rounds at the start
{
  let m = L.newMatch(26, false);
  m = L.addRound(m, { nous: 16, eux: 0 }).state;
  m = L.addRound(m, { nous: 26, eux: 0 }).state;
  assert.deepEqual(L.totals(m), { nous: 26 + 42, eux: 0 });
  m = L.addRound(m, { nous: 15, eux: 1 }).state;
  assert.deepEqual(L.totals(m), { nous: 26 + 57, eux: 1 });
  let n = L.newMatch(26, false);
  n = L.addRound(n, { nous: 15, eux: 1 }).state;           // eux used its kreek
  n = L.addRound(L.addRound(n, { nous: 16, eux: 0 }).state, { nous: 16, eux: 0 }).state;
  assert.deepEqual(L.totals(n), { nous: 26 + 47, eux: 27 });
  console.log('kreek loss checks passed');
}

// الفراج with coinche: only a capot marked by tapping the round ends the hundred
{
  let m = L.newMatch(0, false, true);
  assert.equal(L.fillOther(32, 'suit', false), 0);
  const plain = L.addRound(m, { nous: 0, eux: 32, contract: 'suit', coinche: true }).state;
  assert.equal(L.winner(plain), null);
  assert.equal(L.capotMarkable(plain.rounds[0]), true);
  assert.equal(L.winner(L.toggleCapot(plain, 0)), 'eux');
  assert.equal(L.winner(L.toggleCapot(L.toggleCapot(plain, 0), 0)), null);
  console.log('coinche capot checks passed');
}

// several tisas in one hundred add up, then the winner gets +1 (as app.js credit())
{
  const { tisaDelta, applyDelta, recordWin, newDozen } = await import('./logic.js');
  const sum = (dz, ts, w) => recordWin(ts.reduce((a, x) => applyDelta(a, x.team, tisaDelta(x.type, null)), dz), w);
  const z = newDozen();
  const a = sum(z, [{ team: 'nous', type: 'p2m2' }], 'nous'); console.assert(a.nous === 3 && a.eux === -2, 'one tisa, maker wins');
  const b = sum(z, [{ team: 'nous', type: 'p2m2' }], 'eux'); console.assert(b.nous === 2 && b.eux === -1, 'one tisa, maker loses');
  const c = sum(z, [{ team: 'nous', type: 'p2m2' }, { team: 'nous', type: 'p2m2' }], 'nous'); console.assert(c.nous === 5 && c.eux === -4, 'two tisas');
  const d = sum(z, [{ team: 'nous', type: 'p2m2' }, { team: 'eux', type: 'p2m2' }], 'eux'); console.assert(d.nous === 0 && d.eux === 1, 'one each');
  if (a.nous !== 3 || c.nous !== 5 || d.eux !== 1 || b.eux !== -1) throw new Error('tisa sum');
  console.log('several tisa checks passed');
}

// a tisa typed with its round is undone with it in one step
{
  const { undo } = await import('./logic.js');
  const st = { rounds: [{ nous: 26, eux: 0 }, { nous: 25, eux: 0 }], tisa: [{ team: 'nous', type: 'p2m2', at: 2, r: 1 }], ended: null };
  const u = undo(st);
  if (u.rounds.length !== 1 || u.tisa.length) throw new Error('tisa undo');
  const v = undo({ ...st, tisa: [{ team: 'nous', type: 'p2m2', at: 2 }] });
  if (v.rounds.length !== 2 || v.tisa.length) throw new Error('tisa-only undo');
  console.log('tisa undo checks passed');
}
