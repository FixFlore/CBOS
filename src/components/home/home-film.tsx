"use client";

import { HOME_FILM_COOKIE, HOME_FILM_MAX_AGE } from "@/lib/shared/home-film";

function rememberTime(seconds: number) {
  document.cookie = `${HOME_FILM_COOKIE}=${seconds.toFixed(1)}; path=/; max-age=${HOME_FILM_MAX_AGE}; samesite=lax; secure`;
}

/** The welcome film. `from` continues it where it stopped (media fragment, no script needed). */
export function HomeFilm({ from }: { from: number | null }) {
  return (
    <video
      src={from === null ? "/home/intro.mp4" : `/home/intro.mp4#t=${from}`}
      poster={from === null ? "/home/intro.jpg" : undefined}
      autoPlay
      muted
      loop
      playsInline
      aria-hidden
      onTimeUpdate={(e) => rememberTime(e.currentTarget.currentTime)}
      className="absolute inset-0 h-full w-full object-cover motion-reduce:hidden"
    />
  );
}
