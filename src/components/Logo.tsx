export function LogoMark({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <path d="M7 3h13l6 6v20H7z" fill="#0e5e58" />
      <path d="M20 3v6h6" fill="#7fb3ad" />
      <rect x="10.5" y="15" width="12" height="4" rx="1" fill="#f2d64b" />
      <rect x="10.5" y="21.5" width="8" height="2" rx="1" fill="#fff" />
      <rect x="10.5" y="11" width="6" height="2" rx="1" fill="#fff" />
    </svg>
  );
}
