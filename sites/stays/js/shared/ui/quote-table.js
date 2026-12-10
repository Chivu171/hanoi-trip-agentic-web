import { el } from "./dom.js";
import { Money } from "../core/money.js";

/** An itemized price: {lines: [{label, detail, amount}], total}. */
export function quoteTable(quote, { totalLabel = "Total" } = {}) {
  return el("table", { class: "quote-table" },
    el("tbody", {},
      quote.lines.map((line) => el("tr", {},
        el("td", {}, line.label, line.detail ? el("span", { class: "detail" }, line.detail) : null),
        el("td", {}, Money.vnd(line.amount)))),
      el("tr", { class: "total" },
        el("td", {}, totalLabel, el("span", { class: "detail" }, Money.usd(quote.total))),
        el("td", {}, Money.vnd(quote.total)))));
}
