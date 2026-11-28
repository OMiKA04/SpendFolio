const endpoint = '/api/transactions';
const moneyFormatter = new Intl.NumberFormat('en-LK', {
  style: 'decimal', minimumFractionDigits: 2, maximumFractionDigits: 2,
});
const dateFormatter = new Intl.DateTimeFormat('en-LK', {
  day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
});

export const cents = (amount) => Math.round(Number(amount) * 100);
export const money = (amount) => `${amount < 0 ? '−' : ''}Rs. ${moneyFormatter.format(Math.abs(amount) / 100)}`;
export const dateLabel = (date) => dateFormatter.format(new Date(`${date}T00:00:00Z`));
export const today = () => {
  const date = new Date();
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((part) => String(part).padStart(2, '0')).join('-');
};

export async function request({ method = 'GET', id, data, signal } = {}) {
  const response = await fetch(id == null ? endpoint : `${endpoint}/${id}`, {
    method,
    signal: signal ?? AbortSignal.timeout(15000),
    headers: data ? { 'Content-Type': 'application/json' } : undefined,
    body: data ? JSON.stringify(data) : undefined,
  });
  if (!response.ok) {
    if (response.status === 404 && id != null) throw new Error('This transaction no longer exists. Close this dialog and refresh.');
    throw new Error(method === 'GET' ? 'Could not load transactions.' : 'Could not complete the request. Refresh to check whether it was saved.');
  }
  if (response.status !== 204) return response.json();
}

export function totals(rows) {
  let income = 0;
  let expenses = 0;
  for (const row of rows) {
    if (row.type === 'INCOME') income += cents(row.amount);
    else expenses += cents(row.amount);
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
    if (month) month[row.type === 'INCOME' ? 'income' : 'expenses'] += cents(row.amount);
  }
  return months;
}
