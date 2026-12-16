# Walkthrough video: shot list and voice-over

Target length is **4:30**, well inside the 3–5 minute limit. The voice-over is about 640 words, which is about 4:30 at a relaxed pace. Each scene gives what is on screen first, then the words to say. Read the lines as written or put them in your own words. The timings are cues, not rules.

## Before you record

- **Reset the demo data** so the list shows only the four sample documents. Ask Claude to do this right before recording.
- **Use two browser windows side by side.** The left window is a normal window signed in as Alice. The right window is a private or incognito window, used for Ben and then Chloe. Set the zoom to 100% and the window size to about 1440 × 900.
- **Keep three files on the desktop:** `launch-notes.docx` (with a heading, some bold text and a list), `ideas.md`, and any `.pdf` (used for the rejection).
- **Close everything else:** other tabs, notifications and bookmarks bar.
- **Recorder:** use Loom (free) or OBS, with the microphone on and the camera bubble optional. Record in one take per scene, then trim. Stopping between scenes is fine.

---

## Scene 1 — Intro (0:00–0:20)

**On screen:** the sign-in page at the live URL.

> Hi, I'm Gbohunmi. This is Ajaia Docs, a lightweight collaborative document editor. It's deployed on Cloudflare, so everything you'll see works at the live link in my submission. I'll show the core flow, file upload, sharing, then the collaboration extras, and finish with my decisions and how I used AI.

## Scene 2 — Sign in and the home screen (0:20–0:50)

**On screen:** click **Alice Morgan** on the sign-in page. On Home, hover over the filter chips, the owner column and the access badges.

> There are three demo accounts so reviewers can sign in with one click. Alice owns most of the samples, Ben is an editor and Chloe is a viewer. On the home screen you can start a blank document, import a file or use a template. Below that is the list, and the distinction the brief asked for is right here: "Owned by me" and "Shared with me", with the owner and your access level on every row.

## Scene 3 — Create, format, save and reopen (0:50–1:40)

**On screen:**
1. Click **Blank document**, then rename it "Launch plan".
2. Type a Heading 1, then a sentence with bold, italic and underline.
3. Add a bulleted list and a numbered list.
4. Point at the save status, then reload the page.

> I'll create a blank document and rename it inline. The toolbar covers what the brief asked for: headings, bold, italic, underline, and bulleted and numbered lists. The active formatting is marked with this highlighter yellow, which is the app's one signature colour. Watch the status line: "Unsaved changes", "Saving", "All changes saved". It autosaves after a short pause, and Control-S saves immediately. If I reload, everything comes back with the formatting intact, and the outline on the left is built from the headings.

## Scene 4 — File upload (1:40–2:15)

**On screen:**
1. Go home and drag `launch-notes.docx` onto **Import a file**. The new document opens.
2. Point at the footer, which says "Imported from …".
3. Drag the `.pdf` onto the import tile to show the error toast.

> Upload is part of the normal workflow. Dropping a Word file creates a new, formatted document. The conversion runs on the server, and the footer remembers which file it came from. Inside a draft, "Insert file" adds a file's contents at the cursor instead. Unsupported files get a clear message: Word, Markdown and plain text are accepted, up to two megabytes, and the server checks that too.

## Scene 5 — Sharing and permissions (2:15–3:00)

**On screen:**
1. Open *Welcome to Ajaia Docs*, then click **Share**. Type "ben" and point at the autocomplete. Show the role dropdown, without saving changes you don't want.
2. In the right window, sign in as **Chloe** and open *Welcome*. Point at the view-only notice and the missing toolbar.

> The owner manages access from Share. Pick a person, choose "Can edit" or "Can view", change or remove them at any time. Here's Chloe, a viewer. She gets a read-only page with no toolbar. That isn't just hidden in the interface: the API refuses her writes, and a private document returns "not found" rather than confirming it exists.

## Scene 6 — Collaboration extras (3:00–3:50)

**On screen:**
1. Sign the right window in as **Ben** and open *Welcome* in both windows. Point at Ben's live avatar in Alice's header.
2. As Ben, select a phrase, click **Comment** and post it. It appears for Alice within a few seconds. As Alice, reply, then resolve the thread.
3. As Alice, open **⋯ → Version history**. Click an older version to preview it, then click **Restore**.

> I also built three of the stretch features. Presence: Alice can see that Ben has the document open right now. Comments: Ben highlights some text and asks a question, it shows up for Alice, she replies and resolves it. Viewers can reply too, but only editors can start threads, since a thread marks the text. And version history: every change of author or pause in editing keeps a checkpoint. I can preview any of them and restore one. Restoring is just another save, so it can be undone, and if two people edit at once, the later save is refused instead of silently overwriting someone's work.

## Scene 7 — Decisions, trade-offs, next steps and AI (3:50–4:30)

**On screen:** the repo on GitHub (README, then the `tests` folder), or stay on the app.

> On the stack: React with TipTap for the editor, and a Hono API on Cloudflare Workers with D1, which is SQLite. It's one free-tier deployment with real persistence. I deliberately didn't build live character-by-character co-editing. Saves are versioned and checked for conflicts instead, which is reliable without the complexity. With more time I'd add that using a CRDT, plus email invitations and password reset. On AI: I used Claude Code to draft most of the code, and I reviewed it at each step. I threw out an earlier prototype that stored data in a temporary folder and trusted a user ID sent by the browser. I verified the work with API tests against a real database and a two-user browser test run against the live site. Thanks for watching.

---

## After recording

1. Upload the video to **YouTube as Unlisted** (or share the Loom link) so anyone with the link can watch without signing in.
2. Open the link in a private window to confirm it plays when signed out.
3. Paste the link into `VIDEO_URL.txt`, replacing the placeholder, and send it to Claude to commit.
