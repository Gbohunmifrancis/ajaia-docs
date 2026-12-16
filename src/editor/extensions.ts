import StarterKit from '@tiptap/starter-kit';
import TextAlign from '@tiptap/extension-text-align';
import { CharacterCount, Placeholder } from '@tiptap/extensions';
import { CommentMark } from './comments';

/** The editor schema. Stored HTML is parsed through this, so anything outside it is dropped on load. */
export const extensions = [
  StarterKit.configure({
    heading: { levels: [1, 2, 3] },
    codeBlock: false,
    code: false,
    link: { openOnClick: false, autolink: true, HTMLAttributes: { rel: 'noopener noreferrer nofollow', target: '_blank' } },
  }),
  TextAlign.configure({ types: ['heading', 'paragraph'] }),
  Placeholder.configure({ placeholder: 'Start writing, or use Insert file to bring in a .docx, .md or .txt.' }),
  CharacterCount,
  CommentMark,
];

/** For read-only previews (version history): same schema, no placeholder. */
export const previewExtensions = extensions.filter((e) => e.name !== 'placeholder');
