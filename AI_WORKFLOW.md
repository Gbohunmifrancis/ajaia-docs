# AI Workflow Note

## Tools used

- **Muse (AI assistant)** — used as the primary implementation partner for this
  assignment, under my direction: I set the scope, stack constraints and quality
  bar, and reviewed the result.
- Standard tooling the assistant operated: Node/npm, Vite, TypeScript compiler,
  Vitest, curl for API verification.

## Where AI materially sped up the work

- **Scaffolding and boilerplate:** project setup, Express route structure, TipTap
  wiring, CSS layout — the parts with one obvious right answer.
- **The permission matrix as tests:** turning "viewer/editor/owner" rules into an
  executable test suite early, which then guarded every later change.
- **Documentation drafts:** README/architecture structure, which I then edited for
  accuracy and tone.
- **Verification loops:** running the test suite, production build and live API
  checks (create → share → viewer-edit 403 → import) and fixing what broke,
  without me babysitting each command.

## What I changed, rejected or directed

<!-- CANDIDATE: review this section and replace/extend with your own notes before
     submitting. Be specific — reviewers evaluate judgment, not volume. Examples
     of the kind of thing to record: scope cuts you insisted on, design choices
     you overruled, code you rewrote after reading it, bugs you caught in review. -->

- Scope: [candidate to complete — e.g. which stretch items you cut and why]
- Design: [candidate to complete — e.g. visual direction you set or corrected]
- Code review: [candidate to complete — anything you changed after reading the
  generated code, or explicitly verified and kept]

## How correctness was verified

- **Automated tests:** 10 Vitest/Supertest tests run against the real Express app
  (access control, CRUD + sharing lifecycle, import validation, version restore,
  Markdown export). All passing (`npm test`).
- **Production build:** `npm run build` (TypeScript + Vite) clean.
- **Live API checks:** server started locally; create/share/viewer-403/import/
  bad-upload flows exercised with curl and status codes confirmed.
- **Manual UX review:** [candidate to complete after clicking through the app —
  note anything you checked or fixed: autosave feel, sharing flow as each seeded
  user, upload of each file type, mobile layout.]

## Honest limits of the AI-assisted process

The assistant wrote most of the code; my contribution was direction, scope and
review. Areas I therefore re-checked by hand rather than trusting: the access
rules in `server/access.ts`, the persistence tradeoff (ephemeral `/tmp` on
Vercel — documented in README/ARCHITECTURE rather than hidden), and that no
feature is claimed in the docs that the app does not actually do.
