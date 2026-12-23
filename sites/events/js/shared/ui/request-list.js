import { el } from "./dom.js";
import { HOLDING, STATUS } from "../core/request-ledger.js";

const STATUS_TEXT = {
  [STATUS.PENDING]: "Waiting for the host",
  [STATUS.CONFIRMED]: "Confirmed",
  [STATUS.DECLINED]: "Declined",
  [STATUS.CANCELLED]: "Cancelled",
};

/**
 * "My requests": every request the guest made on this site, live as hosts answer.
 * `describe(record)` gives {title, lines} for a record; `cancel(record)` asks the site's
 * service to cancel and returns its result.
 */
export class RequestList {
  constructor(container, ledger, { describe, cancel, emptyText, onChange = () => {} }) {
    this.container = container;
    this.ledger = ledger;
    this.describe = describe;
    this.cancel = cancel;
    this.emptyText = emptyText;
    this.onChange = onChange;
  }

  start() {
    this.ledger.onChange(() => this.render());
    this.render();
  }

  render() {
    const records = this.ledger.all();
    this.onChange(records);
    if (!records.length) {
      this.container.replaceChildren(el("p", { class: "empty" }, this.emptyText));
      return;
    }
    this.container.replaceChildren(...records.map((record) => this.card(record)));
  }

  card(record) {
    const { title, lines } = this.describe(record);
    const actions = el("div", { class: "request-actions" });
    if (HOLDING.includes(record.status)) {
      actions.append(el("button", { type: "button", class: "button ghost small", onclick: () => this.confirmCancel(record, actions) }, "Cancel request"));
    }
    return el("article", { class: `request-card status-${record.status}` },
      el("div", { class: "request-top" },
        el("span", { class: "status-badge" }, STATUS_TEXT[record.status]),
        el("code", {}, record.code)),
      el("h3", {}, title),
      lines.map((line) => el("p", {}, line)),
      actions);
  }

  /** Ask once more before cancelling, right in the card. */
  confirmCancel(record, actions) {
    actions.replaceChildren(
      el("span", { class: "note" }, "Cancel this request?"),
      el("button", { type: "button", class: "button danger small", onclick: () => {
        const result = this.cancel(record);
        if (!result.ok) actions.replaceChildren(el("p", { class: "field-error" }, Object.values(result.errors)[0]));
      } }, "Yes, cancel"),
      el("button", { type: "button", class: "button ghost small", onclick: () => this.render() }, "Keep it"));
  }
}
