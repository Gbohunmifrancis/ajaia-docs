# Ajaia Docs — Collaborative Document Editor

A lightweight Google-Docs-inspired editor built for the Ajaia AI-Native Full Stack
Developer assignment. Create, edit, upload, share and restore documents, with
role-based access enforced on the server.

**Live URL:** _to be added after deployment (see Deploy below)_
**Walkthrough video:** _to be added — see `WALKTHROUGH_SCRIPT.md`_

## Quick start

```bash
npm install
npm run dev        # API on :3001, web app on http://localhost:5173
```

Production-style single server:

```bash
npm run build
npm start          # serves the built app + API on http://localhost:3001
```

Tests:

```bash
npm test           # 10 tests: access control, CRUD, sharing, import, versions, export
```

Requires Node 18+. No environment variables, no paid services, no API keys.

## Demo users (mock auth)

There is no password login. Use the **user switcher in the top-right** to act as:

| User | Email | Seeded content |
|---|---|---|
| Adaeze Okafor | adaeze@ajaia.example | Owns "Welcome to Ajaia Docs" (shared) + product notes |
| Tunde Bello | tunde@ajaia.example | Editor on Welcome; owns a design brief shared back to Adaeze |
| Halima Sani | halima@ajaia.example | Viewer on Welcome; owns sprint retro notes |

Suggested review flow: as Adaeze, open *Welcome to Ajaia Docs* → Share → then switch
to Halima (view-only) and Tunde (can edit, cannot share/delete) to see permissions
change. The server enforces these rules on every request — hiding buttons is only
the visible half.

## What's working

- **Editing:** TipTap rich text — bold, italic, underline, H1–H3, bulleted/numbered
  lists, undo/redo. Rename inline. Debounced **autosave** with Saving/Saved status.
  Documents survive refresh; formatting is preserved as structured JSON.
- **Upload:** `.txt`, `.md` and `.docx` files (max **2 MB**) become new editable
  documents. Markdown headings/lists are converted to rich text; `.docx` text is
  extracted with mammoth. Unsupported types, oversize and empty files get clear
  errors in the UI and from the API.
- **Sharing:** owner grants **viewer** or **editor** access, changes roles, revokes
  access. Sidebar separates **Owned by you** from **Shared with you**. Viewers get a
  read-only editor; editors can edit but not share/delete; only owners share/delete.
- **Persistence:** JSON file store (`data/db.json`, seeded on first run) behind a
  small repository layer. See the honesty note under Deploy.
- **Extras:** search/filter, word count, last-edited, export to Markdown, version
  history with restore, empty/loading states, toasts, delete confirmation.
- **Quality:** server + client validation, consistent JSON error responses,
  10 automated tests covering the access rules end to end.

## What's incomplete / deliberately cut

- **Real authentication** — seeded users + switcher instead of passwords/OAuth.
  The header-based identity is demo-only; production needs verified sessions.
- **Real-time co-editing** (cursors, OT/CRDT) — out of scope for the timebox;
  last-save-wins. Version history is the safety net.
- **Comments/suggestions, PDF export, image embeds** — cut to protect core depth.
- **Durable hosted persistence** — see below.

## With another 2–4 hours

1. Postgres (e.g. Neon/Supabase free tier) behind the existing repository layer.
2. Real auth (magic links or OAuth) replacing the demo switcher.
3. Presence indicators ("Tunde is viewing") via polling, then WebSockets.
4. Comments on selections; PDF export.

## Deploy (Vercel)

The repo is Vercel-ready: `vercel.json` routes `/api/*` to the Express app as a
serverless function (`api/index.ts`) and everything else to the SPA.

```bash
npm i -g vercel   # or use the Vercel dashboard import
vercel --prod
```

**Persistence honesty note:** on Vercel the JSON store lives in `/tmp`, which is
ephemeral per serverless instance. The deployed demo therefore keeps data for the
life of a warm instance (refresh-safe, shareable in a review session) but may reset
to the seeded state on cold starts. That tradeoff was chosen so reviewers need zero
setup and zero paid services; the repository layer (`server/store.ts`) is the single
seam where Postgres drops in for durable storage. Locally, `data/db.json` persists
normally across restarts.

## Project layout

```
src/        React app (App.tsx, api client, markdown export)
server/     Express API: app.ts (routes), access.ts (permission rules),
            store.ts (JSON repository + seed data), types.ts
api/        Vercel serverless entry (exports the same Express app)
tests/      Vitest + Supertest API tests
```
