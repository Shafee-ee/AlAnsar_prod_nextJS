"use client";

import PDFViewer from "@/components/PDFViewer";
import { storage } from "@/lib/firebaseClient";
import { getBlob, ref } from "firebase/storage";
import { useEffect, useState } from "react";

export default function DevotionalOriginalPdf({ contentId, sourcePdfPath = null, sourcePage = null }) {
  const [url, setUrl] = useState("");
  const [status, setStatus] = useState("loading");
  useEffect(() => {
    let active = true;
    let objectUrl = "";
    if (typeof sourcePdfPath !== "string" || !sourcePdfPath.trim()) {
      setStatus("missing");
      return () => { active = false; };
    }
    getBlob(ref(storage, sourcePdfPath))
      .then((blob) => {
        if (!active) return;
        objectUrl = URL.createObjectURL(blob);
        setUrl(objectUrl);
        setStatus("ready");
      })
      .catch((error) => { if (active) setStatus(error?.code === "storage/object-not-found" ? "missing" : "error"); });
    return () => { active = false; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [contentId, sourcePdfPath]);

  if (status === "loading") return <p className="text-sm text-slate-600" role="status">Checking for the protected source PDF…</p>;
  if (status === "missing") return null;
  if (status === "error") return <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900" role="status">The source PDF could not be loaded with this session. Check devotional editor access and Storage rules.</p>;
  return <details className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"><summary className="cursor-pointer font-semibold text-slate-800">View protected original PDF{sourcePage ? ` · source page ${sourcePage}` : ""}</summary><div className="mt-3 max-h-[70vh] overflow-auto rounded-lg border bg-slate-50 p-2"><PDFViewer pdfUrl={url} /></div></details>;
}
