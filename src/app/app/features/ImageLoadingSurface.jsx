export default function ImageLoadingSurface({ className = "" }) {
  return (
    <div className={`absolute inset-0 grid place-items-center bg-[var(--mobile-surface-secondary)] ${className}`} aria-hidden="true">
      <span className="h-[70%] w-[72%] rounded-lg border border-[var(--mobile-border)] bg-[var(--mobile-surface)] motion-safe:animate-pulse motion-reduce:animate-none" />
    </div>
  );
}
