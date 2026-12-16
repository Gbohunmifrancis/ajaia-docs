import fs from 'node:fs';
import path from 'node:path';
import { getPlatformProxy } from 'wrangler';
import { createApp } from '../worker/app';

/** Split a migration file into statements, respecting quoted strings. */
function statements(sql: string): string[] {
  const out: string[] = [];
  let cur = '';
  let quote = false;
  for (const line of sql.split('\n')) {
    if (!quote && line.trim().startsWith('--')) continue;
    const chars = line + '\n';
    for (let i = 0; i < chars.length; i++) {
      const ch = chars[i];
      if (!quote && ch === '-' && chars[i + 1] === '-') { cur += '\n'; break; } // trailing comment
      if (ch === "'") quote = !quote;
      if (ch === ';' && !quote) { if (cur.trim()) out.push(cur.trim()); cur = ''; } else cur += ch;
    }
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

/**
 * Boots the real API against a real (local, in-memory) D1 database with the
 * production migrations applied — no mocks between the routes and SQL.
 */
export async function setup() {
  // A fresh, non-persisted local D1 per test file, configured from wrangler.jsonc.
  const proxy = await getPlatformProxy<{ DB: D1Database }>({ persist: false, remoteBindings: false });
  const DB = proxy.env.DB;
  const dir = path.join(import.meta.dirname, '..', 'migrations');
  for (const file of fs.readdirSync(dir).sort()) {
    for (const stmt of statements(fs.readFileSync(path.join(dir, file), 'utf8'))) {
      await DB.prepare(stmt).run();
    }
  }
  const app = createApp();

  async function call(method: string, url: string, opts: { cookie?: string; json?: unknown; form?: FormData } = {}) {
    const headers: Record<string, string> = {};
    if (opts.cookie) headers.cookie = opts.cookie;
    let body: BodyInit | undefined;
    if (opts.json !== undefined) { headers['content-type'] = 'application/json'; body = JSON.stringify(opts.json); }
    if (opts.form) body = opts.form;
    const res = await app.fetch(new Request(`http://test.local${url}`, { method, headers, body }), { DB });
    const data = (await res.json()) as any;
    return { status: res.status, data, setCookie: res.headers.get('set-cookie') };
  }

  async function login(email: string, password = 'ajaia-demo') {
    const r = await call('POST', '/api/auth/login', { json: { email, password } });
    if (r.status !== 200) throw new Error(`login failed: ${JSON.stringify(r.data)}`);
    return r.setCookie!.split(';')[0];
  }

  return { dispose: () => proxy.dispose(), DB, call, login };
}
