import { useEffect, useMemo, useState } from 'react';
import { EditorContent, useEditor } from '@tiptap/react';
import { ArrowLeft, History, RotateCcw } from 'lucide-react';
import { Avatar } from '../components/Avatar';
import { api, errorMessage } from '../lib/api';
import { fullDate } from '../lib/format';
import type { DocFull, VersionFull, VersionSummary } from '../lib/types';
import { previewExtensions } from './extensions';

interface Props {
  doc: DocFull;
  currentHtml: string;
  canRestore: boolean;
  /** Restores the version; resolves when the document has been reloaded. */
  onRestore: (v: VersionSummary) => Promise<boolean>;
  onClose: () => void;
}

const CURRENT = 'current';
const dayLabel = (iso: string) => {
  const d = new Date(iso);
  const today = new Date();
  const yesterday = new Date(Date.now() - 86400000);
  if (d.toDateString() === today.toDateString()) return 'Today';
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return d.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
};
const timeLabel = (iso: string) => new Date(iso).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });

/** Full-screen history: the selected version read-only on the left, the timeline on the right. */
export function HistoryOverlay({ doc, currentHtml, canRestore, onRestore, onClose }: Props) {
  const [versions, setVersions] = useState<VersionSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<string>(CURRENT);
  const [preview, setPreview] = useState<VersionFull | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const editor = useEditor({ extensions: previewExtensions, editable: false, content: currentHtml });

  useEffect(() => {
    api<{ versions: VersionSummary[] }>(`/api/docs/${doc.id}/versions`)
      .then((r) => setVersions(r.versions)).catch((e) => setError(errorMessage(e)));
  }, [doc.id]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    setConfirm(false);
    if (!editor || editor.isDestroyed) return;
    if (selected === CURRENT) { setPreview(null); editor.commands.setContent(currentHtml, { emitUpdate: false }); return; }
    let live = true;
    api<{ version: VersionFull }>(`/api/docs/${doc.id}/versions/${selected}`)
      .then((r) => { if (live && !editor.isDestroyed) { setPreview(r.version); editor.commands.setContent(r.version.content, { emitUpdate: false }); } })
      .catch((e) => live && setError(errorMessage(e)));
    return () => { live = false; };
  }, [selected, editor, doc.id, currentHtml]);

  const groups = useMemo(() => {
    const out: { day: string; items: VersionSummary[] }[] = [];
    for (const v of versions ?? []) {
      const day = dayLabel(v.createdAt);
      if (out.at(-1)?.day !== day) out.push({ day, items: [] });
      out.at(-1)!.items.push(v);
    }
    return out;
  }, [versions]);

  const chosen = versions?.find((v) => v.id === selected);

  async function restore() {
    if (!chosen) return;
    setBusy(true);
    const ok = await onRestore(chosen);
    setBusy(false);
    if (ok) onClose();
  }

  return (
    <div className="history" role="dialog" aria-modal="true" aria-labelledby="history-title">
      <header className="history-head">
        <button type="button" className="icon-btn" aria-label="Back to the document" onClick={onClose}><ArrowLeft size={20} /></button>
        <div className="history-titles">
          <h1 id="history-title">Version history</h1>
          <p>{selected === CURRENT ? `${doc.title}: current version` : chosen && `${preview?.title ?? chosen.title}: ${fullDate(chosen.createdAt)}`}</p>
        </div>
        {selected !== CURRENT && canRestore && (confirm ? (
          <div className="history-confirm" role="alert">
            <span>Replace the current text with this version? The current text stays in history.</span>
            <button type="button" className="btn" onClick={() => setConfirm(false)}>Cancel</button>
            <button type="button" className="btn btn-primary" disabled={busy} onClick={restore}>{busy ? 'Restoring…' : 'Restore'}</button>
          </div>
        ) : (
          <button type="button" className="btn btn-primary" onClick={() => setConfirm(true)}><RotateCcw size={16} /> Restore this version</button>
        ))}
      </header>
      <div className="history-body">
        <div className="history-preview">
          <article className="page">
            {preview && preview.title !== doc.title && <p className="history-oldtitle">Titled “{preview.title}” in this version</p>}
            <EditorContent editor={editor} className="doc-body" />
          </article>
        </div>
        <aside className="history-list" aria-label="Versions">
          <button type="button" className={`version${selected === CURRENT ? ' is-on' : ''}`} onClick={() => setSelected(CURRENT)}>
            <strong>Current version</strong>
            <span className="version-who">
              {doc.updatedBy ? doc.updatedBy.name : doc.owner.name}, {fullDate(doc.updatedAt)}
            </span>
          </button>
          {error && <p className="history-error">{error}</p>}
          {versions === null && !error && <p className="muted small history-pad">Loading history…</p>}
          {versions?.length === 0 && (
            <div className="history-empty">
              <History size={22} strokeWidth={1.6} />
              <p>No earlier versions yet. A version is kept each time someone else starts editing, or after a pause of a few minutes.</p>
            </div>
          )}
          {groups.map((g) => (
            <section key={g.day}>
              <h2>{g.day}</h2>
              {g.items.map((v) => (
                <button key={v.id} type="button" className={`version${selected === v.id ? ' is-on' : ''}`} onClick={() => setSelected(v.id)}>
                  <strong>{timeLabel(v.createdAt)}</strong>
                  <span className="version-who">
                    {v.author && <Avatar name={v.author.name} color={v.author.color} size={18} />}
                    {v.author?.name ?? 'Unknown'}
                  </span>
                </button>
              ))}
            </section>
          ))}
        </aside>
      </div>
    </div>
  );
}
