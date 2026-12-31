export function SocialLinks() {
  return (
    <nav aria-label="Social links" className="flex items-center gap-1">
      <a
        href="https://x.com/Kyro_markets"
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Kyro on X"
        className="inline-flex h-11 w-11 items-center justify-center rounded-[10px] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-[var(--focus-ring)]"
      >
        <svg
          viewBox="0 0 24 24"
          className="h-5 w-5"
          fill="currentColor"
          aria-hidden="true"
          focusable="false"
        >
          <path d="M18.901 1.153h3.68l-8.04 9.19 9.46 12.504h-7.406l-5.8-7.584-6.64 7.584H.473l8.6-9.83L0 1.153h7.594l5.242 6.93zm-1.29 19.49h2.039L6.486 3.24H4.298z" />
        </svg>
      </a>
      <a
        href="https://t.me/Kyro_Markets_Official"
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Kyro on Telegram"
        className="inline-flex h-11 w-11 items-center justify-center rounded-[10px] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-[var(--focus-ring)]"
      >
        <svg
          viewBox="0 0 24 24"
          className="h-5 w-5"
          fill="currentColor"
          aria-hidden="true"
          focusable="false"
        >
          <path d="M23.91 3.79a1.14 1.14 0 0 0-1.16-.17L1.16 12.1a1.14 1.14 0 0 0 .11 2.13l5.55 1.67 2.07 6.2a1.14 1.14 0 0 0 1.8.48l3.13-2.55 4.77 3.52a1.14 1.14 0 0 0 1.78-.66l3.41-18.1a1.14 1.14 0 0 0-.87-1.3zM9.3 15.4 19.5 7.3 11 17l-.32 3.8z" />
        </svg>
      </a>
    </nav>
  );
}
