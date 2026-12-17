"use client";

export function GoogleMark() {
  return <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5 shrink-0">
    <path fill="#4285F4" d="M21.35 12.27c0-.72-.06-1.42-.18-2.09H12v3.96h5.24a4.48 4.48 0 0 1-1.94 2.94v2.45h3.14c1.84-1.69 2.91-4.18 2.91-7.26Z" />
    <path fill="#34A853" d="M12 21.71c2.63 0 4.84-.87 6.45-2.36l-3.14-2.45c-.87.58-1.98.92-3.31.92-2.54 0-4.69-1.72-5.46-4.03H3.3v2.53A9.74 9.74 0 0 0 12 21.71Z" />
    <path fill="#FBBC05" d="M6.54 13.79A5.86 5.86 0 0 1 6.23 12c0-.62.11-1.22.31-1.79V7.68H3.3A9.72 9.72 0 0 0 2.26 12c0 1.57.38 3.05 1.04 4.32l3.24-2.53Z" />
    <path fill="#EA4335" d="M12 6.18c1.43 0 2.71.49 3.72 1.45l2.79-2.79C16.84 3.26 14.63 2.29 12 2.29a9.74 9.74 0 0 0-8.7 5.39l3.24 2.53c.77-2.31 2.92-4.03 5.46-4.03Z" />
  </svg>;
}

export function GoogleAuthButton({ label, disabled, onClick, className = "" }) {
  return <button type="button" disabled={disabled} onClick={onClick}
    className={`inline-flex min-h-12 w-full items-center justify-center gap-3 rounded-xl border border-[#B9CADD] bg-white px-4 py-2.5 text-base font-semibold text-[#142C54] shadow-sm hover:bg-[#F5F9FD] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0C5598] disabled:opacity-50 ${className}`}>
    <GoogleMark />{label}
  </button>;
}

export function EmailAuthDivider({ label }) {
  return <div className="my-4 flex items-center gap-3 text-xs font-semibold uppercase tracking-[0.12em] text-[#718096]" role="separator">
    <span className="h-px flex-1 bg-[#DCE4ED]" />
    <span>{label}</span>
    <span className="h-px flex-1 bg-[#DCE4ED]" />
  </div>;
}
