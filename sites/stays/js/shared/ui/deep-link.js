/**
 * A link from another site's trip board (docs/cruse-trip-board.md 4): ?open=<name> opens that
 * place's, homestay's or tour's own detail on this page, with its own save or request form; the
 * link's date, time or check-in fill that form as the page's other links already do. Nothing is
 * saved or sent: the visitor still presses the page's own button. No match, or several: the page
 * opens as usual. The link carries only a name and a day, never contact data or a code.
 *
 * @param params  the page's URLSearchParams
 * @param resolve  name → {ok, …}: the page's own lookup, the one its assistant uses
 * @param open  the found item → opens its detail
 * @return true when a detail was opened
 */
export function openFromLink(params, { resolve, open }) {
  const name = String(params.get("open") ?? "").trim().slice(0, 80);
  if (!name) return false;
  const found = resolve(name);
  if (!found?.ok) return false;
  open(found);
  return true;
}
