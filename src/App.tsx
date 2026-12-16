import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { EditorContent, useEditor, type Editor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import { api, getUserId, setUserId } from './api';
import { docToMarkdown } from './markdown';
import type { DocFull, DocSummary, User } from './types';

const MAX_UPLOAD = 2 * 1024 * 1024;
const fmtDate = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const initials = (name: string) => name.split(' ').map((w) => w[0]).slice(0, 2).join('');

function Toolbar({ editor, disabled }: { editor: Editor; disabled: boolean }) {
  const btn = (label: string, title: string, active: boolean, run: () => void) => (
    <button type="button" title={title} disabled={disabled}
      className={`tool${active ? ' active' : ''}`}
      onMouseDown={(e) => { e.preventDefault(); run(); }}>{label}</button>
  );
  const c = () => editor.chain().focus();
  return (
    <div className="toolbar" aria-label="Formatting">
      {btn('B', 'Bold', editor.isActive('bold'), () => c().toggleBold().run())}
      {btn('I', 'Italic', editor.isActive('italic'), () => c().toggleItalic().run())}
      {btn('U', 'Underline', editor.isActive('underline'), () => c().toggleUnderline().run())}
      <span className="sep" />
      {btn('H1', 'Heading 1', editor.isActive('heading', { level: 1 }), () => c().toggleHeading({ level: 1 }).run())}
      {btn('H2', 'Heading 2', editor.isActive('heading', { level: 2 }), () => c().toggleHeading({ level: 2 }).run())}
      {btn('H3', 'Heading 3', editor.isActive('heading', { level: 3 }), () => c().toggleHeading({ level: 3 }).run())}
      {btn('¶', 'Body text', editor.isActive('paragraph'), () => c().setParagraph().run())}
      <span className="sep" />
      {btn('• List', 'Bulleted list', editor.isActive('bulletList'), () => c().toggleBulletList().run())}
      {btn('1. List', 'Numbered list', editor.isActive('orderedList'), () => c().toggleOrderedList().run())}
      <span className="sep" />
      {btn('↩', 'Undo', false, () => c().undo().run())}
      {btn('↪', 'Redo', false, () => c().redo().run())}
    </div>
  );
}

export default function App() {
  const [users, setUsers] = useState<User[]>([]);
  const [userId, setUser] = useState(getUserId());
  const [owned, setOwned] = useState<DocSummary[]>([]);
  const [shared, setShared] = useState<DocSummary[]>([]);
  const [doc, setDoc] = useState<DocFull | null>(null);
  const [title, setTitle] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [saveState, setSaveState] = useState<'saved' | 'saving' | 'error'>('saved');
  const [toast, setToast] = useState<string | null>(null);
  const [panel, setPanel] = useState<'share' | 'history' | null>(null);
  const [shareUser, setShareUser] = useState('');
  const [shareRole, setShareRole] = useState<'viewer' | 'editor'>('viewer');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [words, setWords] = useState(0);
  const fileRef = useRef<HTMLInputElement>(null);
  const saveTimer = useRef<number | undefined>(undefined);
  const docRef = useRef<DocFull | null>(null);
  docRef.current = doc;
  const readOnly = doc?.access === 'viewer';

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 4000);
  };

  const editor = useEditor({
    extensions: [StarterKit, Underline],
    content: '',
    editable: false,
    onUpdate: ({ editor: e }) => {
      const text = e.getText();
      setWords(text.trim() ? text.trim().split(/\s+/).length : 0);
      scheduleSave({ content: e.getJSON(), text });
    },
  });

  const loadList = useCallback(async () => {
    const data = await api<{ owned: DocSummary[]; shared: DocSummary[] }>('/api/docs');
    setOwned(data.owned); setShared(data.shared);
    return data;
  }, []);

  const openDoc = useCallback(async (id: string) => {
    const { doc: d } = await api<{ doc: DocFull }>(`/api/docs/${id}`);
    setDoc(d); setTitle(d.title); setPanel(null); setSaveState('saved');
    setWords(d.wordCount);
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const { users: u } = await api<{ users: User[] }>('/api/users');
        setUsers(u);
        const list = await loadList();
        const first = list.owned[0] || list.shared[0];
        if (first) await openDoc(first.id);
      } catch (e) {
        showToast(e instanceof Error ? e.message : 'Could not load documents.');
      } finally { setLoading(false); }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Push loaded content into the editor whenever a different doc opens.
  const loadedId = useRef<string | null>(null);
  useEffect(() => {
    if (!editor || !doc) return;
    if (loadedId.current !== doc.id) {
      loadedId.current = doc.id;
      editor.commands.setContent(doc.content as never, false);
    }
    editor.setEditable(doc.access !== 'viewer');
  }, [editor, doc]);

  function scheduleSave(patch: { title?: string; content?: unknown; text?: string }) {
    const d = docRef.current;
    if (!d || d.access === 'viewer') return;
    setSaveState('saving');
    window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(async () => {
      try {
        const { doc: saved } = await api<{ doc: DocFull }>(`/api/docs/${d.id}`, {
          method: 'PATCH', body: JSON.stringify(patch),
        });
        setDoc((cur) => (cur && cur.id === saved.id ? { ...cur, ...saved, content: cur.content } : cur));
        setSaveState('saved');
        loadList().catch(() => undefined);
      } catch (e) {
        setSaveState('error');
        showToast(e instanceof Error ? e.message : 'Save failed.');
      }
    }, 800);
  }

  async function switchUser(id: string) {
    setUserId(id); setUser(id); setDoc(null); loadedId.current = null; setLoading(true);
    try {
      const list = await loadList();
      const first = list.owned[0] || list.shared[0];
      if (first) await openDoc(first.id);
      showToast(`Now viewing as ${users.find((u) => u.id === id)?.name ?? id} (demo login).`);
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Could not switch user.');
    } finally { setLoading(false); }
  }

  async function createDoc() {
    try {
      const { doc: d } = await api<{ doc: DocFull }>('/api/docs', {
        method: 'POST', body: JSON.stringify({ title: 'Untitled document' }),
      });
      await loadList(); await openDoc(d.id);
      showToast('Document created.');
    } catch (e) { showToast(e instanceof Error ? e.message : 'Could not create document.'); }
  }

  async function handleUpload(file: File) {
    const ext = file.name.slice(file.name.lastIndexOf('.')).toLowerCase();
    if (!['.txt', '.md', '.docx'].includes(ext))
      return showToast(`Unsupported file type "${ext || 'unknown'}". Upload a .txt, .md or .docx file.`);
    if (file.size > MAX_UPLOAD) return showToast('File is too large. Maximum size is 2 MB.');
    try {
      let text: string;
      if (ext === '.docx') {
        const mammoth = (await import('mammoth')).default;
        const result = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
        text = result.value;
      } else {
        text = await file.text();
      }
      const { doc: d } = await api<{ doc: DocFull }>('/api/docs/import', {
        method: 'POST', body: JSON.stringify({ filename: file.name, size: file.size, text }),
      });
      await loadList(); await openDoc(d.id);
      showToast(`Imported “${file.name}” as a new document.`);
    } catch (e) { showToast(e instanceof Error ? e.message : 'Import failed.'); }
  }

  async function share() {
    if (!doc || !shareUser) return showToast('Choose a person to share with.');
    try {
      const { doc: d } = await api<{ doc: DocFull }>(`/api/docs/${doc.id}/share`, {
        method: 'POST', body: JSON.stringify({ userId: shareUser, role: shareRole }),
      });
      setDoc(d); setShareUser('');
      showToast(`Shared with ${users.find((u) => u.id === shareUser)?.name} as ${shareRole}.`);
    } catch (e) { showToast(e instanceof Error ? e.message : 'Sharing failed.'); }
  }

  async function revoke(uid: string) {
    if (!doc) return;
    try {
      const { doc: d } = await api<{ doc: DocFull }>(`/api/docs/${doc.id}/share/${uid}`, { method: 'DELETE' });
      setDoc(d); showToast('Access removed.');
    } catch (e) { showToast(e instanceof Error ? e.message : 'Could not remove access.'); }
  }

  async function deleteDoc() {
    if (!doc) return;
    try {
      await api(`/api/docs/${doc.id}`, { method: 'DELETE' });
      setConfirmDelete(false); setDoc(null); loadedId.current = null;
      const list = await loadList();
      const first = list.owned[0] || list.shared[0];
      if (first) await openDoc(first.id);
      showToast('Document deleted.');
    } catch (e) { showToast(e instanceof Error ? e.message : 'Delete failed.'); }
  }

  async function restore(versionId: string) {
    if (!doc) return;
    try {
      const { doc: d } = await api<{ doc: DocFull }>(`/api/docs/${doc.id}/restore/${versionId}`, { method: 'POST' });
      loadedId.current = null; setDoc(d); setTitle(d.title);
      showToast('Version restored.');
    } catch (e) { showToast(e instanceof Error ? e.message : 'Restore failed.'); }
  }

  function exportMarkdown() {
    if (!doc || !editor) return;
    const md = docToMarkdown(title || doc.title, editor.getJSON());
    const url = URL.createObjectURL(new Blob([md], { type: 'text/markdown' }));
    const a = document.createElement('a');
    a.href = url; a.download = `${(title || 'document').replace(/[^\w\- ]+/g, '').trim() || 'document'}.md`;
    a.click(); URL.revokeObjectURL(url);
  }

  const filter = (list: DocSummary[]) =>
    list.filter((d) => d.title.toLowerCase().includes(search.toLowerCase()));
  const me = users.find((u) => u.id === userId);
  const shareCandidates = useMemo(
    () => users.filter((u) => u.id !== doc?.ownerId), [users, doc]);

  const docRow = (d: DocSummary) => (
    <button key={d.id} type="button" onClick={() => openDoc(d.id).catch((e) => showToast(e.message))}
      className={`doc-row${doc?.id === d.id ? ' selected' : ''}`}>
      <span className="doc-row-title">{d.title}</span>
      <span className="doc-row-meta">
        {d.access === 'owner' ? 'You own this' : `${d.ownerName} · ${d.access}`} · {fmtDate(d.updatedAt)}
      </span>
      {d.preview && <span className="doc-row-preview">{d.preview}</span>}
    </button>
  );

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand"><span className="brand-mark">A</span> Ajaia Docs</div>
        <div className="topbar-right">
          <span className="demo-note">Demo login — switch user to test sharing</span>
          <label className="user-switch">
            <span className="avatar" style={{ background: me?.color }}>{me ? initials(me.name) : '?'}</span>
            <select aria-label="Current user" value={userId} onChange={(e) => switchUser(e.target.value)}>
              {users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
            </select>
          </label>
        </div>
      </header>

      <div className="layout">
        <aside className="sidebar">
          <div className="sidebar-actions">
            <button type="button" className="primary" onClick={createDoc}>+ New document</button>
            <button type="button" onClick={() => fileRef.current?.click()}>Upload file</button>
            <input ref={fileRef} type="file" accept=".txt,.md,.docx" hidden
              onChange={(e) => { const f = e.target.files?.[0]; if (f) handleUpload(f); e.target.value = ''; }} />
          </div>
          <p className="hint">Upload .txt, .md or .docx (max 2 MB) to create a document.</p>
          <input className="search" placeholder="Search documents…" value={search}
            onChange={(e) => setSearch(e.target.value)} aria-label="Search documents" />
          {loading ? <p className="hint">Loading documents…</p> : (
            <>
              <h3>Owned by you</h3>
              {filter(owned).length ? filter(owned).map(docRow)
                : <p className="hint">No documents yet. Create one above.</p>}
              <h3>Shared with you</h3>
              {filter(shared).length ? filter(shared).map(docRow)
                : <p className="hint">Nothing shared with you yet.</p>}
            </>
          )}
        </aside>

        <main className="main">
          {!doc ? (
            <div className="empty">
              <h2>No document open</h2>
              <p>Create a new document, upload a file, or pick one from the list.</p>
              <button type="button" className="primary" onClick={createDoc}>+ New document</button>
            </div>
          ) : (
            <>
              <div className="doc-head">
                <input className="title-input" value={title} disabled={readOnly}
                  aria-label="Document title" maxLength={120}
                  onChange={(e) => { setTitle(e.target.value); scheduleSave({ title: e.target.value }); }} />
                <div className="doc-actions">
                  <span className={`save-state ${saveState}`}>
                    {readOnly ? 'View only' : saveState === 'saving' ? 'Saving…' : saveState === 'error' ? 'Save failed' : 'Saved'}
                  </span>
                  {doc.access === 'owner' && (
                    <button type="button" onClick={() => setPanel(panel === 'share' ? null : 'share')}>Share</button>
                  )}
                  <button type="button" onClick={() => setPanel(panel === 'history' ? null : 'history')}>History</button>
                  <button type="button" onClick={exportMarkdown}>Export .md</button>
                  {doc.access === 'owner' && (
                    <button type="button" className="danger" onClick={() => setConfirmDelete(true)}>Delete</button>
                  )}
                </div>
              </div>
              <p className="doc-meta">
                Owner: {doc.ownerName} · Your access: {doc.access} · {words} words · Last edited {fmtDate(doc.updatedAt)}
                {readOnly && ' · You can read this document but not edit it.'}
              </p>

              {panel === 'share' && doc.access === 'owner' && (
                <section className="panel" aria-label="Sharing">
                  <h3>Share this document</h3>
                  <div className="share-form">
                    <select aria-label="Person" value={shareUser} onChange={(e) => setShareUser(e.target.value)}>
                      <option value="">Choose a person…</option>
                      {shareCandidates.map((u) => <option key={u.id} value={u.id}>{u.name} ({u.email})</option>)}
                    </select>
                    <select aria-label="Role" value={shareRole}
                      onChange={(e) => setShareRole(e.target.value as 'viewer' | 'editor')}>
                      <option value="viewer">Can view</option>
                      <option value="editor">Can edit</option>
                    </select>
                    <button type="button" className="primary" onClick={share}>Share</button>
                  </div>
                  {doc.shares.length === 0
                    ? <p className="hint">Not shared with anyone yet.</p>
                    : doc.shares.map((s) => (
                      <div key={s.userId} className="share-row">
                        <span>{s.name} <span className="hint">({s.email})</span></span>
                        <span className="role-chip">{s.role === 'editor' ? 'Can edit' : 'Can view'}</span>
                        <button type="button" onClick={() => revoke(s.userId)}>Remove</button>
                      </div>
                    ))}
                  <p className="hint">Tip: after sharing, switch user at the top to see the document from their side.</p>
                </section>
              )}

              {panel === 'history' && (
                <section className="panel" aria-label="Version history">
                  <h3>Version history</h3>
                  {doc.versions.length === 0
                    ? <p className="hint">No earlier versions yet. Snapshots are kept as you edit.</p>
                    : [...doc.versions].reverse().map((v) => (
                      <div key={v.id} className="share-row">
                        <span>{v.title} <span className="hint">· {fmtDate(v.createdAt)} · by {v.byName}</span></span>
                        {!readOnly && <button type="button" onClick={() => restore(v.id)}>Restore</button>}
                      </div>
                    ))}
                </section>
              )}

              {editor && <Toolbar editor={editor} disabled={Boolean(readOnly)} />}
              <div className="page">
                <EditorContent editor={editor} />
              </div>
            </>
          )}
        </main>
      </div>

      {confirmDelete && doc && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Confirm delete">
          <div className="modal">
            <h3>Delete “{doc.title}”?</h3>
            <p>This removes the document for everyone it is shared with. This cannot be undone.</p>
            <div className="modal-actions">
              <button type="button" onClick={() => setConfirmDelete(false)}>Cancel</button>
              <button type="button" className="danger-solid" onClick={deleteDoc}>Delete</button>
            </div>
          </div>
        </div>
      )}
      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  );
}
