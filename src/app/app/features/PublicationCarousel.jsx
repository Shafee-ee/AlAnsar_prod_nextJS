"use client";

import Link from "next/link";
import { Pause, Play } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { homeCardClass, PublicationOrnament } from "./HomePublicationCard";

export default function PublicationCarousel({
  title, items, hrefFor, linkClass, renderSlide, fallback, slideLabel, playLabel, pauseLabel,
  className = "", onDark = false, prefetch,
}) {
  const [activeSlug, setActiveSlug] = useState(null);
  const [paused, setPaused] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(true);
  const [interacting, setInteracting] = useState(false);
  const touchStart = useRef(null);
  const suppressClick = useRef(0);
  const active = Math.max(0, items.findIndex(({ slug }) => slug === activeSlug));
  const slug = items[active]?.slug;
  const sequence = JSON.stringify(items.map(({ slug: itemSlug }) => itemSlug));

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReducedMotion(query.matches);
    sync();
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    const slugs = JSON.parse(sequence);
    if (slugs.length < 2 || paused || reducedMotion || interacting) return;
    const timer = window.setTimeout(() => {
      if (!document.hidden) setActiveSlug(slugs[(active + 1) % slugs.length]);
    }, 6000);
    const visibilityChanged = () => {
      if (!document.hidden) setActiveSlug(slugs[(active + 1) % slugs.length]);
    };
    document.addEventListener("visibilitychange", visibilityChanged);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", visibilityChanged);
    };
  }, [active, sequence, paused, reducedMotion, interacting]);

  function finishTouch(event) {
    if (!touchStart.current) return;
    const { clientX, clientY } = event.changedTouches[0];
    const delta = clientX - touchStart.current.clientX;
    const vertical = clientY - touchStart.current.clientY;
    touchStart.current = null;
    setInteracting(false);
    if (items.length < 2 || Math.abs(delta) < 42 || Math.abs(delta) <= Math.abs(vertical)) return;
    suppressClick.current = Date.now() + 400;
    setActiveSlug(items[(active + (delta < 0 ? 1 : items.length - 1)) % items.length].slug);
  }

  return (
    <section aria-label={title} className={`${homeCardClass} ${className}`}>
      <div className="h-full touch-pan-y overflow-hidden"
        onTouchStart={(event) => { touchStart.current = event.touches[0]; setInteracting(true); }}
        onTouchEnd={finishTouch}
        onTouchCancel={() => { touchStart.current = null; setInteracting(false); }}
        onKeyDown={(event) => {
          if (items.length < 2 || !["ArrowLeft", "ArrowRight"].includes(event.key)) return;
          event.preventDefault();
          setActiveSlug(items[(active + (event.key === "ArrowRight" ? 1 : items.length - 1)) % items.length].slug);
        }}>
        {items.length ? (
          <div className="flex h-full motion-safe:transition-transform motion-safe:duration-300" style={{ transform: `translateX(-${active * 100}%)` }}>
            {items.map((item) => (
              <Link key={item.id} href={hrefFor(item)} prefetch={prefetch}
                aria-hidden={item.slug !== slug} tabIndex={item.slug === slug ? 0 : -1}
                onClick={(event) => { if (Date.now() < suppressClick.current) event.preventDefault(); }}
                className={`${linkClass} w-full shrink-0`}>
                {renderSlide(item, item.slug === slug)}
              </Link>
            ))}
          </div>
        ) : (
          fallback
        )}
      </div>
      {items.length > 1 && (
        <div className={`pointer-events-none absolute inset-x-2.5 bottom-1 flex h-6 items-center justify-start gap-px ${onDark ? "text-white" : "text-[#104B84]"}`}>
          {items.map((item, index) => (
            <button type="button" key={item.id} onClick={() => setActiveSlug(item.slug)}
              aria-label={slideLabel(index + 1, items.length)}
              aria-current={index === active ? "true" : undefined} className="pointer-events-auto grid h-full w-[13px] place-items-center">
              <span className={`h-1.5 rounded-full ${index === active ? "w-3 bg-[#BD9035]" : onDark ? "w-1.5 bg-white/75" : "w-1.5 bg-[#9CB1C6]"}`} />
            </button>
          ))}
          {!reducedMotion && (
            <button type="button" onClick={() => setPaused(!paused)} aria-label={paused ? playLabel : pauseLabel}
              className="pointer-events-auto ml-auto grid size-6 shrink-0 place-items-center">
              {paused ? <Play size={13} /> : <Pause size={13} />}
            </button>
          )}
        </div>
      )}
      <PublicationOrnament />
    </section>
  );
}
