# AI workflow note

## Tools

- **Claude Code** (an agentic coding assistant in a cloud sandbox) for
  planning, writing code, running tests, driving a headless browser for
  screenshots and end-to-end checks, and deploying through the Cloudflare API.
- An earlier attempt used a different AI agent. I reviewed its output, judged
  it not fit to submit, and rebuilt the project; details are below.

## Where AI materially sped things up

- **Scaffolding the full stack quickly:** schema, repository layer, Hono
  routes, the TipTap editor setup and the share dialog. These are well-trodden
  patterns where AI drafts are reliable and my time went into review.
- **Test fixtures:** generating a valid minimal `.docx` in code (with JSZip),
  so import is tested without binary files in the repo.
- **Visual QA loops:** the assistant took Playwright screenshots on desktop and
  mobile after each UI change, which caught layout and state bugs I would
  otherwise have found only by clicking around.
- **Working through tooling breakage:** current library versions changed APIs
  (see below), and the assistant read the installed type definitions instead
  of guessing from memory.

## What I changed or rejected

- **Rejected the first prototype's foundations.** It stored everything in a
  JSON file under `/tmp` on Vercel, which is per-instance and wiped
  unpredictably, so the deployed app couldn't persist documents (a hard
  requirement). It also authenticated by trusting an `x-user-id` header from
  the browser, so anyone could act as anyone. I replaced both: D1 for storage,
  and password sign-in with hashed server-side sessions.
- **Rejected last-write-wins saving.** The natural first draft of autosave
  silently overwrites a collaborator. I added a version check (`409` with a
  clear choice in the UI), because a shared editor that loses work fails its
  basic promise.
- **Rejected client-supplied plain text.** An early draft accepted `text`
  alongside the HTML from the browser; the server now derives it, so previews
  and search can't be spoofed.
- **Fixed a bug found in a screenshot, not a test.** Opening a document showed
  *Unsaved changes*: TipTap's `setEditable()` emits an update event by default,
  which triggered a needless save that also bumped the version and wrongly
  stamped *Edited by you*. Fixed with `setEditable(x, false)`. That then broke
  the outline, which listened for `update`, so it now listens to document-
  changing transactions instead.
- **Fixed a runtime mismatch found by a failing test.** mammoth's Node build
  reads `buffer` while its browser build (used in the Worker bundle) reads
  `arrayBuffer`. The converter passes both, so it works in tests and in
  production, and I confirmed it against the live deployment.
- **Version churn.** The newest Cloudflare Vite plugin no longer reads
  `wrangler.jsonc`, so I pinned the stable 1.x line instead of migrating to a
  brand-new config format under time pressure. Miniflare's options API had
  also changed; tests use Wrangler's `getPlatformProxy()` instead.
- **Scoped the stretch features before building them.** When I added comments,
  presence and version history, I kept profile pictures out: they aren't in the
  brief, and file storage would have needed a paid service. Initials avatars
  already identify people. The assistant's first idea was to snapshot every
  autosave into history; I limited it to checkpoints (a change of author, or
  a pause of 5 minutes) so the list stays useful. I also had it keep comment
  highlight colours out of the stored document, so resolving a thread is not
  an edit.
- **Layout bugs caught in screenshots.** On phones the comments drawer
  rendered a third of the screen tall: it is `position: fixed` but sat in a
  grid with `align-self: start`, which shrinks even a fixed element to its
  content. On desktop the active comment card's shadow was clipped into a
  grey block by the panel's scroll container, so it now uses a ring instead.
- **Design direction.** I steered away from the generic generated look
  (cream backgrounds, card grids, all-caps eyebrow labels) towards a specific
  identity: a document *list* instead of cards for scanning, serif page
  typography, and one signature accent, a highlighter yellow that marks what's
  active.

## How I verified correctness, UX and reliability

- **25 API tests** (`npm test`) against a real local D1 database with the
  production migrations, so no mocks sit between the routes and SQL. They cover
  the permission matrix, validation, conflicts, every import path including
  rejections, version checkpoints and restore, presence, comment threads with
  their permissions, and the sign-in lockout.
- **A 20-step browser smoke test** (`e2e/smoke.cjs`) with two signed-in users
  in separate browser contexts: create, rename, format, reload to confirm
  persistence, the no-access page, viewer read-only, a live permission upgrade,
  a collaborator's edit appearing without a reload, a forced edit conflict,
  presence, a comment thread from start to resolve across both users, a
  version restore, Markdown import and an unsupported-file error.
- **Screenshot review** of every screen at desktop and mobile sizes after each
  UI change.
- **Smoke tests against the live URL** for health, deep-link SPA fallback,
  sign-in, document listing, Markdown conversion and `.docx` conversion in the
  production runtime.
- **Type-checking** (`tsc -b`) of the app and the Worker in strict mode.
