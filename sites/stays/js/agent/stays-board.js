import { dayOf } from "../shared/core/day-words.js";
import { TripBoard } from "../shared/core/trip-board.js";

/** When the board is wanted, in the tool's description (live S6: "Put it all in one plan" got a plan written from memory). */
const WHEN = " Call it when the visitor asks for one plan, a trip board, an itinerary or a day plan (\"lịch trình\", \"kế hoạch\", \"cho vào một bảng\"), with every place in this chat: your results and the partners' answers. Never write such a plan yourself.";

/**
 * Hanoi Stays' rows on the trip board (docs/cruse-trip-board.md 4): a homestay from this site
 * gets "Request this stay" when the row has its guests and check-out day; the button opens
 * the page's own request dialog, where the visitor types their name and email. Without them
 * the row stays, with no button. The arguments come from the site's own lookup and check.
 *
 * @param page  the running StaysPage
 * @param refs  {request}: the ref register() returned for request_booking
 * @param ledger  the page's PartnerLedger
 */
export function staysBoard(page, refs, ledger) {
  const site = { name: "Hanoi Stays", network: "hanoi_stays" };
  const own = (row, date) => {
    const found = page.resolveHomestay(row.place);
    if (!found.ok) return { ok: false, reason: found.reason };
    const { listing } = found;
    const place = `${listing.name}, ${listing.area}`;
    if (!row.people || !row.until) return { ok: true, place, source: "Hanoi Stays data (dates and guests needed to request)" };
    const args = { homestay: listing.id, checkIn: date, checkOut: dayOf(row.until), guests: row.people };
    const check = page.checkBooking(args);
    if (!check.ok) return { ok: true, place, source: "Hanoi Stays data (no room can be requested for those dates)" };
    return { ok: true, place, button: refs.request ? { action: refs.request, label: "Request this stay", arguments: args } : null };
  };
  // This site has room in its call budget (Eats has not): the description says when to call it.
  return TripBoard.action({ site, own, ledger, description: WHEN });
}
