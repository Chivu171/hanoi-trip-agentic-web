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
      action: refs.saveDay, label: `Save all ${withButtons.length} to my plan`,
      arguments: { date, places: withButtons.map((r) => ({ place: r.button.arguments.place, ...(r.button.arguments.time ? { time: r.button.arguments.time } : {}) })) },
    }];
  };
  return TripBoard.action({ site, own, more, ledger });
}

/** Words that ask for a board in the visitor's message ("show it as one trip board", "cho vào một bảng"). */
export const ASKS_BOARD = /\bboards?\b|bảng|\bone plan\b/i;

/** The visitor's last message in the page's chat (null in Node). */
function lastVisitorMessage() {
  if (typeof document === "undefined") return null;
  return [...document.querySelectorAll("#ns-msgs .ns-msg.user")].at(-1)?.textContent ?? null;
}

/**
 * plan_food_day on this page, with its day already on a board (result.board): a small model
 * often answers a food day in Markdown and never calls trip_board (live E1, 24/12), so the code
 * builds the board from the plan and the model only shows it. The "why" is the meal and the food,
 * in English, from the data. Never through the bridge: a partner must not show this site's board.
 * Only when the visitor's message asks for a board: copying it makes the answer ~500 tokens longer,
 * and a plain food day then wrote the JSON as text (uc-eats EA8, 24/12) or passed 90 s (25/12, 3 runs).
 *
 * @param plan  the plan_food_day result
 * @param board  the trip_board action from eatsBoard()
 * @param said  the visitor's last message; null (Node) keeps the board
 */
export function withFoodDayBoard(plan, board, said = lastVisitorMessage()) {
  if (!plan?.ok) return plan;
  if (said !== null && !ASKS_BOARD.test(said)) return plan;
  const rows = plan.meals.filter((m) => m.place?.id).map((m) => ({ day: plan.date, time: m.time, place: m.place.id, site: "Hanoi Eats", why: `${m.meal}: ${m.place.food}` }));
  const built = rows.length ? board.execute({ rows }) : null;
  if (!built?.ok) return plan;
  // A render_cruse call, not a cruse-ui block (lever G): copied into a block, the model kept only the
  // first component and every board lost its Save buttons (25/12 and 26/12, on a fast model too);
  // copied into render_cruse's argument it kept them (24/12, 5 of 6 boards).
  return { next: "Call render_cruse with board as the presentation, unchanged; then one short sentence, no table of your own.", ...plan, board: built.presentation };
}
