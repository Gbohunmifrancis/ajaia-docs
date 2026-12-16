# Architecture Note — Ajaia Docs

## The slice I chose, and why

The brief is a prioritisation test disguised as a Docs clone, so I ranked the
surfaces by "what would a reviewer actually exercise in five minutes" and built
depth there:

1. **Sharing with real enforcement** — the easiest thing to fake in a demo and the
   most revealing to build properly. Access is decided in one module
   (`server/access.ts`) and checked on **every** route: viewers get 403 on edit,
   share and delete; users with no share get 403 and never see the document in
   lists; editors can edit but not share/delete. The UI mirrors the rules, but
   the server is the authority. This is covered by automated tests.
2. **A coherent editing loop** — TipTap (ProseMirror) instead of hand-rolled
   `contentEditable`, because rich-text correctness (marks, lists, undo) is a
   solved problem I shouldn't re-solve in a timebox. Content is stored as TipTap
   JSON (structure-preserving) plus a plain-text extract for previews/search.
   Autosave is debounced with a visible Saving/Saved/failed state.
3. **Upload that lands somewhere useful** — `.txt`/`.md`/`.docx` become editable
   documents, not attachments in a void. Type/size/empty validation runs on both
   client and server; Markdown headings and lists survive conversion.
4. **Version history over real-time collaboration** — with last-save-wins editing,
   snapshots-with-restore is the honest safety net, and it was cheap once
   persistence existed. Real-time cursors/CRDTs were the deliberate cut: high
   complexity, low reviewer-visible value inside 4–6 hours, and easy to add later
   on top of the same document model.

## Stack

- **Frontend:** Vite + React + TypeScript, single-page app, hand-written CSS
  (white/ink/one accent, light borders — calm, document-first, no decoration
  competing with the text).
- **Backend:** Express, one app used three ways — local dev API (Vite proxy),
  production single server (serves the built SPA), and Vercel serverless
  function (`api/index.ts`). Same code path everywhere means the deployed demo
  behaves like the local one.
- **Editor:** TipTap + StarterKit + Underline.
- **Upload parsing:** mammoth for `.docx` (client-side extraction, server-side
  validation and document creation).
- **Tests:** Vitest + Supertest against the real Express app with a throwaway
  store — 10 tests, focused on the permission matrix, CRUD/sharing lifecycle,
  import validation, version restore and Markdown export.

## Data model

```
User  { id, name, email, color }
Doc   { id, title, content (TipTap JSON), text, ownerId,
        shares: [{ userId, role: viewer|editor }],
        createdAt, updatedAt, versions: [snapshot…] }
```

Roles are intentionally two-level (viewer/editor) plus owner. That covers the
brief's "clear intent and working logic" without inventing an ACL system.

## Tradeoffs, stated plainly

- **Mock auth.** Identity is a seeded-user switcher sending an `x-user-id`
  header. This is *not* secure and is labelled "Demo login" in the UI. It exists
  so reviewers can exercise sharing in seconds with no signup. Production:
  verified sessions/JWT, and `currentUser()` in `server/app.ts` is the only
  function that changes — every route already authorises against the resolved
  user, so the permission logic carries over untouched.
- **JSON file persistence.** Locally durable (`data/db.json`, atomic
  write-then-rename, seeded on first run). On Vercel it falls back to `/tmp`,
  which is ephemeral: the hosted demo may reset to seed data on cold starts.
  I chose zero-setup reviewability over hosted durability, and isolated storage
  behind `JsonStore.load()/save()` so Postgres is a one-file swap.
- **Last-save-wins.** Two editors typing simultaneously can overwrite each
  other. Mitigated by autosave + version snapshots; properly solved by CRDTs,
  which were out of scope.
- **Client-side .docx extraction.** Keeps the server stateless and avoids file
  storage entirely; the server still validates type, size and content before
  creating the document. Tradeoff: formatting beyond paragraphs/headings/lists
  is flattened on import.

## Validation & error handling

Titles 1–120 chars; content size caps; upload extension allowlist
(`.txt/.md/.docx`), 2 MB limit, empty-file rejection; share payload validation
(role enum, target exists, no sharing with the owner). API errors are consistent
`{ error }` JSON with correct status codes (400/401/403/404); the UI surfaces
them as toasts and inline states rather than failing silently.

## What I would build next (2–4 hours)

Postgres persistence, real auth, presence indicators, comments on selections,
PDF export — in that order, because durability and identity are the two demo
seams a real product cannot ship with.
