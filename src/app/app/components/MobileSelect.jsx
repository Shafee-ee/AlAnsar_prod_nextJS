"use client";

import { Check, ChevronDown, X } from "lucide-react";
import { createPortal } from "react-dom";
import { useEffect, useId, useRef, useState } from "react";

export default function MobileSelect({ label, value, options, onChange, className = "", compact = false, disabled = false, leadingIcon: LeadingIcon = null }) {
  const [open, setOpen] = useState(false);
  const [portalReady, setPortalReady] = useState(false);
  const [menuPosition, setMenuPosition] = useState(null);
  const trigger = useRef(null);
  const sheet = useRef(null);
  const wasOpen = useRef(false);
  const titleId = useId();
  const selected = options.find((option) => option.value === value) || options[0];

  useEffect(() => { setPortalReady(true); }, []);

  useEffect(() => {
    if (!open) return undefined;
    let focusFrame = 0;
    const updateMenuPosition = () => {
      const rect = trigger.current?.getBoundingClientRect();
      if (!rect) return;
      const width = Math.min(160, window.innerWidth - 16);
      const height = options.length * 44 + 8;
      const below = rect.bottom + 6;
      const top = below + height <= window.innerHeight - 8 ? below : Math.max(8, rect.top - height - 6);
      const left = Math.min(Math.max(8, rect.right - width), window.innerWidth - width - 8);
      setMenuPosition({ top, left, width });
    };
    const closeOnEscape = (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
      }
    };
    const closeOnBack = () => setOpen(false);
    updateMenuPosition();
    document.addEventListener("keydown", closeOnEscape);
    window.addEventListener("alansar:mobile-sheet-back", closeOnBack);
    window.addEventListener("resize", updateMenuPosition);
    window.addEventListener("scroll", updateMenuPosition, true);
    focusFrame = window.requestAnimationFrame(() => {
      focusFrame = window.requestAnimationFrame(() => sheet.current?.querySelector("button")?.focus());
    });
    return () => {
      document.removeEventListener("keydown", closeOnEscape);
      window.removeEventListener("alansar:mobile-sheet-back", closeOnBack);
      window.removeEventListener("resize", updateMenuPosition);
      window.removeEventListener("scroll", updateMenuPosition, true);
      window.cancelAnimationFrame(focusFrame);
    };
  }, [open, options.length]);

  useEffect(() => {
    if (open) wasOpen.current = true;
    else if (wasOpen.current) trigger.current?.focus();
  }, [open]);

  function selectOption(option) {
    onChange(option.value);
    setOpen(false);
  }

  const triggerStyle = compact
    ? "flex min-h-11 w-full items-center justify-between gap-1 rounded-full border border-[#D6E3EF] bg-white px-2 text-left text-xs font-semibold text-[var(--mobile-brand)] shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:cursor-not-allowed disabled:opacity-60"
    : "flex min-h-11 w-full items-center justify-between gap-2 rounded-xl border border-[#B9CADD] bg-white px-3 text-left text-sm font-medium text-[#142C54] focus-visible:outline-2 focus-visible:outline-[var(--mobile-focus)] disabled:cursor-not-allowed disabled:opacity-60";

  const compactMenu = compact && open && portalReady && menuPosition && createPortal(
    <div className="fixed inset-0 z-[130] bg-transparent" data-mobile-sheet="true" onClick={(event) => { if (event.target === event.currentTarget) setOpen(false); }}>
      <div ref={sheet} role="listbox" aria-label={label} className="fixed rounded-xl border border-[#D6E3EF] bg-white p-1 text-[var(--mobile-brand)] shadow-lg" style={{ top: menuPosition.top, left: menuPosition.left, width: menuPosition.width }}>
        {options.map((option) => <button type="button" role="option" aria-selected={option.value === value} key={option.value} onClick={() => selectOption(option)}
          className={`flex min-h-11 w-full items-center justify-between gap-3 rounded-lg px-3 text-left text-sm focus-visible:outline-2 focus-visible:outline-[var(--mobile-focus)] active:bg-[var(--mobile-brand-tint)] ${option.value === value ? "bg-[var(--mobile-brand-tint)] font-semibold text-[var(--mobile-brand)]" : "text-[#27364A]"}`}>
          <span>{option.label}</span>{option.value === value && <Check size={17} aria-hidden="true" />}
        </button>)}
      </div>
    </div>, document.body,
  );

  const modalSheet = !compact && open && portalReady && createPortal(
    <div className="fixed inset-0 z-[130] flex items-end justify-center bg-[#071B32]/55 p-3 sm:items-center" onMouseDown={(event) => { if (event.target === event.currentTarget) setOpen(false); }}>
      <section ref={sheet} role="dialog" aria-modal="true" aria-labelledby={titleId} data-mobile-sheet="true"
        className="max-h-[85dvh] w-full max-w-[430px] overflow-y-auto rounded-2xl border border-[#DCE4ED] border-t-[#E8C77D] bg-[#FCFCFD] p-4 text-[#142C54] shadow-2xl">
        <div className="flex items-center justify-between gap-3">
          <h2 id={titleId} className="font-serif text-lg font-bold text-[var(--mobile-brand)]">{label}</h2>
          <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="rounded-full p-2 text-[#36516C] focus-visible:outline-2 focus-visible:outline-[var(--mobile-focus)]"><X size={19} aria-hidden="true" /></button>
        </div>
        <div className="mt-3 space-y-1" role="listbox" aria-label={label}>
          {options.map((option) => <button type="button" role="option" aria-selected={option.value === value} key={option.value}
            onClick={() => selectOption(option)}
            className={`flex min-h-12 w-full items-center justify-between rounded-xl px-3 text-left text-sm focus-visible:outline-2 focus-visible:outline-[var(--mobile-focus)] ${option.value === value ? "bg-[var(--mobile-selected)] font-semibold text-[var(--mobile-interactive)]" : "text-[#27364A] active:bg-[#F3F7FB]"}`}>
            <span>{option.label}</span>{option.value === value && <Check size={18} aria-hidden="true" />}
          </button>)}
        </div>
      </section>
    </div>, document.body,
  );

  return (
    <div className={`min-w-0 ${className}`}>
      <button type="button" ref={trigger} aria-haspopup={compact ? "listbox" : "dialog"} aria-expanded={open}
        aria-label={`${label}: ${selected?.label || ""}`} disabled={disabled} onClick={() => { setMenuPosition(null); setOpen(true); }} className={triggerStyle}>
        {LeadingIcon && <LeadingIcon size={compact ? 15 : 16} className="shrink-0" aria-hidden="true" />}
        <span className="min-w-0 flex-1 truncate">{selected?.label || label}</span>
        <ChevronDown size={compact ? 15 : 17} aria-hidden="true" />
      </button>
      {compactMenu}
      {modalSheet}
    </div>
  );
}
