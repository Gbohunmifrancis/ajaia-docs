import { initials } from '../lib/format';

export function Avatar({ name, color, size = 32, title }: { name: string; color: string; size?: number; title?: string }) {
  return (
    <span className="avatar" title={title ?? name} aria-hidden={title ? undefined : true}
      style={{ background: color, width: size, height: size, fontSize: Math.round(size * 0.38) }}>
      {initials(name)}
    </span>
  );
}
