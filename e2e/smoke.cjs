/**
 * Browser smoke test of the full product flow with two users in parallel.
 * Run against a dev server (`npm run dev`) or any deployment:
 *   npx playwright install chromium   # once
 *   BASE_URL=http://localhost:5173 npm run e2e
 * It creates documents, so point it at a local or throwaway database.
 */
const { chromium } = require('playwright');
const fs = require('fs');
const os = require('os');
const path = require('path');
const BASE = process.env.BASE_URL || 'http://localhost:5173';
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ajaia-e2e-'));
fs.mkdirSync(`${dir}/shots`);
const assert = (c, m) => { if (!c) { throw new Error('ASSERT: ' + m); } console.log('ok -', m); };
(async () => {
  const b = await chromium.launch();
  const ctxA = await b.newContext({ viewport: { width: 1440, height: 900 } });
  const ctxB = await b.newContext({ viewport: { width: 1440, height: 900 } });
  const a = await ctxA.newPage(); const t = await ctxB.newPage();
  const errs = []; for (const p of [a, t]) p.on('pageerror', e => errs.push(e.message));
  const signIn = async (p, name) => { await p.goto(`${BASE}/`); await p.click(`.demo-account:has-text("${name}")`); await p.waitForSelector('.doc-row:not(.skeleton)'); };
  await signIn(a, 'Alice Morgan'); await signIn(t, 'Ben Carter');

  // create blank, rename, type with formatting
  await a.click('.tile:has-text("Blank document")');
  await a.waitForSelector('.tiptap[contenteditable=true]'); // document loaded and editable
  await a.fill('.title-input', 'Flow test doc'); await a.press('.title-input', 'Enter');
  await a.click('.tiptap');
  await a.click('[aria-label="Text style"]'); await a.selectOption('[aria-label="Text style"]', '1');
  // TipTap returns focus to the editor on the next animation frame.
  await a.waitForFunction(() => document.activeElement?.classList.contains('tiptap'));
  await a.keyboard.type('Big heading'); await a.keyboard.press('Enter');
  await a.keyboard.press('Control+b'); await a.keyboard.type('bold words'); await a.keyboard.press('Control+b');
  await a.keyboard.type(' then '); await a.keyboard.press('Control+i'); await a.keyboard.type('italic'); await a.keyboard.press('Control+i');
  await a.keyboard.press('Enter'); await a.click('[aria-label="Bulleted list"]'); await a.keyboard.type('first item');
  await a.waitForSelector('.save-saved', { timeout: 5000 }); await a.waitForTimeout(300);
  const url = a.url();
  await a.reload(); await a.waitForSelector('.tiptap h1');
  assert(await a.inputValue('.title-input') === 'Flow test doc', 'rename persisted after reload');
  const h1 = await a.textContent('.tiptap h1');
  assert(h1 === 'Big heading', `heading persisted (got ${h1})`);
  assert(await a.textContent('.tiptap strong') === 'bold words', 'bold persisted');
  assert(await a.textContent('.tiptap em') === 'italic', 'italic persisted');
  assert(await a.textContent('.tiptap ul li') === 'first item', 'list persisted');
  assert((await a.textContent('.outline')).includes('Big heading'), 'outline lists heading');

  // ben cannot open yet
  await t.goto(url); await t.waitForSelector('.empty-page');
  assert((await t.textContent('.empty-page h1')).includes('don’t have access'), 'non-shared user sees no-access page');

  // share with ben as viewer
  await a.click('.btn-share'); await a.fill('.share-input input', 'ben'); await a.waitForSelector('.suggestions button');
  await a.click('.suggestions button'); await a.selectOption('[aria-label="Permission"]', 'viewer');
  await a.click('.share-form button[type=submit]'); await a.waitForSelector('.people li:nth-child(2)');
  await a.click('text=Done');
  await t.goto(url); await t.waitForSelector('.view-notice');
  assert(await t.getAttribute('.tiptap', 'contenteditable') === 'false', 'viewer editor is read-only');
  await t.screenshot({ path: `${dir}/shots/6-viewer-shared.png` });

  // upgrade to editor; ben sees change via polling
  await a.click('.btn-share'); await a.selectOption('[aria-label="Permission for Ben Carter"]', 'editor'); await a.waitForTimeout(300); await a.click('text=Done');
  await t.waitForSelector('.toolbar', { timeout: 9000 });
  assert(true, 'access upgrade picked up live by polling');

  // ben edits; alice sees it live
  await t.click('.tiptap ul li'); await t.keyboard.press('End'); await t.keyboard.press('Enter'); await t.keyboard.type('ben item');
  await t.waitForSelector('.save-saved', { timeout: 5000 }); await t.waitForTimeout(200);
  await a.waitForFunction(() => document.querySelector('.tiptap')?.textContent.includes('ben item'), null, { timeout: 9000 });
  assert(true, 'owner sees collaborator edit without reload');

  // conflict: both edit at once, second save should conflict
  await t.context().setOffline(true);
  await t.click('.tiptap h1'); await t.keyboard.press('End'); await t.keyboard.type(' T');
  await a.click('.tiptap h1'); await a.keyboard.press('End'); await a.keyboard.type(' A');
  await a.waitForSelector('.save-saved', { timeout: 5000 });
  await t.context().setOffline(false);
  await t.waitForSelector('.conflict', { timeout: 10000 });
  await t.screenshot({ path: `${dir}/shots/7-conflict.png` });
  await t.click('text=Load their version'); await t.waitForTimeout(300);
  assert((await t.textContent('.tiptap h1')) === 'Big heading A', 'conflict resolved by loading the newer version');

  // presence: each sees the other is here
  await a.waitForFunction(() => document.querySelector('.here-now')?.textContent.includes('Ben Carter'), null, { timeout: 9000 });
  assert(true, 'owner sees the collaborator is here now');

  // comments: Ben comments on the heading, Alice sees it, replies and resolves it
  await t.click('.tiptap h1', { clickCount: 3 });
  await t.click('.toolbar button:has-text("Comment")');
  await t.fill('textarea[aria-label="New comment"]', 'Is this the final title?');
  await t.click('.composer button[type=submit]');
  await t.waitForSelector('.thread:has-text("Is this the final title?")');
  await t.waitForSelector('.save-saved', { timeout: 5000 });
  await a.waitForSelector('.thread:has-text("Is this the final title?")', { timeout: 9000 });
  await a.waitForSelector('.tiptap h1 [data-comment-id]', { timeout: 9000 });
  assert(true, 'comment and its highlight reach the other user');
  await a.click('.thread');
  await a.fill('textarea[aria-label="Reply"]', 'Yes, ship it.');
  await a.click('.reply-form button[type=submit]');
  await t.waitForSelector('.reply:has-text("Yes, ship it.")', { timeout: 9000 });
  assert(true, 'reply reaches the commenter');
  await a.click('.thread [aria-label="Resolve"]');
  await a.waitForFunction(() => !document.querySelector('.thread'));
  assert(await a.locator('.pip').count() === 0, 'resolved thread leaves the open list');

  // version history: restore the first version, which keeps the current text in history
  await a.click('.status-link'); await a.waitForSelector('.history-list section .version');
  await a.locator('.history-list section .version').last().click();
  await a.click('text=Restore this version'); await a.click('.history-confirm button:has-text("Restore")');
  await a.waitForSelector('.history', { state: 'detached' });
  assert(await a.locator('.tiptap h1').count() === 0, 'restoring the first version brings back the blank page');
  await a.click('.status-link'); await a.waitForSelector('.history-list section .version');
  await a.locator('.history-list section .version').first().click();
  await a.waitForFunction(() => document.querySelector('.history-preview .tiptap h1')?.textContent.startsWith('Big heading A'));
  assert(true, 'the replaced text is kept in history');
  await a.keyboard.press('Escape');

  // import md from home
  fs.writeFileSync(`${dir}/Imported notes.md`, '# Imported heading\n\nSome **bold** text.\n\n1. one\n2. two\n');
  await a.goto(`${BASE}/`); await a.waitForSelector('.doc-row:not(.skeleton)');
  await a.setInputFiles('input[type=file]', `${dir}/Imported notes.md`);
  await a.waitForSelector('.tiptap h1');
  assert(await a.textContent('.tiptap h1') === 'Imported heading', 'md import creates formatted doc');
  assert((await a.textContent('.page-foot')).includes('Imported from Imported notes.md'), 'import source shown');
  // unsupported file
  fs.writeFileSync(`${dir}/bad.pdf`, '%PDF');
  await a.goto(`${BASE}/`); await a.waitForSelector('.doc-row:not(.skeleton)');
  await a.setInputFiles('input[type=file]', `${dir}/bad.pdf`);
  await a.waitForSelector('.toast-error');
  assert((await a.textContent('.toast-error')).includes('isn’t supported'), 'unsupported type shows clear error');
  await a.click('.chip:has-text("Shared with me")');
  await a.screenshot({ path: `${dir}/shots/8-home-shared.png` });
  console.log('page errors:', errs);
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
