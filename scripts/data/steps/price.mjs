/**
 * Price text → a 1–4 price level.
 * "Mains from 195K to 490K dong" → 195000–490000 → level 2. The level comes from the lowest
 * price quoted (what a visitor pays at least). Without a price, the Wikivoyage section the
 * listing sits in (Budget / Mid-range / Splurge) is the source's own grading and is used instead.
 */

/** VND upper bounds for levels 1, 2, 3; anything above is level 4. */
export const LEVEL_LIMITS = [100000, 300000, 700000];
const TIER_LEVEL = { budget: 1, "mid-range": 2, midrange: 2, splurge: 3 };

const toNumber = (raw) => Number(raw.replace(/,/g, ""));
const isYear = (raw) => /^(19|20)\d{2}$/.test(raw);

/** All amounts in VND found in the text, or [] when none looks like money. */
export function amounts(text) {
  if (!text) return [];
  const found = [];
  let rest = text;
  // "180-200k", "195K to 490K": a k on the second number applies to both
  rest = rest.replace(/(\d[\d,]*)\s*[kK]?\s*(?:-|to)\s*(\d[\d,]*)\s*[kK](?![a-z])/g, (_, a, b) => {
    found.push(toNumber(a) * 1000, toNumber(b) * 1000);
    return " ";
  });
  // "40-60,000 dong": the ",000" on the second number applies to the first as well
  rest = rest.replace(/(?<![\d,])(\d{1,3})\s*(?:-|to)\s*(\d{1,3}),000(?!\d)/g, (_, a, b) => {
    found.push(Number(a) * 1000, Number(b) * 1000);
    return " ";
  });
  rest = rest.replace(/(\d[\d,]*)\s*[kK](?![a-z])/g, (_, a) => {
    found.push(toNumber(a) * 1000);
    return " ";
  });
  // plain amounts such as "80,000 dong"; small numbers ("10-course") and years are not money
  for (const [, raw] of rest.matchAll(/(\d[\d,]*)/g)) {
    if (!isYear(raw) && toNumber(raw) >= 1000) found.push(toNumber(raw));
  }
  return found;
}

export function levelOf(vnd) {
  const i = LEVEL_LIMITS.findIndex((limit) => vnd < limit);
  return i === -1 ? 4 : i + 1;
}

/** @param {string|null} priceText  @param {string[]} headings  Wikivoyage heading path, if any */
export function priceLevel(priceText, headings = []) {
  const found = amounts(priceText);
  if (found.length) return levelOf(Math.min(...found));
  for (const heading of headings) {
    const level = TIER_LEVEL[heading.trim().toLowerCase()];
    if (level) return level;
  }
  return null;
}
