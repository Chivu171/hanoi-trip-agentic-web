import { Calendar } from "../shared/core/calendar.js";

const KEY = "plan";

/**
 * The places a guest saved to their trip plan, kept on this device: one entry per place
 * per day, with an optional time. Nothing is sent to the place; it is a list for the guest.
 * Entry: {eateryId, name, area, address, location, date, time, savedAt}
 */
export class TripPlan {
  constructor({ storage, now = () => new Date().toISOString() }) {
    this.storage = storage;
    this.now = now;
    this.listeners = new Set();
  }

  /** Every entry, by day then time (entries with no time first in their day). */
  all() {
    return [...this.storage.load(KEY, [])].sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time));
  }

  find(eateryId, date) {
    return this.all().find((e) => e.eateryId === eateryId && e.date === date) ?? null;
  }

  /** Days this place is saved for. */
  daysFor(eateryId) {
    return this.all().filter((e) => e.eateryId === eateryId).map((e) => e.date);
  }

  /** Save, or change the time of, a place on a day. */
  put(entry) {
    const rest = this.storage.load(KEY, []).filter((e) => !(e.eateryId === entry.eateryId && e.date === entry.date));
    const saved = { ...entry, savedAt: this.now() };
    this.storage.save(KEY, [...rest, saved]);
    this.emit();
    return saved;
  }

  remove(eateryId, date) {
    const entries = this.storage.load(KEY, []);
    const rest = entries.filter((e) => !(e.eateryId === eateryId && e.date === date));
    if (rest.length === entries.length) return false;
    this.storage.save(KEY, rest);
    this.emit();
    return true;
  }

  /** Days in the past drop off the plan. */
  dropPast(today = Calendar.today()) {
    const entries = this.storage.load(KEY, []);
    const rest = entries.filter((e) => e.date >= today);
    if (rest.length !== entries.length) this.storage.save(KEY, rest);
  }

  onChange(listener) {
    this.listeners.add(listener);
  }

  emit() {
    const entries = this.all();
    for (const listener of this.listeners) listener(entries);
  }
}
