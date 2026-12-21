import Link from "next/link";
import { ChevronRight } from "lucide-react";

export const settingsRow = "flex min-h-12 w-full min-w-0 items-center gap-3 px-3 py-2 text-left text-sm font-semibold text-[#142C54] hover:bg-[var(--mobile-brand-tint)] active:bg-[var(--mobile-selected)] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--mobile-focus)] disabled:opacity-50";

export function SettingsRowContent({ icon: Icon, label, value }) {
  return <>
    <Icon size={19} className="shrink-0 text-[var(--mobile-interactive)]" aria-hidden="true" />
    <span className="min-w-0 flex-1 break-words leading-snug">{label}
      {value && <span className="block font-normal text-[#42566E]">{value}</span>}
    </span>
    <ChevronRight size={17} className="shrink-0 text-[#42566E]" aria-hidden="true" />
  </>;
}

export function SettingsLink({ href, icon, label, className = "" }) {
  return <Link href={href} className={`${settingsRow} ${className}`}>
    <SettingsRowContent icon={icon} label={label} />
  </Link>;
}
