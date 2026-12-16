# Submission: Ajaia Docs

**Candidate:** Gbohunmi Francis
**Live product:** https://ajaia-docs.francisgbohunmi.workers.dev
**Walkthrough video:** see `VIDEO_URL.txt`

## Test accounts

All three use the password `ajaia-demo`. The sign-in page signs you in with one
click, and the avatar menu (top right) switches accounts instantly.

| Account | Email | Sharing state to test |
| --- | --- | --- |
| Alice Morgan | `alice@ajaia.test` | Owns *Welcome to Ajaia Docs* (shared with Ben as editor and Chloe as viewer) and *Q3 product priorities* (private) |
| Ben Carter | `ben@ajaia.test` | **Editor** on *Welcome*; owns *Design brief*, shared with Alice as editor |
| Chloe Wright | `chloe@ajaia.test` | **Viewer** on *Welcome*; owns *Sprint 14 retro*, shared with Alice as viewer |

You can also create your own account on the sign-in page and share with the
demo accounts by email.

## What's included

| File or folder | Contents |
| --- | --- |
| `README.md` | Overview, three-minute review path, local setup, tests, deploy steps |
| `ARCHITECTURE.md` | Architecture note: what I prioritised and why, decisions and trade-offs, data model, what's next |
| `AI_WORKFLOW.md` | AI tools used, where they helped, what I changed or rejected, how I verified |
| `SUBMISSION.md` | This file |
| `VIDEO_URL.txt` | Link to the walkthrough video |
| `docs/screenshots/` | Eight screenshots: sign-in, home, editor, share dialog, viewer mode, edit conflict, shared-with-me filter, mobile |
| `docs/WALKTHROUGH_SCRIPT.md` | The outline followed in the video |
| `worker/` | API source (Hono on Cloudflare Workers) |
| `migrations/` | D1 schema and demo seed data |
| `src/` | React + TipTap frontend source |
| `tests/` | 19 automated API tests against a real local D1 database |
| `e2e/smoke.cjs` | 14-step, two-user browser test of the full flow |
| `package.json`, `package-lock.json`, `wrangler.jsonc`, `vite.config.ts`, `tsconfig*.json`, `vitest.config.ts`, `index.html`, `public/` | Build, runtime and tooling configuration |

## Run locally

```bash
npm install
npm run dev     # http://localhost:5173, local database migrated and seeded automatically
npm test        # 19 API tests
```

Node.js 20+. No accounts, keys or paid services are needed.

## Requirements checklist

| Requirement | Where |
| --- | --- |
| Create, rename, edit, save and reopen documents | Home → *Blank document* or a template; inline title; autosave; reload to confirm |
| Bold, italic, underline, headings, bulleted and numbered lists | Editor toolbar (also strikethrough, quote, divider, alignment, undo/redo) |
| File upload | *Import a file* (`.docx`, `.md`, `.txt` → new document) and *Insert file* (into the current draft); limits stated in the UI and README |
| Sharing: owner, granting access, owned vs shared | *Share* dialog; *Owned by me / Shared with me* filters; owner and access shown on every row |
| Persistence of documents, formatting and sharing | Cloudflare D1; survives refreshes and redeploys |
| Setup instructions | `README.md` |
| Working deployment | Live URL above |
| Validation and error handling | Server-side validation of titles, content size, emails, roles and files; specific error messages in the UI; offline retry; edit-conflict handling |
| At least one meaningful automated test | `tests/` (19) plus `e2e/smoke.cjs` (14 checks) |
| Architecture note | `ARCHITECTURE.md` |
| AI workflow note | `AI_WORKFLOW.md` |
| Optional stretch | Role-based sharing (viewer/editor); Markdown and PDF export; live refresh of collaborators' changes |

## Status

**Working end to end, locally and on the live site:**
- Sign-in with seeded accounts or a new account; sessions are server-side.
- Create (blank or from a template), rename, rich-text editing, autosave, reopen with formatting intact.
- Import `.docx`, `.md` and `.txt` as new documents; insert a file into an existing draft; clear rejection of unsupported, empty, binary or oversize files.
- Share by email as viewer or editor, change roles, remove access, and leave a shared document; permissions are enforced by the server.
- Owned and shared views, search across titles and text, document outline, word count.
- Collaborators' saves and permission changes appear within about 5 seconds; simultaneous edits are detected and resolved by the user instead of silently overwritten.
- Download as Markdown; print or save as PDF; responsive layout down to phone width.

**Incomplete, by choice:**
- Real-time co-editing (character-level merging and live cursors).
- Comments, suggestion mode and version history.
- Inviting people who don't have an account yet; link sharing.
- Production auth extras: rate limiting, email verification, password reset.
- Images and tables in documents and imports.

**Next, with another 2–4 hours:**
1. Version history with restore, built on the existing version column.
2. Rate limiting for sign-in and sign-up.
3. Presence indicators ("Ben is viewing") on the existing 5-second check.
4. Comments anchored to text.
5. Running the browser test in CI against a preview deployment.
