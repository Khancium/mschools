/** For addresses. Text in other scripts has no ASCII letters, so callers add a unique ending. */
export const slugify = (text: string, fallback: string) =>
  text
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60) || fallback;
