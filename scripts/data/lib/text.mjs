/** Small text helpers shared by every step. Pure functions, no I/O. */

/** NFC, trimmed, inner runs of white space collapsed to one space; "" → null. */
export function clean(text) {
  if (text == null) return null;
  const s = String(text).normalize("NFC").replace(/\s+/g, " ").trim();
  return s === "" ? null : s;
}

/** "Bánh Mì Đức" → "banh mi duc": lower case, no diacritics, đ → d. */
export function fold(text) {
  return String(text ?? "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "d")
    .toLowerCase();
}

/** "Bún Chả Tạ!" → "bun-cha-ta". */
export function slug(text) {
  return fold(text).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

/** A RegExp that matches any of `words` as whole words in Unicode text (JS \b is ASCII only). */
export function wordsPattern(words) {
  const alt = words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "\\s+")).join("|");
  return new RegExp(`(?<![\\p{L}\\p{N}])(?:${alt})(?![\\p{L}\\p{N}])`, "iu");
}
