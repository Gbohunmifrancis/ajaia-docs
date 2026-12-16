# Walkthrough video script (about 4 minutes)

A suggested outline for the recording. Times are targets, not limits.

## 0:00 – 0:20 Intro
- "This is Ajaia Docs, a lightweight shared document editor. It's live on Cloudflare, so everything I show works at the URL in the submission."

## 0:20 – 1:30 Main flow (signed in as Alice Morgan)
- Sign-in screen: three demo accounts, one click each. The password is shown for anyone who prefers to type it.
- Home: the start strip (blank, import, two templates) and the document list. Point out **Owned by me / Shared with me**, the owner column and the access badges (*Shared with 2*, *Only you*, *Can edit*, *Can view*).
- Create a blank document. Rename it inline. Type a heading, bold, italic, underline, a bulleted and a numbered list. Point at the status: *Unsaved changes → Saving… → All changes saved*.
- Reload the page: everything is still there with formatting. Show the outline filling from the headings.

## 1:30 – 2:20 File upload
- Back home, drag a `.docx` or `.md` onto **Import a file**: it becomes a new formatted document, and the footer shows *Imported from …*.
- In a draft, use **Insert file** to add a file's contents at the cursor.
- Try a `.pdf`: you get a clear "isn't supported" message. Limits: .docx, .md, .txt up to 2 MB, enforced on the server.

## 2:20 – 3:20 Sharing and permissions
- Open **Share**: add Ben by email (autocomplete) as *Can view*; change the role; remove someone.
- Avatar menu → **Switch demo account** → Chloe: *Welcome* is view-only, with a notice and no toolbar. The server rejects writes too; it isn't only hidden in the UI.
- Switch to Ben (editor): he can edit, sees who has access, but can't change sharing or delete.
- Optional: two windows. Ben's edit appears for Alice within about 5 seconds. If both edit at once, the later save is refused and that user picks *Load their version* or *Keep mine*, so nobody's work is silently lost.

## 3:20 – 4:10 Decisions, trade-offs and AI
- Stack: React + TipTap, a Hono API on Cloudflare Workers, D1 (SQLite). One Worker serves both API and app; free tier, persistent.
- Deprioritised on purpose: real-time co-editing, comments, version history, invitations by email. I put the depth into reliable saving, server-enforced access and conflict safety.
- AI: Claude Code wrote most first drafts. I rejected the first prototype (ephemeral `/tmp` storage and a client-trusted user ID), replaced last-write-wins saving, and caught a TipTap bug from a screenshot review. Verified with 19 API tests on a real database, a 14-step two-user browser test, and checks against the live site.
