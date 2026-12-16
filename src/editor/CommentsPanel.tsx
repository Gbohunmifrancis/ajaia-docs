import { useEffect, useRef, useState } from 'react';
import type { Editor } from '@tiptap/react';
import { Check, MessageSquarePlus, RotateCcw, Trash2, X } from 'lucide-react';
import { Avatar } from '../components/Avatar';
import { api, errorMessage } from '../lib/api';
import { fullDate, relativeTime } from '../lib/format';
import type { CommentThread } from '../lib/types';
import { addCommentMark, commentAnchors, newCommentId, removeCommentMark, scrollToComment } from './comments';

export interface CommentDraft { from: number; to: number; quote: string }

interface Props {
  editor: Editor;
  docId: string;
  userId: string;
  canEdit: boolean;
  isOwner: boolean;
  threads: CommentThread[];
  activeId: string | null;
  draft: CommentDraft | null;
  onActivate: (id: string | null) => void;
  onDraftDone: () => void;
  onChanged: () => Promise<void>;
  onClose: () => void;
  notify: (message: string, kind?: 'info' | 'success' | 'error') => void;
}

/** Comment threads beside the page, in the order their highlights appear in the document. */
export function CommentsPanel(p: Props) {
  const [anchors, setAnchors] = useState<Map<string, number>>(() => commentAnchors(p.editor));
  const [showResolved, setShowResolved] = useState(false);

  useEffect(() => {
    const read = () => setAnchors(commentAnchors(p.editor));
    const onTx = ({ transaction }: { transaction: { docChanged: boolean } }) => { if (transaction.docChanged) read(); };
    read();
    p.editor.on('transaction', onTx);
    return () => { p.editor.off('transaction', onTx); };
  }, [p.editor]);

  const open = p.threads.filter((t) => !t.resolvedAt);
  const resolved = p.threads.filter((t) => t.resolvedAt);
  const order = (t: CommentThread) => anchors.get(t.id) ?? Number.MAX_SAFE_INTEGER;
  const shown = [...open, ...(showResolved ? resolved : [])].sort((a, b) =>
    order(a) - order(b) || a.createdAt.localeCompare(b.createdAt));

  return (
    <aside className="comments" aria-label="Comments">
      <header className="comments-head">
        <h2>Comments {open.length > 0 && <span className="count">{open.length}</span>}</h2>
        {resolved.length > 0 && (
          <label className="toggle">
            <input type="checkbox" checked={showResolved} onChange={(e) => setShowResolved(e.target.checked)} />
            Resolved ({resolved.length})
          </label>
        )}
        <button type="button" className="icon-btn comments-close" aria-label="Close comments" onClick={p.onClose}><X size={18} /></button>
      </header>

      {p.draft && <Composer {...p} draft={p.draft} />}

      {shown.length === 0 && !p.draft && (
        <div className="comments-empty">
          <MessageSquarePlus size={22} strokeWidth={1.6} />
          <p>{p.canEdit
            ? 'Select some text and choose Comment to ask a question or suggest a change.'
            : 'No open comments. You can reply when an editor starts a thread.'}</p>
        </div>
      )}

      <ol className="threads">
        {shown.map((t) => (
          <Thread key={t.id} {...p} thread={t} anchored={anchors.has(t.id)} active={p.activeId === t.id} />
        ))}
      </ol>
    </aside>
  );
}

function Composer(p: Props & { draft: CommentDraft }) {
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { ref.current?.focus(); }, [p.draft]);

  async function submit() {
    const text = body.trim();
    if (!text) return;
    setBusy(true);
    const id = newCommentId();
    // Highlight first so the anchor is saved with the document, then create the thread.
    addCommentMark(p.editor, p.draft.from, p.draft.to, id);
    try {
      await api(`/api/docs/${p.docId}/comments`, { method: 'POST', json: { id, body: text, quote: p.draft.quote } });
      p.onDraftDone();
      await p.onChanged();
      p.onActivate(id);
    } catch (e) {
      removeCommentMark(p.editor, id);
      p.notify(errorMessage(e), 'error');
    }
    setBusy(false);
  }

  return (
    <form className="thread composer is-active" onSubmit={(e) => { e.preventDefault(); submit(); }}>
      <blockquote className="quote">{p.draft.quote}</blockquote>
      <textarea ref={ref} value={body} onChange={(e) => setBody(e.target.value)} rows={3} maxLength={2000}
        aria-label="New comment" placeholder="Add a comment"
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); submit(); }
          if (e.key === 'Escape') p.onDraftDone();
        }} />
      <div className="thread-actions">
        <button type="button" className="btn btn-sm" onClick={p.onDraftDone}>Cancel</button>
        <button type="submit" className="btn btn-primary btn-sm" disabled={busy || !body.trim()}>Comment</button>
      </div>
    </form>
  );
}

function Thread(p: Props & { thread: CommentThread; anchored: boolean; active: boolean }) {
  const t = p.thread;
  const [reply, setReply] = useState('');
  const [busy, setBusy] = useState(false);
  const ref = useRef<HTMLLIElement>(null);
  const canResolve = p.canEdit || t.author.id === p.userId;
  const canDelete = p.isOwner || t.author.id === p.userId;

  useEffect(() => { if (p.active) ref.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }, [p.active]);

  async function run(fn: () => Promise<unknown>, done?: string) {
    setBusy(true);
    try { await fn(); await p.onChanged(); if (done) p.notify(done, 'success'); }
    catch (e) { p.notify(errorMessage(e), 'error'); }
    setBusy(false);
  }

  const sendReply = () => reply.trim() && run(async () => {
    await api(`/api/docs/${p.docId}/comments`, { method: 'POST', json: { parentId: t.id, body: reply.trim() } });
    setReply('');
  });
  const setResolved = (resolved: boolean) => run(async () => {
    await api(`/api/docs/${p.docId}/comments/${t.id}`, { method: 'PATCH', json: { resolved } });
    if (resolved) p.onActivate(null);
  }, resolved ? 'Comment resolved' : 'Comment reopened');
  const remove = () => run(async () => {
    await api(`/api/docs/${p.docId}/comments/${t.id}`, { method: 'DELETE' });
    if (p.canEdit) removeCommentMark(p.editor, t.id);
    p.onActivate(null);
  }, 'Comment deleted');

  return (
    <li ref={ref} className={`thread${p.active ? ' is-active' : ''}${t.resolvedAt ? ' is-resolved' : ''}`}
      onClick={() => { if (!p.active) { p.onActivate(t.id); scrollToComment(p.editor, t.id); } }}>
      <div className="thread-top">
        <Avatar name={t.author.name} color={t.author.color} size={28} />
        <div className="thread-who">
          <strong>{t.author.id === p.userId ? 'You' : t.author.name}</strong>
          <time dateTime={t.createdAt} title={fullDate(t.createdAt)}>{relativeTime(t.createdAt)}</time>
        </div>
        <div className="thread-tools">
          {canResolve && (t.resolvedAt
            ? <button type="button" className="icon-btn" aria-label="Reopen" title="Reopen" disabled={busy}
                onClick={(e) => { e.stopPropagation(); setResolved(false); }}><RotateCcw size={16} /></button>
            : <button type="button" className="icon-btn resolve" aria-label="Resolve" title="Resolve" disabled={busy}
                onClick={(e) => { e.stopPropagation(); setResolved(true); }}><Check size={18} /></button>)}
          {canDelete && (
            <button type="button" className="icon-btn" aria-label="Delete thread" title="Delete thread" disabled={busy}
              onClick={(e) => { e.stopPropagation(); remove(); }}><Trash2 size={16} /></button>
          )}
        </div>
      </div>
      {t.quote && <blockquote className={`quote${p.anchored ? '' : ' is-gone'}`}>{t.quote}</blockquote>}
      {!p.anchored && !t.resolvedAt && <p className="thread-note">The highlighted text has been removed from the document.</p>}
      <p className="thread-body">{t.body}</p>
      {t.replies.map((r) => (
        <div key={r.id} className="reply">
          <Avatar name={r.author.name} color={r.author.color} size={22} />
          <div>
            <p className="reply-who"><strong>{r.author.id === p.userId ? 'You' : r.author.name}</strong>
              <time dateTime={r.createdAt} title={fullDate(r.createdAt)}>{relativeTime(r.createdAt)}</time></p>
            <p className="thread-body">{r.body}</p>
          </div>
        </div>
      ))}
      {t.resolvedAt && <p className="thread-note">Resolved by {t.resolvedByName ?? 'someone'} {relativeTime(t.resolvedAt)}</p>}
      {p.active && !t.resolvedAt && (
        <form className="reply-form" onSubmit={(e) => { e.preventDefault(); sendReply(); }} onClick={(e) => e.stopPropagation()}>
          <textarea value={reply} onChange={(e) => setReply(e.target.value)} rows={1} maxLength={2000}
            aria-label="Reply" placeholder="Reply"
            onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); sendReply(); } }} />
          {reply.trim() && (
            <div className="thread-actions">
              <button type="button" className="btn btn-sm" onClick={() => setReply('')}>Cancel</button>
              <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>Reply</button>
            </div>
          )}
        </form>
      )}
    </li>
  );
}
