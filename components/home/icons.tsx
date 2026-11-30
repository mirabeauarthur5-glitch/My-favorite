// Icônes dessinées pour MY FAVORITE (SVG originaux, trait 1.6, coins arrondis).
type P = { className?: string; strokeWidth?: number };

export function HeartSpark({ className, strokeWidth = 1.6 }: P) {
  return (
    <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <path d="M16 27.5S4.5 20.6 4.5 12.4A6 6 0 0 1 16 9.6a6 6 0 0 1 11.5 2.8c0 3.1-1.7 6-3.9 8.4" />
      <path d="M13 11.5l1.3 3.2 3.2 1.3-3.2 1.3L13 20.5l-1.3-3.2-3.2-1.3 3.2-1.3z" />
      <path d="M8 23.5l.5 1.2 1.2.5-1.2.5-.5 1.2-.5-1.2-1.2-.5 1.2-.5z" />
    </svg>
  );
}

export function Die({ className, strokeWidth = 1.6 }: P) {
  return (
    <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinejoin="round" className={className} aria-hidden>
      <path d="M16 3.5 27 9.5v13L16 28.5 5 22.5v-13z" />
      <path d="M5 9.5 16 15.5 27 9.5M16 15.5v13" />
      <g fill="currentColor" stroke="none">
        <ellipse cx="16" cy="9.4" rx="1.5" ry=".9" />
        <circle cx="8.6" cy="15.6" r="1.1" />
        <circle cx="12.2" cy="21.4" r="1.1" />
        <circle cx="19.8" cy="18.8" r="1.1" />
        <circle cx="23.4" cy="15.2" r="1.1" />
        <circle cx="23.4" cy="22" r="1.1" />
        <circle cx="19.8" cy="25.4" r="1.1" />
      </g>
    </svg>
  );
}

export function Target({ className, strokeWidth = 1.6 }: P) {
  return (
    <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" className={className} aria-hidden>
      <circle cx="16" cy="16" r="8.5" />
      <circle cx="16" cy="16" r="2.4" fill="currentColor" stroke="none" />
      <path d="M16 3v6M16 23v6M3 16h6M23 16h6" />
    </svg>
  );
}

export function Bell({ className, strokeWidth = 1.8 }: P) {
  return (
    <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <path d="M16 4.5v1.6M8.5 22.5V15a7.5 7.5 0 0 1 15 0v7.5l2.5 2.5H6z" />
      <path d="M13.2 27.5a3 3 0 0 0 5.6 0" />
    </svg>
  );
}

export function Person({ className }: P) {
  return (
    <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" className={className} aria-hidden>
      <circle cx="16" cy="12" r="4.6" />
      <path d="M7.5 25.5c1.6-4 4.8-6 8.5-6s6.9 2 8.5 6" />
    </svg>
  );
}

export function HomeFilled({ className }: P) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <path fill="currentColor" d="M15 4.3a1.6 1.6 0 0 1 2 0l11.4 9.3a1 1 0 0 1-.6 1.8H26V26a2 2 0 0 1-2 2h-4.5v-7.5h-7V28H8a2 2 0 0 1-2-2V15.4H4.2a1 1 0 0 1-.6-1.8z" />
    </svg>
  );
}

export function ChatFilled({ className }: P) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <path fill="currentColor" d="M7 5.5h18a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4H14.5l-6 4.8c-.7.5-1.6 0-1.5-.8l.4-4H7a4 4 0 0 1-4-4v-10a4 4 0 0 1 4-4" />
      <g fill="var(--mf-on-icon, #f6f2ea)">
        <circle cx="10.5" cy="14.5" r="1.7" />
        <circle cx="16" cy="14.5" r="1.7" />
        <circle cx="21.5" cy="14.5" r="1.7" />
      </g>
    </svg>
  );
}

export function MomentsCal({ className }: P) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <rect x="4" y="6.5" width="24" height="21.5" rx="3.5" fill="currentColor" />
      <path d="M10 4v5M22 4v5" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M4 12.5h24" stroke="var(--mf-on-icon, #f6f2ea)" strokeWidth="1.4" />
      <path fill="var(--mf-on-icon, #f6f2ea)" d="M8 24.5l4.6-5.2 3 3.2 2.6-2.4 5.8 4.4z" />
      <circle cx="20.5" cy="17" r="2" fill="var(--mf-on-icon, #f6f2ea)" />
    </svg>
  );
}

export function ProfileFilled({ className }: P) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <circle cx="16" cy="16" r="13" fill="currentColor" />
      <g fill="none" stroke="var(--mf-on-icon, #f6f2ea)" strokeWidth="2" strokeLinecap="round">
        <circle cx="16" cy="13" r="4" />
        <path d="M9.5 24c1.4-3.2 3.8-4.8 6.5-4.8s5.1 1.6 6.5 4.8" />
      </g>
    </svg>
  );
}
