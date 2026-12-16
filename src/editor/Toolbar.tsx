import { useEditorState, type Editor } from '@tiptap/react';
import {
  AlignCenter, AlignLeft, AlignRight, Bold, FileInput, Italic, List, ListOrdered,
  MessageSquarePlus, Quote, Redo2, RemoveFormatting, Strikethrough, Underline, Undo2, Minus,
} from 'lucide-react';
import type { ReactNode } from 'react';

const STYLES = [
  { value: 'p', label: 'Normal text' },
  { value: '1', label: 'Heading 1' },
  { value: '2', label: 'Heading 2' },
  { value: '3', label: 'Heading 3' },
] as const;

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);
const mod = isMac ? '⌘' : 'Ctrl+';

function Btn({ label, shortcut, active, disabled, onClick, children }: {
  label: string; shortcut?: string; active?: boolean; disabled?: boolean; onClick: () => void; children: ReactNode;
}) {
  return (
    <button type="button" className={`tb-btn${active ? ' is-on' : ''}`} aria-label={label} aria-pressed={active}
      title={shortcut ? `${label} (${shortcut})` : label} disabled={disabled}
      onMouseDown={(e) => e.preventDefault()} onClick={onClick}>
      {children}
    </button>
  );
}

export function Toolbar({ editor, onInsertFile, inserting, onComment }: {
  editor: Editor; onInsertFile: () => void; inserting: boolean; onComment: () => void;
}) {
  const s = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      style: e.isActive('heading', { level: 1 }) ? '1' : e.isActive('heading', { level: 2 }) ? '2'
        : e.isActive('heading', { level: 3 }) ? '3' : 'p',
      bold: e.isActive('bold'), italic: e.isActive('italic'), underline: e.isActive('underline'), strike: e.isActive('strike'),
      left: e.isActive({ textAlign: 'left' }), center: e.isActive({ textAlign: 'center' }), right: e.isActive({ textAlign: 'right' }),
      bullet: e.isActive('bulletList'), ordered: e.isActive('orderedList'), quote: e.isActive('blockquote'),
      canUndo: e.can().undo(), canRedo: e.can().redo(), hasSelection: !e.state.selection.empty,
    }),
  });
  const c = () => editor.chain().focus();
  const setStyle = (v: string) => (v === 'p' ? c().setParagraph().run() : c().setHeading({ level: Number(v) as 1 | 2 | 3 }).run());

  return (
    <div className="toolbar" role="toolbar" aria-label="Formatting">
      <Btn label="Undo" shortcut={`${mod}Z`} disabled={!s.canUndo} onClick={() => c().undo().run()}><Undo2 size={18} /></Btn>
      <Btn label="Redo" shortcut={isMac ? '⌘⇧Z' : 'Ctrl+Y'} disabled={!s.canRedo} onClick={() => c().redo().run()}><Redo2 size={18} /></Btn>
      <span className="tb-sep" />
      <select className="tb-select" aria-label="Text style" value={s.style} onChange={(e) => setStyle(e.target.value)}>
        {STYLES.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
      <span className="tb-sep" />
      <Btn label="Bold" shortcut={`${mod}B`} active={s.bold} onClick={() => c().toggleBold().run()}><Bold size={18} /></Btn>
      <Btn label="Italic" shortcut={`${mod}I`} active={s.italic} onClick={() => c().toggleItalic().run()}><Italic size={18} /></Btn>
      <Btn label="Underline" shortcut={`${mod}U`} active={s.underline} onClick={() => c().toggleUnderline().run()}><Underline size={18} /></Btn>
      <Btn label="Strikethrough" active={s.strike} onClick={() => c().toggleStrike().run()}><Strikethrough size={18} /></Btn>
      <span className="tb-sep" />
      <Btn label="Align left" active={s.left} onClick={() => c().setTextAlign('left').run()}><AlignLeft size={18} /></Btn>
      <Btn label="Align center" active={s.center} onClick={() => c().setTextAlign('center').run()}><AlignCenter size={18} /></Btn>
      <Btn label="Align right" active={s.right} onClick={() => c().setTextAlign('right').run()}><AlignRight size={18} /></Btn>
      <span className="tb-sep" />
      <Btn label="Bulleted list" shortcut={`${mod}⇧8`} active={s.bullet} onClick={() => c().toggleBulletList().run()}><List size={18} /></Btn>
      <Btn label="Numbered list" shortcut={`${mod}⇧7`} active={s.ordered} onClick={() => c().toggleOrderedList().run()}><ListOrdered size={18} /></Btn>
      <Btn label="Quote" active={s.quote} onClick={() => c().toggleBlockquote().run()}><Quote size={18} /></Btn>
      <Btn label="Divider" onClick={() => c().setHorizontalRule().run()}><Minus size={18} /></Btn>
      <Btn label="Clear formatting" onClick={() => c().unsetAllMarks().clearNodes().run()}><RemoveFormatting size={18} /></Btn>
      <span className="tb-sep" />
      <button type="button" className="tb-btn tb-text" onMouseDown={(e) => e.preventDefault()} onClick={onInsertFile}
        disabled={inserting} title="Insert the contents of a .docx, .md or .txt file at the cursor">
        <FileInput size={18} /> <span>{inserting ? 'Inserting…' : 'Insert file'}</span>
      </button>
      <button type="button" className="tb-btn tb-text" onMouseDown={(e) => e.preventDefault()} onClick={onComment}
        disabled={!s.hasSelection} title={s.hasSelection ? `Comment on the selected text (${isMac ? '⌘⌥M' : 'Ctrl+Alt+M'})` : 'Select text to comment on it'}>
        <MessageSquarePlus size={18} /> <span>Comment</span>
      </button>
    </div>
  );
}
