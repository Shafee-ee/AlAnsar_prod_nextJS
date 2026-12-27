"use client";

import { useEffect, useId, useRef } from "react";
import Link from "next/link";
import { ArrowLeft, X } from "lucide-react";

export function MobileBackButton({ href, onClick, label, className = "" }) {
  const classes = `grid size-11 shrink-0 place-items-center rounded-full border border-[var(--mobile-border)] bg-[var(--mobile-surface)] text-[var(--mobile-brand)] transition-colors hover:bg-[var(--mobile-surface-secondary)] active:bg-[var(--mobile-selected)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--mobile-focus)] ${className}`;
  const icon = <ArrowLeft size={20} strokeWidth={2} aria-hidden="true" />;
  return href ? <Link href={href} aria-label={label} className={classes}>{icon}</Link>
    : <button type="button" onClick={onClick} aria-label={label} className={classes}>{icon}</button>;
}

export function MobileScreenHeader({ title, leading, actions, className = "" }) {
  return <header className={`mobile-screen-header flex min-h-14 items-center gap-3 bg-[var(--mobile-header)] px-4 pb-2 pt-[calc(var(--mobile-safe-top)+8px)] text-[var(--mobile-on-header)] ${className}`}>
    {leading}
    <h1 className="min-w-0 flex-1 truncate text-xl font-semibold leading-7">{title}</h1>
    {actions}
  </header>;
}

export function MobileButton({ variant = "primary", className = "", ...props }) {
  const style = variant === "primary" ? "mobile-button-primary px-4" : "mobile-button-secondary px-4";
  return <button {...props} className={`${style} inline-flex items-center justify-center gap-2 ${className}`} />;
}

export function MobileIconButton({ className = "", ...props }) {
  return <button {...props} className={`mobile-icon-button grid size-11 shrink-0 place-items-center ${className}`} />;
}

export function MobileSurface({ as: Element = "section", className = "", ...props }) {
  return <Element {...props} className={`mobile-surface ${className}`} />;
}

export function MobileSectionHeading({ children, className = "", ...props }) {
  return <h2 {...props} className={`mobile-section-heading text-[17px] ${className}`}>{children}</h2>;
}

export function MobileBottomSheet({ open, title, onClose, children, labelledBy, className = "" }) {
  const titleId = useId();
  const closeRef = useRef(onClose);
  const contentRef = useRef(null);
  closeRef.current = onClose;
  useEffect(() => {
    if (!open) return undefined;
    const previousFocus = document.activeElement;
    contentRef.current?.querySelector("button, [href], input, select, textarea, [tabindex]:not([tabindex=\"-1\"])")?.focus();
    const keydown = (event) => {
      if (event.key === "Escape") { closeRef.current?.(); return; }
      if (event.key !== "Tab" || !contentRef.current) return;
      const items = [...contentRef.current.querySelectorAll("button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex=\"-1\"])")];
      if (!items.length) { event.preventDefault(); contentRef.current.focus(); return; }
      const first = items[0]; const last = items[items.length - 1];
      if (event.shiftKey && (document.activeElement === first || !contentRef.current.contains(document.activeElement))) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && (document.activeElement === last || !contentRef.current.contains(document.activeElement))) { event.preventDefault(); first.focus(); }
    };
    const nativeBack = () => closeRef.current?.();
    window.addEventListener("keydown", keydown);
    window.addEventListener("alansar:mobile-sheet-back", nativeBack);
    return () => {
      window.removeEventListener("keydown", keydown);
      window.removeEventListener("alansar:mobile-sheet-back", nativeBack);
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus();
    };
  }, [open]);
  if (!open) return null;
  return <div className="fixed inset-0 z-[130] flex items-end justify-center" data-mobile-sheet="true">
    <button type="button" aria-label="Close sheet" className="mobile-scrim absolute inset-0" onClick={onClose} />
    <section ref={contentRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby={labelledBy || titleId} className={`relative max-h-[90dvh] w-full max-w-[430px] overflow-y-auto rounded-t-2xl bg-[var(--mobile-surface)] p-4 pb-[calc(1rem+var(--mobile-safe-bottom))] text-[var(--mobile-text)] shadow-[var(--mobile-shadow-overlay)] ${className}`}>
      <header className="mb-3 flex items-center gap-3"><h2 id={labelledBy || titleId} className="min-w-0 flex-1 text-lg font-semibold">{title}</h2><MobileIconButton type="button" onClick={onClose} aria-label="Close"><X size={18} /></MobileIconButton></header>
      {children}
    </section>
  </div>;
}

export function MobileConfirmDialog({ open, title, children, confirmLabel, cancelLabel, onConfirm, onCancel }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);
  return <dialog ref={ref} onCancel={(event) => { event.preventDefault(); onCancel?.(); }} className="max-w-[calc(100vw-2rem)] rounded-2xl border border-[var(--mobile-border)] bg-[var(--mobile-surface)] p-5 text-[var(--mobile-text)] shadow-[var(--mobile-shadow-overlay)] backdrop:bg-[var(--mobile-overlay)]">
    <h2 className="text-lg font-semibold">{title}</h2><div className="mt-2 text-sm leading-6 text-[var(--mobile-text-secondary)]">{children}</div>
    <div className="mt-5 flex justify-end gap-2"><MobileButton type="button" variant="secondary" onClick={onCancel}>{cancelLabel}</MobileButton><MobileButton type="button" onClick={onConfirm}>{confirmLabel}</MobileButton></div>
  </dialog>;
}

export function MobileLoadingPlaceholder({ lines = 3, label = "Loading" }) {
  return <div role="status" aria-label={label} className="animate-pulse space-y-3 p-4">
    {Array.from({ length: lines }, (_, index) => <span key={index} aria-hidden="true" className={`block h-4 rounded bg-[var(--mobile-surface-secondary)] ${index === lines - 1 ? "w-2/3" : "w-full"}`} />)}
  </div>;
}

export function MobileSegmentedControl({ items, value, onChange, label, className = "" }) {
  const refs = useRef([]);
  function move(event, index) {
    let next = index;
    if (event.key === "ArrowRight") next = (index + 1) % items.length;
    else if (event.key === "ArrowLeft") next = (index - 1 + items.length) % items.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = items.length - 1;
    else return;
    event.preventDefault();
    onChange(items[next].value);
    refs.current[next]?.focus();
  }
  return <div role="radiogroup" aria-label={label} className={`mobile-segment-track no-scrollbar ${className}`}>
    {items.map((item, index) => <button key={item.value} ref={(element) => { refs.current[index] = element; }} type="button" role="radio" aria-checked={item.value === value} tabIndex={item.value === value ? 0 : -1} onClick={() => onChange(item.value)} onKeyDown={(event) => move(event, index)} className="mobile-segment-option">{item.label}</button>)}
  </div>;
}
