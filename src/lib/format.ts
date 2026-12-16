const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' });

export function relativeTime(iso: string, now = Date.now()) {
  const diff = (new Date(iso).getTime() - now) / 1000;
  const abs = Math.abs(diff);
  if (abs < 45) return 'just now';
  if (abs < 3600) return rtf.format(Math.round(diff / 60), 'minute');
  if (abs < 86400) return rtf.format(Math.round(diff / 3600), 'hour');
  if (abs < 86400 * 7) return rtf.format(Math.round(diff / 86400), 'day');
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export const fullDate = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

export const initials = (name: string) =>
  name.split(/\s+/).filter(Boolean).map((w) => w[0]).slice(0, 2).join('').toUpperCase();

export const roleLabel = (a: string) => (a === 'owner' ? 'Owner' : a === 'editor' ? 'Can edit' : 'Can view');

/** Seeded review accounts. Shown on the sign-in screen and in the account switcher. */
export const DEMO_PASSWORD = 'ajaia-demo';
export const DEMO_ACCOUNTS = [
  { name: 'Adaeze Okafor', email: 'adaeze@ajaia.test', color: '#0f766e', note: 'Owns most sample docs' },
  { name: 'Tunde Bello', email: 'tunde@ajaia.test', color: '#b45309', note: 'Editor on “Welcome”' },
  { name: 'Halima Sani', email: 'halima@ajaia.test', color: '#7c3aed', note: 'Viewer on “Welcome”' },
];
