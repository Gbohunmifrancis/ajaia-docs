# Architecture note

## Shape

```
Browser (React + TipTap)  ──fetch, same origin, session cookie──▶  Cloudflare Worker
                                                                     ├─ /api/*  Hono API ──▶ D1 (SQLite)
                                                                     └─ /*      static app (assets, SPA fallback)
```

One Worker serves both the API and the built React app, so there's one URL, no
CORS, and cookies are first-party. Locally, the Cloudflare Vite plugin runs the
same Worker inside the Vite dev server against a local D1 database, so
development runs on the production runtime with one command.

## What I prioritised, and why

The brief asks for depth in a few areas over breadth. I put the depth into the
things that make a shared editor trustworthy:

1. **Saving that people can rely on.** Debounced autosave with a visible state
   (*Unsaved changes → Saving… → All changes saved*, plus *Offline. Retrying…*),
   <kbd>Ctrl/⌘ S</kbd>, a warning before leaving with unsaved work, and a flush
   when you navigate away inside the app.
2. **Access rules that are right, and enforced on the server.** One permission
   matrix (`worker/access.ts`) used by every route. A person without access gets
   a 404, not a 403, so document IDs can't be probed. The UI then reflects the
   same rules: viewers get a read-only page with a notice instead of a disabled
   toolbar, and editors see who has access but can't change it.
3. **Not losing a collaborator's work.** Each document has a `version`. A save
   must name the version it was based on (`UPDATE … WHERE version = ?`); if
   someone else saved first, the server returns 409 and the user chooses
   *Load their version* or *Keep mine*. Last-write-wins would have been simpler
   and would silently delete work as soon as two people share a document.
4. **Upload that's a real product flow, validated on the server.** Two flows
   share one converter: *Import a file* (file → new document) and *Insert file*
   (file → current draft). Validation checks content, not the browser's MIME
   claim: UTF-8 decoding for text, the zip signature for `.docx`, size limits,
   empty files, and binary data disguised as `.txt`.

## Key decisions

| Decision | Why | Trade-off |
| --- | --- | --- |
| **Cloudflare Workers + D1** | Free, persistent and globally hosted; reviewers pay nothing and data survives refreshes and redeploys. The previous prototype wrote a JSON file to `/tmp` on Vercel, which is per-instance and ephemeral, so the deployed app couldn't keep documents. | D1 is SQLite: a single primary database is fine at this scale. |
| **Store content as HTML in the editor's schema** | Portable and readable, and the server can produce it from imports (mammoth for `.docx`, marked for Markdown) without running ProseMirror. | The server can't validate document structure deeply, but see the next row. |
| **Render only through the editor's schema parser** | TipTap parses stored HTML against its schema, so unknown tags and attributes (scripts, event handlers) are dropped and never reach the DOM. The server also strips scripts, styles and event attributes as defence in depth. | No raw-HTML features, which a docs product doesn't need. |
| **Plain text derived on the server** | Previews, search and word counts can't be spoofed by a client sending mismatched text. | A regex-based extractor, which is good enough for the editor's tag set. |
| **Real sign-in with seeded demo accounts** | The brief allows mocked users, but trusting a client-sent user ID makes the access model decorative. Sessions are random 256-bit tokens stored as SHA-256 hashes, in `HttpOnly`, `SameSite=Lax` cookies that expire after 14 days. Passwords use PBKDF2-SHA256 (100k iterations). Login errors don't reveal which emails exist. | No email verification, password reset or rate limiting; see below. |
| **Polling, not WebSockets** | A 5-second version check on the open document makes collaborators' saves and access changes appear without a reload, at the cost of one tiny indexed query. Real-time co-editing (CRDTs on Durable Objects) is a different project. | Up to 5 s of latency; simultaneous edits are resolved by choosing a version, not merged. |
| **Minimal client routing and no state library** | Three screens. A 20-line `pushState` router and component state are easier to read than adding dependencies. | Would need revisiting as the app grows. |
| **Editor code-split** | TipTap/ProseMirror loads only when a document opens. The sign-in and home screens ship about 77 KB gzipped. | Opening a document fetches one more chunk. |

## Data model

```
users(id, email UNIQUE NOCASE, name, color, password_hash, created_at)
sessions(token_hash PK, user_id → users, expires_at)
documents(id, owner_id → users, title CHECK 1–120, content HTML, plain_text,
          version, source_filename, created_at, updated_at, updated_by → users)
document_shares(document_id → documents, user_id → users,
                role CHECK IN ('viewer','editor'), PK(document_id, user_id))
```

Ownership is a column, not a share row, so a document always has exactly one
owner, and deleting a document cascades to its shares.

## What I deliberately left out

- **Real-time co-editing and presence cursors.** Covered instead by conflict
  detection and live refresh, which is honest about what it does.
- **Comments, suggestion mode and version history.** Each is a real feature with
  its own data model. I took role-based permissions (viewer and editor) and
  Markdown/PDF export from the stretch list because they're small and
  strengthen the core flows.
- **Invitations for people without an account, link sharing and transferring ownership.**
- **Production auth hardening:** rate-limiting logins, email verification,
  password reset, CSRF tokens. `SameSite=Lax` cookies with JSON-only mutations
  cover the common CSRF cases for this scope.
- **Images and tables in documents and imports.**

## With another 2–4 hours

1. Version history: snapshot on a time interval in a `document_versions` table,
   with a restore that also goes through the conflict check.
2. Rate-limiting login and signup, using Workers' rate-limiting binding.
3. Presence ("Ben is viewing"), using a short-lived heartbeat on the existing poll.
4. Comments anchored to text ranges.
5. A Playwright run of `e2e/smoke.cjs` in CI against a preview deployment.
