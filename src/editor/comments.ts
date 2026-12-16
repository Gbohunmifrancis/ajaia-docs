import { Mark, mergeAttributes, type Editor } from '@tiptap/react';

/**
 * A comment anchor: the commented text is wrapped in <span data-comment-id>. The highlight colour
 * isn't part of the document; the page styles the ids of open threads, so resolving a thread
 * doesn't change the document text, and reopening it brings the highlight back.
 */
export const CommentMark = Mark.create({
  name: 'comment',
  inclusive: false, // typing at the edge of a highlight doesn't extend it
  excludes: '',     // threads can overlap
  addAttributes() {
    return {
      id: {
        default: null,
        parseHTML: (el) => el.getAttribute('data-comment-id'),
        renderHTML: (attrs) => ({ 'data-comment-id': attrs.id }),
      },
    };
  },
  parseHTML() { return [{ tag: 'span[data-comment-id]' }]; },
  renderHTML({ HTMLAttributes }) { return ['span', mergeAttributes(HTMLAttributes, { class: 'comment-mark' }), 0]; },
});

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
export function newCommentId() {
  return 'c_' + Array.from(crypto.getRandomValues(new Uint8Array(20)), (b) => ALPHABET[b % ALPHABET.length]).join('');
}

/** Where each comment's highlight starts, in document order. */
export function commentAnchors(editor: Editor): Map<string, number> {
  const found = new Map<string, number>();
  editor.state.doc.descendants((node, pos) => {
    for (const m of node.marks) if (m.type.name === 'comment' && !found.has(m.attrs.id)) found.set(m.attrs.id, pos);
  });
  return found;
}

export function addCommentMark(editor: Editor, from: number, to: number, id: string) {
  const { state, view } = editor;
  view.dispatch(state.tr.addMark(from, to, state.schema.marks.comment.create({ id })));
}

export function removeCommentMark(editor: Editor, id: string) {
  const { state, view } = editor;
  const tr = state.tr;
  state.doc.descendants((node, pos) => {
    const mark = node.marks.find((m) => m.type.name === 'comment' && m.attrs.id === id);
    if (mark) tr.removeMark(pos, pos + node.nodeSize, mark);
  });
  if (tr.docChanged) view.dispatch(tr);
}

export function scrollToComment(editor: Editor, id: string) {
  const el = editor.view.dom.querySelector<HTMLElement>(`[data-comment-id="${CSS.escape(id)}"]`);
  el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
}
