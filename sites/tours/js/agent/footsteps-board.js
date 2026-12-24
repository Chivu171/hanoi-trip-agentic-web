import { TripBoard } from "../shared/core/trip-board.js";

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
  return TripBoard.action({ site, own, ledger });
}
