"use client";

import { Newspaper } from "lucide-react";
import { useState } from "react";

export function DigiPaperCover({ src, className = "", eager = false, frame = true }) {
  const [failedSrc, setFailedSrc] = useState(null);

  return (
    <div className={`relative grid place-items-center text-[#15558C] ${frame ? "aspect-[3/4] overflow-hidden rounded-lg bg-[#EAF0F6]" : ""} ${className}`} aria-hidden="true">
      {src && src !== failedSrc ? (
        // Firebase provides the actual cover, including covers outside Next's image optimizer.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" loading={eager ? "eager" : "lazy"} className="absolute inset-0 size-full object-contain" onError={() => setFailedSrc(src)} />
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
