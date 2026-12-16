import type { Access, DocumentRow, UserRow } from './types';

const now = () => new Date().toISOString();
export const newId = (prefix: string) => `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`;

/** All SQL lives here; routes stay about HTTP and rules. */
export class Repo {
  constructor(private db: D1Database) {}

  // ---------- users & sessions ----------
  userByEmail(email: string) {
    return this.db.prepare('SELECT id, email, name, color, password_hash FROM users WHERE email = ?')
      .bind(email).first<UserRow & { password_hash: string }>();
  }

  async createUser(u: { email: string; name: string; passwordHash: string }) {
    const palette = ['#0f766e', '#b45309', '#7c3aed', '#be123c', '#1d4ed8', '#4d7c0f'];
    const user: UserRow = { id: newId('u'), email: u.email, name: u.name,
      color: palette[Math.floor(Math.random() * palette.length)] };
    await this.db.prepare('INSERT INTO users (id, email, name, color, password_hash, created_at) VALUES (?, ?, ?, ?, ?, ?)')
      .bind(user.id, user.email, user.name, user.color, u.passwordHash, now()).run();
    return user;
  }

  searchUsers(q: string, excludeId: string) {
    const like = `%${q.replace(/[%_]/g, '')}%`;
    return this.db.prepare(
      'SELECT id, email, name, color FROM users WHERE id != ? AND (name LIKE ? OR email LIKE ?) ORDER BY name LIMIT 8')
      .bind(excludeId, like, like).all<UserRow>().then((r) => r.results);
  }

  async createSession(tokenHash: string, userId: string, ttlMs: number) {
    await this.db.batch([
      this.db.prepare('DELETE FROM sessions WHERE expires_at < ?').bind(now()),
      this.db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)')
        .bind(tokenHash, userId, new Date(Date.now() + ttlMs).toISOString()),
    ]);
  }

  userForSession(tokenHash: string) {
    return this.db.prepare(
      `SELECT u.id, u.email, u.name, u.color FROM sessions s JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ? AND s.expires_at > ?`)
      .bind(tokenHash, now()).first<UserRow>();
  }

  deleteSession(tokenHash: string) {
    return this.db.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(tokenHash).run();
  }

  // ---------- documents ----------
  /** The document plus the caller's access level, or null if they have none. */
  async docWithAccess(docId: string, userId: string) {
    const row = await this.db.prepare(
      `SELECT d.*, CASE WHEN d.owner_id = ?1 THEN 'owner' ELSE s.role END AS access
       FROM documents d LEFT JOIN document_shares s ON s.document_id = d.id AND s.user_id = ?1
       WHERE d.id = ?2`)
      .bind(userId, docId).first<DocumentRow & { access: Access | null }>();
    return row && row.access ? row : null;
  }

  listDocs(userId: string, q: string) {
    const like = `%${q.replace(/[%_]/g, '')}%`;
    return this.db.prepare(
      `SELECT d.id, d.title, d.updated_at, d.created_at, d.source_filename,
              substr(d.plain_text, 1, 240) AS preview,
              CASE WHEN d.owner_id = ?1 THEN 'owner' ELSE s.role END AS access,
              o.id AS owner_id, o.name AS owner_name, o.color AS owner_color,
              e.name AS updated_by_name,
              (SELECT count(*) FROM document_shares x WHERE x.document_id = d.id) AS share_count
       FROM documents d
       JOIN users o ON o.id = d.owner_id
       LEFT JOIN users e ON e.id = d.updated_by
       LEFT JOIN document_shares s ON s.document_id = d.id AND s.user_id = ?1
       WHERE (d.owner_id = ?1 OR s.user_id IS NOT NULL)
         AND (?2 = '%%' OR d.title LIKE ?2 OR d.plain_text LIKE ?2)
       ORDER BY d.updated_at DESC LIMIT 200`)
      .bind(userId, like).all().then((r) => r.results);
  }

  async createDoc(d: { ownerId: string; title: string; html: string; text: string; sourceFilename?: string }) {
    const id = newId('d');
    const t = now();
    await this.db.prepare(
      `INSERT INTO documents (id, owner_id, title, content, plain_text, source_filename, created_at, updated_at, updated_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .bind(id, d.ownerId, d.title, d.html, d.text, d.sourceFilename ?? null, t, t, d.ownerId).run();
    return id;
  }

  /**
   * Optimistic update: only applies if nobody saved since baseVersion. Returns false on conflict.
   * When `snapshot` is set, the state being replaced is kept in version history in the same batch.
   */
  async updateDoc(id: string, baseVersion: number, userId: string,
                  patch: { title?: string; html?: string; text?: string }, snapshot?: DocumentRow) {
    const update = this.db.prepare(
      `UPDATE documents SET title = coalesce(?1, title), content = coalesce(?2, content),
              plain_text = coalesce(?3, plain_text), version = version + 1, updated_at = ?4, updated_by = ?5
       WHERE id = ?6 AND version = ?7`)
      .bind(patch.title ?? null, patch.html ?? null, patch.text ?? null, now(), userId, id, baseVersion);
    const results = await this.db.batch(snapshot ? [...this.snapshotStatements(snapshot), update] : [update]);
    return results[results.length - 1].meta.changes === 1;
  }

  // ---------- version history ----------
  static readonly MAX_VERSIONS = 100;

  /** Keep `doc` (its current state) as a version; a no-op if that version is already kept. */
  private snapshotStatements(doc: DocumentRow) {
    return [
      this.db.prepare(
        `INSERT OR IGNORE INTO document_versions (id, document_id, version, title, content, plain_text, created_at, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
        .bind(newId('v'), doc.id, doc.version, doc.title, doc.content, doc.plain_text, doc.updated_at, doc.updated_by),
      this.db.prepare(
        `DELETE FROM document_versions WHERE document_id = ?1 AND id NOT IN
           (SELECT id FROM document_versions WHERE document_id = ?1 ORDER BY version DESC LIMIT ?2)`)
        .bind(doc.id, Repo.MAX_VERSIONS),
    ];
  }

  lastSnapshot(docId: string) {
    return this.db.prepare(
      'SELECT version, created_at FROM document_versions WHERE document_id = ? ORDER BY version DESC LIMIT 1')
      .bind(docId).first<{ version: number; created_at: string }>();
  }

  listVersions(docId: string) {
    return this.db.prepare(
      `SELECT v.id, v.version, v.title, v.created_at, length(v.plain_text) AS chars,
              u.id AS author_id, u.name AS author_name, u.color AS author_color
       FROM document_versions v LEFT JOIN users u ON u.id = v.created_by
       WHERE v.document_id = ? ORDER BY v.version DESC`)
      .bind(docId).all().then((r) => r.results);
  }

  getVersion(docId: string, versionId: string) {
    return this.db.prepare('SELECT * FROM document_versions WHERE document_id = ? AND id = ?')
      .bind(docId, versionId)
      .first<{ id: string; version: number; title: string; content: string; plain_text: string; created_at: string }>();
  }

  // ---------- presence ----------
  /** Record a heartbeat and return who else has had the document open in the last `windowMs`. */
  async heartbeat(docId: string, userId: string, windowMs: number) {
    const t = now();
    const since = new Date(Date.now() - windowMs).toISOString();
    const [, others] = await this.db.batch([
      this.db.prepare(
        `INSERT INTO presence (document_id, user_id, last_seen) VALUES (?, ?, ?)
         ON CONFLICT (document_id, user_id) DO UPDATE SET last_seen = excluded.last_seen`)
        .bind(docId, userId, t),
      this.db.prepare(
        `SELECT u.id, u.name, u.color FROM presence p JOIN users u ON u.id = p.user_id
         WHERE p.document_id = ? AND p.user_id != ? AND p.last_seen > ? ORDER BY p.last_seen DESC`)
        .bind(docId, userId, since),
    ]);
    return others.results as { id: string; name: string; color: string }[];
  }

  leave(docId: string, userId: string) {
    return this.db.prepare('DELETE FROM presence WHERE document_id = ? AND user_id = ?').bind(docId, userId).run();
  }

  // ---------- comments ----------
  listComments(docId: string) {
    return this.db.prepare(
      `SELECT c.id, c.parent_id, c.body, c.quote, c.created_at, c.resolved_at,
              a.id AS author_id, a.name AS author_name, a.color AS author_color, r.name AS resolved_by_name
       FROM comments c JOIN users a ON a.id = c.author_id LEFT JOIN users r ON r.id = c.resolved_by
       WHERE c.document_id = ? ORDER BY c.created_at`)
      .bind(docId).all().then((r) => r.results);
  }

  /** Changes whenever a comment is added, resolved, reopened or deleted: lets pollers skip refetching. */
  commentsStamp(docId: string) {
    return this.db.prepare(
      `SELECT count(*) || ':' || coalesce(max(created_at), '') || ':' || coalesce(max(resolved_at), '')
              || ':' || sum(resolved_at IS NULL) AS stamp
       FROM comments WHERE document_id = ?`)
      .bind(docId).first<{ stamp: string }>().then((r) => r?.stamp ?? '0');
  }

  getComment(docId: string, id: string) {
    return this.db.prepare('SELECT id, parent_id, author_id, resolved_at FROM comments WHERE document_id = ? AND id = ?')
      .bind(docId, id).first<{ id: string; parent_id: string | null; author_id: string; resolved_at: string | null }>();
  }

  createComment(c: { id: string; docId: string; parentId: string | null; authorId: string; body: string; quote: string | null }) {
    return this.db.prepare(
      `INSERT INTO comments (id, document_id, parent_id, author_id, body, quote, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`)
      .bind(c.id, c.docId, c.parentId, c.authorId, c.body, c.quote, now()).run();
  }

  setResolved(id: string, userId: string | null) {
    return this.db.prepare('UPDATE comments SET resolved_at = ?, resolved_by = ? WHERE id = ?')
      .bind(userId ? now() : null, userId, id).run();
  }

  deleteComment(id: string) {
    return this.db.prepare('DELETE FROM comments WHERE id = ?').bind(id).run();
  }

  // ---------- sign-in rate limiting ----------
  recentFailures(email: string, windowMs: number) {
    return this.db.prepare('SELECT count(*) AS n FROM login_attempts WHERE email = ? AND attempted_at > ?')
      .bind(email, new Date(Date.now() - windowMs).toISOString()).first<{ n: number }>().then((r) => r?.n ?? 0);
  }

  recordFailure(email: string) {
    return this.db.batch([
      this.db.prepare('INSERT INTO login_attempts (email, attempted_at) VALUES (?, ?)').bind(email, now()),
      this.db.prepare('DELETE FROM login_attempts WHERE attempted_at < ?')
        .bind(new Date(Date.now() - 24 * 3600_000).toISOString()),
    ]);
  }

  clearFailures(email: string) {
    return this.db.prepare('DELETE FROM login_attempts WHERE email = ?').bind(email).run();
  }

  deleteDoc(id: string) {
    return this.db.prepare('DELETE FROM documents WHERE id = ?').bind(id).run();
  }

  versionInfo(id: string) {
    return this.db.prepare(
      `SELECT d.version, d.updated_at, u.name AS updated_by_name, u.id AS updated_by
       FROM documents d LEFT JOIN users u ON u.id = d.updated_by WHERE d.id = ?`)
      .bind(id).first<{ version: number; updated_at: string; updated_by_name: string | null; updated_by: string | null }>();
  }

  // ---------- sharing ----------
  shares(docId: string) {
    return this.db.prepare(
      `SELECT u.id, u.name, u.email, u.color, s.role FROM document_shares s JOIN users u ON u.id = s.user_id
       WHERE s.document_id = ? ORDER BY s.created_at`)
      .bind(docId).all<UserRow & { role: 'viewer' | 'editor' }>().then((r) => r.results);
  }

  userById(id: string) {
    return this.db.prepare('SELECT id, email, name, color FROM users WHERE id = ?').bind(id).first<UserRow>();
  }

  upsertShare(docId: string, userId: string, role: 'viewer' | 'editor') {
    return this.db.prepare(
      `INSERT INTO document_shares (document_id, user_id, role, created_at) VALUES (?, ?, ?, ?)
       ON CONFLICT (document_id, user_id) DO UPDATE SET role = excluded.role`)
      .bind(docId, userId, role, now()).run();
  }

  removeShare(docId: string, userId: string) {
    return this.db.prepare('DELETE FROM document_shares WHERE document_id = ? AND user_id = ?')
      .bind(docId, userId).run();
  }
}
