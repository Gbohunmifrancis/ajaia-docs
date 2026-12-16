import { Buffer } from 'node:buffer';
import { marked } from 'marked';
import { HttpError } from './errors';
import { escapeHtml, sanitizeHtml } from './html';

export const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;
export const SUPPORTED_EXTENSIONS = ['.docx', '.md', '.markdown', '.txt'] as const;

export interface Converted {
  title: string;
  html: string;
  warnings: string[];
}

function extensionOf(name: string) {
  const i = name.lastIndexOf('.');
  return i === -1 ? '' : name.slice(i).toLowerCase();
}

function titleFrom(filename: string) {
  const base = filename.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
  return (base || 'Imported document').slice(0, 120);
}

function decodeText(bytes: Uint8Array, filename: string) {
  if (bytes.includes(0)) throw new HttpError(415, `"${filename}" looks like a binary file, not text.`);
  try {
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: false }).decode(bytes).replace(/^﻿/, '').replace(/\r\n?/g, '\n');
  } catch {
    throw new HttpError(415, `"${filename}" isn't valid UTF-8 text.`);
  }
}

function textToHtml(text: string) {
  return text
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block) => `<p>${block.split('\n').map(escapeHtml).join('<br>')}</p>`)
    .join('');
}

async function docxToHtml(bytes: Uint8Array, filename: string) {
  // .docx is a zip archive: check the magic number before handing it to the parser.
  if (bytes[0] !== 0x50 || bytes[1] !== 0x4b) {
    throw new HttpError(415, `"${filename}" isn't a valid .docx file. Older .doc files aren't supported.`);
  }
  const mammoth = (await import('mammoth')).default;
  try {
    const arrayBuffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
    // mammoth's Node build reads `buffer`, its browser build reads `arrayBuffer`; pass both so
    // the same code works in tests (Node) and in the Worker bundle.
    const input = { arrayBuffer, buffer: Buffer.from(arrayBuffer) } as unknown as { arrayBuffer: ArrayBuffer };
    const result = await mammoth.convertToHtml(input);
    const dropped = result.messages.some((m) => m.type === 'warning');
    return {
      html: result.value,
      warnings: dropped ? ['Imported. Some Word formatting (like images, tables or custom fonts) may have been simplified.'] : [],
    };
  } catch {
    throw new HttpError(422, `We couldn't read "${filename}". It may be corrupted or password-protected.`);
  }
}

/**
 * Turns an uploaded file into editor HTML. Validates by extension, size and
 * content (UTF-8 for text, zip signature for .docx) rather than trusting the
 * browser-supplied MIME type.
 */
export async function convertUpload(file: File): Promise<Converted> {
  const ext = extensionOf(file.name);
  if (!(SUPPORTED_EXTENSIONS as readonly string[]).includes(ext)) {
    throw new HttpError(415, `"${ext || file.name}" files aren't supported. Upload a .docx, .md or .txt file.`);
  }
  if (file.size === 0) throw new HttpError(422, `"${file.name}" is empty.`);
  if (file.size > MAX_UPLOAD_BYTES) throw new HttpError(413, `"${file.name}" is larger than the 2 MB limit.`);

  const bytes = new Uint8Array(await file.arrayBuffer());
  let html: string;
  let warnings: string[] = [];
  if (ext === '.docx') {
    ({ html, warnings } = await docxToHtml(bytes, file.name));
  } else if (ext === '.txt') {
    html = textToHtml(decodeText(bytes, file.name));
  } else {
    html = await marked.parse(decodeText(bytes, file.name), { gfm: true, breaks: false });
  }
  html = sanitizeHtml(html).trim();
  if (!html.replace(/<[^>]+>/g, '').trim()) throw new HttpError(422, `"${file.name}" has no readable text.`);
  return { title: titleFrom(file.name), html, warnings };
}
