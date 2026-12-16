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
    const user = await c.var.repo.userByEmail(e);
    // Same message for unknown email and wrong password: don't reveal which accounts exist.
    if (!user || !(await verifyPassword(password, user.password_hash))) {
      throw new HttpError(401, 'That email and password don’t match an account.');
    }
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
    const ok = await c.var.repo.updateDoc(doc.id, body.baseVersion as number, c.var.user.id, patch);
    if (!ok) {
      const info = await c.var.repo.versionInfo(doc.id);
      throw new HttpError(409, `${info?.updated_by_name ?? 'Someone'} saved a newer version of this document.`, {
        currentVersion: info?.version,
      });
    }
    const info = await c.var.repo.versionInfo(doc.id);
    return c.json({ version: info!.version, updatedAt: info!.updated_at, wordCount: wordCount(patch.text ?? doc.plain_text) });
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
