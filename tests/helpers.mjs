// Shared test setup: pin the clock and build services without a browser.
import { readFileSync } from "node:fs";
import { Calendar } from "../shared/js/core/calendar.js";
import { MemoryStorage } from "../shared/js/core/storage.js";
import { RequestLedger } from "../shared/js/core/request-ledger.js";

/** Thursday 10 Dec 2026, 09:30. Every site's copy of Calendar must be pinned too. */
export const TODAY = "2026-12-10";

export async function pinClock(siteCalendars = []) {
  for (const C of [Calendar, ...siteCalendars]) {
    C.fixedToday = TODAY;
    C.fixedNow = "09:30";
  }
}

export function dataset(path) {
  return JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url), "utf8"));
}

export function ledger(prefix, LedgerClass = RequestLedger) {
  let tick = 0;
  return new LedgerClass({ storage: new MemoryStorage(), prefix, now: () => `2026-12-10T09:${String(tick++).padStart(2, "0")}:00Z` });
}

export const GUEST = { firstName: "Emma", lastName: "Clarke", email: "emma@example.com", phone: "+44 7700 900123", message: "" };
