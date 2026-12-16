import { useCallback, useEffect, useRef, useState, type DragEvent } from 'react';
import { FileText, FileUp, Plus, Search, Users, Lock } from 'lucide-react';
import { useSession } from '../App';
import { api, errorMessage, upload } from '../lib/api';
import { fullDate, relativeTime, roleLabel } from '../lib/format';
import { navigate } from '../lib/router';
import { TEMPLATES } from '../lib/templates';
import type { DocFull, DocSummary } from '../lib/types';
import { AccountMenu } from '../components/AccountMenu';
import { Avatar } from '../components/Avatar';
import { LogoMark } from '../components/Logo';
import { useToast } from '../components/Toast';
import { ACCEPT, precheckFile } from '../lib/files';

type Filter = 'all' | 'owned' | 'shared';
export function HomePage() {
  const { user } = useSession();
  const toast = useToast();
  const [docs, setDocs] = useState<DocSummary[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async (q: string) => {
    try {
      const r = await api<{ documents: DocSummary[] }>(`/api/docs?q=${encodeURIComponent(q)}`);
      setDocs(r.documents); setLoadError(null);
    } catch (e) { setLoadError(errorMessage(e)); }
  }, []);

  useEffect(() => { document.title = 'Ajaia Docs'; window.scrollTo(0, 0); }, []);
  useEffect(() => {
    const t = window.setTimeout(() => load(query.trim()), query ? 200 : 0);
    return () => window.clearTimeout(t);
  }, [query, load]);

  async function create(kind: string, body: { title?: string; content?: string }) {
    setBusy(kind);
    try {
      const r = await api<{ document: DocFull }>('/api/docs', { method: 'POST', json: body });
      navigate(`/d/${r.document.id}`);
    } catch (e) { toast(errorMessage(e), 'error'); setBusy(null); }
  }

  async function importFile(file: File) {
    const problem = precheckFile(file);
    if (problem) return toast(problem, 'error');
    setBusy('import');
    try {
      const r = await upload<{ document: DocFull; warnings: string[] }>('/api/docs/import', file);
      toast(r.warnings[0] ?? `Imported “${file.name}”`, r.warnings[0] ? 'info' : 'success');
      navigate(`/d/${r.document.id}`);
    } catch (e) { toast(errorMessage(e), 'error'); setBusy(null); }
  }

  const onDrop = (e: DragEvent) => {
    e.preventDefault(); setDragging(false);
    const f = e.dataTransfer.files[0];
    if (f) importFile(f);
  };

  const owned = docs?.filter((d) => d.access === 'owner') ?? [];
  const shared = docs?.filter((d) => d.access !== 'owner') ?? [];
  const visible = filter === 'owned' ? owned : filter === 'shared' ? shared : docs ?? [];

  return (
    <div className="home">
      <header className="topbar">
        <a className="brand" href="/" onClick={(e) => { e.preventDefault(); setQuery(''); setFilter('all'); }}>
          <LogoMark /> <span>Ajaia Docs</span>
        </a>
        <label className="search">
          <Search size={18} aria-hidden="true" />
          <input type="search" placeholder="Search titles and text" value={query}
            onChange={(e) => setQuery(e.target.value)} aria-label="Search documents" />
        </label>
        <AccountMenu />
      </header>

      <section className="start" aria-labelledby="start-h">
        <div className="start-inner">
          <h2 id="start-h">Start a document, {user.name.split(' ')[0]}</h2>
          <div className="start-tiles">
            <button type="button" className="tile" disabled={!!busy} onClick={() => create('blank', {})}>
              <span className="tile-page tile-blank"><Plus size={34} strokeWidth={1.5} /></span>
              <span className="tile-name">{busy === 'blank' ? 'Creating…' : 'Blank document'}</span>
            </button>
            <button type="button" className={`tile tile-drop${dragging ? ' is-dragging' : ''}`} disabled={!!busy}
              onClick={() => fileRef.current?.click()}
              onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
              onDragLeave={() => setDragging(false)} onDrop={onDrop}>
              <span className="tile-page tile-import">
                <FileUp size={30} strokeWidth={1.5} />
                <span>{busy === 'import' ? 'Importing…' : 'Drop a file or click'}</span>
                <small>.docx, .md or .txt<br />up to 2 MB</small>
              </span>
              <span className="tile-name">Import a file</span>
            </button>
            {TEMPLATES.map((t) => (
              <button key={t.id} type="button" className="tile" disabled={!!busy}
                onClick={() => create(t.id, { title: t.title, content: t.content })}>
                <span className="tile-page tile-template" aria-hidden="true">
                  {t.lines.map((l, i) => <span key={i} className={`tl tl-${l}`} />)}
                </span>
                <span className="tile-name">{busy === t.id ? 'Creating…' : t.name}</span>
              </button>
            ))}
          </div>
          <input ref={fileRef} type="file" accept={ACCEPT} hidden
            onChange={(e) => { const f = e.target.files?.[0]; if (f) importFile(f); e.target.value = ''; }} />
        </div>
      </section>

      <main className="docs" aria-labelledby="docs-h">
        <div className="docs-head">
          <h2 id="docs-h">{query ? `Results for “${query}”` : 'Documents'}</h2>
          <div className="filters" role="tablist" aria-label="Filter documents">
            {([['all', 'All', docs?.length], ['owned', 'Owned by me', owned.length], ['shared', 'Shared with me', shared.length]] as const)
              .map(([key, label, count]) => (
                <button key={key} type="button" role="tab" aria-selected={filter === key}
                  className={`chip${filter === key ? ' is-active' : ''}`} onClick={() => setFilter(key)}>
                  {label}{docs && <span className="chip-count">{count}</span>}
                </button>
              ))}
          </div>
        </div>

        {loadError ? (
          <div className="empty">
            <p>{loadError}</p>
            <button type="button" className="btn" onClick={() => load(query)}>Try again</button>
          </div>
        ) : !docs ? (
          <ul className="doc-list" aria-busy="true">{[0, 1, 2].map((i) => <li key={i} className="doc-row skeleton" />)}</ul>
        ) : visible.length === 0 ? (
          <div className="empty">
            {query ? <p>No documents match “{query}”.</p>
              : filter === 'shared' ? <p>Nothing has been shared with you yet. When a teammate shares a document, it appears here.</p>
              : <p>You haven’t created a document yet. Start with a blank page or import a file above.</p>}
          </div>
        ) : (
          <ul className="doc-list">
            <li className="doc-list-head" aria-hidden="true">
              <span>Name</span><span>Owner</span><span>Access</span><span>Last edited</span>
            </li>
            {visible.map((d) => (
              <li key={d.id}>
                <a className="doc-row" href={`/d/${d.id}`} onClick={(e) => { e.preventDefault(); navigate(`/d/${d.id}`); }}>
                  <span className="doc-main">
                    <FileText className="doc-icon" size={22} strokeWidth={1.6} aria-hidden="true" />
                    <span className="doc-text">
                      <span className="doc-title">{d.title}</span>
                      <span className="doc-preview">{d.preview || 'Empty document'}</span>
                    </span>
                  </span>
                  <span className="doc-owner">
                    <Avatar name={d.owner.name} color={d.owner.color} size={24} />
                    {d.access === 'owner' ? 'You' : d.owner.name}
                  </span>
                  <span className="doc-access">
                    {d.access === 'owner'
                      ? d.shareCount > 0
                        ? <span className="badge badge-shared"><Users size={14} /> Shared with {d.shareCount}</span>
                        : <span className="badge"><Lock size={13} /> Only you</span>
                      : <span className={`badge badge-${d.access}`}>{roleLabel(d.access)}</span>}
                  </span>
                  <span className="doc-date" title={fullDate(d.updatedAt)}>
                    {relativeTime(d.updatedAt)}
                    {d.updatedByName && <small>by {d.updatedByName === user.name ? 'you' : d.updatedByName}</small>}
                  </span>
                </a>
              </li>
            ))}
          </ul>
        )}
      </main>
    </div>
  );
}
