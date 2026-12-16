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

  /** Optimistic update: only applies if nobody saved since baseVersion. Returns false on conflict. */
  async updateDoc(id: string, baseVersion: number, userId: string,
                  patch: { title?: string; html?: string; text?: string }) {
    const res = await this.db.prepare(
      `UPDATE documents SET title = coalesce(?1, title), content = coalesce(?2, content),
              plain_text = coalesce(?3, plain_text), version = version + 1, updated_at = ?4, updated_by = ?5
       WHERE id = ?6 AND version = ?7`)
      .bind(patch.title ?? null, patch.html ?? null, patch.text ?? null, now(), userId, id, baseVersion).run();
    return res.meta.changes === 1;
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
