"use client";

import Link from "next/link";
import { Pause, Play } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { homeCardClass, PublicationOrnament } from "./HomePublicationCard";

export default function PublicationCarousel(props) {
  return props.snap ? <SnapPublicationCarousel {...props} /> : <LegacyPublicationCarousel {...props} />;
}

function SnapPublicationCarousel({ title, items, hrefFor, linkClass = "", renderSlide, fallback, slideLabel, className = "" }) {
  const [activeSlug, setActiveSlug] = useState(null);
  const viewport = useRef(null);
  const frame = useRef(0);
  const touchStart = useRef(null);
  const suppressClickUntil = useRef(0);
  const requestedIndex = useRef(null);
  const active = Math.max(0, items.findIndex(({ slug }) => slug === activeSlug));
  const sequence = JSON.stringify(items.map(({ slug }) => slug));

  useEffect(() => {
    const element = viewport.current;
    if (!element || !items.length) return;
    const current = items.findIndex(({ slug }) => slug === activeSlug);
    const index = current >= 0 ? current : 0;
    if (items[index].slug !== activeSlug) setActiveSlug(items[index].slug);
    const target = index * element.clientWidth;
    if (Math.abs(element.scrollLeft - target) > 1) element.scrollLeft = target;
  }, [sequence, activeSlug]);

  useEffect(() => () => window.cancelAnimationFrame(frame.current), []);

  function goTo(index) {
    const element = viewport.current;
    const bounded = Math.max(0, Math.min(index, items.length - 1));
    if (!element || !items[bounded]) return;
    requestedIndex.current = bounded;
    setActiveSlug(items[bounded].slug);
    element.scrollTo({ left: bounded * element.clientWidth, behavior: "smooth" });
  }

  function updateActive() {
    if (frame.current) window.cancelAnimationFrame(frame.current);
    frame.current = window.requestAnimationFrame(() => {
      const element = viewport.current;
      if (!element || !element.clientWidth || !items.length) return;
      const index = Math.max(0, Math.min(Math.round(element.scrollLeft / element.clientWidth), items.length - 1));
      if (requestedIndex.current !== null) {
        const target = requestedIndex.current;
        if (Math.abs(element.scrollLeft - target * element.clientWidth) <= 1) requestedIndex.current = null;
        else {
          setActiveSlug(items[target].slug);
          return;
        }
      }
      setActiveSlug(items[index].slug);
    });
  }

  return <div className={`min-w-0 ${className}`}>
    <div ref={viewport} role="region" aria-label={title} aria-roledescription="carousel" tabIndex={0}
      onTouchStart={(event) => {
        requestedIndex.current = null;
        touchStart.current = event.touches[0] ? { x: event.touches[0].clientX, y: event.touches[0].clientY } : null;
      }}
      onTouchEnd={(event) => {
        const start = touchStart.current;
        const end = event.changedTouches[0];
        touchStart.current = null;
        if (!start || !end) return;
        const dx = end.clientX - start.x;
        const dy = end.clientY - start.y;
        if (Math.abs(dx) >= 42 && Math.abs(dx) > Math.abs(dy)) {
          suppressClickUntil.current = Date.now() + 450;
        }
      }}
      onTouchCancel={() => { touchStart.current = null; }}
      onScroll={updateActive}
      onKeyDown={(event) => {
        if (event.key === "ArrowRight") { event.preventDefault(); goTo(active + 1); }
        else if (event.key === "ArrowLeft") { event.preventDefault(); goTo(active - 1); }
        else if (event.key === "Home") { event.preventDefault(); goTo(0); }
        else if (event.key === "End") { event.preventDefault(); goTo(items.length - 1); }
      }}
      className="no-scrollbar flex h-[176px] min-w-0 snap-x snap-mandatory overflow-x-auto overscroll-x-contain scroll-smooth rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--mobile-focus)] motion-reduce:scroll-auto">
      {items.length ? items.map((item, index) => <Link key={item.id} href={hrefFor(item)} prefetch={false}
        role="group" aria-roledescription="slide" aria-label={slideLabel(index + 1, items.length)} aria-hidden={index !== active}
        tabIndex={index === active ? 0 : -1} inert={index !== active}
        onClick={(event) => { if (Date.now() < suppressClickUntil.current) event.preventDefault(); }}
        className={`h-full w-full shrink-0 snap-start ${linkClass}`}>
        {renderSlide(item, index === active)}
      </Link>) : <div className="h-full w-full shrink-0">{fallback}</div>}
    </div>
    <div className="flex h-7 items-center justify-center gap-1" aria-label={title}>
      {items.map((item, index) => <button key={item.id} type="button" onClick={() => goTo(index)}
        aria-label={slideLabel(index + 1, items.length)} aria-current={index === active ? "true" : undefined}
        className="grid size-6 shrink-0 place-items-center rounded-full focus-visible:outline-2 focus-visible:outline-[var(--mobile-focus)]">
        <span className={`h-1.5 rounded-full transition-[width,background-color] duration-150 ${index === active ? "w-3 bg-[var(--mobile-brand)]" : "w-1.5 bg-[var(--mobile-text-muted)]"}`} />
      </button>)}
    </div>
  </div>;
}

function LegacyPublicationCarousel({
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
