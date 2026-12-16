import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { setup } from './harness';

let t: Awaited<ReturnType<typeof setup>>;
let adaeze: string, tunde: string, halima: string;

beforeAll(async () => {
  t = await setup();
  [adaeze, tunde, halima] = await Promise.all([
    t.login('adaeze@ajaia.test'), t.login('tunde@ajaia.test'), t.login('halima@ajaia.test'),
  ]);
});
afterAll(() => t.dispose());

describe('authentication', () => {
  it('rejects a wrong password without revealing whether the account exists', async () => {
    const wrong = await t.call('POST', '/api/auth/login', { json: { email: 'adaeze@ajaia.test', password: 'nope' } });
    const unknown = await t.call('POST', '/api/auth/login', { json: { email: 'ghost@ajaia.test', password: 'nope' } });
    expect(wrong.status).toBe(401);
    expect(unknown.data.error).toBe(wrong.data.error);
  });

  it('requires a session for document routes', async () => {
    expect((await t.call('GET', '/api/docs')).status).toBe(401);
  });

  it('signs up a new account and logs it in', async () => {
    const r = await t.call('POST', '/api/auth/signup', {
      json: { name: 'New Person', email: 'new@ajaia.test', password: 'longenough' } });
    expect(r.status).toBe(201);
    const me = await t.call('GET', '/api/auth/me', { cookie: r.setCookie!.split(';')[0] });
    expect(me.data.user.email).toBe('new@ajaia.test');
  });
});

describe('documents', () => {
  it('creates, renames, edits and reopens a document with formatting intact', async () => {
    const created = await t.call('POST', '/api/docs', { cookie: tunde, json: {} });
    expect(created.status).toBe(201);
    const { id, version } = created.data.document;
    expect(created.data.document.title).toBe('Untitled document');

    const html = '<h2>Plan</h2><p><strong>Bold</strong> <em>it</em> <u>under</u></p><ul><li><p>one</p></li></ul>';
    const saved = await t.call('PATCH', `/api/docs/${id}`, {
      cookie: tunde, json: { title: '  Launch   plan ', content: html, baseVersion: version } });
    expect(saved.status).toBe(200);

    const reopened = await t.call('GET', `/api/docs/${id}`, { cookie: tunde });
    expect(reopened.data.document.title).toBe('Launch plan');
    expect(reopened.data.document.content).toBe(html);
    expect(reopened.data.document.wordCount).toBe(5);
  });

  it('validates titles and strips script content', async () => {
    const bad = await t.call('POST', '/api/docs', { cookie: tunde, json: { title: '   ' } });
    expect(bad.status).toBe(400);
    const long = await t.call('POST', '/api/docs', { cookie: tunde, json: { title: 'x'.repeat(121) } });
    expect(long.status).toBe(400);
    const xss = await t.call('POST', '/api/docs', {
      cookie: tunde, json: { content: '<p onclick="steal()">hi</p><script>alert(1)</script>' } });
    expect(xss.data.document.content).toBe('<p>hi</p>');
  });

  it('rejects a stale save instead of silently overwriting a collaborator', async () => {
    const doc = (await t.call('GET', '/api/docs/d_welcome', { cookie: adaeze })).data.document;
    const first = await t.call('PATCH', '/api/docs/d_welcome', {
      cookie: tunde, json: { content: '<p>Tunde was here</p>', baseVersion: doc.version } });
    expect(first.status).toBe(200);
    const stale = await t.call('PATCH', '/api/docs/d_welcome', {
      cookie: adaeze, json: { content: '<p>Adaeze overwrite</p>', baseVersion: doc.version } });
    expect(stale.status).toBe(409);
    expect(stale.data.error).toMatch(/Tunde Bello saved a newer version/);
    expect(stale.data.currentVersion).toBe(doc.version + 1);
  });
});

describe('sharing and access control', () => {
  it('separates owned and shared documents in the list', async () => {
    const { documents } = (await t.call('GET', '/api/docs', { cookie: adaeze })).data;
    const byId = Object.fromEntries(documents.map((d: any) => [d.id, d.access]));
    expect(byId).toMatchObject({ d_welcome: 'owner', d_priorities: 'owner', d_brief: 'editor', d_retro: 'viewer' });
  });

  it('enforces viewer / editor / owner permissions on the server', async () => {
    const v = (await t.call('GET', '/api/docs/d_welcome', { cookie: halima })).data.document.version;
    // Viewer can read but not write.
    expect((await t.call('PATCH', '/api/docs/d_welcome', { cookie: halima, json: { title: 'Hijack', baseVersion: v } })).status).toBe(403);
    // Editor can write but cannot share or delete.
    expect((await t.call('PUT', '/api/docs/d_welcome/shares', { cookie: tunde, json: { email: 'new@ajaia.test', role: 'editor' } })).status).toBe(403);
    expect((await t.call('DELETE', '/api/docs/d_welcome', { cookie: tunde })).status).toBe(403);
    // A stranger can't even confirm the document exists.
    expect((await t.call('GET', '/api/docs/d_priorities', { cookie: tunde })).status).toBe(404);
  });

  it('lets the owner grant, change and revoke access', async () => {
    const doc = (await t.call('POST', '/api/docs', { cookie: adaeze, json: { title: 'Budget' } })).data.document;
    expect((await t.call('GET', `/api/docs/${doc.id}`, { cookie: halima })).status).toBe(404);

    const shared = await t.call('PUT', `/api/docs/${doc.id}/shares`, {
      cookie: adaeze, json: { email: 'HALIMA@ajaia.test', role: 'viewer' } });
    expect(shared.status).toBe(200);
    expect(shared.data.document.shares).toEqual([expect.objectContaining({ email: 'halima@ajaia.test', role: 'viewer' })]);
    expect((await t.call('GET', `/api/docs/${doc.id}`, { cookie: halima })).data.document.access).toBe('viewer');

    await t.call('PUT', `/api/docs/${doc.id}/shares`, { cookie: adaeze, json: { email: 'halima@ajaia.test', role: 'editor' } });
    const asEditor = await t.call('PATCH', `/api/docs/${doc.id}`, {
      cookie: halima, json: { content: '<p>Halima edit</p>', baseVersion: doc.version } });
    expect(asEditor.status).toBe(200);

    await t.call('DELETE', `/api/docs/${doc.id}/shares/u_halima`, { cookie: adaeze });
    expect((await t.call('GET', `/api/docs/${doc.id}`, { cookie: halima })).status).toBe(404);
  });

  it('gives clear errors for unknown accounts and self-shares', async () => {
    const unknown = await t.call('PUT', '/api/docs/d_priorities/shares', {
      cookie: adaeze, json: { email: 'nobody@ajaia.test', role: 'viewer' } });
    expect(unknown.status).toBe(404);
    const self = await t.call('PUT', '/api/docs/d_priorities/shares', {
      cookie: adaeze, json: { email: 'adaeze@ajaia.test', role: 'editor' } });
    expect(self.status).toBe(400);
  });
});
