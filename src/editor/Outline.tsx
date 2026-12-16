import { useEffect, useState } from 'react';
import type { Editor } from '@tiptap/react';

interface Heading { level: number; text: string; pos: number }

/** Document outline built from headings, like a table of contents. Click to jump. */
export function Outline({ editor }: { editor: Editor }) {
  const [items, setItems] = useState<Heading[]>([]);
  useEffect(() => {
    const read = () => {
      const hs: Heading[] = [];
      editor.state.doc.descendants((node, pos) => {
        if (node.type.name === 'heading' && node.textContent.trim()) {
          hs.push({ level: node.attrs.level, text: node.textContent, pos });
        }
        return node.type.name !== 'heading';
      });
      setItems(hs);
    };
    // 'transaction' (not 'update') so content loaded without emitting an update is picked up too.
    const onTx = ({ transaction }: { transaction: { docChanged: boolean } }) => { if (transaction.docChanged) read(); };
    read();
    editor.on('transaction', onTx);
    return () => { editor.off('transaction', onTx); };
  }, [editor]);

  const jump = (pos: number) => {
    const dom = editor.view.nodeDOM(pos) as HTMLElement | null;
    dom?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    editor.commands.setTextSelection(pos + 1);
  };

  return (
    <nav className="outline" aria-label="Document outline">
      <h2>Outline</h2>
      {items.length === 0
        ? <p className="muted small">Headings you add appear here.</p>
        : <ul>{items.map((h, i) => (
            <li key={i} className={`ol-${h.level}`}>
              <button type="button" onClick={() => jump(h.pos)}>{h.text}</button>
            </li>
          ))}</ul>}
    </nav>
  );
}
