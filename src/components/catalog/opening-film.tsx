"use client";

import { useEffect, useRef, useState } from "react";

// "Show the opening": the door's 3D opening film, played from its frames (images in the media
// library, like the sofas' 360° views) — the lever is pressed, the leaf swings open and closes.

const FPS = 15;

export function OpeningFilm({
  frames,
  play,
  close,
}: {
  frames: number[];
  play: string;
  close: string;
}) {
  const [on, setOn] = useState(false);
  const [i, setI] = useState(0);
  const loaded = useRef<HTMLImageElement[]>([]);

  useEffect(() => {
    if (!on) return;
    // Preload everything first so the film runs smoothly.
    loaded.current = frames.map((id) => {
      const img = new Image();
      img.src = `/api/media/${id}/preview`;
      return img;
    });
    let frame = 0;
    let last = 0;
    let raf = 0;
    const ready = () => loaded.current.every((img) => img.complete);
    const tick = (t: number) => {
      if (!ready()) {
        raf = requestAnimationFrame(tick);
        return;
      }
      if (t - last >= 1000 / FPS) {
        last = t;
        setI(frame);
        frame += 1;
        if (frame >= frames.length) {
          setTimeout(() => setOn(false), 600);
          return;
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [on, frames]);

  return on ? (
    <div className="absolute inset-0 z-20 overflow-hidden rounded-[1.25rem] bg-ink">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/api/media/${frames[i]}/preview`} alt="" className="h-full w-full object-cover" />
      <button
        type="button"
        onClick={() => setOn(false)}
        className="absolute top-4 right-4 min-h-9 rounded-full bg-paper/90 px-4 text-xs"
      >
        ✕ {close}
      </button>
    </div>
  ) : (
    <button
      type="button"
      onClick={() => {
        setI(0);
        setOn(true);
      }}
      className="absolute right-4 bottom-4 z-10 flex min-h-10 items-center gap-2 rounded-full bg-paper/90 px-4 text-xs shadow-sm hover:bg-paper"
    >
      <svg viewBox="0 0 10 10" aria-hidden className="size-3">
        <path d="M2 1l7 4-7 4z" fill="currentColor" />
      </svg>
      {play}
    </button>
  );
}
