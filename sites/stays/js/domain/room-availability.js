import { Calendar } from "../shared/core/calendar.js";

/**
 * Whether a room is free for a stay. Two things hold rooms: other guests' stays from the
 * data ("taken", in days from today) and this guest's own pending or confirmed requests.
 */
export class RoomAvailability {
  /**
   * :param listings: the listing repository
   * :param heldStays: a function returning this guest's holding requests' stays,
   *   [{listingId, roomId, checkIn, checkOut}]
   */
  constructor(listings, heldStays) {
    this.listings = listings;
    this.heldStays = heldStays;
  }

  takenStays(listingId) {
    const listing = this.listings.byId(listingId);
    const today = Calendar.today();
    const fromData = (listing?.taken || []).map((t) => {
      const checkIn = Calendar.addDays(today, t.fromDay);
      return { roomId: t.roomId, checkIn, checkOut: Calendar.addDays(checkIn, t.nights) };
    });
    const held = this.heldStays().filter((s) => s.listingId === listingId);
    return [...fromData, ...held];
  }

  /** Stays may touch: one guest can arrive the day another leaves. */
  isFree(listingId, roomId, { checkIn, checkOut }) {
    return !this.takenStays(listingId).some((s) => s.roomId === roomId && s.checkIn < checkOut && checkIn < s.checkOut);
  }
}
