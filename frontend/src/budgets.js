import { apiResponse, errorMessage } from './api.js';
import { amountUnits, currencyOf } from './transactions.js';

const endpoint = '/api/budgets';

export async function loadBudgets(signal) {
  const { status, read } = await apiResponse(endpoint, { signal });
  if (status !== 200) throw new Error('Could not load budgets.');
  return read();
}

export async function requestBudget({ method = 'GET', id, data, signal } = {}) {
  const { status, read } = await apiResponse(id == null ? endpoint : `${endpoint}/${id}`, { method, data, signal });
  if (status === 204) return;
  if (status < 200 || status >= 300) {
    if (status === 404) throw new Error('This budget no longer exists. Close this dialog and refresh.');
    if (status === 400 || status === 409) throw new Error(await errorMessage(read, 'The server rejected these details.'));
    throw new Error('Could not complete the request. Refresh to check whether it was saved.');
  }
  return read();
}

const monthKey = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;

// How much of each budget this calendar month's expenses have used, most-used first.
// Categories match case-insensitively. Status is "over" past the limit and "warn" from 80%.
export function budgetProgress(budgets, rows, currency, now = new Date()) {
  const month = monthKey(now);
  const spent = new Map();
  for (const row of rows) {
    if (row.type !== 'EXPENSE' || currencyOf(row) !== currency || row.date.slice(0, 7) !== month) continue;
    const key = row.category.trim().toLowerCase();
    spent.set(key, (spent.get(key) ?? 0) + amountUnits(row.amount));
  }
  return budgets
    .filter((budget) => currencyOf(budget) === currency)
    .map((budget) => {
      const limit = amountUnits(budget.monthlyLimit);
      const used = spent.get(budget.category.trim().toLowerCase()) ?? 0;
      const ratio = limit ? used / limit : 0;
      return {
        budget, limit, spent: used, remaining: limit - used, ratio,
        status: used > limit ? 'over' : ratio >= 0.8 ? 'warn' : 'ok',
      };
    })
    .sort((a, b) => b.ratio - a.ratio || a.budget.category.localeCompare(b.budget.category));
}
