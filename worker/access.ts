import type { Access } from './types';

/**
 * Permission rules in one place. Every route asks these questions instead of
 * re-deriving them, so the matrix below is the whole access model:
 *
 *            view  edit  share/delete
 *   owner     ✓     ✓        ✓
 *   editor    ✓     ✓        ✗
 *   viewer    ✓     ✗        ✗
 *   (none)    ✗     ✗        ✗   -> 404, so document ids don't leak
 */
export const canView = (a: Access | null): a is Access => a !== null;
export const canEdit = (a: Access | null) => a === 'owner' || a === 'editor';
export const canManage = (a: Access | null) => a === 'owner';
