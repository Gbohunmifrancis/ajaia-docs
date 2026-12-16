import { useCallback, useEffect, useRef, useState } from 'react';
import { EditorContent, useEditor } from '@tiptap/react';
import {
  CircleAlert, CloudOff, Download, Eye, History, Lock, LogOut, MessageSquareText, MoreVertical, Printer, RefreshCw,
  Trash2, Users, Check,
} from 'lucide-react';
import { useSession } from '../App';
import { api, ApiError, errorMessage, upload } from '../lib/api';
import { fullDate, relativeTime } from '../lib/format';
import { navigate } from '../lib/router';
import type { CommentThread, DocFull, Person, Presence, VersionSummary } from '../lib/types';
import { extensions } from '../editor/extensions';
import { Toolbar } from '../editor/Toolbar';
import { Outline } from '../editor/Outline';
import { ShareDialog } from '../editor/ShareDialog';
import { CommentsPanel, type CommentDraft } from '../editor/CommentsPanel';
import { HistoryOverlay } from '../editor/HistoryOverlay';
import { download, toMarkdown } from '../editor/markdown';
import { AccountMenu } from '../components/AccountMenu';
import { Avatar } from '../components/Avatar';
import { LogoMark } from '../components/Logo';
import { Modal } from '../components/Modal';
import { useToast } from '../components/Toast';
import { ACCEPT, precheckFile } from '../lib/files';

type SaveState = 'saved' | 'pending' | 'saving' | 'offline' | 'conflict' | 'error';
const SAVE_DELAY_MS = 700;
const POLL_MS = 5000;
const wideScreen = () => window.matchMedia('(min-width: 961px)').matches;

export function DocumentPage({ id }: { id: string }) {
  const { user } = useSession();
  const toast = useToast();
  const [doc, setDoc] = useState<DocFull | null>(null);
  const [loadError, setLoadError] = useState<ApiError | null>(null);
  const [title, setTitle] = useState('');
  const [save, setSave] = useState<SaveState>('saved');
  const [conflict, setConflict] = useState<string | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [inserting, setInserting] = useState(false);
  const [, tick] = useState(0);
  const [viewers, setViewers] = useState<Person[]>([]);
  const [threads, setThreads] = useState<CommentThread[]>([]);
  const [activeComment, setActiveComment] = useState<string | null>(null);
  const [draft, setDraft] = useState<CommentDraft | null>(null);
  const [commentsOpen, setCommentsOpen] = useState(wideScreen);
  const [historyOpen, setHistoryOpen] = useState(false);

  // Save machinery lives in refs: it must not re-render on every keystroke.
  const version = useRef(0);
  const savedTitle = useRef('');
  const titleRef = useRef('');
  const dirty = useRef({ title: false, content: false });
  const edits = useRef(0);
  const inFlight = useRef(false);
  const timer = useRef<number | undefined>(undefined);
  const fileRef = useRef<HTMLInputElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const flushRef = useRef<() => Promise<void>>(async () => {});
  const docRef = useRef<DocFull | null>(null);
  const commentsStamp = useRef<string | null>(null);
  docRef.current = doc;
  const threadsRef = useRef(threads);
  threadsRef.current = threads;

  const canEdit = doc?.access === 'owner' || doc?.access === 'editor';
  const isDirty = () => dirty.current.title || dirty.current.content;

  const editor = useEditor({
    extensions,
    editable: false,
    content: '',
    onUpdate: () => markDirty('content'),
  });

  function markDirty(kind: 'title' | 'content') {
    dirty.current[kind] = true;
    edits.current++;
    setSave('pending');
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => flushRef.current(), SAVE_DELAY_MS);
  }

  // TipTap can swap its editor instance (it destroys one that mounts late and makes a new one),
  // so async work reads the live editor from a ref and skips one that has been destroyed.
  const editorRef = useRef(editor);
  editorRef.current = editor;
  const liveEditor = () => {
    const ed = editorRef.current;
    return ed && !ed.isDestroyed ? ed : null;
  };
  const loadSeq = useRef(0);

  /** Apply a server copy of the document to the page (initial load, refresh, "load latest"). */
  const applyDoc = useCallback((d: DocFull, keepSelection = false) => {
    setDoc(d);
    version.current = d.version;
    savedTitle.current = d.title;
    titleRef.current = d.title;
    setTitle(d.title);
    dirty.current = { title: false, content: false };
    document.title = `${d.title} - Ajaia Docs`;
    const ed = liveEditor();
    if (!ed) return; // the replacement editor loads the document again when it arrives
    const { from, to } = ed.state.selection;
    ed.commands.setContent(d.content, { emitUpdate: false });
    ed.setEditable(d.access !== 'viewer', false); // false: don't emit an update (it would look like an edit)
    if (keepSelection) {
      const max = ed.state.doc.content.size;
      ed.commands.setTextSelection({ from: Math.min(from, max), to: Math.min(to, max) });
    }
  }, []);

  const load = useCallback(async (keepSelection = false) => {
    const seq = ++loadSeq.current;
    let d: DocFull;
    try {
      d = (await api<{ document: DocFull }>(`/api/docs/${id}`)).document;
    } catch (e) {
      if (seq === loadSeq.current) setLoadError(e instanceof ApiError ? e : new ApiError(0, errorMessage(e)));
      return null;
    }
    if (seq !== loadSeq.current) return d; // a newer load is on its way; let it win
    setLoadError(null);
    try {
      applyDoc(d, keepSelection);
    } catch (e) {
      // The document did load: an editor-side failure is not "couldn't be opened".
      console.error(e);
    }
    return d;
  }, [id, applyDoc]);

  useEffect(() => { window.scrollTo(0, 0); if (editor && !editor.isDestroyed) load(); }, [editor, load]);

  const loadComments = useCallback(async () => {
    try {
      const r = await api<{ comments: CommentThread[] }>(`/api/docs/${id}/comments`);
      setThreads(r.comments);
    } catch { /* the next heartbeat retries */ }
  }, [id]);

  const flush = useCallback(async () => {
    if (!editor || !doc || !canEdit || !isDirty()) return;
    if (inFlight.current) { window.clearTimeout(timer.current); timer.current = window.setTimeout(() => flushRef.current(), 300); return; }
    const stamp = edits.current;
    const body: Record<string, unknown> = { baseVersion: version.current };
    if (dirty.current.content) body.content = editor.getHTML();
    if (dirty.current.title) body.title = titleRef.current.trim();
    inFlight.current = true;
    setSave('saving');
    try {
      const r = await api<{ version: number; updatedAt: string }>(`/api/docs/${doc.id}`, { method: 'PATCH', json: body });
      version.current = r.version;
      if (body.title) { savedTitle.current = body.title as string; document.title = `${body.title} - Ajaia Docs`; }
      setDoc((d) => d && { ...d, version: r.version, updatedAt: r.updatedAt, updatedBy: { id: user.id, name: user.name },
        title: (body.title as string) ?? d.title });
      if (edits.current === stamp) { dirty.current = { title: false, content: false }; setSave('saved'); }
      else setSave('pending');
    } catch (e) {
      const err = e as ApiError;
      if (err.status === 409) { setConflict(err.message); setSave('conflict'); }
      else if (err.status === 0) { setSave('offline'); window.setTimeout(() => flushRef.current(), 4000); }
      else if (err.status === 403 || err.status === 404) { toast(err.message, 'error'); load(); }
      else { setSave('error'); toast(err.message, 'error'); }
    } finally {
      inFlight.current = false;
    }
    if (isDirty() && edits.current !== stamp) { window.clearTimeout(timer.current); timer.current = window.setTimeout(() => flushRef.current(), SAVE_DELAY_MS); }
  }, [editor, doc, canEdit, user, toast, load]);
  flushRef.current = flush;

  // Heartbeat: tells others "I'm here" and brings back newer saves, access changes, who else is
  // here and whether comments changed, so collaborators see each other without reloading.
  const loaded = doc !== null;
  useEffect(() => {
    if (!loaded) return;
    const beat = async () => {
      const d = docRef.current;
      if (!d || document.hidden || inFlight.current) return;
      try {
        const v = await api<Presence>(`/api/docs/${d.id}/presence`, { method: 'POST' });
        setViewers(v.viewers);
        if (v.commentsStamp !== commentsStamp.current) { commentsStamp.current = v.commentsStamp; loadComments(); }
        if (v.access !== d.access) { await load(true); toast(`Your access changed: you ${v.access === 'viewer' ? 'can now only view' : 'can now edit'} this document.`); return; }
        if (v.version > version.current && !isDirty()) {
          await load(true);
          if (v.updatedBy && v.updatedBy.id !== user.id) toast(`Updated with ${v.updatedBy.name}’s latest changes`);
        }
      } catch (e) {
        if (e instanceof ApiError && e.status === 404) setLoadError(e);
      }
      tick((n) => n + 1); // refresh relative "edited x minutes ago"
    };
    beat();
    const t = window.setInterval(beat, POLL_MS);
    const onVisible = () => { if (!document.hidden) beat(); };
    const leave = () => navigator.sendBeacon(`/api/docs/${id}/presence/leave`);
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('pagehide', leave);
    return () => {
      window.clearInterval(t);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('pagehide', leave);
      leave();
    };
  }, [loaded, id, load, loadComments, toast, user.id]);

  // Clicking a highlight in the page opens its thread.
  useEffect(() => {
    if (!editor || !loaded) return;
    const dom = editor.view.dom;
    const onClick = (e: MouseEvent) => {
      const el = (e.target as HTMLElement).closest<HTMLElement>('[data-comment-id]');
      const cid = el?.dataset.commentId;
      if (cid && threadsRef.current.some((t) => t.id === cid && !t.resolvedAt)) { setActiveComment(cid); setCommentsOpen(true); }
    };
    dom.addEventListener('click', onClick);
    return () => dom.removeEventListener('click', onClick);
  }, [editor, loaded]);
  const startComment = useCallback(() => {
    if (!editor || editor.state.selection.empty) return;
    const { from, to } = editor.state.selection;
    const quote = editor.state.doc.textBetween(from, to, ' ').trim();
    if (!quote) return;
    setDraft({ from, to, quote: quote.length > 300 ? `${quote.slice(0, 297)}…` : quote });
    setActiveComment(null);
    setCommentsOpen(true);
  }, [editor]);
  const startCommentRef = useRef(startComment);
  startCommentRef.current = startComment;

  // Warn before leaving with unsaved changes; Ctrl/Cmd+S saves immediately.
  useEffect(() => {
    const beforeUnload = (e: BeforeUnloadEvent) => { if (isDirty()) e.preventDefault(); };
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') { e.preventDefault(); window.clearTimeout(timer.current); flushRef.current(); }
      if ((e.metaKey || e.ctrlKey) && e.altKey && e.code === 'KeyM') { e.preventDefault(); startCommentRef.current(); }
    };
    window.addEventListener('beforeunload', beforeUnload);
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('beforeunload', beforeUnload); window.removeEventListener('keydown', onKey); };
  }, []);

  // Flush pending edits when leaving the page inside the app.
  useEffect(() => () => { window.clearTimeout(timer.current); flushRef.current(); }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const close = (e: MouseEvent) => { if (!menuRef.current?.contains(e.target as Node)) setMenuOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [menuOpen]);

  function onTitle(value: string) {
    setTitle(value);
    titleRef.current = value;
    if (value.trim() && value.trim() !== savedTitle.current) markDirty('title');
  }
  function commitTitle() {
    if (!titleRef.current.trim()) { onTitle(savedTitle.current); dirty.current.title = false; toast('A document needs a title, so the previous one was kept.'); }
    else { window.clearTimeout(timer.current); flushRef.current(); }
  }

  async function resolveConflict(choice: 'theirs' | 'mine') {
    if (choice === 'theirs') {
      await load();
      setSave('saved');
    } else {
      const v = await api<{ version: number }>(`/api/docs/${id}/version`);
      version.current = v.version; // overwrite on purpose: the user chose their copy
      flushRef.current();
    }
    setConflict(null);
  }

  /** Restore a version from history. Pending edits are saved first so the restore isn't a conflict. */
  async function restoreVersion(v: VersionSummary) {
    window.clearTimeout(timer.current);
    await flushRef.current();
    if (isDirty()) { toast('Your latest edits couldn’t be saved, so nothing was restored.', 'error'); return false; }
    try {
      const r = await api<{ document: DocFull }>(`/api/docs/${id}/versions/${v.id}/restore`, {
        method: 'POST', json: { baseVersion: version.current } });
      applyDoc(r.document);
      setSave('saved');
      toast(`Restored the version from ${fullDate(v.createdAt)}`, 'success');
      return true;
    } catch (e) {
      toast(errorMessage(e), 'error');
      if (e instanceof ApiError && e.status === 409) load();
      return false;
    }
  }

  async function insertFile(file: File) {
    const problem = precheckFile(file);
    if (problem) return toast(problem, 'error');
    setInserting(true);
    try {
      const r = await upload<{ html: string; warnings: string[] }>('/api/convert', file);
      liveEditor()?.chain().focus().insertContent(r.html).run();
      toast(r.warnings[0] ?? `Inserted “${file.name}”`, r.warnings[0] ? 'info' : 'success');
    } catch (e) { toast(errorMessage(e), 'error'); }
    setInserting(false);
  }

  async function remove() {
    if (!doc) return;
    try {
      if (doc.access === 'owner') await api(`/api/docs/${doc.id}`, { method: 'DELETE' });
      else await api(`/api/docs/${doc.id}/shares/${user.id}`, { method: 'DELETE' });
      dirty.current = { title: false, content: false };
      toast(doc.access === 'owner' ? `Deleted “${doc.title}”` : `Removed “${doc.title}” from your documents`, 'success');
      navigate('/');
    } catch (e) { toast(errorMessage(e), 'error'); }
  }

  const safeName = (doc?.title ?? 'document').replace(/[^\w\- ]+/g, '').trim() || 'document';

  if (loadError) {
    const notFound = loadError.status === 404 || loadError.status === 403;
    return (
      <div className="doc-page">
        <DocHeaderShell />
        <div className="empty empty-page">
          <Lock size={36} strokeWidth={1.5} />
          <h1>{notFound ? 'You don’t have access to this document' : 'This document couldn’t be opened'}</h1>
          <p>{notFound ? 'It may have been deleted, or the owner hasn’t shared it with you. Ask them to share it with your email.' : loadError.message}</p>
          <div className="row">
            {!notFound && <button type="button" className="btn" onClick={() => load()}><RefreshCw size={16} /> Try again</button>}
            <button type="button" className="btn btn-primary" onClick={() => navigate('/')}>Back to documents</button>
          </div>
        </div>
      </div>
    );
  }

  const people = doc ? [doc.owner, ...doc.shares] : [];
  const openThreads = threads.filter((t) => !t.resolvedAt).length;
  // Highlight colours live outside the document: only open threads are marked, the active one strongest.
  const highlightCss = threads.filter((t) => !t.resolvedAt)
    .map((t) => `.doc-body [data-comment-id="${t.id}"]{background:var(--marker-soft);border-bottom:2px solid var(--marker)}`)
    .concat(activeComment ? [`.doc-body [data-comment-id="${activeComment}"]{background:var(--marker)}`] : [])
    .join('\n');
  const statusText = {
    saved: 'All changes saved', pending: 'Unsaved changes', saving: 'Saving…',
    offline: 'Offline. Retrying…', conflict: 'Not saved: newer version exists', error: 'Couldn’t save',
  }[save];

  return (
    <div className="doc-page">
      <header className="doc-header">
        <a className="doc-home" href="/" title="All documents" onClick={(e) => { e.preventDefault(); navigate('/'); }}>
          <LogoMark size={36} />
        </a>
        <div className="doc-titles">
          <input className="title-input" value={title} aria-label="Document title" maxLength={120}
            readOnly={!canEdit} placeholder="Untitled document"
            onChange={(e) => onTitle(e.target.value)} onBlur={commitTitle}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); (e.target as HTMLInputElement).blur(); editor?.commands.focus(); } }} />
          {doc && (
            <p className="doc-status">
              {canEdit ? (
                <span className={`save save-${save}`}>
                  {save === 'saved' ? <Check size={14} /> : save === 'offline' ? <CloudOff size={14} /> : save === 'conflict' || save === 'error' ? <CircleAlert size={14} /> : null}
                  {statusText}
                </span>
              ) : <span className="save"><Eye size={14} /> View only</span>}
              <span className="status-sep" aria-hidden="true" />
              <button type="button" className="status-link" title={`${fullDate(doc.updatedAt)}. Open version history`} onClick={() => setHistoryOpen(true)}>
                Edited {relativeTime(doc.updatedAt)}{doc.updatedBy && ` by ${doc.updatedBy.id === user.id ? 'you' : doc.updatedBy.name}`}
              </button>
              {viewers.length > 0 && <><span className="status-sep" aria-hidden="true" /><span className="here-now">
                <span className="live-dot" aria-hidden="true" />
                {viewers.length === 1 ? `${viewers[0].name} is here too` : `${viewers.length} others are here`}
              </span></>}
              {doc.access !== 'owner' && <><span className="status-sep" aria-hidden="true" /><span>Owned by {doc.owner.name}</span></>}
            </p>
          )}
        </div>
        <div className="doc-actions">
          {people.length > 1 && (
            <button type="button" className="people-stack" onClick={() => setShareOpen(true)}
              aria-label={`${people.length} people have access${viewers.length ? `, ${viewers.length} here now` : ''}`}>
              {people.slice(0, 4).map((p) => {
                const here = p.id === user.id || viewers.some((v) => v.id === p.id);
                return (
                  <span key={p.id} className={`stack-person${here ? ' is-here' : ''}`}>
                    <Avatar name={p.name} color={p.color} size={30}
                      title={p.id === user.id ? `${p.name} (you)` : here ? `${p.name} is viewing now` : p.name} />
                  </span>
                );
              })}
              {people.length > 4 && <span className="avatar more">+{people.length - 4}</span>}
            </button>
          )}
          <button type="button" className={`icon-btn comments-toggle${commentsOpen ? ' is-on' : ''}`} disabled={!doc}
            aria-label={`Comments${openThreads ? ` (${openThreads} open)` : ''}`} aria-pressed={commentsOpen}
            title="Comments" onClick={() => setCommentsOpen((o) => !o)}>
            <MessageSquareText size={20} />
            {openThreads > 0 && <span className="pip">{openThreads}</span>}
          </button>
          <button type="button" className="btn btn-primary btn-share" onClick={() => setShareOpen(true)} disabled={!doc}>
            {doc && doc.shares.length > 0 ? <Users size={17} /> : <Lock size={16} />} Share
          </button>
          <div className="more" ref={menuRef}>
            <button type="button" className="icon-btn" aria-label="More actions" aria-haspopup="menu" aria-expanded={menuOpen}
              onClick={() => setMenuOpen((o) => !o)} disabled={!doc}><MoreVertical size={20} /></button>
            {menuOpen && editor && doc && (
              <div className="menu" role="menu">
                <button type="button" role="menuitem" className="menu-item" onClick={() => { setMenuOpen(false); setHistoryOpen(true); }}>
                  <History size={16} /> <span>Version history</span>
                </button>
                <hr />
                <button type="button" role="menuitem" className="menu-item" onClick={() => { download(`${safeName}.md`, `# ${doc.title}\n\n${toMarkdown(editor.getJSON())}`, 'text/markdown'); setMenuOpen(false); }}>
                  <Download size={16} /> <span>Download as Markdown</span>
                </button>
                <button type="button" role="menuitem" className="menu-item" onClick={() => { setMenuOpen(false); window.print(); }}>
                  <Printer size={16} /> <span>Print or save as PDF</span>
                </button>
                <hr />
                <button type="button" role="menuitem" className="menu-item danger" onClick={() => { setMenuOpen(false); setConfirmDelete(true); }}>
                  {doc.access === 'owner' ? <><Trash2 size={16} /> <span>Delete document</span></> : <><LogOut size={16} /> <span>Remove from my documents</span></>}
                </button>
              </div>
            )}
          </div>
          <AccountMenu />
        </div>
      </header>

      {doc && editor && (canEdit ? (
        <div className="toolbar-wrap"><Toolbar editor={editor} inserting={inserting} onInsertFile={() => fileRef.current?.click()} onComment={startComment} /></div>
      ) : (
        <div className="toolbar-wrap">
          <div className="view-notice" role="note">
            <Eye size={18} /> You can view this document. Ask {doc.owner.name} if you need edit access.
          </div>
        </div>
      ))}
      <input ref={fileRef} type="file" accept={ACCEPT} hidden
        onChange={(e) => { const f = e.target.files?.[0]; if (f) insertFile(f); e.target.value = ''; }} />

      {conflict && (
        <div className="conflict" role="alert">
          <CircleAlert size={18} />
          <span>{conflict} Your latest edits haven’t been saved.</span>
          <button type="button" className="btn" onClick={() => resolveConflict('theirs')}>Load their version</button>
          <button type="button" className="btn btn-primary" onClick={() => resolveConflict('mine')}>Keep mine</button>
        </div>
      )}

      <style>{highlightCss}</style>
      <div className={`desk${commentsOpen ? ' has-comments' : ''}`}>
        {editor && <Outline editor={editor} />}
        <div className="page-col">
          <article className={`page${doc ? '' : ' is-loading'}`} aria-busy={!doc}>
            <EditorContent editor={editor} className="doc-body" />
          </article>
          {doc && editor && (
            <p className="page-foot">{editor.storage.characterCount.words()} words
              {doc.sourceFilename && <> <span className="status-sep" aria-hidden="true" /> Imported from {doc.sourceFilename}</>}
            </p>
          )}
        </div>
        {commentsOpen && doc && editor && (
          <CommentsPanel editor={editor} docId={doc.id} userId={user.id} canEdit={canEdit} isOwner={doc.access === 'owner'}
            threads={threads} activeId={activeComment} draft={draft}
            onActivate={setActiveComment} onDraftDone={() => { setDraft(null); window.clearTimeout(timer.current); flushRef.current(); }} onChanged={loadComments}
            onClose={() => { setCommentsOpen(false); setDraft(null); }} notify={toast} />
        )}
      </div>
      {historyOpen && doc && editor && (
        <HistoryOverlay doc={doc} currentHtml={editor.getHTML()} canRestore={canEdit}
          onRestore={restoreVersion} onClose={() => setHistoryOpen(false)} />
      )}

      {shareOpen && doc && <ShareDialog doc={doc} onClose={() => setShareOpen(false)} onChange={(d) => setDoc((cur) => cur && { ...cur, shares: d.shares })} />}
      {confirmDelete && doc && (
        <Modal title={doc.access === 'owner' ? `Delete “${doc.title}”?` : `Remove “${doc.title}”?`} onClose={() => setConfirmDelete(false)} width={440}>
          <p>{doc.access === 'owner'
            ? `This permanently deletes the document for you${doc.shares.length ? ` and the ${doc.shares.length} ${doc.shares.length === 1 ? 'person' : 'people'} it’s shared with` : ''}.`
            : `You’ll lose access until ${doc.owner.name} shares it with you again.`}</p>
          <footer className="modal-foot end">
            <button type="button" className="btn" onClick={() => setConfirmDelete(false)}>Cancel</button>
            <button type="button" className="btn btn-danger" onClick={remove}>{doc.access === 'owner' ? 'Delete' : 'Remove'}</button>
          </footer>
        </Modal>
      )}
    </div>
  );
}

function DocHeaderShell() {
  return (
    <header className="doc-header">
      <a className="doc-home" href="/" onClick={(e) => { e.preventDefault(); navigate('/'); }}><LogoMark size={36} /></a>
      <div className="doc-titles" />
      <div className="doc-actions"><AccountMenu /></div>
    </header>
  );
}
