import { TripBoard } from "../shared/core/trip-board.js";

/** When the board is wanted, in the tool's description (live S6: "Put it all in one plan" got a plan written from memory). */
const WHEN = " Call it when the visitor asks for one plan, a trip board, an itinerary or a day plan (\"lịch trình\", \"kế hoạch\", \"cho vào một bảng\"), with every place in this chat: your results and the partners' answers. Never write such a plan yourself.";

/**
 * Hanoi Footsteps' rows on the trip board (docs/cruse-trip-board.md 4): a tour gets "Request
 * seats" when the row says how many people; the button opens the page's own tour request
 * dialog. A sight has no button: sights are not booked. The arguments come from the site's
 * own lookup and check.
 *
 * @param page  the running FootstepsPage
 * @param refs  {request}: the ref register() returned for request_tour_booking
 * @param ledger  the page's PartnerLedger
 */
export function footstepsBoard(page, refs, ledger) {
  const site = { name: "Hanoi Footsteps", network: "hanoi_footsteps" };
  const own = (row, date) => {
    const tour = page.resolveTour(row.place);
    if (tour.ok) {
      const place = tour.tour.name;
      if (!row.people) return { ok: true, place, source: "Hanoi Footsteps data (people needed to request)" };
      const args = { tour: tour.tour.id, date, people: row.people };
      const check = page.checkBooking(args);
      if (!check.ok) return { ok: true, place, source: "Hanoi Footsteps data (no seats can be requested that day)" };
      return { ok: true, place, button: refs.request ? { action: refs.request, label: "Request seats", arguments: args } : null };
    }
    const sight = page.resolvePlace(row.place);
    if (!sight.ok) return { ok: false, reason: tour.choices ? tour.reason : sight.reason };
    return { ok: true, place: sight.place.name };
  };
  // This site has room in its call budget (Eats has not): the description says when to call it.
  return TripBoard.action({ site, own, ledger, description: WHEN });
}
