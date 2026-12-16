export const ACCEPT = '.docx,.md,.markdown,.txt';
export const MAX_UPLOAD = 2 * 1024 * 1024;

/** Client-side pre-check for instant feedback; the server re-validates everything. */
export function precheckFile(file: File): string | null {
  const ext = file.name.includes('.') ? file.name.slice(file.name.lastIndexOf('.')).toLowerCase() : '';
  if (!ACCEPT.split(',').includes(ext)) return `“${file.name}” isn’t supported. Choose a .docx, .md or .txt file.`;
  if (file.size > MAX_UPLOAD) return `“${file.name}” is larger than the 2 MB limit.`;
  return null;
}
