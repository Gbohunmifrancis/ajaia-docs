import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server/app';
import { JsonStore } from '../server/store';
import { docToMarkdown } from '../src/markdown';

let app: ReturnType<typeof createApp>;
const as = (uid: string) => ({ 'x-user-id': uid });

beforeEach(() => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ajaia-')), 'db.json');
  app = createApp(new JsonStore(file));
});

describe('access control', () => {
  it('seeds users and a shared welcome doc with correct roles', async () => {
    const users = await request(app).get('/api/users').expect(200);
    expect(users.body.users).toHaveLength(3);

    const adaeze = await request(app).get('/api/docs').set(as('adaeze')).expect(200);
    expect(adaeze.body.owned.map((d: { id: string }) => d.id)).toContain('welcome');
    expect(adaeze.body.shared.map((d: { id: string }) => d.id)).toContain('tunde-brief');

    const halima = await request(app).get('/api/docs').set(as('halima')).expect(200);
    const welcome = halima.body.shared.find((d: { id: string }) => d.id === 'welcome');
    expect(welcome.access).toBe('viewer');
  });

  it('viewer cannot edit, share or delete (403)', async () => {
    await request(app).patch('/api/docs/welcome').set(as('halima'))
      .send({ title: 'Hacked' }).expect(403);
    await request(app).post('/api/docs/welcome/share').set(as('halima'))
      .send({ userId: 'tunde', role: 'editor' }).expect(403);
    await request(app).delete('/api/docs/welcome').set(as('halima')).expect(403);
  });

  it('a user with no access gets 403 and cannot see the doc in lists', async () => {
    // product-notes belongs to Adaeze and is shared with nobody
    await request(app).get('/api/docs/product-notes').set(as('tunde')).expect(403);
    const list = await request(app).get('/api/docs').set(as('tunde')).expect(200);
    const all = [...list.body.owned, ...list.body.shared];
    expect(all.map((d: { id: string }) => d.id)).not.toContain('product-notes');
  });

  it('editor can edit but cannot share or delete', async () => {
    const res = await request(app).patch('/api/docs/welcome').set(as('tunde'))
      .send({ title: 'Welcome (edited by Tunde)' }).expect(200);
    expect(res.body.doc.title).toContain('Tunde');
    await request(app).post('/api/docs/welcome/share').set(as('tunde'))
      .send({ userId: 'halima', role: 'editor' }).expect(403);
    await request(app).delete('/api/docs/welcome').set(as('tunde')).expect(403);
  });

  it('rejects requests without a known user', async () => {
    await request(app).get('/api/docs').expect(401);
    await request(app).get('/api/docs').set(as('nobody')).expect(401);
  });
});

describe('crud, sharing, import, versions', () => {
  it('creates, renames, shares, revokes and deletes a document', async () => {
    const created = await request(app).post('/api/docs').set(as('adaeze'))
      .send({ title: 'Roadmap' }).expect(201);
    const id = created.body.doc.id;

    await request(app).patch(`/api/docs/${id}`).set(as('adaeze'))
      .send({ title: 'Roadmap v2', text: 'hello world' }).expect(200);

    await request(app).post(`/api/docs/${id}/share`).set(as('adaeze'))
      .send({ userId: 'halima', role: 'editor' }).expect(200);
    const halimaList = await request(app).get('/api/docs').set(as('halima')).expect(200);
    expect(halimaList.body.shared.find((d: { id: string }) => d.id === id).access).toBe('editor');

    // role change in place, then revoke
    await request(app).post(`/api/docs/${id}/share`).set(as('adaeze'))
      .send({ userId: 'halima', role: 'viewer' }).expect(200);
    await request(app).delete(`/api/docs/${id}/share/halima`).set(as('adaeze')).expect(200);
    await request(app).get(`/api/docs/${id}`).set(as('halima')).expect(403);

    await request(app).delete(`/api/docs/${id}`).set(as('adaeze')).expect(200);
    await request(app).get(`/api/docs/${id}`).set(as('adaeze')).expect(404);
  });

  it('validates titles and share payloads', async () => {
    await request(app).post('/api/docs').set(as('adaeze')).send({ title: '   ' }).expect(400);
    await request(app).post('/api/docs').set(as('adaeze')).send({ title: 'x'.repeat(121) }).expect(400);
    await request(app).post('/api/docs/welcome/share').set(as('adaeze'))
      .send({ userId: 'ghost', role: 'viewer' }).expect(400);
    await request(app).post('/api/docs/welcome/share').set(as('adaeze'))
      .send({ userId: 'tunde', role: 'admin' }).expect(400);
    await request(app).post('/api/docs/welcome/share').set(as('adaeze'))
      .send({ userId: 'adaeze', role: 'viewer' }).expect(400);
  });

  it('imports txt/md into a structured doc and rejects bad uploads', async () => {
    const res = await request(app).post('/api/docs/import').set(as('adaeze'))
      .send({ filename: 'meeting-notes.md', size: 120, text: '# Meeting\n\n- first\n- second\n\nClosing line.' })
      .expect(201);
    expect(res.body.doc.title).toBe('meeting notes');
    const types = res.body.doc.content.content.map((n: { type: string }) => n.type);
    expect(types).toContain('heading');
    expect(types).toContain('bulletList');

    await request(app).post('/api/docs/import').set(as('adaeze'))
      .send({ filename: 'evil.exe', size: 10, text: 'x' }).expect(400);
    await request(app).post('/api/docs/import').set(as('adaeze'))
      .send({ filename: 'big.txt', size: 3 * 1024 * 1024, text: 'x' }).expect(400);
    await request(app).post('/api/docs/import').set(as('adaeze'))
      .send({ filename: 'empty.txt', size: 0, text: '   ' }).expect(400);
  });

  it('keeps a restorable version snapshot on edit', async () => {
    const created = await request(app).post('/api/docs').set(as('adaeze'))
      .send({ title: 'Draft', text: 'version one' }).expect(201);
    const id = created.body.doc.id;
    const edited = await request(app).patch(`/api/docs/${id}`).set(as('adaeze'))
      .send({ text: 'version two' }).expect(200);
    expect(edited.body.doc.versions.length).toBeGreaterThanOrEqual(1);
    const versionId = edited.body.doc.versions[0].id;
    const restored = await request(app).post(`/api/docs/${id}/restore/${versionId}`)
      .set(as('adaeze')).expect(200);
    expect(restored.body.doc.text).toBe('version one');
  });
});

describe('markdown export', () => {
  it('converts headings, marks and lists', () => {
    const md = docToMarkdown('Title', {
      type: 'doc',
      content: [
        { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Section' }] },
        { type: 'paragraph', content: [
          { type: 'text', text: 'bold', marks: [{ type: 'bold' }] },
          { type: 'text', text: ' plain' },
        ] },
        { type: 'bulletList', content: [
          { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'one' }] }] },
        ] },
      ],
    });
    expect(md).toContain('# Title');
    expect(md).toContain('## Section');
    expect(md).toContain('**bold** plain');
    expect(md).toContain('- one');
  });
});
