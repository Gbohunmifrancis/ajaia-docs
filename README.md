# Ajaia Docs

A lightweight collaborative document editor: create, format, import and share
documents with teammates. Built for the Ajaia AI-Native Full Stack Developer
assignment.

**Live app:** https://ajaia-docs.francisgbohunmi.workers.dev

![Editor](docs/screenshots/03-editor.png)

## Review in three minutes

1. Open the live app and click **Alice Morgan** under *Demo accounts*.
2. Open **Welcome to Ajaia Docs**, edit it and watch the status change to *All changes saved*.
3. Click **Share**: Ben can edit, Chloe can view. Add or change people here.
4. Open the avatar menu (top right) and **Switch demo account** to Chloe: the
   same document is read-only. Switch to Ben: it's editable, but he can't
   manage access or delete it.
5. On the home screen, drop a `.docx`, `.md` or `.txt` file on **Import a file**.
   It becomes a new, formatted document you own.
6. Open *Welcome* as Alice in one window and as Ben in a private window. Each
   sees the other is here. Select text as Ben and click **Comment**: the thread
   reaches Alice within a few seconds. Then open **⋯ → Version history** to
   preview and restore an earlier version.

### Demo accounts

| Name | Email | Password | Useful for |
| --- | --- | --- | --- |
| Alice Morgan | `alice@ajaia.test` | `ajaia-demo` | Owns *Welcome* (shared) and *Q3 product priorities* (private) |
| Ben Carter | `ben@ajaia.test` | `ajaia-demo` | Editor on *Welcome*; owns *Design brief*, shared with Alice as editor |
| Chloe Wright | `chloe@ajaia.test` | `ajaia-demo` | Viewer on *Welcome*; owns *Sprint 14 retro*, shared with Alice as viewer |

The sign-in screen signs you in with one click, and the avatar menu switches
between them. You can also create your own account and share documents with
the demo accounts by email.

## What it does

| Area | Behaviour |
| --- | --- |
| **Documents** | Create blank or from a template; rename inline; autosave about 0.7 s after you stop typing (or <kbd>Ctrl/⌘ S</kbd>); reopen with formatting intact. A warning appears if you try to leave with unsaved changes. |
| **Rich text** | Bold, italic, underline, strikethrough; Normal / Heading 1–3; bulleted and numbered lists; quote; divider; left / center / right alignment; clear formatting; undo / redo; standard keyboard shortcuts. A live outline is built from the headings. |
| **File upload** | **Import a file** turns `.docx`, `.md`/`.markdown` or `.txt` (up to 2 MB) into a new document. Headings, bold, italic and lists carry over. **Insert file** in the editor toolbar adds a file's contents to the current draft at the cursor. Other file types, empty files, binary files disguised as text, invalid `.docx` and oversize files are rejected with a specific message. |
| **Sharing** | Every document has one owner. The owner shares by email (with autocomplete) as **Can edit** or **Can view**, changes roles and removes people. Collaborators see who has access; a collaborator can remove a shared document from their own list. The home screen separates **Owned by me** from **Shared with me**, and every row shows its owner and your access. |
| **Access control** | Enforced on the server for every request: viewers can't save, editors can't share or delete, and people without access get a 404, so private document IDs aren't confirmed. |
| **Collaboration safety** | Saves use optimistic concurrency. When two people edit at once, the later save is rejected rather than overwriting, and that user chooses **Load their version** or **Keep mine**. Open documents check for others' changes every 5 s, so edits and access changes show up without a reload. |
| **Presence** | The header shows who else has the document open right now: a ring on their avatar and "Ben Carter is here too". |
| **Comments** | Select text and click **Comment** (<kbd>Ctrl/⌘ Alt M</kbd>) to start a thread anchored to that text. Threads sit beside the page in document order; clicking a highlight opens its thread and the other way round. Editors start and resolve threads; viewers can reply; authors and the owner can delete. Resolved threads can be shown and reopened. On narrow screens the panel slides over the page. |
| **Version history** | A version is kept when someone else starts editing, or after a pause of more than 5 minutes, so continuous autosaves don't flood the list. **⋯ → Version history** (or click *Edited … ago*) previews any version read-only. Editors can restore one; restoring is a normal save, so the replaced text stays in history and a stale restore is a conflict. |
| **Sign-in protection** | After 8 failed sign-ins for one email within 15 minutes, that email is locked out for the rest of the window. |
| **Export** | Download as Markdown; Print or save as PDF (a print stylesheet prints just the page). |
| **Search** | Search titles and document text from the home screen. |

## Run locally

Requirements: Node.js 20 or newer. No accounts, keys or paid services are needed.

```bash
npm install
```

```bash
npm run dev
```

Open http://localhost:5173. `npm run dev` applies the database migrations to a
local SQLite-backed D1 database (stored in `.wrangler/state`) and starts Vite
with the Worker API running inside it. The demo accounts and documents are
seeded by the second migration.

To reset the local database, stop the server and run:

```bash
rm -rf .wrangler/state && npm run dev
```

### Tests

```bash
npm test
```

25 API tests run the real Hono app against a real local D1 database with the
production migrations applied. They cover authentication and the sign-in
lockout, document CRUD and validation, the viewer/editor/owner permission
matrix, share/unshare, concurrent-edit conflicts, file import (`.md`, `.txt`, a
generated `.docx`, and five rejection cases), version history and restore,
presence, and comment threads with their permissions.

There's also a browser smoke test of the whole product flow, with two users
working in parallel (20 checks, including presence, a comment thread and a
restore):

```bash
npx playwright install chromium
```

```bash
BASE_URL=http://localhost:5173 npm run e2e
```

It needs `playwright` to be resolvable (`npm i -D playwright` or a global
install) and creates documents, so point it at a local database.

### Type-check and build

```bash
npm run build
```

## Deploy (Cloudflare Workers + D1, free tier)

1. Sign in: `npx wrangler login`
2. Create the database: `npx wrangler d1 create ajaia-docs`, then put the
   printed `database_id` (and your own `account_id`) in `wrangler.jsonc`.
3. Run `npm run deploy`. This builds, applies the migrations to the remote
   database and deploys one Worker that serves both the API and the static app.

## Project layout

```
worker/          API (Hono on Cloudflare Workers)
  app.ts         routes, validation, auth middleware
  access.ts      the permission matrix (owner / editor / viewer)
  repo.ts        all SQL
  convert.ts     .docx / .md / .txt → editor HTML, with file validation
  auth.ts        PBKDF2 password hashing, session tokens
  html.ts        sanitising and plain-text extraction
migrations/      D1 schema and demo seed data
src/             React app
  pages/         Login, Home, Document
  editor/        TipTap extensions, toolbar, outline, share dialog, comments
                 panel, version history, Markdown export
tests/           API tests against local D1
e2e/             browser smoke test
docs/            screenshots
```

See [ARCHITECTURE.md](ARCHITECTURE.md) for decisions and trade-offs,
[AI_WORKFLOW.md](AI_WORKFLOW.md) for how AI was used, and
[SUBMISSION.md](SUBMISSION.md) for the submission contents.

## Known limits

- Collaboration isn't real-time co-editing: changes sync on save and on a
  5-second check, and simultaneous edits are resolved by choosing a version,
  not merged character by character. Presence shows who has the document open,
  not where their cursor is.
- Comment and history changes reach other people on the same 5-second check.
- Sharing works only with people who already have an account (no invitation emails).
- Import keeps text structure (headings, emphasis, lists, links). Images,
  tables and custom fonts from Word files are dropped, and the user is told.
- Legacy `.doc` and PDF import aren't supported.
