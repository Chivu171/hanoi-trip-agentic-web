import { Calendar } from "../shared/core/calendar.js";
import { Money } from "../shared/core/money.js";
import { plural } from "../shared/ui/dom.js";

/** How a stay request reads in "My requests". */
export function describeStayRequest(record) {
  const { item } = record;
  return {
    title: `${item.listingName} · ${item.roomName}`,
    lines: [
      `${Calendar.short(item.checkIn)} → ${Calendar.short(item.checkOut)} · ${plural(item.nights, "night")} · ${plural(item.guests, "guest")}`,
      `${Money.both(item.total)}, paid at the homestay`,
    ],
  };
}
