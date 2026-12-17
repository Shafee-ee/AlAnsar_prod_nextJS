"use client";

import { useEffect, useState } from "react";

export default function LibraryIcon({ file, label }) {
  const [content, setContent] = useState("");
  useEffect(() => {
    let active = true;
    fetch(`/icons/library/${file}`, { cache: "no-store" }).then((response) => response.text()).then((svg) => {
      if (!active) return;
      setContent(svg.replace(/^[\s\S]*?<svg[^>]*>/i, "").replace(/<\/svg>\s*$/i, ""));
    }).catch(() => {});
    return () => { active = false; };
  }, [file]);
  return <svg viewBox="0 0 64 64" role="img" aria-label={label} className="size-10 shrink-0" focusable="false" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" dangerouslySetInnerHTML={{ __html: content }} />;
}

export const libraryIconById = Object.freeze({
  adkar: "adkar.svg",
  dua: "dua.svg",
  swalath: "swalath.svg",
  aurad: "aurad.svg",
  prayer: "prayer.svg",
  moulid: "moulid.svg",
  "qasida-baith": "qasida-baith.svg",
  "rathib-mala": "rathib-mala.svg",
  jalsa: "jalsa.svg",
  "hajj-umrah": "hajj-umrah.svg",
  ramadan: "ramadan.svg",
});
