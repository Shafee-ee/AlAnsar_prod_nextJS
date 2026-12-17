"use client";

import { Check, ChevronDown, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";

export default function MobileSelect({ label, value, options, onChange, className = "", compact = false, disabled = false }) {
  const [open, setOpen] = useState(false);
  const trigger = useRef(null);
  const sheet = useRef(null);
  const wasOpen = useRef(false);
  const titleId = useId();
  const selected = options.find((option) => option.value === value) || options[0];

  useEffect(() => {
    if (!open) return undefined;
    const closeOnEscape = (event) => {
      if (event.key === "Escape") setOpen(false);
    };
    const closeOnBack = () => setOpen(false);
    document.addEventListener("keydown", closeOnEscape);
    window.addEventListener("alansar:mobile-sheet-back", closeOnBack);
    return () => {
      document.removeEventListener("keydown", closeOnEscape);
      window.removeEventListener("alansar:mobile-sheet-back", closeOnBack);
    };
  }, [open]);

  useEffect(() => {
    if (open) {
      wasOpen.current = true;
      requestAnimationFrame(() => sheet.current?.querySelector("button")?.focus());
    }
    else if (wasOpen.current) trigger.current?.focus();
  }, [open]);

  return (
    <div className={`min-w-0 ${className}`}>
      <button type="button" ref={trigger} aria-haspopup="dialog" aria-expanded={open}
        aria-label={label} disabled={disabled} onClick={() => setOpen(true)}
        className={`flex min-h-11 w-full items-center justify-between gap-2 rounded-xl border border-[#B9CADD] bg-white px-3 text-left text-sm font-medium text-[#142C54] focus-visible:outline-2 focus-visible:outline-[#0C5598] disabled:cursor-not-allowed disabled:opacity-60 ${compact ? "min-h-8 rounded-full border-white/50 bg-[#0A477F]/55 px-2 text-[10px] text-white" : ""}`}>
        <span className="min-w-0 truncate">{selected?.label || label}</span>
        <ChevronDown size={compact ? 13 : 17} aria-hidden="true" />
      </button>
      {open && <div className="fixed inset-0 z-[120] flex items-end bg-[#071B32]/55 p-3 sm:items-center sm:justify-center"
        onMouseDown={(event) => { if (event.target === event.currentTarget) setOpen(false); }}>
        <section ref={sheet} role="dialog" aria-modal="true" aria-labelledby={titleId} data-mobile-sheet="true"
          className="max-h-[85dvh] w-full max-w-[430px] overflow-y-auto rounded-2xl border border-[#DCE4ED] border-t-[#E8C77D] bg-[#FCFCFD] p-4 text-[#142C54] shadow-2xl">
          <div className="flex items-center justify-between gap-3">
            <h2 id={titleId} className="font-serif text-lg font-bold text-[#104B84]">{label}</h2>
            <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="rounded-full p-2 text-[#36516C] focus-visible:outline-2 focus-visible:outline-[#0C5598]"><X size={19} aria-hidden="true" /></button>
          </div>
          <div className="mt-3 space-y-1" role="listbox" aria-label={label}>
            {options.map((option) => <button type="button" role="option" aria-selected={option.value === value} key={option.value}
              onClick={() => { onChange(option.value); setOpen(false); }}
              className={`flex min-h-12 w-full items-center justify-between rounded-xl px-3 text-left text-sm focus-visible:outline-2 focus-visible:outline-[#0C5598] ${option.value === value ? "bg-[#E8F2FC] font-semibold text-[#0C5598]" : "text-[#27364A] active:bg-[#F3F7FB]"}`}>
              <span>{option.label}</span>{option.value === value && <Check size={18} aria-hidden="true" />}
            </button>)}
          </div>
        </section>
      </div>}
    </div>
  );
}
