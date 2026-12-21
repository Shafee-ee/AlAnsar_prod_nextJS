export const homeCardClass = "relative h-[266px] min-w-0 overflow-hidden rounded-[20px] border border-[#DFE5EC] bg-white shadow-[0_6px_18px_rgba(20,44,84,0.15)]";
export const publicationLinkClass = "relative grid h-full grid-rows-[22px_134px_1fr] gap-1.5 px-2.5 pb-[30px] pt-2.5 active:bg-[#F5F8FB]";
export const publicationImageClass = "relative size-full overflow-hidden rounded-lg bg-[#F2F6FA]";
export const publicationTitleClass = "line-clamp-2 break-words font-serif text-[14px] font-semibold leading-[18px] text-[#142C54]";

export function PublicationHeading({ icon: Icon, children, onDark = false }) {
  return (
    <h2 className={`flex min-w-0 items-center gap-1.5 font-serif text-[16px] font-bold leading-[22px] ${onDark ? "text-white" : "text-[var(--mobile-brand)]"}`}>
      <Icon size={18} className="shrink-0" aria-hidden="true" />
      {children}
    </h2>
  );
}

export function PublicationOrnament() {
  return <span className="pointer-events-none absolute right-0 top-0 size-14 bg-[url('/ornaments/top-right-corner.png')] bg-contain bg-no-repeat opacity-40" aria-hidden="true" />;
}
