import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { amountUnits, money } from './transactions.js';

export default function BudgetDialog({ dialog, categories, currency, digits, onClose, onSave }) {
  const ref = useRef(null);
  const saving = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const budget = dialog.budget;
  const deleting = dialog.mode === 'delete';
  const budgetCurrency = budget?.currency ?? currency;
  const decimalPlaces = digits[budgetCurrency] ?? 2;
  const step = (10 ** -decimalPlaces).toFixed(decimalPlaces);
  const max = decimalPlaces ? `9999999999.${'9'.repeat(decimalPlaces)}` : '9999999999';
  const heading = deleting ? 'Delete budget?' : budget ? 'Edit budget' : 'New budget';

  useEffect(() => {
    const element = ref.current;
    element.showModal();
    return () => element.close();
  }, []);

  async function submit(event) {
    event.preventDefault();
    if (saving.current) return;

    const fields = Object.fromEntries(new FormData(event.currentTarget));
    if (!deleting && !fields.category.trim()) {
      setError('Enter a category.');
      return;
    }
    const data = deleting ? undefined : {
      category: fields.category.trim(),
      currency: budgetCurrency,
      monthlyLimit: fields.monthlyLimit,
    };
    saving.current = true;
    setBusy(true);
    setError('');
    try {
      await onSave(budget?.id, data, deleting);
    } catch (failure) {
      setError(failure.message || 'Could not complete the request.');
      setBusy(false);
      saving.current = false;
    }
  }

  return (
    <dialog ref={ref} aria-labelledby="budget-dialog-title" onCancel={(event) => {
      event.preventDefault();
      if (!saving.current) onClose();
    }}>
      <form onSubmit={submit}>
        <div className="dialog-heading">
          <h2 id="budget-dialog-title">{heading}</h2>
          <button className="icon-button" type="button" aria-label="Close dialog" onClick={onClose} disabled={busy}><X size={20} /></button>
        </div>
        {deleting ? <p className="delete-copy">Remove the <strong>{budget.category}</strong> budget of {money(amountUnits(budget.monthlyLimit), budgetCurrency, decimalPlaces)} a month? Your transactions are not affected.</p> :
          <div className="form-grid">
            <label>Category<input name="category" list="budget-categories" defaultValue={budget?.category} required maxLength={255} placeholder="e.g. Groceries" /></label>
            <datalist id="budget-categories">{categories.map((category) => <option value={category} key={category} />)}</datalist>
            <label>Monthly limit ({budgetCurrency})<input name="monthlyLimit" type="number" inputMode="decimal" min={step} max={max} step={step} defaultValue={budget?.monthlyLimit} required /></label>
            <p className="full dialog-hint">Counts expenses in this category, in {budgetCurrency}, from the 1st of each month.</p>
          </div>}
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="dialog-actions">
          <button type="button" className="button secondary" onClick={onClose} disabled={busy}>Cancel</button>
          <button className={`button ${deleting ? 'danger' : 'primary'}`} disabled={busy}>{busy ? 'Working…' : deleting ? 'Delete budget' : 'Save budget'}</button>
        </div>
      </form>
    </dialog>
  );
}
