import type { Access, Doc } from './types.js';

/** The single source of truth for document access. Used by every API route. */
export function accessFor(doc: Doc, userId: string): Access | null {
  if (doc.ownerId === userId) return 'owner';
  const share = doc.shares.find((s) => s.userId === userId);
  return share ? share.role : null;
}
export const canView = (doc: Doc, userId: string) => accessFor(doc, userId) !== null;
export const canEdit = (doc: Doc, userId: string) => {
  const a = accessFor(doc, userId);
  return a === 'owner' || a === 'editor';
};
export const canShare = (doc: Doc, userId: string) => doc.ownerId === userId;
export const canDelete = canShare;
