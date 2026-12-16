/* Minimal TipTap-JSON -> Markdown converter for the Export action. */
type Node = {
  type: string; text?: string; attrs?: Record<string, unknown>;
  marks?: { type: string }[]; content?: Node[];
};

function inline(node: Node): string {
  if (node.type === 'text') {
    let t = node.text || '';
    const marks = new Set((node.marks || []).map((m) => m.type));
    if (marks.has('bold')) t = `**${t}**`;
    if (marks.has('italic')) t = `*${t}*`;
    if (marks.has('underline')) t = `<u>${t}</u>`;
    if (marks.has('code')) t = `\`${t}\``;
    return t;
  }
  return (node.content || []).map(inline).join('');
}

function block(node: Node): string {
  switch (node.type) {
    case 'heading': return `${'#'.repeat(Number(node.attrs?.level || 1))} ${inline(node)}`;
    case 'paragraph': return inline(node);
    case 'bulletList':
      return (node.content || []).map((li) => `- ${inline(li)}`).join('\n');
    case 'orderedList':
      return (node.content || []).map((li, i) => `${i + 1}. ${inline(li)}`).join('\n');
    case 'blockquote':
      return inline(node).split('\n').map((l) => `> ${l}`).join('\n');
    case 'codeBlock': return '```\n' + inline(node) + '\n```';
    case 'horizontalRule': return '---';
    default: return inline(node);
  }
}

export function docToMarkdown(title: string, content: unknown): string {
  const root = content as Node;
  const body = (root?.content || []).map(block).filter((b) => b.trim() !== '').join('\n\n');
  return `# ${title}\n\n${body}\n`;
}
