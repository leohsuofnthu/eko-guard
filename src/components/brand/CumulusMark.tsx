import { useId } from 'react';

interface Props {
  size?: number;
  className?: string;
}

/** The Cumulus mark: a cloud that gathers up, with four satellite pixels at its foot. */
export function CumulusMark({ size = 28, className }: Props) {
  const id = useId();
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" className={className} role="img" aria-label="Cumulus">
      <defs>
        <linearGradient id={`${id}-bg`} x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
          <stop stopColor="#1f7861" />
          <stop offset="1" stopColor="#062219" />
        </linearGradient>
        <linearGradient id={`${id}-cloud`} x1="14" y1="14" x2="50" y2="50" gradientUnits="userSpaceOnUse">
          <stop stopColor="#ffffff" />
          <stop offset="1" stopColor="#bfdfd0" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="16" fill={`url(#${id}-bg)`} />
      <path d="M19 43a8.5 8.5 0 0 1-.9-16.95A11.5 11.5 0 0 1 40.1 24 9.5 9.5 0 0 1 44.5 43H19Z" fill={`url(#${id}-cloud)`} />
      <rect x="44" y="40" width="4.5" height="4.5" rx="1" fill="#5eaa8d" />
      <rect x="49.5" y="40" width="4.5" height="4.5" rx="1" fill="#93c9b2" opacity=".8" />
      <rect x="44" y="45.5" width="4.5" height="4.5" rx="1" fill="#93c9b2" opacity=".8" />
      <rect x="49.5" y="45.5" width="4.5" height="4.5" rx="1" fill="#bfdfd0" opacity=".55" />
    </svg>
  );
}
