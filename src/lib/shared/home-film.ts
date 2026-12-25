// Where the Home film stopped (seconds). Not sensitive; the server reads it so that coming back to
// Home continues the film, without replaying the intro. Cleared at sign-in (actions/auth.ts).
export const HOME_FILM_COOKIE = "home-film";
export const HOME_FILM_MAX_AGE = 8 * 60 * 60; // a working day: the next morning starts fresh

/** Seconds to continue from, or null when the intro should play from the start. */
export function parseFilmTime(raw: string | undefined): number | null {
  return raw && /^\d{1,4}(\.\d{1,3})?$/.test(raw) ? Number(raw) : null;
}
