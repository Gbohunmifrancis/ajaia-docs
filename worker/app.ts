import { Hono, type Context } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { canEdit, canManage } from './access';
import { hashPassword, newToken, sha256, verifyPassword } from './auth';
import { convertUpload, MAX_UPLOAD_BYTES } from './convert';
import { HttpError } from './errors';
import { htmlToText, sanitizeHtml, wordCount } from './html';
import { Repo } from './repo';
import type { Env, UserRow } from './types';

const SESSION_COOKIE = 'ajaia_session';
const SESSION_TTL_MS = 14 * 24 * 60 * 60 * 1000;
const MAX_CONTENT_CHARS = 1_000_000;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_MAX_FAILURES = 8;
const PRESENCE_WINDOW_MS = 20 * 1000;
/** Autosaves by the same person within this window share one history entry. */
const SNAPSHOT_GAP_MS = 5 * 60 * 1000;
const COMMENT_ID_RE = /^c_[A-Za-z0-9]{12,32}$/;

type AppEnv = { Bindings: Env; Variables: { user: UserRow; repo: Repo } };
type Ctx = Context<AppEnv>;

// ---------- input validation ----------
async function jsonBody(c: Ctx): Promise<Record<string, unknown>> {
  const body = await c.req.json().catch(() => null);
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new HttpError(400, 'Request body must be a JSON object.');
  return body as Record<string, unknown>;
}

function title(value: unknown): string {
  if (typeof value !== 'string') throw new HttpError(400, 'Title must be text.');
  const t = value.replace(/\s+/g, ' ').trim();
  if (!t) throw new HttpError(400, 'Title can’t be empty.');
  if (t.length > 120) throw new HttpError(400, 'Title must be 120 characters or fewer.');
  return t;
}

function email(value: unknown): string {
  const e = typeof value === 'string' ? value.trim().toLowerCase() : '';
  if (!EMAIL_RE.test(e)) throw new HttpError(400, 'Enter a valid email address.');
  return e;
}

function role(value: unknown): 'viewer' | 'editor' {
  if (value !== 'viewer' && value !== 'editor') throw new HttpError(400, 'Role must be "viewer" or "editor".');
  return value;
}

function content(value: unknown): { html: string; text: string } {
  if (typeof value !== 'string') throw new HttpError(400, 'Content must be an HTML string.');
  if (value.length > MAX_CONTENT_CHARS) throw new HttpError(413, 'This document is too large to save (1 MB limit).');
  const html = sanitizeHtml(value);
  return { html, text: htmlToText(html) };
}

async function uploadedFile(c: Ctx): Promise<File> {
  const form = await c.req.formData().catch(() => null);
  const file = form?.get('file');
  if (!file || typeof file === 'string') throw new HttpError(400, 'Attach a file in the "file" field.');
  return file;
}

// ---------- serialisers ----------
function newCommentId() {
  const bytes = crypto.getRandomValues(new Uint8Array(20));
  const abc = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  return 'c_' + Array.from(bytes, (b) => abc[b % abc.length]).join('');
}

const publicUser = (u: UserRow) => ({ id: u.id, name: u.name, email: u.email, color: u.color });

export function createApp() {
  const app = new Hono<AppEnv>().basePath('/api');

  app.onError((err, c) => {
    if (err instanceof HttpError) return c.json({ error: err.message, ...err.details }, err.status);
    console.error(err);
    return c.json({ error: 'Something went wrong on our side. Please try again.' }, 500);
  });
  app.notFound((c) => c.json({ error: 'Not found.' }, 404));

  app.use('*', async (c, next) => {
    c.set('repo', new Repo(c.env.DB));
    await next();
    c.header('Cache-Control', 'no-store');
  });
  app.use('*', bodyLimit({
    maxSize: MAX_UPLOAD_BYTES + 512 * 1024,
    onError: (c) => c.json({ error: 'Request is too large. Files must be under 2 MB.' }, 413),
  }));

  app.get('/health', (c) => c.json({ ok: true }));

  // ---------- auth ----------
  async function startSession(c: Ctx, user: UserRow) {
    const token = newToken();
    await c.var.repo.createSession(await sha256(token), user.id, SESSION_TTL_MS);
    setCookie(c, SESSION_COOKIE, token, {
      httpOnly: true, secure: new URL(c.req.url).protocol === 'https:', sameSite: 'Lax',
      path: '/', maxAge: SESSION_TTL_MS / 1000,
    });
  }

  app.post('/auth/login', async (c) => {
    const body = await jsonBody(c);
    const e = email(body.email);
    const password = typeof body.password === 'string' ? body.password : '';
    // Slow down password guessing: after repeated failures for one email, refuse for a while.
    if (await c.var.repo.recentFailures(e, LOGIN_WINDOW_MS) >= LOGIN_MAX_FAILURES) {
      throw new HttpError(429, 'Too many sign-in attempts for this email. Wait 15 minutes and try again.');
    }
    const user = await c.var.repo.userByEmail(e);
    // Same message for unknown email and wrong password: don't reveal which accounts exist.
    if (!user || !(await verifyPassword(password, user.password_hash))) {
      await c.var.repo.recordFailure(e);
      throw new HttpError(401, 'That email and password don’t match an account.');
    }
    await c.var.repo.clearFailures(e);
    await startSession(c, user);
    return c.json({ user: publicUser(user) });
  });

  app.post('/auth/signup', async (c) => {
    const body = await jsonBody(c);
    const e = email(body.email);
    const name = typeof body.name === 'string' ? body.name.replace(/\s+/g, ' ').trim() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    if (name.length < 2 || name.length > 60) throw new HttpError(400, 'Name must be 2–60 characters.');
    if (password.length < 8) throw new HttpError(400, 'Password must be at least 8 characters.');
    if (await c.var.repo.userByEmail(e)) throw new HttpError(409, 'An account with that email already exists. Sign in instead.');
    const user = await c.var.repo.createUser({ email: e, name, passwordHash: await hashPassword(password) });
    await startSession(c, user);
    return c.json({ user: publicUser(user) }, 201);
  });

  app.post('/auth/logout', async (c) => {
    const token = getCookie(c, SESSION_COOKIE);
    if (token) await c.var.repo.deleteSession(await sha256(token));
    deleteCookie(c, SESSION_COOKIE, { path: '/' });
    return c.json({ ok: true });
  });

  // Everything below requires a signed-in user.
  app.use('*', async (c, next) => {
    const token = getCookie(c, SESSION_COOKIE);
    const user = token ? await c.var.repo.userForSession(await sha256(token)) : null;
    if (!user) throw new HttpError(401, 'Please sign in to continue.');
    c.set('user', user);
    await next();
  });

  app.get('/auth/me', (c) => c.json({ user: publicUser(c.var.user) }));

  app.get('/users', async (c) => {
    const q = (c.req.query('q') ?? '').trim().slice(0, 60);
    return c.json({ users: (await c.var.repo.searchUsers(q, c.var.user.id)).map(publicUser) });
  });

  // ---------- documents ----------
  async function loadDoc(c: Ctx) {
    const doc = await c.var.repo.docWithAccess(c.req.param('id') ?? '', c.var.user.id);
    // 404 (not 403) when the caller has no access, so ids of private documents aren't confirmed.
    if (!doc) throw new HttpError(404, 'This document doesn’t exist or hasn’t been shared with you.');
    return doc;
  }

  async function fullDoc(c: Ctx, id: string) {
    const doc = (await c.var.repo.docWithAccess(id, c.var.user.id))!;
    const [owner, shares, info] = await Promise.all([
      c.var.repo.userById(doc.owner_id), c.var.repo.shares(id), c.var.repo.versionInfo(id),
    ]);
    return {
      id: doc.id, title: doc.title, content: doc.content, version: doc.version,
      access: doc.access, owner: owner && publicUser(owner),
      shares: shares.map((s) => ({ ...publicUser(s), role: s.role })),
      wordCount: wordCount(doc.plain_text), sourceFilename: doc.source_filename,
      createdAt: doc.created_at, updatedAt: doc.updated_at,
      updatedBy: info?.updated_by ? { id: info.updated_by, name: info.updated_by_name } : null,
    };
  }

  app.get('/docs', async (c) => {
    const q = (c.req.query('q') ?? '').trim().slice(0, 100);
    const rows = await c.var.repo.listDocs(c.var.user.id, q);
    return c.json({
      documents: rows.map((r) => ({
        id: r.id, title: r.title, access: r.access,
        // Most documents open with their title as a heading; don't repeat it in the preview.
        preview: String(r.preview).startsWith(String(r.title)) ? String(r.preview).slice(String(r.title).length).trim() : r.preview,
        owner: { id: r.owner_id, name: r.owner_name, color: r.owner_color },
        updatedAt: r.updated_at, createdAt: r.created_at, updatedByName: r.updated_by_name,
        shareCount: r.share_count, sourceFilename: r.source_filename,
      })),
    });
  });

  app.post('/docs', async (c) => {
    const body = await jsonBody(c);
    const t = body.title === undefined ? 'Untitled document' : title(body.title);
    const { html, text } = body.content === undefined ? { html: '<p></p>', text: '' } : content(body.content);
    const id = await c.var.repo.createDoc({ ownerId: c.var.user.id, title: t, html, text });
    return c.json({ document: await fullDoc(c, id) }, 201);
  });

  // Upload flow 1: a file becomes a new document owned by the uploader.
  app.post('/docs/import', async (c) => {
    const file = await uploadedFile(c);
    const converted = await convertUpload(file);
    const id = await c.var.repo.createDoc({
      ownerId: c.var.user.id, title: converted.title, html: converted.html,
      text: htmlToText(converted.html), sourceFilename: file.name,
    });
    return c.json({ document: await fullDoc(c, id), warnings: converted.warnings }, 201);
  });

  // Upload flow 2: convert a file so an editor can insert it into an existing draft.
  app.post('/convert', async (c) => {
    const converted = await convertUpload(await uploadedFile(c));
    return c.json(converted);
  });

  app.get('/docs/:id', async (c) => {
    const doc = await loadDoc(c);
    return c.json({ document: await fullDoc(c, doc.id) });
  });

  // Cheap endpoint the editor polls to notice other people's saves.
  app.get('/docs/:id/version', async (c) => {
    const doc = await loadDoc(c);
    const info = await c.var.repo.versionInfo(doc.id);
    return c.json({ version: info!.version, updatedAt: info!.updated_at,
      updatedBy: info!.updated_by ? { id: info!.updated_by, name: info!.updated_by_name } : null,
      access: doc.access });
  });

  app.patch('/docs/:id', async (c) => {
    const doc = await loadDoc(c);
    if (!canEdit(doc.access)) throw new HttpError(403, 'You have view-only access to this document.');
    const body = await jsonBody(c);
    if (!Number.isInteger(body.baseVersion)) throw new HttpError(400, 'baseVersion is required.');
    if (body.title === undefined && body.content === undefined) throw new HttpError(400, 'Nothing to update.');
    const patch = {
      title: body.title === undefined ? undefined : title(body.title),
      ...(body.content === undefined ? {} : content(body.content)),
    };
    // Keep the state being replaced in history when it marks a natural checkpoint: the first edit,
    // a change of author, or a pause of more than a few minutes. Continuous autosaves don't flood it.
    const last = await c.var.repo.lastSnapshot(doc.id);
    const checkpoint = !last || doc.updated_by !== c.var.user.id
      || Date.parse(doc.updated_at) - Date.parse(last.created_at) > SNAPSHOT_GAP_MS;
    const ok = await c.var.repo.updateDoc(doc.id, body.baseVersion as number, c.var.user.id, patch,
      checkpoint ? doc : undefined);
    if (!ok) await conflict(c, doc.id);
    const info = await c.var.repo.versionInfo(doc.id);
    return c.json({ version: info!.version, updatedAt: info!.updated_at, wordCount: wordCount(patch.text ?? doc.plain_text) });
  });

  async function conflict(c: Ctx, id: string): Promise<never> {
    const info = await c.var.repo.versionInfo(id);
    throw new HttpError(409, `${info?.updated_by_name ?? 'Someone'} saved a newer version of this document.`, {
      currentVersion: info?.version,
    });
  }

  // ---------- version history ----------
  app.get('/docs/:id/versions', async (c) => {
    const doc = await loadDoc(c);
    const rows = await c.var.repo.listVersions(doc.id);
    return c.json({
      versions: rows.map((r) => ({
        id: r.id, version: r.version, title: r.title, createdAt: r.created_at, chars: r.chars,
        author: r.author_id ? { id: r.author_id, name: r.author_name, color: r.author_color } : null,
      })),
    });
  });

  app.get('/docs/:id/versions/:versionId', async (c) => {
    const doc = await loadDoc(c);
    const v = await c.var.repo.getVersion(doc.id, c.req.param('versionId'));
    if (!v) throw new HttpError(404, 'That version is no longer in this document’s history.');
    return c.json({ version: { id: v.id, version: v.version, title: v.title, content: v.content,
      createdAt: v.created_at, wordCount: wordCount(v.plain_text) } });
  });

  // Restoring is an ordinary edit: the current state goes into history first, so it can be undone.
  app.post('/docs/:id/versions/:versionId/restore', async (c) => {
    const doc = await loadDoc(c);
    if (!canEdit(doc.access)) throw new HttpError(403, 'You have view-only access to this document.');
    const body = await jsonBody(c);
    if (!Number.isInteger(body.baseVersion)) throw new HttpError(400, 'baseVersion is required.');
    const v = await c.var.repo.getVersion(doc.id, c.req.param('versionId'));
    if (!v) throw new HttpError(404, 'That version is no longer in this document’s history.');
    const ok = await c.var.repo.updateDoc(doc.id, body.baseVersion as number, c.var.user.id,
      { title: v.title, html: v.content, text: v.plain_text }, doc);
    if (!ok) await conflict(c, doc.id);
    return c.json({ document: await fullDoc(c, doc.id) });
  });

  // ---------- presence ----------
  // The editor calls this every few seconds: it records "I'm here" and returns everything the
  // page needs to stay current (newer saves, access changes, who else is here, new comments).
  app.post('/docs/:id/presence', async (c) => {
    const doc = await loadDoc(c);
    const [viewers, info, commentsStamp] = await Promise.all([
      c.var.repo.heartbeat(doc.id, c.var.user.id, PRESENCE_WINDOW_MS),
      c.var.repo.versionInfo(doc.id),
      c.var.repo.commentsStamp(doc.id),
    ]);
    return c.json({
      version: info!.version, updatedAt: info!.updated_at,
      updatedBy: info!.updated_by ? { id: info!.updated_by, name: info!.updated_by_name } : null,
      access: doc.access, viewers, commentsStamp,
    });
  });

  app.post('/docs/:id/presence/leave', async (c) => {
    const doc = await loadDoc(c);
    await c.var.repo.leave(doc.id, c.var.user.id);
    return c.json({ ok: true });
  });

  // ---------- comments ----------
  app.get('/docs/:id/comments', async (c) => {
    const doc = await loadDoc(c);
    const rows = await c.var.repo.listComments(doc.id);
    const toComment = (r: Record<string, unknown>) => ({
      id: r.id as string, body: r.body as string, createdAt: r.created_at as string,
      author: { id: r.author_id as string, name: r.author_name as string, color: r.author_color as string },
    });
    const threads = rows.filter((r) => !r.parent_id).map((r) => ({
      ...toComment(r), quote: r.quote as string | null,
      resolvedAt: r.resolved_at as string | null, resolvedByName: r.resolved_by_name as string | null,
      replies: rows.filter((x) => x.parent_id === r.id).map(toComment),
    }));
    return c.json({ comments: threads });
  });

  app.post('/docs/:id/comments', async (c) => {
    const doc = await loadDoc(c);
    const body = await jsonBody(c);
    const text = typeof body.body === 'string' ? body.body.trim() : '';
    if (!text) throw new HttpError(400, 'Write a comment first.');
    if (text.length > 2000) throw new HttpError(400, 'Comments must be 2,000 characters or fewer.');

    if (body.parentId !== undefined) {
      // Replies: anyone who can open the document, viewers included.
      const parent = await c.var.repo.getComment(doc.id, String(body.parentId));
      if (!parent || parent.parent_id) throw new HttpError(404, 'That comment no longer exists.');
      const id = newCommentId();
      await c.var.repo.createComment({ id, docId: doc.id, parentId: parent.id, authorId: c.var.user.id, body: text, quote: null });
      return c.json({ id }, 201);
    }

    // A new thread highlights text in the document, so it needs edit access. The client picks the id
    // so it can put the highlight in the document before the comment exists.
    if (!canEdit(doc.access)) throw new HttpError(403, 'You have view-only access: you can reply to comments but not start new ones.');
    const id = body.id === undefined ? newCommentId() : String(body.id);
    if (!COMMENT_ID_RE.test(id)) throw new HttpError(400, 'Comment id is malformed.');
    const quote = typeof body.quote === 'string' ? body.quote.replace(/\s+/g, ' ').trim().slice(0, 300) || null : null;
    try {
      await c.var.repo.createComment({ id, docId: doc.id, parentId: null, authorId: c.var.user.id, body: text, quote });
    } catch {
      throw new HttpError(409, 'A comment with that id already exists.');
    }
    return c.json({ id }, 201);
  });

  async function loadComment(c: Ctx) {
    const doc = await loadDoc(c);
    const comment = await c.var.repo.getComment(doc.id, c.req.param('commentId') ?? '');
    if (!comment) throw new HttpError(404, 'That comment no longer exists.');
    return { doc, comment };
  }

  app.patch('/docs/:id/comments/:commentId', async (c) => {
    const { doc, comment } = await loadComment(c);
    if (comment.parent_id) throw new HttpError(400, 'Only a whole thread can be resolved.');
    if (!canEdit(doc.access) && comment.author_id !== c.var.user.id) {
      throw new HttpError(403, 'Only editors and the person who started this thread can resolve it.');
    }
    const body = await jsonBody(c);
    if (typeof body.resolved !== 'boolean') throw new HttpError(400, 'resolved must be true or false.');
    await c.var.repo.setResolved(comment.id, body.resolved ? c.var.user.id : null);
    return c.json({ ok: true });
  });

  app.delete('/docs/:id/comments/:commentId', async (c) => {
    const { doc, comment } = await loadComment(c);
    if (!canManage(doc.access) && comment.author_id !== c.var.user.id) {
      throw new HttpError(403, 'Only the comment’s author or the document owner can delete it.');
    }
    await c.var.repo.deleteComment(comment.id);
    return c.json({ ok: true });
  });

  app.delete('/docs/:id', async (c) => {
    const doc = await loadDoc(c);
    if (!canManage(doc.access)) throw new HttpError(403, 'Only the owner can delete this document.');
    await c.var.repo.deleteDoc(doc.id);
    return c.json({ ok: true });
  });

  // ---------- sharing ----------
  app.put('/docs/:id/shares', async (c) => {
    const doc = await loadDoc(c);
    if (!canManage(doc.access)) throw new HttpError(403, 'Only the owner can change who has access.');
    const body = await jsonBody(c);
    const target = await c.var.repo.userByEmail(email(body.email));
    if (!target) throw new HttpError(404, 'No Ajaia Docs account uses that email. Ask them to sign up first.');
    if (target.id === doc.owner_id) throw new HttpError(400, 'You already own this document.');
    await c.var.repo.upsertShare(doc.id, target.id, role(body.role));
    return c.json({ document: await fullDoc(c, doc.id) });
  });

  app.delete('/docs/:id/shares/:userId', async (c) => {
    const doc = await loadDoc(c);
    const userId = c.req.param('userId');
    // Owners can remove anyone; a collaborator can remove themselves ("leave").
    if (!canManage(doc.access) && userId !== c.var.user.id) {
      throw new HttpError(403, 'Only the owner can change who has access.');
    }
    await c.var.repo.removeShare(doc.id, userId);
    return c.json({ ok: true });
  });

  return app;
}
