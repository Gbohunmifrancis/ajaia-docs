import { useEffect, useRef, useState } from 'react';
import { LogOut, Repeat } from 'lucide-react';
import { useSession } from '../App';
import { api, errorMessage } from '../lib/api';
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from '../lib/format';
import type { User } from '../lib/types';
import { Avatar } from './Avatar';
import { useToast } from './Toast';

/** Avatar menu. Includes one-click switching between demo accounts so reviewers can test sharing. */
export function AccountMenu() {
  const { user, setUser, signOut } = useSession();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc); };
  }, [open]);

  async function switchTo(email: string) {
    try {
      await api('/api/auth/logout', { method: 'POST' });
      const r = await api<{ user: User }>('/api/auth/login', { method: 'POST', json: { email, password: DEMO_PASSWORD } });
      setOpen(false);
      setUser(r.user);
      toast(`Signed in as ${r.user.name}`, 'success');
    } catch (e) { toast(errorMessage(e), 'error'); }
  }

  const others = DEMO_ACCOUNTS.filter((a) => a.email !== user.email);
  return (
    <div className="account" ref={ref}>
      <button type="button" className="avatar-btn" aria-haspopup="menu" aria-expanded={open}
        aria-label={`Account: ${user.name}`} onClick={() => setOpen((o) => !o)}>
        <Avatar name={user.name} color={user.color} size={34} />
      </button>
      {open && (
        <div className="menu account-menu" role="menu">
          <div className="account-id">
            <Avatar name={user.name} color={user.color} size={40} />
            <div><strong>{user.name}</strong><span className="account-id-email">{user.email}</span></div>
          </div>
          <p className="menu-label">Switch demo account</p>
          {others.map((a) => (
            <button key={a.email} type="button" role="menuitem" className="menu-item" onClick={() => switchTo(a.email)}>
              <Repeat size={16} /> <span>{a.name}<small>{a.note}</small></span>
            </button>
          ))}
          <hr />
          <button type="button" role="menuitem" className="menu-item" onClick={() => signOut()}>
            <LogOut size={16} /> <span>Sign out</span>
          </button>
        </div>
      )}
    </div>
  );
}
