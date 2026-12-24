/** The arrival evening ends here (docs/living-itinerary.md 2.1). */
const EVENING_ENDS = "21:00";

/**
 * The visitor's stay requests still holding a room, as items for the plan checks
 * (shared/core/plan-risk.js): the check-in day only, from check-in to 21:00, with luggage and
 * often on foot, so the weather always matters whatever the homestay is like.
 */
export function stayItems(ledger, listings) {
  return ledger.holding().map((record) => {
    const { item } = record;
    const listing = listings.byId(item.listingId);
    return {
      id: record.code, site: "stays", kind: "stay", name: item.listingName, area: listing?.area ?? "", date: item.checkIn,
      start: listing?.checkInFrom ?? "14:00", end: EVENING_ENDS, weather: true, closed: null,
    };
  });
}
