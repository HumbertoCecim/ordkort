// An imported streak is a dated starting total, not fabricated review history.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { browser, read } from './helpers.mjs';

const clone = (value) => JSON.parse(JSON.stringify(value));

function device(day = '2026-11-30') {
  const { App, ctx } = browser([]);
  const at = (date, minute = 0) => {
    const [year, month, dateOfMonth] = date.split('-').map(Number);
    ctx.clockNow = new Date(year, month - 1, dateOfMonth, 12, minute).getTime();
  };
  at(day);
  // Each VM owns its clock. The Node process and other simulated devices keep theirs.
  vm.runInContext(`
    const NativeDate = Date;
    globalThis.Date = class extends NativeDate {
      constructor(...args) { super(...(args.length ? args : [globalThis.clockNow])); }
      static now() { return globalThis.clockNow; }
    };
  `, ctx);
  vm.runInContext(read('public/js/store.js'), ctx, { filename: 'public/js/store.js' });
  App.store.load();
  App.store.init({ native: 'pt', target: 'ts', level: 'A1' });
  return { S: App.store, at };
}

function reviewed(S, day, rev = 1) {
  S.merge({ pairs: {}, days: { [day]: { rev, ok: rev, new: 0 } } });
}

test('255 imported days stay 255 until the first review tomorrow, then count that date once', () => {
  const { S, at } = device();
  assert.equal(S.importStreak(255, '2026-11-30'), true);
  assert.equal(S.streak(), 255);

  at('2026-12-01');
  assert.equal(S.streak(), 255, 'the previous day remains valid before studying today');
  reviewed(S, '2026-12-01');
  assert.equal(S.streak(), 256);
  reviewed(S, '2026-12-01', 8);
  assert.equal(S.streak(), 256, 'more answers on one date do not add more days');
});

test('reviews on and before the imported date do not count the same history twice', () => {
  const { S, at } = device();
  reviewed(S, '2026-11-28', 3);
  reviewed(S, '2026-11-29', 5);
  reviewed(S, '2026-11-30', 7);
  assert.equal(S.importStreak(255, '2026-11-30'), true);
  assert.equal(S.streak(), 255);

  at('2026-12-01');
  reviewed(S, '2026-12-01');
  assert.equal(S.streak(), 256);
});

test('a missed whole day breaks the imported streak and a later review starts a local one', () => {
  const { S, at } = device();
  S.importStreak(255, '2026-11-30');
  at('2026-12-02');
  assert.equal(S.streak(), 0, 'December 1 was not studied');
  reviewed(S, '2026-12-02');
  assert.equal(S.streak(), 1);
  at('2026-12-03');
  reviewed(S, '2026-12-03');
  assert.equal(S.streak(), 2);
});

test('real review dates can bridge an older imported total but cannot bridge a gap', () => {
  const { S } = device();
  assert.equal(S.importStreak(250, '2026-11-27'), true);
  reviewed(S, '2026-11-28');
  reviewed(S, '2026-11-30');
  assert.equal(S.streak(), 1, 'the missing November 29 disconnects the imported total');
  reviewed(S, '2026-11-29');
  assert.equal(S.streak(), 253);
});

test('importing or removing the starting total preserves cards, review counts and the weekly chart', () => {
  const { S } = device();
  const deck = S.addDeck({ title: 'Meu baralho' });
  S.addCards(deck.id, [{ term: 'Avuxeni', tr: 'Olá' }]);
  reviewed(S, '2026-11-29', 4);
  reviewed(S, '2026-11-30', 6);
  const pairs = clone(S.allPairs);
  const days = clone(S.days);
  const week = clone(S.week());
  const today = clone(S.today());

  assert.equal(S.importStreak(255, '2026-11-30'), true);
  assert.deepEqual(clone(S.days), days);
  assert.deepEqual(clone(S.allPairs), pairs);
  assert.deepEqual(clone(S.week()), week);
  assert.deepEqual(clone(S.today()), today);
  S.set({ streakCarry: null });
  assert.equal(S.streak(), 2, 'removing the import reveals the unchanged local sequence');
  assert.deepEqual(clone(S.days), days);
  assert.deepEqual(clone(S.allPairs), pairs);
});

test('invalid counts and dates return false without changing existing settings or history', () => {
  const { S } = device();
  S.importStreak(255, '2026-11-30');
  const before = S.exportData();
  const invalid = [
    ...[0, -1, 1.5, 100001, NaN, Infinity, -Infinity, '255', null, undefined, {}]
      .map(days => [days, '2026-11-30']),
    ...['2026-12-01', '2026-11-31', '2026-02-29', '2026-13-01', '2026-00-10',
      '2026-11-00', '2026-1-01', '2026-11-3', '2026-11-30T00:00:00Z', '', null, undefined, {}]
      .map(through => [255, through]),
  ];
  for (const [days, through] of invalid) {
    assert.equal(S.importStreak(days, through), false, `invalid input: ${String(days)}, ${String(through)}`);
    assert.equal(S.exportData(), before, 'a rejected input must not modify any saved data');
  }
  assert.equal(S.importStreak(1, '2026-11-30'), true);
  assert.equal(S.streak(), 1);
  assert.equal(S.importStreak(100000, '2026-11-30'), true);
  assert.equal(S.streak(), 100000);
  assert.equal(S.importStreak(255, '2024-02-29'), true, 'a real leap date is accepted');
  assert.equal(S.streak(), 0, 'a distant past import does not fill in missing dates');
});

test('invalid imported settings are ignored when read, including future anchors and impossible dates', () => {
  const { S } = device();
  reviewed(S, '2026-11-30');
  for (const carry of [
    null, {}, { days: -5, through: '2026-11-30' }, { days: 1.5, through: '2026-11-30' },
    { days: 100001, through: '2026-11-30' }, { days: 255, through: '2026-12-01' },
    { days: 255, through: '2026-11-31' }, { days: '255', through: '2026-11-30' },
  ]) {
    S.set({ streakCarry: carry });
    assert.equal(S.streak(), 1, `invalid carry must leave the real local streak: ${JSON.stringify(carry)}`);
  }
});

test('the starting total survives reload, backup and sync while an unrelated device stays unchanged', () => {
  const source = device();
  const linked = device();
  const unrelated = device();
  source.at('2026-11-30', 1);
  source.S.importStreak(255, '2026-11-30');
  assert.equal(unrelated.S.streak(), 0, 'a different browser receives no global default');
  source.S.load();
  assert.equal(source.S.streak(), 255, 'reload reads the saved starting total');
  assert.deepEqual(clone(source.S.snapshot().settings.streakCarry), { days: 255, through: '2026-11-30' });

  linked.S.merge(clone(source.S.snapshot()));
  linked.S.merge(clone(source.S.snapshot()));
  assert.equal(linked.S.streak(), 255, 'repeated sync never adds the import twice');
  assert.deepEqual(clone(linked.S.days), {}, 'sync does not invent daily reviews');

  const restored = device();
  restored.S.importData(JSON.parse(source.S.exportData()));
  assert.equal(restored.S.streak(), 255);
  restored.at('2026-12-01');
  reviewed(restored.S, '2026-12-01');
  assert.equal(restored.S.streak(), 256);

  source.at('2026-11-30', 2);
  source.S.set({ streakCarry: null });
  linked.S.merge(clone(source.S.snapshot()));
  assert.equal(linked.S.streak(), 0, 'an explicit removal syncs using the existing settings timestamp');
  assert.equal(unrelated.S.streak(), 0);
});

test('calendar boundaries use each device clock without replacing Node Date', () => {
  const NodeDate = Date;
  const a = device('2026-12-31');
  const b = device('2026-11-30');
  assert.equal(a.S.importStreak(255, '2026-12-31'), true);
  a.at('2027-01-01');
  reviewed(a.S, '2027-01-01');
  assert.equal(a.S.streak(), 256);
  assert.equal(b.S.dayKey(), '2026-11-30', 'advancing another VM does not move this device clock');
  assert.equal(Date, NodeDate);

  const leap = device('2024-02-28');
  leap.S.importStreak(10, '2024-02-28');
  leap.at('2024-02-29');
  reviewed(leap.S, '2024-02-29');
  leap.at('2024-03-01');
  reviewed(leap.S, '2024-03-01');
  assert.equal(leap.S.streak(), 12);
});
