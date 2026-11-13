"use client";

import { useLayoutEffect, useRef } from "react";
import { cx } from "@/components/ui/primitives";

type Chair = {
  name: string;
  code: string | null;
  price: string;
  photoId: number | null;
  modelId: number | null;
};

const EASE = "cubic-bezier(0.22, 1, 0.36, 1)";

/**
 * Where a chair sits relative to the current one (d = its offset): a soft 3D cover-flow.
 * Applied from JavaScript (element.style): the production CSP blocks style="" attributes in the
 * HTML, which would leave every chair stacked in the middle.
 */
function placement(d: number, chosen: boolean): Partial<CSSStyleDeclaration> {
  const a = Math.abs(d);
  const far = a > 3;
  return {
    transform: [
      `translateX(calc(-50% + ${Math.sign(d) * (a === 0 ? 0 : 46 + a * 22)}%))`,
      `rotateY(${Math.max(-40, Math.min(40, -d * 26))}deg)`,
      `scale(${a === 0 ? 1 : a === 1 ? 0.64 : a === 2 ? 0.5 : 0.4})`,
    ].join(" "),
    opacity: String(far ? 0 : a === 0 ? (chosen ? 1 : 0.8) : a === 1 ? 0.6 : a === 2 ? 0.3 : 0.12),
    filter: a >= 2 ? `blur(${a - 1}px)` : "none",
    zIndex: String(10 - a),
    transition: `transform 0.75s ${EASE}, opacity 0.6s ${EASE}, filter 0.6s ${EASE}`,
  };
}

/**
 * Product-slideshow chair picker under the table photo (full width): the current chair large in the
 * middle on a soft floor shadow, its name as a backdrop title, neighbours turned away and faded;
 * name, code and price are shown in the price column (ProductPanel). Arrows,
 * swipe or a click on a side chair move to it. Motion stops under prefers-reduced-motion.
 */
export function ChairCarousel({
  chairs,
  chair,
  setChair,
  labels,
}: {
  chairs: Chair[];
  chair: number | null; // null = table alone (the first chair waits in the middle, unchosen)
  setChair: (i: number | null) => void;
  labels: {
    prev: string;
    next: string;
  };
}) {
  const at = chair ?? 0;
  const go = (n: number) => setChair((n + chairs.length) % chairs.length);
  const touchX = useRef<number | null>(null);
  const pad = (n: number) => String(n).padStart(2, "0");
  const items = useRef<(HTMLButtonElement | null)[]>([]);
  const bar = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    items.current.forEach(
      (el, n) => el && Object.assign(el.style, placement(n - at, chair !== null)),
    );
    if (bar.current)
      Object.assign(bar.current.style, {
        width: `${((at + 1) / chairs.length) * 100}%`,
        transition: `width 0.75s ${EASE}`,
      });
  }, [at, chair, chairs.length]);

  return (
    <div className="relative mt-6 overflow-hidden border-t border-line bg-[radial-gradient(ellipse_at_50%_88%,var(--color-sand),transparent_62%)] pt-6">
      <div
        id="chairs"
        className="relative h-64 scroll-mt-6 [perspective:1200px] lg:h-80"
        onTouchStart={(e) => (touchX.current = e.touches[0]?.clientX ?? null)}
        onTouchEnd={(e) => {
          const x0 = touchX.current;
          const x1 = e.changedTouches[0]?.clientX;
          touchX.current = null;
          if (x0 === null || x1 === undefined || Math.abs(x1 - x0) < 40) return;
          go(at + (x1 < x0 ? 1 : -1));
        }}
      >
        {/* Backdrop title: the current chair's name, large and faint behind the chairs. */}
        <p
          key={`t${at}`}
          aria-hidden
          className="rise-in pointer-events-none absolute inset-x-0 top-1/2 -translate-y-[60%] text-center font-[family-name:var(--font-sans)] text-6xl tracking-[0.25em] whitespace-nowrap text-ink/[0.06] uppercase select-none lg:text-8xl"
        >
          {chairs[at]?.name}
        </p>

        {/* Floor shadow under the middle chair. */}
        <div aria-hidden className="absolute bottom-7 left-1/2 z-0 -translate-x-1/2">
          <div className="shadow-breathe h-4 w-40 rounded-[50%] bg-ink/25 blur-md lg:w-48" />
        </div>

        {chairs.map((ch, n) => {
          const d = n - at;
          const far = Math.abs(d) > 3;
          return (
            <button
              key={ch.name}
              ref={(el) => {
                items.current[n] = el;
              }}
              type="button"
              onClick={() => setChair(n)}
              tabIndex={far ? -1 : 0}
              aria-pressed={n === chair}
              aria-label={`${ch.name}, ${ch.price}`}
              className={cx(
                // Hidden until placed (see placement): no stacked flash before the script runs.
                "absolute top-0 left-1/2 aspect-square h-[88%] cursor-pointer opacity-0",
                far && "pointer-events-none",
                ch.photoId === null && d !== 0 && "grayscale",
              )}
            >
              {ch.modelId !== null && (
                // Cut-out on transparent background (thumb rendition keeps alpha).
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={`/api/media/${ch.modelId}/thumb`}
                  alt=""
                  loading="lazy"
                  className={cx(
                    "h-full w-full object-contain drop-shadow-sm",
                    d === 0 && chair !== null && "chair-float",
                  )}
                />
              )}
            </button>
          );
        })}

        {(
          [
            ["left-1", labels.prev, -1, "M15 6l-6 6 6 6"],
            ["right-1", labels.next, 1, "M9 6l6 6-6 6"],
          ] as const
        ).map(([side, label, step, path]) => (
          <button
            key={side}
            type="button"
            onClick={() => go(at + step)}
            aria-label={label}
            className={cx(
              "absolute top-[44%] z-20 flex size-11 -translate-y-1/2 items-center justify-center rounded-full border border-line bg-paper/80 backdrop-blur transition-all duration-300 hover:scale-110 hover:border-ink hover:bg-ink hover:text-paper active:scale-95",
              side,
            )}
          >
            <svg viewBox="0 0 24 24" aria-hidden className="size-5" fill="none">
              <path d={path} stroke="currentColor" strokeWidth="1.5" />
            </svg>
          </button>
        ))}

        {/* Progress: a bronze line filling up, and the position. */}
        <div className="absolute bottom-1 left-1/2 z-20 flex -translate-x-1/2 items-center gap-3 text-[0.7rem] tracking-[0.2em] text-stone tabular-nums">
          <span>{pad(at + 1)}</span>
          <span className="relative h-px w-28 bg-line">
            <span ref={bar} className="absolute inset-y-0 left-0 w-0 bg-bronze" />
          </span>
          <span>{pad(chairs.length)}</span>
        </div>
      </div>
    </div>
  );
}
