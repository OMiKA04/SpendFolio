import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Capacitor } from '@capacitor/core';
import {
  ArrowDownLeft, ArrowUpRight, CalendarDays, ChevronLeft, ChevronRight, CircleAlert, Download,
  LayoutGrid, List, LogOut, Pencil, Plus, Search, SlidersHorizontal, Trash2, Wallet,
} from 'lucide-react';
import AuthScreen from './AuthScreen';
import BudgetDialog from './BudgetDialog';
import TransactionDialog from './TransactionDialog';
import { getToken, setUnauthorizedHandler } from './api.js';
import { currentUser, signOut } from './auth.js';
import { budgetProgress, loadBudgets, requestBudget } from './budgets.js';
import {
  amountScale, amountUnits, cashFlow, categoryBreakdown, currencyLabel, currencyOf, dateLabel,
  defaultCurrency, downloadCsv, loadCurrencies, money, request, today, totals,
} from './transactions';
import './style.css';

const emptyFilters = { search: '', type: '', category: '', currency: '', from: '', to: '' };
const pageSize = 8;
const axisFormatter = new Intl.NumberFormat('en-LK', { notation: 'compact', maximumFractionDigits: 1 });
const pageDate = new Intl.DateTimeFormat('en-LK', { day: 'numeric', month: 'long', year: 'numeric' });
// Blob downloads are not supported inside the native app webviews.
const canExport = !Capacitor.isNativePlatform();

function CashFlow({ rows, currency, format }) {
  const months = cashFlow(rows);
  const biggest = Math.max(...months.flatMap(({ income, expenses }) => [income, expenses]), 1);
  const magnitude = 10 ** Math.floor(Math.log10(biggest));
  const ceiling = Math.ceil(biggest / magnitude) * magnitude;

  return (
    <section className="panel chart-panel" aria-labelledby="cash-flow">
      <div className="section-heading">
        <div><h2 id="cash-flow">Cash flow</h2><p>Income and expenses over the last six months in {currency}</p></div>
        <div className="legend"><span><i />Income</span><span><i />Expenses</span></div>
      </div>
      <div className="chart" aria-hidden="true">
        <div className="axis">{[1, .75, .5, .25, 0].map((fraction) => <span key={fraction}>{axisFormatter.format(ceiling * fraction / amountScale)}</span>)}</div>
        <div className="chart-main">
          <div className="plot">
            {months.map((month) => (
              <div className="bar-group" key={month.key} title={`${month.label}: ${format(month.income)} income, ${format(month.expenses)} expenses`}>
                <i style={{ height: `${month.income / ceiling * 100}%` }} />
                <i style={{ height: `${month.expenses / ceiling * 100}%` }} />
              </div>
            ))}
          </div>
          <div className="month-labels">{months.map(({ key, label }) => <span key={key}>{label}</span>)}</div>
        </div>
      </div>
      <ul className="sr-only" aria-label={`Monthly cash flow in ${currency}`}>
        {months.map(({ key, label, income, expenses }) => <li key={key}>{label}: {format(income)} income, {format(expenses)} expenses</li>)}
      </ul>
    </section>
  );
}

function CategoryBreakdown({ rows, currency, format }) {
  const { total, items } = categoryBreakdown(rows);
  const percent = (share) => share < 0.01 ? '<1%' : `${Math.round(share * 100)}%`;

  return (
    <section className="panel" aria-labelledby="category-breakdown">
      <div className="section-heading">
        <div><h2 id="category-breakdown">Spending by category</h2><p>Where your {currency} expenses went over the last six months</p></div>
        {total > 0 && <strong className="breakdown-total">{format(total)}</strong>}
      </div>
      {items.length > 0 ? (
        <ul className="breakdown">
          {items.map((item, index) => (
            <li key={`${item.name}-${index}`}>
              <div className="breakdown-label"><span>{item.name}</span><span>{format(item.units)} · {percent(item.share)}</span></div>
              <div className="breakdown-bar" aria-hidden="true"><i style={{ width: `${item.share * 100}%` }} /></div>
            </li>
          ))}
        </ul>
      ) : <p className="breakdown-empty">No {currency} expenses in this period.</p>}
    </section>
  );
}

function BudgetPanel({ items, currency, format, openDialog }) {
  const percent = (ratio) => `${Math.round(ratio * 100)}%`;

  return (
    <section className="panel" aria-labelledby="budgets-heading">
      <div className="section-heading">
        <div><h2 id="budgets-heading">Budgets</h2><p>Your {currency} spending limits for this month</p></div>
        <button className="button secondary" onClick={() => openDialog({ mode: 'add' })}><Plus size={16} aria-hidden="true" /> Add budget</button>
      </div>
      {items.length > 0 ? (
        <ul className="budgets">
          {items.map(({ budget, limit, spent, remaining, ratio, status }) => (
            <li key={budget.id}>
              <div className="budget-top">
                <strong>{budget.category}</strong>
                <span className={`budget-state ${status}`}>{status === 'over' ? `${format(spent - limit)} over budget` : `${format(remaining)} left`}</span>
              </div>
              <div className="budget-bar" role="progressbar" aria-label={`${budget.category} budget used`}
                aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, Math.round(ratio * 100))}>
                <i className={status} style={{ width: `${Math.min(100, ratio * 100)}%` }} />
              </div>
              <div className="budget-bottom">
                <span>{format(spent)} of {format(limit)} · {percent(ratio)}</span>
                <div className="row-actions">
                  <button className="icon-button" title="Edit budget" aria-label={`Edit ${budget.category} budget`} onClick={() => openDialog({ mode: 'edit', budget })}><Pencil size={16} /></button>
                  <button className="icon-button delete" title="Delete budget" aria-label={`Delete ${budget.category} budget`} onClick={() => openDialog({ mode: 'delete', budget })}><Trash2 size={16} /></button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      ) : <p className="breakdown-empty">No {currency} budgets yet. Set a monthly limit for a category such as Groceries and track it here.</p>}
    </section>
  );
}

function TransactionTable({ rows, filters, updateFilters, categories, usedCurrencies, digits, openDialog, view, navigate }) {
  const [page, setPage] = useState(1);
  const [showDates, setShowDates] = useState(false);
  const search = filters.search.trim().toLowerCase();
  const invalidDates = filters.from && filters.to && filters.from > filters.to;
  const filtered = rows.filter((row) =>
    (!search || [row.title, row.category, row.description].some((field) => field?.toLowerCase().includes(search))) &&
    (!filters.type || row.type === filters.type) &&
    (!filters.currency || currencyOf(row) === filters.currency) &&
    (!filters.category || row.category.toLowerCase() === filters.category.toLowerCase()) &&
    (!filters.from || row.date >= filters.from) &&
    (!filters.to || row.date <= filters.to));
  const overview = view === 'overview';
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const offset = overview ? 0 : (currentPage - 1) * pageSize;
  const visible = filtered.slice(offset, offset + (overview ? 5 : pageSize));

  function change(name, value) {
    setPage(1);
    updateFilters({ ...filters, [name]: value });
  }

  function clear() {
    setPage(1);
    updateFilters(emptyFilters);
  }

  return (
    <section className="panel transaction-panel" aria-labelledby="transaction-heading">
      <div className="section-heading">
        <div><h2 id="transaction-heading">{overview ? 'Recent transactions' : 'All transactions'}</h2>
          <p>{overview ? 'Your latest income and expenses' : 'Search and manage your transaction history'}</p></div>
        {overview && <button className="button secondary" onClick={() => navigate('transactions')}>View all</button>}
        {!overview && canExport && <button className="button secondary" disabled={filtered.length === 0} onClick={() => downloadCsv(filtered, digits)}><Download size={16} aria-hidden="true" /> Export CSV</button>}
      </div>
      {!overview && (
        <div className="filters">
          <div className="filter-row">
            <label className="search"><Search size={17} /><span className="sr-only">Search transactions</span>
              <input type="search" placeholder="Search transactions" value={filters.search} onChange={(event) => change('search', event.target.value)} />
            </label>
            <select aria-label="Transaction type" value={filters.type} onChange={(event) => change('type', event.target.value)}>
              <option value="">All types</option><option value="INCOME">Income</option><option value="EXPENSE">Expense</option>
            </select>
            <select aria-label="Category" value={filters.category} onChange={(event) => change('category', event.target.value)}>
              <option value="">All categories</option>
              {categories.map((category) => <option key={category}>{category}</option>)}
            </select>
            <select aria-label="Filter by currency" value={filters.currency} onChange={(event) => change('currency', event.target.value)}>
              <option value="">All currencies</option>
              {usedCurrencies.map((code) => <option key={code}>{code}</option>)}
            </select>
            <button className="button secondary" aria-expanded={showDates} aria-controls={showDates ? 'date-filters' : undefined} onClick={() => setShowDates(!showDates)}><SlidersHorizontal size={16} /> Date range</button>
            {Object.values(filters).some(Boolean) && <button className="button subtle" onClick={clear}>Clear filters</button>}
          </div>
          {showDates && <div className="date-filters" id="date-filters">
            <label>Start date<input type="date" value={filters.from} onInput={(event) => change('from', event.target.value)} /></label>
            <label>End date<input type="date" value={filters.to} onInput={(event) => change('to', event.target.value)} /></label>
          </div>}
          {invalidDates && <p className="form-error" role="alert">End date must be on or after the start date.</p>}
        </div>
      )}
      {visible.length > 0 ? (
        <div className="table-scroll" tabIndex={0} role="region" aria-label="Transaction list">
          <table>
            <thead><tr><th scope="col">Transaction</th><th scope="col">Category</th><th scope="col">Date</th><th scope="col" className="amount">Amount</th><th scope="col"><span className="sr-only">Actions</span></th></tr></thead>
            <tbody>{visible.map((row) => {
              const currency = currencyOf(row);
              const income = row.type === 'INCOME';
              const Direction = income ? ArrowDownLeft : ArrowUpRight;
              return (
                <tr key={row.id}>
                  <td><div className="row-title"><span className={`row-icon ${income ? 'income' : 'expense'}`}><Direction size={17} aria-hidden="true" /></span><div><strong>{row.title}</strong>{row.description && <small>{row.description}</small>}</div></div></td>
                  <td className="category-cell"><span className="category">{row.category}</span></td>
                  <td className="date">{dateLabel(row.date)}</td>
                  <td className={`amount ${income ? 'positive' : ''}`}>{money(amountUnits(row.amount) * (income ? 1 : -1), currency, digits[currency])}</td>
                  <td><div className="row-actions">
                    <button className="icon-button" title="Edit transaction" aria-label={`Edit ${row.title}`} onClick={() => openDialog({ mode: 'edit', row })}><Pencil size={16} /></button>
                    <button className="icon-button delete" title="Delete transaction" aria-label={`Delete ${row.title}`} onClick={() => openDialog({ mode: 'delete', row })}><Trash2 size={16} /></button>
                  </div></td>
                </tr>
              );
            })}</tbody>
          </table>
        </div>
      ) : <div className="empty"><Wallet size={25} /><h3>{rows.length ? 'No matching transactions' : 'No transactions yet'}</h3><p>{rows.length ? 'Try a different search or clear your filters.' : 'Add an income or expense to start tracking your money.'}</p>
        <button className="button secondary" onClick={rows.length ? clear : () => openDialog({ mode: 'add' })}>{rows.length ? 'Clear filters' : 'Add a transaction'}</button>
      </div>}
      {!overview && filtered.length > 0 && <div className="pagination">
        <span>Showing {offset + 1}–{offset + visible.length} of {filtered.length}</span>
        <div><button className="icon-button" aria-label="Previous page" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}><ChevronLeft size={18} /></button>
          <button className="icon-button" aria-label="Next page" disabled={currentPage === pageCount} onClick={() => setPage(currentPage + 1)}><ChevronRight size={18} /></button></div>
      </div>}
    </section>
  );
}

const currentView = () => window.location.hash === '#transactions' ? 'transactions' : 'overview';

function App({ username, onSignOut }) {
  const [view, setView] = useState(currentView);
  const [rows, setRows] = useState([]);
  const [digits, setDigits] = useState({});
  const [summaryCurrency, setSummaryCurrency] = useState(null);
  const [filters, setFilters] = useState(emptyFilters);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [dialog, setDialog] = useState(null);
  const [budgets, setBudgets] = useState([]);
  const [budgetDialog, setBudgetDialog] = useState(null);
  const [status, setStatus] = useState('');

  useEffect(() => {
    const onHashChange = () => setView(currentView());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const timeout = setTimeout(() => {
      setLoadError('The Spendfolio server took too long to respond. Check your connection and try again.');
      setLoading(false);
      controller.abort();
    }, 15000);
    Promise.all([request({ signal }), loadCurrencies(signal), loadBudgets(signal)])
      .then(([data, currencies, savedBudgets]) => {
        if (!Array.isArray(data) || !Array.isArray(savedBudgets) || !Number.isInteger(currencies[defaultCurrency])) {
          throw new Error('Unexpected response');
        }
        if (!controller.signal.aborted) {
          setRows(data);
          setDigits(currencies);
          setBudgets(savedBudgets);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setLoadError('We couldn’t load your transactions. Check your connection and try again.');
      })
      .finally(() => {
        clearTimeout(timeout);
        if (!signal.aborted) setLoading(false);
      });
    return () => {
      clearTimeout(timeout);
      controller.abort();
    };
  }, [attempt]);

  function navigate(next) {
    window.location.hash = next;
    setView(next);
    window.scrollTo(0, 0);
  }

  async function save(id, data, deleting) {
    const method = deleting ? 'DELETE' : id == null ? 'POST' : 'PUT';
    const saved = await request({ method, id, data }).catch((error) => {
      if (error instanceof TypeError || error.name === 'TimeoutError') {
        throw new Error('The server did not respond. Refresh to check whether your change was saved.');
      }
      throw error;
    });
    setRows((previous) => deleting ? previous.filter((row) => row.id !== id) :
      id == null ? [...previous, saved] : previous.map((row) => row.id === id ? saved : row));
    if (!deleting && (id == null || currencyOf(dialog?.row) !== currencyOf(saved))) {
      setSummaryCurrency(currencyOf(saved));
    }
    setDialog(null);
    setStatus(deleting ? 'Transaction deleted.' : id == null ? 'Transaction added.' : 'Transaction updated.');
  }

  async function saveBudget(id, data, deleting) {
    const method = deleting ? 'DELETE' : id == null ? 'POST' : 'PUT';
    const saved = await requestBudget({ method, id, data }).catch((error) => {
      if (error instanceof TypeError || error.name === 'TimeoutError') {
        throw new Error('The server did not respond. Refresh to check whether your change was saved.');
      }
      throw error;
    });
    setBudgets((previous) => deleting ? previous.filter((budget) => budget.id !== id) :
      id == null ? [...previous, saved] : previous.map((budget) => budget.id === id ? saved : budget));
    setBudgetDialog(null);
    setStatus(deleting ? 'Budget deleted.' : id == null ? 'Budget added.' : 'Budget updated.');
  }

  const ordered = [...rows].sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
  const categories = [...new Map(rows.map(({ category }) => [category.toLowerCase(), category])).values()].sort((a, b) => a.localeCompare(b));
  const overview = view === 'overview';
  const usedCurrencies = [...new Set(rows.map(currencyOf))].sort();
  const overviewCurrencies = Object.keys(digits).sort();
  const activeCurrency = summaryCurrency
    ?? (usedCurrencies.includes(defaultCurrency) ? defaultCurrency : usedCurrencies[0])
    ?? defaultCurrency;
  const currencyRows = rows.filter((row) => currencyOf(row) === activeCurrency);
  const summary = totals(currencyRows);
  const format = (units) => money(units, activeCurrency, digits[activeCurrency]);
  const budgetItems = budgetProgress(budgets, rows, activeCurrency);

  return (
    <div className="shell">
      <a className="skip" href="#main" onClick={(event) => {
        event.preventDefault();
        document.getElementById('main').focus();
      }}>Skip to main content</a>
      <aside className="sidebar">
        <div className="brand"><span className="brand-mark"><Wallet size={23} strokeWidth={2.2} /></span><span>Spend<span>folio</span></span></div>
        <nav aria-label="Main navigation">
          <a href="#overview" aria-current={overview ? 'page' : undefined} onClick={(event) => { event.preventDefault(); navigate('overview'); }}><LayoutGrid size={19} /> Overview</a>
          <a href="#transactions" aria-current={!overview ? 'page' : undefined} onClick={(event) => { event.preventDefault(); navigate('transactions'); }}><List size={20} /> Transactions</a>
        </nav>
        <div className="account">
          <span className="account-name" title={username}>{username}</span>
          <button className="account-signout" onClick={onSignOut}><LogOut size={17} aria-hidden="true" /> Sign out</button>
        </div>
      </aside>
      <main id="main" tabIndex={-1}>
        <header className="page-header">
          <div className="header-copy">
            <span className="today"><CalendarDays size={15} /><time dateTime={today()}>{pageDate.format(new Date())}</time></span>
            <h1>{overview ? 'Overview' : 'Transactions'}</h1>
            <p>{overview ? 'See what came in, what went out, and what’s left.' : 'Review and organize your income and expenses.'}</p>
          </div>
          <button className="button primary" disabled={loading || Boolean(loadError)} onClick={() => { setStatus(''); setDialog({ mode: 'add' }); }}><Plus size={19} /> New transaction</button>
        </header>
        <div role="status" className={status ? 'notice' : 'sr-only'}>{status}</div>
        {loading ? <div className="panel state" role="status">Loading your transactions…</div>
          : loadError ? <div className="panel state"><CircleAlert size={24} /><p role="alert">{loadError}</p><button className="button secondary" onClick={() => { setLoadError(''); setLoading(true); setAttempt(attempt + 1); }}>Try again</button></div>
          : <>
            {overview && <>
              <div className="overview-currency">
                <label>Dashboard currency
                  <select value={activeCurrency} onChange={(event) => setSummaryCurrency(event.target.value)}>
                    {overviewCurrencies.map((code) => <option key={code} value={code}>{currencyLabel(code)}</option>)}
                  </select>
                </label>
              </div>
              <section className="summary" aria-label={`All-time totals in ${activeCurrency}`}>
                {[
                  ['Total balance', summary.balance, Wallet, 'balance-card'],
                  ['Total income', summary.income, ArrowDownLeft, 'income-card'],
                  ['Total expenses', summary.expenses, ArrowUpRight, 'expense-card'],
                ].map(([label, value, Icon, style]) => (
                  <article className={`summary-card ${style}`} key={label}>
                    <div className="summary-label"><span>{label}</span><span className="summary-icon"><Icon size={20} aria-hidden="true" /></span></div>
                    <strong>{format(value)}</strong><span className="summary-period">All time</span>
                  </article>
                ))}
              </section>
              <CashFlow rows={currencyRows} currency={activeCurrency} format={format} />
              <BudgetPanel items={budgetItems} currency={activeCurrency} format={format}
                openDialog={(next) => { setStatus(''); setBudgetDialog(next); }} />
              <CategoryBreakdown rows={currencyRows} currency={activeCurrency} format={format} />
            </>}
            <TransactionTable key={view} rows={ordered} filters={overview ? emptyFilters : filters} updateFilters={setFilters}
              categories={categories} usedCurrencies={usedCurrencies} digits={digits} openDialog={(next) => { setStatus(''); setDialog(next); }} view={view} navigate={navigate} />
          </>}
      </main>
      {dialog && <TransactionDialog dialog={dialog} categories={categories} currencies={digits} initialCurrency={activeCurrency} onClose={() => setDialog(null)} onSave={save} />}
      {budgetDialog && <BudgetDialog dialog={budgetDialog} categories={categories} currency={activeCurrency} digits={digits} onClose={() => setBudgetDialog(null)} onSave={saveBudget} />}
    </div>
  );
}

// Decides what to show: the sign-in screen, or the dashboard for the signed-in user.
function Root() {
  // 'checking' while a saved token is validated, 'error' if the server is unreachable.
  const [session, setSession] = useState(() => Boolean(getToken()) ? 'checking' : 'out');

  useEffect(() => {
    setUnauthorizedHandler(() => setSession('out'));
  }, []);

  useEffect(() => {
    if (session !== 'checking') return;
    const controller = new AbortController();
    currentUser(controller.signal)
      .then((username) => { if (!controller.signal.aborted) setSession(username ? { username } : 'out'); })
      .catch(() => { if (!controller.signal.aborted) setSession('error'); });
    return () => controller.abort();
  }, [session]);

  if (session === 'out') return <AuthScreen onAuthenticated={(username) => setSession({ username })} />;
  if (session === 'checking') return <main className="auth-page" id="main"><div className="panel state" role="status">Checking your session…</div></main>;
  if (session === 'error') {
    return (
      <main className="auth-page" id="main">
        <div className="panel state"><CircleAlert size={24} /><p role="alert">We couldn’t reach the Spendfolio server. Check your connection and try again.</p>
          <button className="button secondary" onClick={() => setSession('checking')}>Try again</button></div>
      </main>
    );
  }
  // Keyed by user so nothing from one account can linger on screen after signing in as another.
  return <App key={session.username} username={session.username} onSignOut={async () => { await signOut(); setSession('out'); }} />;
}

createRoot(document.getElementById('root')).render(<Root />);
