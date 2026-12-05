export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="pc-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#FF2D95" />
          <stop offset="0.5" stopColor="#7C5CFF" />
          <stop offset="1" stopColor="#00E5FF" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="9" fill="#0B0D1A" />
      <path d="M6 20c3-8 6-8 10 0s7 8 10 0" fill="none" stroke="url(#pc-g)" strokeWidth="3" strokeLinecap="round" />
      <circle cx="6" cy="20" r="2" fill="#FF2D95" />
      <circle cx="16" cy="20" r="2" fill="#7C5CFF" />
      <circle cx="26" cy="20" r="2" fill="#00E5FF" />
    </svg>
  );
}
