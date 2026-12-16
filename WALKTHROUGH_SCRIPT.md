# Walkthrough Video Script (3–5 minutes)

Record screen + voice. Keep it moving — show, don't describe. Unlisted Loom or
YouTube link goes in SUBMISSION.md and the portal.

---

**[0:00 — Intro, app open as Adaeze]**
"Hi, I'm Gbohunmi. This is Ajaia Docs, a lightweight collaborative editor I built
for this assignment. I'll show the main flow, what I prioritised, what I cut,
and how I used AI."

**[0:20 — Editing]**
Open *Welcome to Ajaia Docs*. Type a sentence, bold a word, add a heading and a
list item.
"Rich text with TipTap — bold, italic, underline, headings, lists. It autosaves
as I type; you can see the Saved indicator. Refresh — everything persists,
formatting included, because content is stored as structured JSON, not HTML soup."

**[1:00 — Upload]**
Click Upload, pick a .md or .docx file. It opens as a new document.
"Upload turns .txt, .md and .docx files into editable documents — headings and
lists survive. Wrong type, over 2 MB, or empty files get a clear error instead
of a silent failure. Validation runs on the server too, not just in the UI."

**[1:40 — Sharing, the core]**
Open Share on the Welcome doc. Show Tunde = editor, Halima = viewer. Share a new
doc with Halima as viewer. Then switch user (top right) to Halima.
"Sharing is where I spent the depth. Owner, editor, viewer — and it's enforced
on the server on every request, not just hidden buttons. As Halima, this document
is read-only; the API returns 403 if she tries to edit. As Tunde—" *(switch)*
"—I can edit, but I can't share or delete. Only the owner can. Owned and shared
documents are separated in the sidebar."

**[2:40 — History + export]**
Open History, restore a version. Click Export .md.
"Version snapshots are kept as you edit, and restoring is itself undoable. Export
to Markdown is there because it's the format I'd want my own notes in."

**[3:10 — Decisions and cuts]**
"The deliberate cuts: real-time co-editing — CRDTs would have eaten the timebox,
so it's last-save-wins with version history as the safety net. Auth is seeded
demo users with a switcher, clearly labelled; production swaps in verified
sessions at exactly one function, because every route already authorises against
the resolved user. Persistence is a JSON store behind a repository layer —
durable locally, ephemeral on Vercel's /tmp, which I documented rather than hid.
Postgres drops into that one seam. With another few hours: Postgres, real auth,
presence, comments — in that order."

**[3:50 — AI workflow]**
"On AI: I used Muse as implementation partner under my direction — scaffolding,
the permission test suite, docs drafts, verification loops. Where I kept judgment:
scope and cuts, the access model, and re-checking the risky seams by hand — the
permission rules and the persistence tradeoff. Correctness is backed by 10
automated tests over the real API, a clean production build, and live checks of
the share-and-403 flow."

**[4:30 — Close]**
"Setup is `npm install`, `npm run dev` — no keys, no paid services. Thanks for
watching; the README and architecture note cover the rest."

---

## Recording checklist

- [ ] Live URL open and working before recording (seed data visible)
- [ ] A sample .md/.docx file ready on the desktop for the upload demo
- [ ] Browser zoom ~110%, notifications off, one clean take if possible
- [ ] Paste the unlisted link into SUBMISSION.md + the portal video field
