/**
 * Text for "contains" search: lower case, no accents (ë → e, ç → c), no spaces / dashes / slashes,
 * so "gjyshince" finds "Gjyshincë" and "0441" finds "044 1…".
 */
export const searchKey = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[\s\-/]/g, "");
