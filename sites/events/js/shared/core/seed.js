/**
 * A small stable number for a text. Sample data uses it to make up "other guests'"
 * bookings the same way on every visit, so the demo is repeatable.
 */
export function stableNumber(text) {
  let hash = 2166136261;
  for (const ch of text) hash = Math.imul(hash ^ ch.charCodeAt(0), 16777619);
  return Math.abs(hash);
}

/** A request code such as "HS-7KQ2", without look-alike characters. */
export function makeCode(prefix, isTaken, random = Math.random) {
  const letters = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code;
  do {
    code = `${prefix}-`;
    for (let i = 0; i < 4; i += 1) code += letters[Math.floor(random() * letters.length)];
  } while (isTaken(code));
  return code;
}
