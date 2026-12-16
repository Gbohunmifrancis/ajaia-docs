export const TEMPLATES = [
  {
    id: 'meeting', name: 'Meeting notes', title: 'Meeting notes',
    content: '<h1>Meeting notes</h1><p><strong>Date:</strong> </p><p><strong>Attendees:</strong> </p><h2>Agenda</h2><ol><li><p></p></li></ol><h2>Decisions</h2><ul><li><p></p></li></ul><h2>Action items</h2><ul><li><p></p></li></ul>',
    lines: ['h', 'p', 'p', 'h2', 'li', 'h2', 'li'],
  },
  {
    id: 'brief', name: 'Project brief', title: 'Project brief',
    content: '<h1>Project brief</h1><h2>Problem</h2><p>What is broken today, and for whom?</p><h2>Goal</h2><p>What does success look like in one sentence?</p><h2>Scope</h2><ul><li><p>In scope: </p></li><li><p>Out of scope: </p></li></ul><h2>Open questions</h2><ul><li><p></p></li></ul>',
    lines: ['h', 'h2', 'p', 'h2', 'p', 'h2', 'li'],
  },
];
