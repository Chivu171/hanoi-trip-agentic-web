import { STATUS } from "./request-ledger.js";

/**
 * Stands in for the host's answer while there are no real hosts: a few seconds after a
 * request arrives, it is confirmed (or whatever `decide` returns). Swap this module for a
 * real channel (email, Zalo, a host dashboard) without touching the ledger or the UI.
 */
export class HostSimulator {
  constructor(ledger, { delayMs = 5000, decide = () => STATUS.CONFIRMED, schedule = (fn, ms) => setTimeout(fn, ms) } = {}) {
    this.ledger = ledger;
    this.delayMs = delayMs;
    this.decide = decide;
    this.schedule = schedule;
    this.waiting = new Set();
  }

  start() {
    this.ledger.onChange(() => this.reviewPending());
    this.reviewPending();
  }

  reviewPending() {
    for (const record of this.ledger.all()) {
      if (record.status !== STATUS.PENDING || this.waiting.has(record.code)) continue;
      this.waiting.add(record.code);
      this.schedule(() => this.answer(record.code), this.delayMs);
    }
  }

  answer(code) {
    this.waiting.delete(code);
    const record = this.ledger.byCode(code);
    if (record && record.status === STATUS.PENDING) this.ledger.setStatus(code, this.decide(record));
  }
}
