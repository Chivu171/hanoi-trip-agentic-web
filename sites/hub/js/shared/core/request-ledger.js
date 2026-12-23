import { makeCode } from "./seed.js";

export const STATUS = Object.freeze({
  PENDING: "pending",
  CONFIRMED: "confirmed",
  DECLINED: "declined",
  CANCELLED: "cancelled",
});

/** Statuses that still hold a room, seat or table. */
export const HOLDING = [STATUS.PENDING, STATUS.CONFIRMED];

/**
 * The guest's requests on this site (a stay, a tour seat, a table), kept in a store so
 * they survive a reload. Knows nothing about what is being requested: `item` is whatever
 * the site's service puts there.
 *
 * Record: {code, status, createdAt, updatedAt, item, contact}
 */
export class RequestLedger {
  constructor({ storage, key = "requests", prefix, now = () => new Date().toISOString(), random = Math.random }) {
    this.storage = storage;
    this.key = key;
    this.prefix = prefix;
    this.now = now;
    this.random = random;
    this.records = storage.load(key, []);
    this.listeners = new Set();
  }

  /** Newest first. */
  all() {
    return [...this.records].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  holding() {
    return this.records.filter((r) => HOLDING.includes(r.status));
  }

  byCode(code) {
    const wanted = String(code || "").trim().toUpperCase();
    return this.records.find((r) => r.code === wanted) || null;
  }

  /** A request by its code and the guest's last name, the way guests look them up. */
  find(code, lastName) {
    const record = this.byCode(code);
    const name = String(lastName || "").trim().toLowerCase();
    return record && record.contact.lastName.toLowerCase() === name ? record : null;
  }

  add({ item, contact }) {
    const time = this.now();
    const record = {
      code: makeCode(this.prefix, (c) => this.byCode(c) !== null, this.random),
      status: STATUS.PENDING,
      createdAt: time,
      updatedAt: time,
      item: structuredClone(item),
      contact: structuredClone(contact),
    };
    this.records.push(record);
    this.commit();
    return structuredClone(record);
  }

  setStatus(code, status) {
    const record = this.byCode(code);
    if (!record) return null;
    record.status = status;
    record.updatedAt = this.now();
    this.commit();
    return structuredClone(record);
  }

  /** Call `listener` after every change. Returns a function that stops listening. */
  onChange(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  commit() {
    this.storage.save(this.key, this.records);
    for (const listener of this.listeners) listener(this.all());
  }
}
