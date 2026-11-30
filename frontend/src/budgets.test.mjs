import test from 'node:test';
import assert from 'node:assert/strict';
import { budgetProgress } from './budgets.js';

const now = new Date(2026, 10, 30); // 30 Nov 2026
const expense = (over) => ({ id: 1, title: 'x', amount: 10, currency: 'LKR', type: 'EXPENSE', category: 'Food', date: '2026-11-05', ...over });
const budget = (over) => ({ id: 1, category: 'Food', currency: 'LKR', monthlyLimit: 100, ...over });
const units = (n) => n * 10_000;

test('counts only this month, this currency and expenses in the budget category', () => {
  const [item] = budgetProgress([budget()], [
    expense({ amount: 30 }),
    expense({ amount: 20, category: ' food ' }),            // case and spacing do not matter
    expense({ amount: 500, date: '2026-10-31' }),           // last month
    expense({ amount: 500, date: '2026-12-01' }),           // next month
    expense({ amount: 500, currency: 'USD' }),              // other currency
    expense({ amount: 500, type: 'INCOME' }),               // not spending
    expense({ amount: 500, category: 'Rent' }),             // other category
  ], 'LKR', now);
  assert.equal(item.spent, units(50));
  assert.equal(item.limit, units(100));
  assert.equal(item.remaining, units(50));
  assert.equal(item.ratio, 0.5);
  assert.equal(item.status, 'ok');
});

test('status moves to warn at 80% and over past the limit, but not exactly at the limit', () => {
  const status = (amount) => budgetProgress([budget()], [expense({ amount })], 'LKR', now)[0].status;
  assert.equal(status(79.99), 'ok');
  assert.equal(status(80), 'warn');
  assert.equal(status(100), 'warn');
  assert.equal(status(100.01), 'over');
});

test('over budget reports a negative remainder', () => {
  const [item] = budgetProgress([budget()], [expense({ amount: 130 })], 'LKR', now);
  assert.equal(item.remaining, units(-30));
  assert.equal(item.ratio, 1.3);
});

test('only budgets in the chosen currency are listed, most used first', () => {
  const items = budgetProgress([
    budget({ id: 1, category: 'Food' }),
    budget({ id: 2, category: 'Fun', monthlyLimit: 50 }),
    budget({ id: 3, category: 'Taxi', monthlyLimit: 50 }),
    budget({ id: 4, category: 'Food', currency: 'USD' }),
  ], [expense({ amount: 10 }), expense({ amount: 45, category: 'Fun' })], 'LKR', now);
  assert.deepEqual(items.map((i) => i.budget.category), ['Fun', 'Food', 'Taxi']);
});

test('a budget with no spending yet is untouched', () => {
  const [item] = budgetProgress([budget()], [], 'LKR', now);
  assert.deepEqual([item.spent, item.ratio, item.status], [0, 0, 'ok']);
});
