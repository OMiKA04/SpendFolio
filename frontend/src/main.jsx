import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  ArrowDownLeft, ArrowUpRight, CalendarDays, ChevronLeft, ChevronRight, CircleAlert,
  LayoutGrid, List, Pencil, Plus, Search, SlidersHorizontal, Trash2, Wallet,
} from 'lucide-react';
import TransactionDialog from './TransactionDialog';
import { cashFlow, cents, dateLabel, money, request, today, totals } from './transactions';
import './style.css';

const emptyFilters = { search: '', type: '', category: '', from: '', to: '' };
const pageSize = 8;
const axisFormatter = new Intl.NumberFormat('en-LK', { notation: 'compact', maximumFractionDigits: 1 });
const pageDate = new Intl.DateTimeFormat('en-LK', { day: 'numeric', month: 'long', year: 'numeric' });

function CashFlow({ rows }) {
  const months = cashFlow(rows);
  const biggest = Math.max(...months.flatMap(({ income, expenses }) => [income, expenses]), 100);
  const magnitude = 10 ** Math.floor(Math.log10(biggest));
  const ceiling = Math.ceil(biggest / magnitude) * magnitude;

  return (
    <section className="panel chart-panel" aria-labelledby="cash-flow">
      <div className="section-heading">
        <div><h2 id="cash-flow">Cash flow</h2><p>Income and expenses over the last six months</p></div>
        <div className="legend"><span><i />Income</span><span><i />Expenses</span></div>
      </div>
      <div className="chart" aria-hidden="true">
        <div className="axis">{[1, .75, .5, .25, 0].map((fraction) => <span key={fraction}>{axisFormatter.format(ceiling * fraction / 100)}</span>)}</div>
        <div className="chart-main">
          <div className="plot">
            {months.map((month) => (
              <div className="bar-group" key={month.key} title={`${month.label}: ${money(month.income)} income, ${money(month.expenses)} expenses`}>
                <i style={{ height: `${month.income / ceiling * 100}%` }} />
                <i style={{ height: `${month.expenses / ceiling * 100}%` }} />
              </div>
            ))}
          </div>
          <div className="month-labels">{months.map(({ key, label }) => <span key={key}>{label}</span>)}</div>
        </div>
      </div>
      <ul className="sr-only" aria-label="Monthly cash flow in rupees">
        {months.map(({ key, label, income, expenses }) => <li key={key}>{label}: {money(income)} income, {money(expenses)} expenses</li>)}
      </ul>
    </section>
  );
}

function TransactionTable({ rows, filters, updateFilters, categories, openDialog, view, navigate }) {
  const [page, setPage] = useState(1);
  const [showDates, setShowDates] = useState(false);
  const search = filters.search.trim().toLowerCase();
  const invalidDates = filters.from && filters.to && filters.from > filters.to;
  const filtered = rows.filter((row) =>
    (!search || [row.title, row.category, row.description].some((field) => field?.toLowerCase().includes(search))) &&
    (!filters.type || row.type === filters.type) &&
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
              const income = row.type === 'INCOME';
              const Direction = income ? ArrowDownLeft : ArrowUpRight;
              return (
                <tr key={row.id}>
                  <td><div className="row-title"><span className={`row-icon ${income ? 'income' : 'expense'}`}><Direction size={17} aria-hidden="true" /></span><div><strong>{row.title}</strong>{row.description && <small>{row.description}</small>}</div></div></td>
                  <td className="category-cell"><span className="category">{row.category}</span></td>
                  <td className="date">{dateLabel(row.date)}</td>
                  <td className={`amount ${income ? 'positive' : ''}`}>{money(cents(row.amount) * (income ? 1 : -1))}</td>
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

function App() {
  const [view, setView] = useState(currentView);
  const [rows, setRows] = useState([]);
  const [filters, setFilters] = useState(emptyFilters);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [dialog, setDialog] = useState(null);
  const [status, setStatus] = useState('');

  useEffect(() => {
    const onHashChange = () => setView(currentView());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    request({ signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]) })
      .then((data) => {
        if (!Array.isArray(data)) throw new Error('Unexpected response');
        if (!controller.signal.aborted) setRows(data);
      })
      .catch(() => {
        if (!controller.signal.aborted) setLoadError('We couldn’t load your transactions. Check that the server is running and try again.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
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
    setDialog(null);
    setStatus(deleting ? 'Transaction deleted.' : id == null ? 'Transaction added.' : 'Transaction updated.');
  }

  const ordered = [...rows].sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
  const categories = [...new Map(rows.map(({ category }) => [category.toLowerCase(), category])).values()].sort((a, b) => a.localeCompare(b));
  const overview = view === 'overview';
  const summary = totals(rows);

  return (
    <div className="shell">
      <a className="skip" href="#main" onClick={(event) => {
        event.preventDefault();
        document.getElementById('main').focus();
      }}>Skip to main content</a>
      <aside className="sidebar">
        <div className="brand"><span className="brand-mark"><Wallet size={23} strokeWidth={2.2} /></span><span>Rupee<span>Flow</span></span></div>
        <nav aria-label="Main navigation">
          <a href="#overview" aria-current={overview ? 'page' : undefined} onClick={(event) => { event.preventDefault(); navigate('overview'); }}><LayoutGrid size={19} /> Overview</a>
          <a href="#transactions" aria-current={!overview ? 'page' : undefined} onClick={(event) => { event.preventDefault(); navigate('transactions'); }}><List size={20} /> Transactions</a>
        </nav>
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
              <section className="summary" aria-label="All-time totals">
                {[
                  ['Total balance', summary.balance, Wallet, 'balance-card'],
                  ['Total income', summary.income, ArrowDownLeft, 'income-card'],
                  ['Total expenses', summary.expenses, ArrowUpRight, 'expense-card'],
                ].map(([label, value, Icon, style]) => (
                  <article className={`summary-card ${style}`} key={label}>
                    <div className="summary-label"><span>{label}</span><span className="summary-icon"><Icon size={20} aria-hidden="true" /></span></div>
                    <strong>{money(value)}</strong><span className="summary-period">All time</span>
                  </article>
                ))}
              </section>
              <CashFlow rows={ordered} />
            </>}
            <TransactionTable key={view} rows={ordered} filters={overview ? emptyFilters : filters} updateFilters={setFilters}
              categories={categories} openDialog={(next) => { setStatus(''); setDialog(next); }} view={view} navigate={navigate} />
          </>}
      </main>
      {dialog && <TransactionDialog dialog={dialog} categories={categories} onClose={() => setDialog(null)} onSave={save} />}
    </div>
  );
}

createRoot(document.getElementById('root')).render(<App />);
