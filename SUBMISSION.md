# Submission: Ajaia Docs

**Candidate:** Gbohunmi Francis
**Live product:** https://ajaia-docs.francisgbohunmi.workers.dev
**Walkthrough video:** https://youtu.be/laL--ZcPYO4 (also in `VIDEO_URL.txt`)
**Submission folder (Google Drive):** https://drive.google.com/drive/folders/1FLQIPxwz2eN3fgH-G3RKL5gKcvhcrM8p?usp=sharing
**Source repository:** https://github.com/Gbohunmifrancis/ajaia-docs (same code as this folder)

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

This folder is the complete project source, exactly as it is in the
repository. Dependencies (`node_modules/`) and build output aren't included:
`npm install` restores them.

| File or folder | Contents |
| --- | --- |
| `README.md` | Overview, three-minute review path, local setup, tests, deploy steps |
| `ARCHITECTURE.md` | Architecture note: what I prioritised and why, decisions and trade-offs, data model, what's next |
| `AI_WORKFLOW.md` | AI tools used, where they helped, what I changed or rejected, how I verified |
| `SUBMISSION.md` | This file |
| `VIDEO_URL.txt` | Link to the walkthrough video |
| `docs/screenshots/` | Ten screenshots: sign-in, home, editor, share dialog, viewer mode, edit conflict, shared-with-me filter, mobile, comments with presence, version history |
| `docs/WALKTHROUGH_SCRIPT.md` | The shot list and voice-over used for the video |
| `worker/` | API source (Hono on Cloudflare Workers) |
| `migrations/` | D1 schema and demo seed data |
| `src/` | React + TipTap frontend source |
| `tests/` | 25 automated API tests against a real local D1 database |
| `e2e/smoke.cjs` | 20-step, two-user browser test of the full flow |
| `package.json`, `package-lock.json`, `wrangler.jsonc`, `vite.config.ts`, `tsconfig*.json`, `vitest.config.ts`, `index.html`, `public/`, `.gitignore` | Build, runtime and tooling configuration |

## Run locally

```bash
npm install
npm run dev     # http://localhost:5173, local database migrated and seeded automatically
npm test        # 25 API tests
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
| At least one meaningful automated test | `tests/` (25) plus `e2e/smoke.cjs` (20 checks) |
| Architecture note | `ARCHITECTURE.md` |
| AI workflow note | `AI_WORKFLOW.md` |
| Optional stretch | Comments anchored to text, with replies and resolve; version history with preview and restore; presence ("who's here"); role-based sharing (viewer/editor); Markdown and PDF export; live refresh of collaborators' changes |

## Status

**Working end to end, locally and on the live site:**
- Sign-in with seeded accounts or a new account; sessions are server-side.
- Create (blank or from a template), rename, rich-text editing, autosave, reopen with formatting intact.
- Import `.docx`, `.md` and `.txt` as new documents; insert a file into an existing draft; clear rejection of unsupported, empty, binary or oversize files.
- Share by email as viewer or editor, change roles, remove access, and leave a shared document; permissions are enforced by the server.
- Owned and shared views, search across titles and text, document outline, word count.
- Collaborators' saves and permission changes appear within about 5 seconds; simultaneous edits are detected and resolved by the user instead of silently overwritten.
- Comment threads on selected text: reply, resolve, reopen and delete, with permissions by role.
- Version history: checkpoints on each change of author or after a pause, read-only preview, and restore that keeps the replaced text.
- Presence: avatars ring, and the header says who else has the document open.
- Sign-in lockout after 8 failed attempts for one email in 15 minutes.
- Download as Markdown; print or save as PDF; responsive layout down to phone width.

**Incomplete, by choice:**
- Real-time co-editing (character-level merging and live cursors).
- Suggestion mode.
- Inviting people who don't have an account yet; link sharing.
- Production auth extras: email verification, password reset, IP-based rate limits.
- Images and tables in documents and imports.

**Next, with another 2–4 hours:**
1. A side-by-side diff between a version and the current text.
2. Suggestion mode, built on the same text-anchoring as comments.
3. Email notifications for replies, and invitations for people without accounts.
4. Running the browser test in CI against a preview deployment.
