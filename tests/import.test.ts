import JSZip from 'jszip';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { setup } from './harness';

let t: Awaited<ReturnType<typeof setup>>;
let cookie: string;
beforeAll(async () => { t = await setup(); cookie = await t.login('adaeze@ajaia.test'); });
afterAll(() => t.dispose());

const form = (name: string, data: string | Uint8Array, type = 'application/octet-stream') => {
  const f = new FormData();
  f.append('file', new File([data], name, { type }));
  return f;
};

/** Smallest valid .docx: a heading, a bold run and a list-free paragraph. */
async function makeDocx() {
  const zip = new JSZip();
  zip.file('[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`);
  zip.file('_rels/.rels', `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`);
  zip.file('word/document.xml', `<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>Quarterly report</w:t></w:r></w:p><w:p><w:r><w:rPr><w:b/></w:rPr><w:t>Revenue grew</w:t></w:r><w:r><w:t xml:space="preserve"> this quarter.</w:t></w:r></w:p></w:body></w:document>`);
  return zip.generateAsync({ type: 'uint8array' });
}

describe('file import', () => {
  it('turns Markdown into a formatted, editable document titled after the file', async () => {
    const md = '# Meeting notes\n\nWe agreed on **three** things:\n\n- ship\n- test\n- *celebrate*\n';
    const r = await t.call('POST', '/api/docs/import', { cookie, form: form('team_meeting-notes.md', md) });
    expect(r.status).toBe(201);
    expect(r.data.document.title).toBe('team meeting notes');
    expect(r.data.document.access).toBe('owner');
    expect(r.data.document.sourceFilename).toBe('team_meeting-notes.md');
    expect(r.data.document.content).toContain('<h1>Meeting notes</h1>');
    expect(r.data.document.content).toContain('<strong>three</strong>');
    expect(r.data.document.content).toContain('<li><em>celebrate</em></li>');
  });

  it('keeps paragraphs and escapes markup in plain text files', async () => {
    const r = await t.call('POST', '/api/docs/import', { cookie, form: form('notes.txt', 'Line <b>one</b>\nline two\n\nSecond para') });
    expect(r.data.document.content).toBe('<p>Line &lt;b&gt;one&lt;/b&gt;<br>line two</p><p>Second para</p>');
  });

  it('converts .docx headings and bold text', async () => {
    const r = await t.call('POST', '/api/docs/import', { cookie, form: form('Report.docx', await makeDocx()) });
    expect(r.status).toBe(201);
    expect(r.data.document.content).toBe('<h1>Quarterly report</h1><p><strong>Revenue grew</strong> this quarter.</p>');
  });

  it('converts without creating a document for "insert into this draft"', async () => {
    const before = (await t.call('GET', '/api/docs', { cookie })).data.documents.length;
    const r = await t.call('POST', '/api/convert', { cookie, form: form('snippet.md', '## Added section') });
    expect(r.data.html).toBe('<h2>Added section</h2>');
    expect((await t.call('GET', '/api/docs', { cookie })).data.documents.length).toBe(before);
  });

  it.each([
    ['photo.png', 'PNG', 415, /aren’t supported|aren't supported/],
    ['legacy.docx', 'not a zip', 415, /isn't a valid \.docx/],
    ['empty.txt', '', 422, /is empty/],
    ['binary.txt', new Uint8Array([104, 0, 105]), 415, /binary/],
    ['huge.txt', 'a'.repeat(2 * 1024 * 1024 + 1), 413, /2 MB/],
  ])('rejects %s with a clear message', async (name, data, status, message) => {
    const r = await t.call('POST', '/api/docs/import', { cookie, form: form(name, data as string | Uint8Array) });
    expect(r.status).toBe(status);
    expect(r.data.error).toMatch(message);
  });
});
