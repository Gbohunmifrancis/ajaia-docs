import fs from 'node:fs';
import path from 'node:path';
import type { Db, Doc } from './types.js';

/**
 * Repository layer over a JSON file store.
 * Local: data/db.json. Vercel serverless: /tmp (ephemeral per instance).
 * Production swap: implement this same interface against Postgres — routes
 * only ever call load()/save(), so nothing else changes.
 */
const isVercel = Boolean(process.env.VERCEL);
export const DATA_FILE =
  process.env.DATA_FILE ||
  (isVercel ? '/tmp/ajaia-docs-db.json' : path.join(process.cwd(), 'data', 'db.json'));

const p = (text: string, marks?: { type: string }[]) => ({
  type: 'paragraph',
  content: text ? [{ type: 'text', text, ...(marks ? { marks } : {}) }] : [],
});
const h = (level: number, text: string) => ({
  type: 'heading', attrs: { level }, content: [{ type: 'text', text }],
});
const li = (text: string) => ({ type: 'listItem', content: [p(text)] });
const doc = (...content: unknown[]) => ({ type: 'doc', content });
const now = () => new Date().toISOString();

export function seedDb(): Db {
  const t = now();
  const mk = (d: Partial<Doc> & Pick<Doc, 'id' | 'title' | 'content' | 'text' | 'ownerId'>): Doc => ({
    shares: [], createdAt: t, updatedAt: t, versions: [], ...d,
  });
  return {
    users: [
      { id: 'adaeze', name: 'Adaeze Okafor', email: 'adaeze@ajaia.example', color: '#2f5bff' },
      { id: 'tunde', name: 'Tunde Bello', email: 'tunde@ajaia.example', color: '#b45309' },
      { id: 'halima', name: 'Halima Sani', email: 'halima@ajaia.example', color: '#15803d' },
    ],
    docs: [
      mk({
        id: 'welcome', ownerId: 'adaeze', title: 'Welcome to Ajaia Docs',
        text: 'Welcome to Ajaia Docs. This is a lightweight collaborative editor. Try the toolbar, then share this document.',
        content: doc(
          h(1, 'Welcome to Ajaia Docs'),
          p('This is a lightweight collaborative document editor built for the Ajaia assignment. Everything here is editable — try bold, headings and lists from the toolbar.'),
          h(2, 'Things to try'),
          { type: 'bulletList', content: [
            li('Edit this text — it autosaves as you type'),
            li('Upload a .txt, .md or .docx file to turn it into a document'),
            li('Share a document, then switch user (top right) to see it from their side'),
            li('Open History to restore an earlier version'),
          ] },
          p('Switching users is a demo login: it shows how sharing and permissions behave without a real auth system.'),
        ),
        shares: [{ userId: 'tunde', role: 'editor' }, { userId: 'halima', role: 'viewer' }],
      }),
      mk({
        id: 'product-notes', ownerId: 'adaeze', title: 'Product notes — Q3 planning',
        text: 'Product notes. Priorities: onboarding, sharing, search.',
        content: doc(
          h(1, 'Product notes — Q3 planning'),
          p('Priorities for the quarter, in order:'),
          { type: 'orderedList', content: [li('Onboarding that gets a team to its first shared doc in under a minute'), li('Sharing permissions people actually understand'), li('Search across documents')] },
          p('Open question: do we need real-time cursors before commenting?'),
        ),
      }),
      mk({
        id: 'tunde-brief', ownerId: 'tunde', title: 'Design brief — empty states',
        text: 'Design brief. Empty states should teach, not apologise.',
        content: doc(
          h(1, 'Design brief — empty states'),
          p('Empty states should teach, not apologise. Every empty screen answers: what goes here, and what is the one action to fill it?'),
        ),
        shares: [{ userId: 'adaeze', role: 'viewer' }],
      }),
      mk({
        id: 'halima-retro', ownerId: 'halima', title: 'Sprint retro — notes',
        text: 'Sprint retro notes. What went well, what to change.',
        content: doc(
          h(1, 'Sprint retro — notes'),
          h(2, 'What went well'), p('Shipped the sharing flow a day early.'),
          h(2, 'What to change'), p('Fewer, larger pull requests. More pairing on the editor.'),
        ),
      }),
    ],
  };
}

export class JsonStore {
  constructor(private file: string = DATA_FILE) {}
  load(): Db {
    try {
      const raw = fs.readFileSync(this.file, 'utf8');
      const db = JSON.parse(raw) as Db;
      if (Array.isArray(db.users) && Array.isArray(db.docs)) return db;
      throw new Error('bad shape');
    } catch {
      const db = seedDb();
      this.save(db);
      return db;
    }
  }
  save(db: Db): void {
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    const tmp = `${this.file}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(db, null, 2));
    fs.renameSync(tmp, this.file); // atomic-ish: never leave a half-written db
  }
}
