import { Capacitor, CapacitorHttp } from '@capacitor/core';

const endpoint = '/api/transactions';

async function apiResponse(path, { method = 'GET', data, signal } = {}) {
  const headers = data ? { 'Content-Type': 'application/json' } : undefined;
  if (!Capacitor.isNativePlatform()) {
    const response = await fetch(path, {
      method, signal: signal ?? AbortSignal.timeout(15000), headers,
      body: data ? JSON.stringify(data) : undefined,
    });
    return { status: response.status, read: () => response.json() };
  }

  const origin = __SPENDFOLIO_MOBILE_API_ORIGIN__;
  if (!origin) throw new Error('The Spendfolio server is missing from this app build.');
  if (signal?.aborted) throw new DOMException('The request was aborted.', 'AbortError');
  let response;
  try {
    response = await CapacitorHttp.request({
      url: origin + path, method, data, headers, responseType: 'json',
      connectTimeout: 8000, readTimeout: 12000, disableRedirects: true,
    });
  } catch {
    throw new Error('Could not reach the Spendfolio server. Check your connection and refresh before retrying a change.');
  }
  if (signal?.aborted) throw new DOMException('The request was aborted.', 'AbortError');
  return { status: response.status, read: () => response.data };
}
export const defaultCurrency = 'LKR';
export const amountScale = 10_000;
const currencyNames = new Intl.DisplayNames(['en'], { type: 'currency' });
const moneyFormatters = new Map();

export const currencyLabel = (code) => {
  const name = currencyNames.of(code);
  return name === code ? code : `${code} · ${name}`;
};

export const currencyOf = (row) => row?.currency ?? defaultCurrency;
const dateFormatter = new Intl.DateTimeFormat('en-LK', {
  day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
});

export const amountUnits = (amount) => Math.round(Number(amount) * amountScale);

export function money(units, currency, digits) {
  if (!moneyFormatters.has(currency)) {
    moneyFormatters.set(currency, new Intl.NumberFormat('en-LK', {
      style: 'currency', currency, currencyDisplay: 'code',
      minimumFractionDigits: digits, maximumFractionDigits: digits,
    }));
  }
  return moneyFormatters.get(currency).format(units / amountScale);
}

export async function loadCurrencies(signal) {
  const { status, read } = await apiResponse(`${endpoint}/currencies`, { signal });
  if (status !== 200) throw new Error('Could not load currencies.');
  return read();
}
export const dateLabel = (date) => dateFormatter.format(new Date(`${date}T00:00:00Z`));
export const today = () => {
  const date = new Date();
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((part) => String(part).padStart(2, '0')).join('-');
};

export async function request({ method = 'GET', id, data, signal } = {}) {
  const { status, read } = await apiResponse(id == null ? endpoint : `${endpoint}/${id}`, {
    method, signal, data,
  });
  if (status < 200 || status >= 300) {
    if (status === 404 && id != null) throw new Error('This transaction no longer exists. Close this dialog and refresh.');
    throw new Error(method === 'GET' ? 'Could not load transactions.' : 'Could not complete the request. Refresh to check whether it was saved.');
  }
  if (status !== 204) return read();
}

export function totals(rows) {
  let income = 0;
  let expenses = 0;
  for (const row of rows) {
    if (row.type === 'INCOME') income += amountUnits(row.amount);
    else expenses += amountUnits(row.amount);
  }
  return { income, expenses, balance: income - expenses };
}

export function cashFlow(rows) {
  const now = new Date();
  const months = Array.from({ length: 6 }, (_, index) => {
    const date = new Date(now.getFullYear(), now.getMonth() - 5 + index, 1);
    return {
      key: `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`,
      label: date.toLocaleDateString('en-LK', { month: 'short' }),
      income: 0,
      expenses: 0,
    };
  });
  const byMonth = new Map(months.map((month) => [month.key, month]));
  for (const row of rows) {
    const month = byMonth.get(row.date.slice(0, 7));
    if (month) month[row.type === 'INCOME' ? 'income' : 'expenses'] += amountUnits(row.amount);
  }
  return months;
}
