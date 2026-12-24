import { Calendar } from "../shared/core/calendar.js";
import { TripBoard, timeOf } from "../shared/core/trip-board.js";

/**
 * Hanoi Eats' rows on the trip board (docs/cruse-trip-board.md 4): a place to eat from this
 * site's list gets "Save to my plan", which opens the page's own save dialog; two or more on
 * one day also get "Save all n to my plan". The arguments come from the site's own lookup,
 * never from the model.
 *
 * @param page  the running EatsPage
 * @param refs  {save, saveDay}: the refs register() returned for save_to_plan and save_day_to_plan
 * @param ledger  the page's PartnerLedger
 */
export function eatsBoard(page, refs, ledger) {
  const site = { name: "Hanoi Eats", network: "hanoi_eats" };
  const own = (row, date) => {
    const found = page.resolve(row.place);
    if (!found.ok) return { ok: false, reason: found.reason };
    // "evening" saves no time; "19:00" does.
    const clock = timeOf(row.time)?.text ?? "";
    const time = /^\d{2}:\d{2}$/.test(clock) ? clock : "";
    const args = { place: found.eatery.id, date, ...(time ? { time } : {}) };
    const check = page.checkSave(args);
    if (!check.ok) return { ok: false, reason: check.reason };
    return { ok: true, place: `${check.name}, ${check.where}`, button: refs.save ? { action: refs.save, label: "Save to my plan", arguments: args } : null };
  };
  const more = (rows) => {
    const withButtons = rows.filter((r) => r.button);
    const days = new Set(withButtons.map((r) => r.date));
    if (!refs.saveDay || withButtons.length < 2 || withButtons.length > 6 || days.size !== 1) return [];
    const date = withButtons[0].date;
    return [{
      kind: "action", id: "save-all", title: `All ${withButtons.length} Hanoi Eats rows · ${Calendar.short(date)}`,
      description: "Opens Hanoi Eats' own dialog for the whole day. Nothing is saved until you confirm.",
      action: refs.saveDay, label: `Save all ${withButtons.length} to my plan`,
      arguments: { date, places: withButtons.map((r) => ({ place: r.button.arguments.place, ...(r.button.arguments.time ? { time: r.button.arguments.time } : {}) })) },
    }];
  };
  return TripBoard.action({ site, own, more, ledger });
}
