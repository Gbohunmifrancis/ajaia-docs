import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { setup } from './harness';

let t: Awaited<ReturnType<typeof setup>>;
let alice: string, ben: string, chloe: string;

beforeAll(async () => {
  t = await setup();
  [alice, ben, chloe] = await Promise.all([
    t.login('alice@ajaia.test'), t.login('ben@ajaia.test'), t.login('chloe@ajaia.test'),
  ]);
});
afterAll(() => t.dispose());

async function save(cookie: string, id: string, content: string) {
  const { data } = await t.call('GET', `/api/docs/${id}`, { cookie });
  return t.call('PATCH', `/api/docs/${id}`, { cookie, json: { content, baseVersion: data.document.version } });
}

describe('version history', () => {
  it('keeps checkpoints when authors change, and restores one without losing the current text', async () => {
    const { data } = await t.call('POST', '/api/docs', { cookie: alice, json: { title: 'History', content: '<p>first</p>' } });
    const id = data.document.id;
    // Share with Ben so two authors take turns.
    await t.call('PUT', `/api/docs/${id}/shares`, { cookie: alice, json: { email: 'ben@ajaia.test', role: 'editor' } });

    await save(alice, id, '<p>second</p>');   // keeps "first" (first edit)
    await save(alice, id, '<p>third</p>');    // same author moments later: no new entry
    await save(ben, id, '<p>fourth</p>');     // author changes: keeps "third"

    const list = await t.call('GET', `/api/docs/${id}/versions`, { cookie: ben });
    expect(list.status).toBe(200);
    const kept = await Promise.all(list.data.versions.map((v: { id: string }) =>
      t.call('GET', `/api/docs/${id}/versions/${v.id}`, { cookie: ben }).then((r) => r.data.version.content)));
    expect(kept).toEqual(['<p>third</p>', '<p>first</p>']);
    expect(list.data.versions[0].author.name).toBe('Alice Morgan');

    // Restore "first"; the text it replaces ("fourth") becomes a version itself.
    const current = (await t.call('GET', `/api/docs/${id}`, { cookie: ben })).data.document;
    const first = list.data.versions[1];
    const restored = await t.call('POST', `/api/docs/${id}/versions/${first.id}/restore`, {
      cookie: ben, json: { baseVersion: current.version } });
    expect(restored.status).toBe(200);
    expect(restored.data.document.content).toBe('<p>first</p>');
    expect(restored.data.document.version).toBe(current.version + 1);
    const after = await t.call('GET', `/api/docs/${id}/versions`, { cookie: ben });
    const newest = await t.call('GET', `/api/docs/${id}/versions/${after.data.versions[0].id}`, { cookie: ben });
    expect(newest.data.version.content).toBe('<p>fourth</p>');

    // A stale restore is a conflict, like a stale save.
    const stale = await t.call('POST', `/api/docs/${id}/versions/${first.id}/restore`, {
      cookie: alice, json: { baseVersion: current.version } });
    expect(stale.status).toBe(409);
  });

  it('lets viewers browse history but not restore it, and hides it from everyone else', async () => {
    await save(alice, 'd_welcome', '<p>Edited welcome</p>');
    const list = await t.call('GET', '/api/docs/d_welcome/versions', { cookie: chloe });
    expect(list.status).toBe(200);
    const vid = list.data.versions[0].id;
    const restore = await t.call('POST', `/api/docs/d_welcome/versions/${vid}/restore`, {
      cookie: chloe, json: { baseVersion: 99 } });
    expect(restore.status).toBe(403);
    // Chloe can't see Alice's private document or its history.
    expect((await t.call('GET', '/api/docs/d_priorities/versions', { cookie: chloe })).status).toBe(404);
  });
});

describe('presence', () => {
  it('shows who else has the document open, and drops people who leave', async () => {
    await t.call('POST', '/api/docs/d_welcome/presence', { cookie: ben });
    const seen = await t.call('POST', '/api/docs/d_welcome/presence', { cookie: alice });
    expect(seen.status).toBe(200);
    expect(seen.data.viewers.map((v: { name: string }) => v.name)).toEqual(['Ben Carter']);
    expect(seen.data.access).toBe('owner');
    expect(typeof seen.data.version).toBe('number');

    await t.call('POST', '/api/docs/d_welcome/presence/leave', { cookie: ben });
    const after = await t.call('POST', '/api/docs/d_welcome/presence', { cookie: alice });
    expect(after.data.viewers).toEqual([]);
    expect((await t.call('POST', '/api/docs/d_priorities/presence', { cookie: ben })).status).toBe(404);
  });
});

describe('comments', () => {
  it('runs a thread: start, reply, resolve, reopen and delete, with the right permissions', async () => {
    const id = 'c_' + 'a'.repeat(20);
    const started = await t.call('POST', '/api/docs/d_welcome/comments', {
      cookie: ben, json: { id, body: 'Should this say Q3?', quote: '  the   launch date ' } });
    expect(started.status).toBe(201);
    expect(started.data.id).toBe(id);

    // Viewers can reply but not start threads.
    const viewerThread = await t.call('POST', '/api/docs/d_welcome/comments', { cookie: chloe, json: { body: 'Hi' } });
    expect(viewerThread.status).toBe(403);
    const reply = await t.call('POST', '/api/docs/d_welcome/comments', { cookie: chloe, json: { parentId: id, body: 'Yes, Q3.' } });
    expect(reply.status).toBe(201);

    const stampBefore = (await t.call('POST', '/api/docs/d_welcome/presence', { cookie: alice })).data.commentsStamp;
    const list = await t.call('GET', '/api/docs/d_welcome/comments', { cookie: alice });
    expect(list.data.comments).toHaveLength(1);
    expect(list.data.comments[0]).toMatchObject({
      id, quote: 'the launch date', body: 'Should this say Q3?', resolvedAt: null,
      author: { name: 'Ben Carter' }, replies: [{ body: 'Yes, Q3.', author: { name: 'Chloe Wright' } }],
    });

    expect((await t.call('PATCH', `/api/docs/d_welcome/comments/${id}`, { cookie: chloe, json: { resolved: true } })).status).toBe(403);
    expect((await t.call('PATCH', `/api/docs/d_welcome/comments/${id}`, { cookie: alice, json: { resolved: true } })).status).toBe(200);
    const resolved = (await t.call('GET', '/api/docs/d_welcome/comments', { cookie: ben })).data.comments[0];
    expect(resolved.resolvedByName).toBe('Alice Morgan');
    const stampAfter = (await t.call('POST', '/api/docs/d_welcome/presence', { cookie: alice })).data.commentsStamp;
    expect(stampAfter).not.toBe(stampBefore);

    await t.call('PATCH', `/api/docs/d_welcome/comments/${id}`, { cookie: ben, json: { resolved: false } });
    expect((await t.call('GET', '/api/docs/d_welcome/comments', { cookie: ben })).data.comments[0].resolvedAt).toBeNull();

    // Chloe didn't write the thread and doesn't own the document.
    expect((await t.call('DELETE', `/api/docs/d_welcome/comments/${id}`, { cookie: chloe })).status).toBe(403);
    expect((await t.call('DELETE', `/api/docs/d_welcome/comments/${id}`, { cookie: alice })).status).toBe(200);
    expect((await t.call('GET', '/api/docs/d_welcome/comments', { cookie: ben })).data.comments).toEqual([]);
  });

  it('validates comment input', async () => {
    const empty = await t.call('POST', '/api/docs/d_welcome/comments', { cookie: ben, json: { body: '   ' } });
    expect(empty.status).toBe(400);
    const long = await t.call('POST', '/api/docs/d_welcome/comments', { cookie: ben, json: { body: 'x'.repeat(2001) } });
    expect(long.status).toBe(400);
    const badId = await t.call('POST', '/api/docs/d_welcome/comments', { cookie: ben, json: { id: '"><img>', body: 'hi' } });
    expect(badId.status).toBe(400);
    const orphan = await t.call('POST', '/api/docs/d_welcome/comments', { cookie: ben, json: { parentId: 'c_missing', body: 'hi' } });
    expect(orphan.status).toBe(404);
  });
});

describe('sign-in rate limiting', () => {
  it('locks an email out after repeated wrong passwords, even for the right password', async () => {
    const attempt = (password: string) =>
      t.call('POST', '/api/auth/login', { json: { email: 'chloe@ajaia.test', password } });
    for (let i = 0; i < 8; i++) expect((await attempt('wrong')).status).toBe(401);
    const locked = await attempt('ajaia-demo');
    expect(locked.status).toBe(429);
    expect(locked.data.error).toMatch(/too many/i);
    // Other accounts are unaffected.
    expect((await t.call('POST', '/api/auth/login', { json: { email: 'ben@ajaia.test', password: 'ajaia-demo' } })).status).toBe(200);
  });
});
