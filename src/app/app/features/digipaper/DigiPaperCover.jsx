"use client";

import { Newspaper } from "lucide-react";
import Image from "next/image";
import { useState } from "react";

export function DigiPaperCover({ src, className = "", eager = false, defer = false, frame = true, optimized = false, sizes }) {
  const [failedSrc, setFailedSrc] = useState(null);
  const [loadedSrc, setLoadedSrc] = useState(null);
  const optimizerAllowed = optimized && src && new URL(src, "https://app.alansarweekly.com").origin === "https://firebasestorage.googleapis.com";
  const showLoadTreatment = optimized || defer;

  return (
    <div className={`relative grid place-items-center text-[#15558C] ${frame ? "aspect-[3/4] overflow-hidden rounded-lg bg-[#EAF0F6]" : ""} ${className}`} aria-hidden="true">
      {defer ? <div className="absolute inset-0 bg-[var(--mobile-surface-secondary)]" /> : src && src !== failedSrc ? (
        <>
          {showLoadTreatment && loadedSrc !== src && <div className="absolute inset-0 animate-pulse bg-[var(--mobile-surface-secondary)]" />}
          {optimizerAllowed ? <Image src={src} alt="" fill sizes={sizes || "100vw"} quality={70} priority={eager} loading={eager ? "eager" : "lazy"}
            className={`absolute inset-0 size-full object-contain ${showLoadTreatment && loadedSrc !== src ? "opacity-0" : "opacity-100"} ${showLoadTreatment ? "transition-opacity duration-150" : ""}`}
            onLoad={() => setLoadedSrc(src)} onError={() => setFailedSrc(src)} /> : (
            // Published cover URLs can also come from an existing non-Firebase source.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={src} alt="" loading={eager ? "eager" : "lazy"} fetchPriority={eager ? "high" : "auto"} decoding="async"
              className={`absolute inset-0 size-full object-contain ${showLoadTreatment && loadedSrc !== src ? "opacity-0" : "opacity-100"} ${showLoadTreatment ? "transition-opacity duration-150" : ""}`}
              onLoad={() => setLoadedSrc(src)} onError={() => setFailedSrc(src)} />
          )}
        </>
      ) : <Newspaper size={30} />}
    </div>
  );
}

export function IssueDate({ date, language, className = "block text-sm text-[#40536C]" }) {
  if (!date) return null;

  return (
    <time dateTime={date.slice(0, 10)} className={className}>
      {new Intl.DateTimeFormat(language === "kn" ? "kn-IN" : "en-IN", {
        dateStyle: "medium", timeZone: "UTC",
      }).format(new Date(date))}
    </time>
  );
}
