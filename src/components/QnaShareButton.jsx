"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";
import { Share2 } from "lucide-react";
import { Capacitor } from "@capacitor/core";
import { Share } from "@capacitor/share";

export default function QnaShareButton({ id, lang }) {
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState(false);
  const mobile = usePathname()?.startsWith("/app");

  const copy =
    lang === "kn"
      ? {
          share: "ಹಂಚಿಕೊಳ್ಳಿ",
          copied: "ಲಿಂಕ್ ನಕಲಿಸಲಾಗಿದೆ",
          copyFailed: "ಲಿಂಕ್ ನಕಲಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ.",
          title: "ಅಲ್ ಅನ್ಸಾರ್ ವಾರಪತ್ರಿಕೆ",
        }
      : {
          share: "Share",
          copied: "Link copied",
          copyFailed: "Unable to copy the link.",
          title: "Al Ansar Weekly",
        };

  async function handleShare() {
    setFailed(false);
    const configuredOrigin = process.env.NEXT_PUBLIC_SITE_URL;
    const origin = configuredOrigin?.startsWith("https://")
      ? configuredOrigin.replace(/\/$/, "")
      : "https://www.alansarweekly.com";
    const shareUrl = `${origin}/qna/${encodeURIComponent(id)}?lang=${lang === "kn" ? "kn" : "en"}`;
    const shareData = { title: copy.title, text: copy.title, url: shareUrl };

    const nativeShare = Capacitor.isNativePlatform?.()
      ? Share
      : window.Capacitor?.Plugins?.Share;
    if (nativeShare?.share) {
      try {
        await nativeShare.share({ ...shareData, dialogTitle: copy.share });
        return;
      } catch (error) {
        if (
          error?.name === "AbortError" ||
          error?.message?.toLowerCase().includes("cancel")
        )
          return;
      }
    }

    if (navigator.share) {
      try {
        await navigator.share(shareData);
        return;
      } catch (error) {
        if (
          error?.name === "AbortError" ||
          error?.message?.toLowerCase().includes("cancel")
        )
          return;
      }
    }

    try {
      if (navigator.clipboard?.writeText)
        await navigator.clipboard.writeText(shareUrl);
      else {
        const area = document.createElement("textarea");
        area.value = shareUrl;
        area.setAttribute("readonly", "true");
        area.style.position = "fixed";
        area.style.opacity = "0";
        document.body.appendChild(area);
        area.select();
        if (!document.execCommand("copy")) throw new Error("Copy failed");
        area.remove();
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setFailed(true);
    }
  }

  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={handleShare}
        className={`inline-flex min-h-11 items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${mobile ? "text-[var(--mobile-on-brand)]" : "text-white"} ${mobile ? "bg-[var(--mobile-interactive)] hover:bg-[var(--mobile-interactive-hover)]" : "bg-[#0C5598] hover:bg-[#104B84]"}`}
      >
        <Share2 className="h-4 w-4" />
        {copied ? copy.copied : copy.share}
      </button>
      {failed && (
        <span role="alert" className="text-xs text-[#9B2525]">
          {copy.copyFailed}
        </span>
      )}
    </span>
  );
}
