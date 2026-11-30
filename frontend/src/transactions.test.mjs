import test from 'node:test';
import assert from 'node:assert/strict';
import { categoryBreakdown, toCsv } from './transactions.js';

const now = new Date(2026, 10, 30); // 30 Nov 2026
const row = (over) => ({ id: 1, title: 'x', amount: 10, currency: 'LKR', type: 'EXPENSE', category: 'Food', date: '2026-11-01', ...over });

test('categoryBreakdown groups case-insensitively and ignores income and old months', () => {
  const { total, items } = categoryBreakdown([
    row({ amount: 30 }), row({ category: 'food', amount: 20 }),
    row({ category: 'Rent', amount: 50 }),
    row({ type: 'INCOME', category: 'Salary', amount: 999 }),
    row({ date: '2026-05-31', amount: 500 }),   // before the six-month window
    row({ date: '2026-06-01', category: 'Fun', amount: 5 }), // first day inside it
    row({ date: '2026-12-01', amount: 500 }),   // future month
  ], 5, now);
  assert.equal(total, 105 * 10_000);
  assert.deepEqual(items.map((i) => [i.name, i.units / 10_000]), [['Food', 50], ['Rent', 50], ['Fun', 5]]);
  assert.ok(Math.abs(items.reduce((s, i) => s + i.share, 0) - 1) < 1e-9);
});

test('categoryBreakdown folds the long tail into Other', () => {
  const rows = 'ABCDEFG'.split('').map((c, i) => row({ category: c, amount: 100 - i }));
  const { items } = categoryBreakdown(rows, 3, now);
  assert.deepEqual(items.map((i) => i.name), ['A', 'B', 'C', 'Other']);
  assert.equal(items[3].units / 10_000, 97 + 96 + 95 + 94);
});

test('categoryBreakdown handles no spending', () => {
  assert.deepEqual(categoryBreakdown([], 5, now), { total: 0, items: [] });
});

test('toCsv escapes, neutralises formulas and respects currency decimals', () => {
  const csv = toCsv([
    row({ title: 'He said "hi", ok', description: 'line1\nline2', amount: 12.5 }),
    row({ title: '=HYPERLINK("http://evil")', currency: 'JPY', amount: 1200, type: 'INCOME' }),
  ], { LKR: 2, JPY: 0 });
  const lines = csv.split('\r\n');
  assert.equal(lines[0], 'Date,Type,Title,Category,Currency,Amount,Notes');
  assert.equal(lines[1], '2026-11-01,Expense,"He said ""hi"", ok",Food,LKR,12.50,"line1\nline2"');
  assert.match(lines[2], /^2026-11-01,Income,"'=HYPERLINK\(""http:\/\/evil""\)",Food,JPY,1200,$/);
});
