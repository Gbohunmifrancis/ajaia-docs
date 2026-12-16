/* TipTap JSON -> Markdown for "Download as Markdown". Covers the editor schema. */
interface N { type: string; text?: string; attrs?: Record<string, unknown>; marks?: { type: string; attrs?: Record<string, unknown> }[]; content?: N[] }

function inline(nodes: N[] = []): string {
  return nodes.map((n) => {
    if (n.type === 'hardBreak') return '  \n';
    if (n.type !== 'text') return inline(n.content);
    let t = (n.text ?? '').replace(/([*_`\\[\]])/g, '\\$1');
    const marks = n.marks ?? [];
    for (const m of marks) {
      if (m.type === 'bold') t = `**${t}**`;
      else if (m.type === 'italic') t = `_${t}_`;
      else if (m.type === 'strike') t = `~~${t}~~`;
      else if (m.type === 'underline') t = `<u>${t}</u>`;
      else if (m.type === 'link') t = `[${t}](${String(m.attrs?.href ?? '')})`;
    }
    return t;
  }).join('');
}

function block(n: N, indent = ''): string {
  switch (n.type) {
    case 'heading': return `${'#'.repeat(Number(n.attrs?.level ?? 1))} ${inline(n.content)}`;
    case 'paragraph': return indent + inline(n.content);
    case 'blockquote': return (n.content ?? []).map((c) => block(c)).join('\n\n').split('\n').map((l) => `> ${l}`).join('\n');
    case 'horizontalRule': return '---';
    case 'bulletList':
    case 'orderedList':
      return (n.content ?? []).map((li, i) => {
        const marker = n.type === 'bulletList' ? '- ' : `${i + 1}. `;
        const [first, ...rest] = li.content ?? [];
        const head = `${indent}${marker}${first ? inline(first.content) : ''}`;
        const tail = rest.map((c) => block(c, indent + '   ')).join('\n');
        return tail ? `${head}\n${tail}` : head;
      }).join('\n');
    default: return inline(n.content);
  }
}

export function toMarkdown(doc: unknown): string {
  return ((doc as N).content ?? []).map((n) => block(n)).filter((b) => b.trim()).join('\n\n') + '\n';
}

export function download(filename: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = Object.assign(document.createElement('a'), { href: url, download: filename });
  a.click();
  URL.revokeObjectURL(url);
}
