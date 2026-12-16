# Submission — Ajaia AI-Native Full Stack Developer Assignment

Candidate: Gbohunmi Francis (francisgbohunmi@gmail.com)

## Links

- **Live product URL:** https://ajaia-docs-yawfrancs-projects.vercel.app
- **Google Drive folder:** _[add Drive folder link containing this project]_
- **Walkthrough video:** _[add unlisted Loom/YouTube link — script in WALKTHROUGH_SCRIPT.md]_

## Included in this folder

- [x] Source code (`src/`, `server/`, `api/`, `tests/`, config files)
- [x] `README.md` — setup/run/test/deploy instructions, seeded users, supported
      upload types, working vs incomplete
- [x] `ARCHITECTURE.md` — prioritisation, tradeoffs, data model, limits
- [x] `AI_WORKFLOW.md` — AI tools used, where they helped, verification
      _(candidate: complete the marked review sections before submitting)_
- [x] `SUBMISSION.md` — this file
- [x] `WALKTHROUGH_SCRIPT.md` — 3–5 minute recording script
- [x] Live deployment URL (above)
- [ ] Walkthrough video link (above)
- [ ] Screenshots / demo GIF _(optional — app runs with zero setup; add if time)_

## How to review in 3 minutes

1. Open the live URL (or `npm install && npm run dev` locally).
2. You start as **Adaeze Okafor** (demo login, top-right switcher — no password).
3. Open **Welcome to Ajaia Docs**, edit it, watch autosave.
4. Click **Share** — Tunde can edit, Halima can view. Switch user to Halima:
   the document is read-only. Switch to Tunde: editable, but no Share/Delete.
5. **Upload file** with any `.txt`, `.md` or `.docx` (max 2 MB) → new document.
6. **History** → restore an earlier version. **Export .md** downloads Markdown.

Seeded users: Adaeze Okafor, Tunde Bello, Halima Sani
(`adaeze@` / `tunde@` / `halima@ajaia.example`, no passwords — demo switcher).

## Working / incomplete / next

- **Working:** create/rename/edit/autosave/reopen, rich text (bold, italic,
  underline, headings, lists), .txt/.md/.docx upload, owner/viewer/editor sharing
  enforced server-side, owned vs shared lists, search, word count, Markdown
  export, version history + restore, validation + error handling, 10 tests.
- **Incomplete (deliberate):** real authentication (seeded demo users instead),
  real-time co-editing, comments, PDF export. Hosted persistence is ephemeral
  on Vercel (`/tmp`) — documented honestly in README/ARCHITECTURE; local runs
  persist to `data/db.json`.
- **Next with 2–4 more hours:** Postgres behind the repository layer, real auth,
  presence indicators, comments, PDF export.
