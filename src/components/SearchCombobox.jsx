"use client";

import { useEffect, useId, useRef, useState } from "react";

export default function SearchCombobox({
  label, value, onSelect, getOptions, onSearch, required = false, disabled = false, inputClassName,
}) {
  const id = useId();
  const root = useRef(null);
  const input = useRef(null);
  const list = useRef(null);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [highlighted, setHighlighted] = useState(null);
  const { options, message, visible = true } = getOptions(value ? "" : query);
  const expanded = open && !disabled && visible;
  const activeIndex = expanded ? options.findIndex((option) => option.id === highlighted) : -1;
  const optionId = (index) => `${id}-option-${index}`;

  useEffect(() => {
    input.current.setCustomValidity(required && !value && query.trim()
      ? `Choose a ${label.toLowerCase()} from the suggestions.`
      : "");
  }, [label, query, required, value]);

  useEffect(() => {
    if (!open) return;
    function dismiss(event) {
      if (!root.current?.contains(event.target)) setOpen(false);
    }
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, [open]);

  useEffect(() => {
    if (activeIndex >= 0) list.current?.children[activeIndex]?.scrollIntoView({ block: "nearest" });
  }, [activeIndex]);

  function select(option) {
    setQuery("");
    onSearch?.("");
    setHighlighted(null);
    setOpen(false);
    onSelect(option);
  }

  function keyDown(event) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setOpen(true);
      if (!options.length) return;
      const down = event.key === "ArrowDown";
      const next = activeIndex < 0 ? (down ? 0 : options.length - 1)
        : (activeIndex + (down ? 1 : -1) + options.length) % options.length;
      setHighlighted(options[next].id);
    } else if (event.key === "Enter" && open) {
      event.preventDefault();
      if (activeIndex >= 0) select(options[activeIndex]);
    } else if (event.key === "Escape" && open) {
      event.preventDefault();
      setOpen(false);
    } else if (event.key === "Tab") {
      setOpen(false);
    }
  }

  return (
    <div ref={root} className="relative min-w-0" onBlur={(event) => {
      if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(false);
    }}>
      <label htmlFor={id} className="font-medium">{label}</label>
      <div className="relative">
        <input ref={input} id={id} role="combobox" type="text" autoComplete="off" maxLength={120}
          className={`${inputClassName} pr-14`} placeholder={`Search ${label.toLowerCase()}`}
          value={value?.label ?? query} required={required} disabled={disabled}
          aria-autocomplete="list" aria-expanded={expanded} aria-controls={expanded ? `${id}-list` : undefined}
          aria-activedescendant={activeIndex >= 0 ? optionId(activeIndex) : undefined}
          onFocus={() => { setOpen(true); setHighlighted(null); }}
          onClick={() => setOpen(true)}
          onChange={(event) => {
            setQuery(event.target.value);
            onSearch?.(event.target.value);
            setHighlighted(null);
            setOpen(true);
            if (value) onSelect(null);
          }}
          onKeyDown={keyDown} />
        {(value || query) && <button type="button" disabled={disabled} aria-label={`Clear ${label.toLowerCase()}`}
          className="absolute inset-y-0 right-0 flex min-h-11 w-12 items-center justify-center rounded-r-lg text-xl text-slate-700"
          onClick={() => {
            select(null);
            input.current.focus();
            setOpen(true);
          }}>×</button>}
      </div>
      {expanded && <div className="absolute inset-x-0 top-full z-30 mt-1 rounded-lg border border-slate-300 bg-white shadow-lg">
        <ul ref={list} id={`${id}-list`} role="listbox" aria-label={`${label} suggestions`} className="m-0 max-h-52 overflow-y-auto overscroll-contain p-0">
          {options.map((option, index) => (
            <li key={option.id} id={optionId(index)} role="option" aria-selected={option.id === value?.id}
              className={`flex min-h-11 cursor-pointer items-center break-words px-3 py-2 text-sm text-slate-950 hover:bg-blue-50 ${activeIndex === index ? "bg-blue-100" : ""}`}
              onMouseDown={(event) => event.preventDefault()} onClick={() => select(option)}>
              <span className="min-w-0">{option.label}</span>
            </li>
          ))}
        </ul>
        {message && <p role="status" className="px-3 py-2 text-sm text-slate-700">{message}</p>}
      </div>}
    </div>
  );
}
