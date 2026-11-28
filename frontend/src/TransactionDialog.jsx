import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { today } from './transactions';

export default function TransactionDialog({ dialog, categories, onClose, onSave }) {
  const ref = useRef(null);
  const saving = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const row = dialog.row;
  const deleting = dialog.mode === 'delete';
  const heading = deleting ? 'Delete transaction?' : row ? 'Edit transaction' : 'New transaction';

  useEffect(() => {
    const element = ref.current;
    element.showModal();
    return () => element.close();
  }, []);

  async function submit(event) {
    event.preventDefault();
    if (saving.current) return;

    const fields = Object.fromEntries(new FormData(event.currentTarget));
    if (!deleting && (!fields.title.trim() || !fields.category.trim())) {
      setError('Enter a name and category.');
      return;
    }
    const data = deleting ? undefined : {
      ...fields,
      title: fields.title.trim(),
      category: fields.category.trim(),
      amount: Number(fields.amount),
      description: fields.description.trim(),
    };
    saving.current = true;
    setBusy(true);
    setError('');
    try {
      await onSave(row?.id, data, deleting);
    } catch (failure) {
      setError(failure.message || 'Could not complete the request.');
      setBusy(false);
      saving.current = false;
    }
  }

  return (
    <dialog ref={ref} aria-labelledby="dialog-title" onCancel={(event) => {
      event.preventDefault();
      if (!saving.current) onClose();
    }}>
      <form onSubmit={submit}>
        <div className="dialog-heading">
          <h2 id="dialog-title">{heading}</h2>
          <button className="icon-button" type="button" aria-label="Close dialog" onClick={onClose} disabled={busy}><X size={20} /></button>
        </div>
        {deleting ? <p className="delete-copy">Remove <strong>{row.title}</strong> from your transaction history? This action is permanent.</p> :
          <div className="form-grid">
            <label className="full">Name<input name="title" defaultValue={row?.title} required maxLength={255} placeholder="e.g. Weekly groceries" /></label>
            <label>Amount (Rs.)<input name="amount" type="number" inputMode="decimal" min="0.01" max="9999999999.99" step="0.01" defaultValue={row?.amount} required /></label>
            <label>Type<select name="type" defaultValue={row?.type ?? 'EXPENSE'}><option value="EXPENSE">Expense</option><option value="INCOME">Income</option></select></label>
            <label>Category<input name="category" list="saved-categories" defaultValue={row?.category} required maxLength={255} placeholder="e.g. Groceries" /></label>
            <datalist id="saved-categories">{categories.map((category) => <option value={category} key={category} />)}</datalist>
            <label>Date<input name="date" type="date" defaultValue={row?.date ?? today()} max="9999-12-31" required /></label>
            <label className="full">Notes <span className="muted">(optional)</span><textarea name="description" rows={3} maxLength={255} defaultValue={row?.description ?? ''} /></label>
          </div>}
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="dialog-actions">
          <button type="button" className="button secondary" onClick={onClose} disabled={busy}>Cancel</button>
          <button className={`button ${deleting ? 'danger' : 'primary'}`} disabled={busy}>{busy ? 'Working…' : deleting ? 'Delete transaction' : 'Save transaction'}</button>
        </div>
      </form>
    </dialog>
  );
}
