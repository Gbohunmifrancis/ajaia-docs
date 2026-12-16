import { useState, type FormEvent } from 'react';
import { api, errorMessage } from '../lib/api';
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from '../lib/format';
import type { User } from '../lib/types';
import { Avatar } from '../components/Avatar';
import { LogoMark } from '../components/Logo';

export function LoginPage({ onSignedIn }: { onSignedIn: (u: User) => void }) {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent, override?: { email: string; password: string }) {
    e.preventDefault();
    setBusy(true); setError(null);
    try {
      const r = mode === 'signup' && !override
        ? await api<{ user: User }>('/api/auth/signup', { method: 'POST', json: { name, email, password } })
        : await api<{ user: User }>('/api/auth/login', { method: 'POST', json: override ?? { email, password } });
      onSignedIn(r.user);
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  }

  return (
    <div className="login">
      <section className="login-brand" aria-hidden="true">
        <div className="login-logo"><LogoMark size={36} /> <span>Ajaia Docs</span></div>
        <div className="login-sheet">
          <p className="sheet-h">Launch plan</p>
          <p>Goal: ship the <mark>shared editor</mark> to three teams by Friday.</p>
          <p>Owners agree on scope, <mark>then share for review</mark>.</p>
          <div className="sheet-lines"><span /><span /><span className="short" /></div>
        </div>
        <p className="login-tag">Write, import and share the documents your team works on together.</p>
      </section>

      <main className="login-panel">
        <form className="login-form" onSubmit={submit} noValidate>
          <h1>{mode === 'signin' ? 'Sign in' : 'Create an account'}</h1>
          <p className="muted">{mode === 'signin' ? 'Use a demo account below or your own.' : 'Anyone with an account can be shared a document.'}</p>
          {mode === 'signup' && (
            <label className="field">Full name
              <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required />
            </label>
          )}
          <label className="field">Email
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />
          </label>
          <label className="field">Password
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)}
              autoComplete={mode === 'signin' ? 'current-password' : 'new-password'} required minLength={8} />
          </label>
          {error && <p className="form-error" role="alert">{error}</p>}
          <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
            {busy ? 'Please wait…' : mode === 'signin' ? 'Sign in' : 'Create account'}
          </button>
          <p className="switch-mode">
            {mode === 'signin' ? 'New here?' : 'Already have an account?'}{' '}
            <button type="button" className="link-btn" onClick={() => { setMode(mode === 'signin' ? 'signup' : 'signin'); setError(null); }}>
              {mode === 'signin' ? 'Create an account' : 'Sign in'}
            </button>
          </p>
        </form>

        <div className="demo-accounts">
          <h2>Demo accounts</h2>
          <p className="muted">One click signs you in. Password for all three: <code>{DEMO_PASSWORD}</code></p>
          <ul>
            {DEMO_ACCOUNTS.map((a) => (
              <li key={a.email}>
                <button type="button" className="demo-account" disabled={busy}
                  onClick={(e) => submit(e, { email: a.email, password: DEMO_PASSWORD })}>
                  <Avatar name={a.name} color={a.color} size={36} />
                  <span><strong>{a.name}</strong><small>{a.email}</small></span>
                  <em>{a.note}</em>
                </button>
              </li>
            ))}
          </ul>
        </div>
      </main>
    </div>
  );
}
