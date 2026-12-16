-- Demo accounts (password for all: ajaia-demo) and sample documents that
-- exercise every sharing state: owned+shared, private, shared-as-editor, shared-as-viewer.
INSERT INTO users (id, email, name, color, password_hash, created_at) VALUES
  ('u_adaeze', 'adaeze@ajaia.test', 'Adaeze Okafor', '#0f766e', 'pbkdf2$100000$E8XwR9k0YKzT3Xa8aHHbIA==$5shLh5Y10ENDY7N8j2vagUEiSJCRmHC44Ii26iISzNY=', strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  ('u_tunde',  'tunde@ajaia.test',  'Tunde Bello',   '#b45309', 'pbkdf2$100000$E8XwR9k0YKzT3Xa8aHHbIA==$5shLh5Y10ENDY7N8j2vagUEiSJCRmHC44Ii26iISzNY=', strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  ('u_halima', 'halima@ajaia.test', 'Halima Sani',   '#7c3aed', 'pbkdf2$100000$E8XwR9k0YKzT3Xa8aHHbIA==$5shLh5Y10ENDY7N8j2vagUEiSJCRmHC44Ii26iISzNY=', strftime('%Y-%m-%dT%H:%M:%fZ','now'));

INSERT INTO documents (id, owner_id, title, content, plain_text, created_at, updated_at, updated_by) VALUES
  ('d_welcome', 'u_adaeze', 'Welcome to Ajaia Docs',
   '<h1>Welcome to Ajaia Docs</h1><p>A lightweight editor for the documents your team works on together. Everything on this page is editable, and changes <strong>save automatically</strong>.</p><h2>Try these</h2><ul><li><p>Format text with <strong>bold</strong>, <em>italic</em>, <u>underline</u>, headings and lists from the toolbar.</p></li><li><p>Click <strong>Share</strong> to give a teammate view or edit access.</p></li><li><p>Use <strong>Import</strong> on the home screen to turn a .docx, .md or .txt file into a document.</p></li></ul><h2>How sharing works here</h2><ol><li><p>Adaeze owns this document.</p></li><li><p>Tunde can edit it.</p></li><li><p>Halima can only view it.</p></li></ol><blockquote><p>Sign in as each demo account to see the same document from their side.</p></blockquote>',
   'Welcome to Ajaia Docs A lightweight editor for the documents your team works on together. Everything on this page is editable, and changes save automatically. Try these Format text with bold, italic, underline, headings and lists from the toolbar. Click Share to give a teammate view or edit access. Use Import on the home screen to turn a .docx, .md or .txt file into a document. How sharing works here Adaeze owns this document. Tunde can edit it. Halima can only view it. Sign in as each demo account to see the same document from their side.',
   strftime('%Y-%m-%dT%H:%M:%fZ','now'), strftime('%Y-%m-%dT%H:%M:%fZ','now'), 'u_adaeze'),
  ('d_priorities', 'u_adaeze', 'Q3 product priorities',
   '<h1>Q3 product priorities</h1><p>Ranked by impact on the teams who use the product every day.</p><ol><li><p><strong>Onboarding</strong>: a new team reaches its first shared document in under a minute.</p></li><li><p><strong>Sharing</strong>: permissions people understand without reading a help page.</p></li><li><p><strong>Search</strong> across every document a person can open.</p></li></ol><h2>Open questions</h2><ul><li><p>Do we need live cursors before comments?</p></li><li><p>What is the smallest useful version history?</p></li></ul>',
   'Q3 product priorities Ranked by impact on the teams who use the product every day. Onboarding: a new team reaches its first shared document in under a minute. Sharing: permissions people understand without reading a help page. Search across every document a person can open. Open questions Do we need live cursors before comments? What is the smallest useful version history?',
   strftime('%Y-%m-%dT%H:%M:%fZ','now'), strftime('%Y-%m-%dT%H:%M:%fZ','now'), 'u_adaeze'),
  ('d_brief', 'u_tunde', 'Design brief: empty states',
   '<h1>Design brief: empty states</h1><p>Empty states should <em>teach</em>, not apologise. Every empty screen answers two questions:</p><ul><li><p>What goes here?</p></li><li><p>What is the one action that fills it?</p></li></ul><p style="text-align: center"><strong>Draft for review by Friday.</strong></p>',
   'Design brief: empty states Empty states should teach, not apologise. Every empty screen answers two questions: What goes here? What is the one action that fills it? Draft for review by Friday.',
   strftime('%Y-%m-%dT%H:%M:%fZ','now'), strftime('%Y-%m-%dT%H:%M:%fZ','now'), 'u_tunde'),
  ('d_retro', 'u_halima', 'Sprint 14 retro',
   '<h1>Sprint 14 retro</h1><h2>What went well</h2><ul><li><p>Shipped the sharing flow a day early.</p></li></ul><h2>What to change</h2><ul><li><p>Fewer, larger pull requests.</p></li><li><p>More pairing on the editor.</p></li></ul>',
   'Sprint 14 retro What went well Shipped the sharing flow a day early. What to change Fewer, larger pull requests. More pairing on the editor.',
   strftime('%Y-%m-%dT%H:%M:%fZ','now'), strftime('%Y-%m-%dT%H:%M:%fZ','now'), 'u_halima');

INSERT INTO document_shares (document_id, user_id, role, created_at) VALUES
  ('d_welcome', 'u_tunde',  'editor', strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  ('d_welcome', 'u_halima', 'viewer', strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  ('d_brief',   'u_adaeze', 'editor', strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  ('d_retro',   'u_adaeze', 'viewer', strftime('%Y-%m-%dT%H:%M:%fZ','now'));
