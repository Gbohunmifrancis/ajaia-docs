import express, { type NextFunction, type Request, type Response } from 'express';
import crypto from 'node:crypto';
import { JsonStore } from './store.js';
import { accessFor, canDelete, canEdit, canShare, canView } from './access.js';
import type { Db, Doc, Role, User } from './types.js';

const MAX_TEXT = 200_000;
const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;
const UPLOAD_EXTS = ['.txt', '.md', '.docx'];
const VERSION_GAP_MS = 30_000;
const MAX_VERSIONS = 20;

const id = () => crypto.randomUUID();
const now = () => new Date().toISOString();

function textToContent(text: string) {
  const blocks = text.replace(/\r\n/g, '\n').split(/\n{2,}/).map((b) => b.trim()).filter(Boolean);
  const content = (blocks.length ? blocks : ['']).map((block) => {
    const heading = block.match(/^(#{1,3})\s+(.*)$/s);
    if (heading) {
      return { type: 'heading', attrs: { level: heading[1].length },
        content: [{ type: 'text', text: heading[2].replace(/\n/g, ' ') }] };
    }
    const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
    if (lines.length > 1 && lines.every((l) => /^[-*]\s+/.test(l))) {
      return { type: 'bulletList', content: lines.map((l) => ({
        type: 'listItem',
        content: [{ type: 'paragraph', content: [{ type: 'text', text: l.replace(/^[-*]\s+/, '') }] }],
      })) };
    }
    return { type: 'paragraph',
      content: [{ type: 'text', text: block.replace(/\n/g, ' ') }] };
  });
  return { type: 'doc', content };
}

export function createApp(store = new JsonStore()) {
  const app = express();
  app.use(express.json({ limit: '3mb' }));

  const fail = (res: Response, status: number, error: string) =>
    res.status(status).json({ error });

  function currentUser(req: Request, db: Db): User | null {
    // Demo auth: the client sends the selected seeded user. A production build
    // replaces this header with a verified session/JWT — see ARCHITECTURE.md.
    const uid = req.header('x-user-id');
    return db.users.find((u) => u.id === uid) ?? null;
  }

  function withUser(fn: (req: Request, res: Response, db: Db, user: User) => void) {
    return (req: Request, res: Response) => {
      const db = store.load();
      const user = currentUser(req, db);
      if (!user) return fail(res, 401, 'Select a user to continue.');
      fn(req, res, db, user);
    };
  }

  const summary = (d: Doc, userId: string, db: Db) => ({
    id: d.id, title: d.title, ownerId: d.ownerId,
    ownerName: db.users.find((u) => u.id === d.ownerId)?.name ?? 'Unknown',
    access: accessFor(d, userId),
    createdAt: d.createdAt, updatedAt: d.updatedAt,
    wordCount: d.text.trim() ? d.text.trim().split(/\s+/).length : 0,
    preview: d.text.replace(/\s+/g, ' ').slice(0, 140),
  });
  const full = (d: Doc, userId: string, db: Db) => ({
    ...summary(d, userId, db), content: d.content, text: d.text,
    shares: d.shares.map((s) => ({
      ...s, name: db.users.find((u) => u.id === s.userId)?.name ?? s.userId,
      email: db.users.find((u) => u.id === s.userId)?.email ?? '',
    })),
    versions: d.versions.map(({ id: vid, createdAt, title, byUserId }) => ({
      id: vid, createdAt, title,
      byName: db.users.find((u) => u.id === byUserId)?.name ?? byUserId,
    })),
  });

  function findDoc(req: Request, res: Response, db: Db, user: User,
                   check: (d: Doc, uid: string) => boolean, denied: string): Doc | null {
    const d = db.docs.find((x) => x.id === req.params.id);
    if (!d) { fail(res, 404, 'Document not found.'); return null; }
    if (!check(d, user.id)) { fail(res, 403, denied); return null; }
    return d;
  }

  function snapshot(d: Doc, byUserId: string, force = false) {
    const last = d.versions[d.versions.length - 1];
    if (!force && last && Date.now() - Date.parse(last.createdAt) < VERSION_GAP_MS) return;
    d.versions.push({ id: id(), createdAt: now(), title: d.title,
      content: d.content, text: d.text, byUserId });
    if (d.versions.length > MAX_VERSIONS) d.versions = d.versions.slice(-MAX_VERSIONS);
  }

  const validTitle = (t: unknown): t is string =>
    typeof t === 'string' && t.trim().length >= 1 && t.trim().length <= 120;

  app.get('/api/health', (_req, res) => res.json({ ok: true }));
  app.get('/api/users', (_req, res) => res.json({ users: store.load().users }));

  app.get('/api/docs', withUser((req, res, db, user) => {
    const visible = db.docs.filter((d) => canView(d, user.id));
    res.json({
      owned: visible.filter((d) => d.ownerId === user.id)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).map((d) => summary(d, user.id, db)),
      shared: visible.filter((d) => d.ownerId !== user.id)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).map((d) => summary(d, user.id, db)),
    });
  }));

  app.post('/api/docs', withUser((req, res, db, user) => {
    const title = req.body?.title ?? 'Untitled document';
    if (!validTitle(title)) return fail(res, 400, 'Title must be 1–120 characters.');
    const d: Doc = {
      id: id(), title: title.trim(), ownerId: user.id, shares: [],
      content: req.body?.content ?? { type: 'doc', content: [{ type: 'paragraph' }] },
      text: typeof req.body?.text === 'string' ? req.body.text.slice(0, MAX_TEXT) : '',
      createdAt: now(), updatedAt: now(), versions: [],
    };
    db.docs.push(d); store.save(db);
    res.status(201).json({ doc: full(d, user.id, db) });
  }));

  app.post('/api/docs/import', withUser((req, res, db, user) => {
    const { filename, size, text } = req.body ?? {};
    if (typeof filename !== 'string' || typeof text !== 'string')
      return fail(res, 400, 'Upload a .txt, .md or .docx file.');
    const ext = filename.slice(filename.lastIndexOf('.')).toLowerCase();
    if (!UPLOAD_EXTS.includes(ext))
      return fail(res, 400, `Unsupported file type "${ext || 'unknown'}". Use .txt, .md or .docx.`);
    if (typeof size === 'number' && size > MAX_UPLOAD_BYTES)
      return fail(res, 400, 'File is too large. Maximum size is 2 MB.');
    if (!text.trim()) return fail(res, 400, 'That file appears to be empty.');
    if (text.length > MAX_TEXT) return fail(res, 400, 'File content is too large to import.');
    const title = filename.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim().slice(0, 120) || 'Imported document';
    const d: Doc = {
      id: id(), title, ownerId: user.id, shares: [],
      content: textToContent(text), text,
      createdAt: now(), updatedAt: now(), versions: [],
    };
    db.docs.push(d); store.save(db);
    res.status(201).json({ doc: full(d, user.id, db) });
  }));

  app.get('/api/docs/:id', withUser((req, res, db, user) => {
    const d = findDoc(req, res, db, user, canView, 'You do not have access to this document.');
    if (d) res.json({ doc: full(d, user.id, db) });
  }));

  app.patch('/api/docs/:id', withUser((req, res, db, user) => {
    const d = findDoc(req, res, db, user, canEdit, 'Viewers cannot edit this document.');
    if (!d) return;
    const { title, content, text } = req.body ?? {};
    if (title !== undefined && !validTitle(title))
      return fail(res, 400, 'Title must be 1–120 characters.');
    if (text !== undefined && (typeof text !== 'string' || text.length > MAX_TEXT))
      return fail(res, 400, 'Document content is too large.');
    if (content !== undefined && (typeof content !== 'object' || content === null))
      return fail(res, 400, 'Invalid document content.');
    snapshot(d, user.id); // keep the pre-edit state, throttled
    if (title !== undefined) d.title = title.trim();
    if (content !== undefined) d.content = content;
    if (text !== undefined) d.text = text;
    d.updatedAt = now(); store.save(db);
    res.json({ doc: full(d, user.id, db) });
  }));

  app.delete('/api/docs/:id', withUser((req, res, db, user) => {
    const d = findDoc(req, res, db, user, canDelete, 'Only the owner can delete this document.');
    if (!d) return;
    db.docs = db.docs.filter((x) => x.id !== d.id); store.save(db);
    res.json({ ok: true });
  }));

  app.post('/api/docs/:id/share', withUser((req, res, db, user) => {
    const d = findDoc(req, res, db, user, canShare, 'Only the owner can share this document.');
    if (!d) return;
    const { userId, role } = req.body ?? {};
    if (role !== 'viewer' && role !== 'editor')
      return fail(res, 400, 'Role must be "viewer" or "editor".');
    const target = db.users.find((u) => u.id === userId);
    if (!target) return fail(res, 400, 'That user does not exist.');
    if (target.id === d.ownerId) return fail(res, 400, 'The owner already has full access.');
    const existing = d.shares.find((s) => s.userId === target.id);
    if (existing) existing.role = role as Role;
    else d.shares.push({ userId: target.id, role: role as Role });
    d.updatedAt = now(); store.save(db);
    res.json({ doc: full(d, user.id, db) });
  }));

  app.delete('/api/docs/:id/share/:userId', withUser((req, res, db, user) => {
    const d = findDoc(req, res, db, user, canShare, 'Only the owner can change sharing.');
    if (!d) return;
    d.shares = d.shares.filter((s) => s.userId !== req.params.userId);
    d.updatedAt = now(); store.save(db);
    res.json({ doc: full(d, user.id, db) });
  }));

  app.post('/api/docs/:id/restore/:versionId', withUser((req, res, db, user) => {
    const d = findDoc(req, res, db, user, canEdit, 'Viewers cannot restore versions.');
    if (!d) return;
    const v = d.versions.find((x) => x.id === req.params.versionId);
    if (!v) return fail(res, 404, 'Version not found.');
    snapshot(d, user.id, true); // restoring is itself undoable
    d.title = v.title; d.content = v.content; d.text = v.text;
    d.updatedAt = now(); store.save(db);
    res.json({ doc: full(d, user.id, db) });
  }));

  app.use('/api', (_req, res) => fail(res, 404, 'Not found.'));
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    if (err.message?.includes('JSON')) return fail(res, 400, 'Invalid request body.');
    console.error(err);
    fail(res, 500, 'Something went wrong. Please try again.');
  });
  return app;
}
