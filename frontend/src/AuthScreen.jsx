import { useState } from 'react';
import { Wallet } from 'lucide-react';
import { signIn, signUp } from './auth.js';

export default function AuthScreen({ onAuthenticated }) {
  const [mode, setMode] = useState('signin');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const creating = mode === 'signup';

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    const username = String(form.get('username')).trim();
    const password = String(form.get('password'));
    if (creating && password !== form.get('confirm')) {
      setError('The passwords do not match.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      onAuthenticated(await (creating ? signUp : signIn)(username, password));
    } catch (failure) {
      setError(failure.message || 'Could not complete that. Try again.');
      setBusy(false);
    }
  }

  function switchMode() {
    setError('');
    setMode(creating ? 'signin' : 'signup');
  }

  return (
    <main className="auth-page" id="main">
      <div className="auth-card panel">
        <div className="brand auth-brand"><span className="brand-mark"><Wallet size={23} strokeWidth={2.2} /></span><span>Spend<span>folio</span></span></div>
        <h1>{creating ? 'Create your account' : 'Welcome back'}</h1>
        <p className="auth-lead">{creating ? 'Your transactions and budgets stay private to your account.' : 'Sign in to see what came in, what went out, and what’s left.'}</p>
        <form key={mode} onSubmit={submit}>
          <label>Username
            <input name="username" autoComplete="username" autoCapitalize="none" spellCheck={false} required
              minLength={3} maxLength={50} pattern="[A-Za-z0-9._\-]+"
              title="Letters, numbers, dots, dashes and underscores" />
          </label>
          <label>Password
            <input name="password" type="password" required maxLength={72}
              minLength={creating ? 8 : undefined} autoComplete={creating ? 'new-password' : 'current-password'} />
            {creating && <small className="muted-hint">At least 8 characters.</small>}
          </label>
          {creating && <label>Confirm password
            <input name="confirm" type="password" required maxLength={72} autoComplete="new-password" />
          </label>}
          {error && <p className="form-error" role="alert">{error}</p>}
          <button className="button primary" disabled={busy}>{busy ? 'Please wait…' : creating ? 'Create account' : 'Sign in'}</button>
        </form>
        <p className="auth-switch">
          {creating ? 'Already have an account?' : 'New to Spendfolio?'}{' '}
          <button type="button" className="link-button" onClick={switchMode}>{creating ? 'Sign in' : 'Create an account'}</button>
        </p>
      </div>
    </main>
  );
}
