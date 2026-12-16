import { useEffect, useState, type FormEvent } from 'react';
import { Check, Link2, X } from 'lucide-react';
import { useSession } from '../App';
import { api, errorMessage } from '../lib/api';
import type { DocFull, Role, User } from '../lib/types';
import { Avatar } from '../components/Avatar';
import { Modal } from '../components/Modal';
import { useToast } from '../components/Toast';

export function ShareDialog({ doc, onClose, onChange }: {
  doc: DocFull; onClose: () => void; onChange: (d: DocFull) => void;
}) {
  const { user } = useSession();
  const toast = useToast();
  const isOwner = doc.access === 'owner';
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<Role>('editor');
  const [suggestions, setSuggestions] = useState<User[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!isOwner || email.trim().length < 1) { setSuggestions([]); return; }
    const t = window.setTimeout(() => {
      api<{ users: User[] }>(`/api/users?q=${encodeURIComponent(email.trim())}`)
        .then((r) => setSuggestions(r.users.filter((u) => u.id !== doc.owner.id && !doc.shares.some((s) => s.id === u.id))))
        .catch(() => setSuggestions([]));
    }, 150);
    return () => window.clearTimeout(t);
  }, [email, isOwner, doc]);

  async function share(e?: FormEvent, target = email) {
    e?.preventDefault();
    if (!target.trim()) return setError('Enter the email of the person to share with.');
    setBusy(true); setError(null);
    try {
      const r = await api<{ document: DocFull }>(`/api/docs/${doc.id}/shares`, { method: 'PUT', json: { email: target, role } });
      onChange(r.document);
      const added = r.document.shares.find((s) => s.email === target.trim().toLowerCase());
      toast(`Shared with ${added?.name ?? target} (${role === 'editor' ? 'can edit' : 'can view'})`, 'success');
      setEmail(''); setSuggestions([]);
    } catch (err) { setError(errorMessage(err)); }
    setBusy(false);
  }

  async function changeRole(target: DocFull['shares'][number], next: Role | 'remove') {
    try {
      if (next === 'remove') {
        await api(`/api/docs/${doc.id}/shares/${target.id}`, { method: 'DELETE' });
        onChange({ ...doc, shares: doc.shares.filter((s) => s.id !== target.id) });
        toast(`Removed ${target.name}’s access`, 'success');
      } else {
        const r = await api<{ document: DocFull }>(`/api/docs/${doc.id}/shares`, { method: 'PUT', json: { email: target.email, role: next } });
        onChange(r.document);
        toast(`${target.name} ${next === 'editor' ? 'can now edit' : 'can now only view'}`, 'success');
      }
    } catch (err) { toast(errorMessage(err), 'error'); }
  }

  async function copyLink() {
    await navigator.clipboard?.writeText(`${location.origin}/d/${doc.id}`).catch(() => undefined);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  }

  return (
    <Modal title={<>Share “{doc.title}”</>} onClose={onClose}>
      {isOwner ? (
        <form className="share-form" onSubmit={share}>
          <div className="share-input">
            <input type="email" placeholder="Add people by email" value={email} aria-label="Email address"
              onChange={(e) => { setEmail(e.target.value); setError(null); }} autoComplete="off" />
            {suggestions.length > 0 && (
              <ul className="suggestions" role="listbox">
                {suggestions.map((u) => (
                  <li key={u.id}>
                    <button type="button" role="option" aria-selected={false} onClick={() => { setEmail(u.email); setSuggestions([]); }}>
                      <Avatar name={u.name} color={u.color} size={28} />
                      <span><strong>{u.name}</strong><small>{u.email}</small></span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <select value={role} onChange={(e) => setRole(e.target.value as Role)} aria-label="Permission">
            <option value="editor">Can edit</option>
            <option value="viewer">Can view</option>
          </select>
          <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Sharing…' : 'Share'}</button>
        </form>
      ) : (
        <p className="share-note">Only {doc.owner.name} can change who has access to this document.</p>
      )}
      {error && <p className="form-error" role="alert">{error}</p>}

      <h3 className="share-h">People with access</h3>
      <ul className="people">
        <li>
          <Avatar name={doc.owner.name} color={doc.owner.color} size={36} />
          <span className="person"><strong>{doc.owner.name}{doc.owner.id === user.id && ' (you)'}</strong><small>{doc.owner.email}</small></span>
          <span className="person-role">Owner</span>
        </li>
        {doc.shares.map((s) => (
          <li key={s.id}>
            <Avatar name={s.name} color={s.color} size={36} />
            <span className="person"><strong>{s.name}{s.id === user.id && ' (you)'}</strong><small>{s.email}</small></span>
            {isOwner ? (
              <span className="person-actions">
                <select value={s.role} aria-label={`Permission for ${s.name}`}
                  onChange={(e) => changeRole(s, e.target.value as Role)}>
                  <option value="editor">Can edit</option>
                  <option value="viewer">Can view</option>
                </select>
                <button type="button" className="icon-btn" aria-label={`Remove ${s.name}`} title="Remove access"
                  onClick={() => changeRole(s, 'remove')}><X size={18} /></button>
              </span>
            ) : <span className="person-role">{s.role === 'editor' ? 'Can edit' : 'Can view'}</span>}
          </li>
        ))}
      </ul>
      {doc.shares.length === 0 && <p className="muted small">Only you can open this document. Add someone above to collaborate.</p>}

      <footer className="modal-foot">
        <button type="button" className="btn" onClick={copyLink}>
          {copied ? <Check size={16} /> : <Link2 size={16} />} {copied ? 'Link copied' : 'Copy link'}
        </button>
        <span className="muted small">Only people listed above can open the link.</span>
        <button type="button" className="btn btn-primary" onClick={onClose}>Done</button>
      </footer>
    </Modal>
  );
}
