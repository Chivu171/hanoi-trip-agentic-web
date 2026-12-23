// The Hanoi Events page: a dated list of what is on with date, kind and weekly filters, a banner
// for the next public holiday, and the holidays with what closes. site-actions.js waits for
// App.ready, so the assistant reads the same EventsService the page shows.
import { linkSites } from "./shared/core/sites.js";
import { Calendar } from "./shared/core/calendar.js";
import { EventsService } from "./services/events-service.js";

export const App = {
  /** Resolves to the page's EventsService once data/events.json is read. Tests set it. */
  ready: null,
};

const DATA = new URL("../data/events.json", import.meta.url).href;

/** Text for "when": one day, or first – last. */
export function whenText(item) {
  const days = item.start === item.end ? Calendar.format(item.start) : `${Calendar.short(item.start)} – ${Calendar.format(item.end)}`;
  return item.time ? `${days} · ${item.time}` : days;
}

/** The records the page lists for its filters. */
export function listed(items, { from, to, kind, hideWeekly }) {
  return items.filter((e) => e.start <= to && e.end >= from && (!kind || e.kind === kind) && (!hideWeekly || kind || !["weekly", "market"].includes(e.kind)));
}

/** The holiday a banner names on `today`: the one on now, else the next one, else null. */
export function bannerFor(items, today) {
  const holidays = items.filter((e) => e.kind === "holiday" && e.end >= today);
  const on = holidays.find((e) => e.start <= today);
  if (on) return `Today is in the ${on.name}: ${on.closes}`;
  const next = holidays[0];
  return next ? `Next public holiday: ${next.name}, ${Calendar.format(next.start)}${next.start === next.end ? "" : ` – ${Calendar.format(next.end)}`}. ${next.closes}` : null;
}

function el(doc, tag, attrs = {}, ...children) {
  const node = doc.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  node.append(...children.filter((c) => c !== null && c !== undefined));
  return node;
}

function card(doc, item) {
  const badge = el(doc, "span", { class: `badge ${item.status}` }, item.status);
  const sources = el(doc, "p", { class: "source" }, "Source: ");
  item.sources.forEach((s, i) => {
    if (i) sources.append("; ");
    sources.append(el(doc, "a", { href: s.url, rel: "noopener" }, s.title), ` (seen ${Calendar.format(s.seen)})`);
  });
  return el(doc, "li", { class: "event-card", id: item.id },
    el(doc, "p", { class: "when" }, whenText(item), badge),
    el(doc, "h3", {}, item.name, " ", el(doc, "span", { class: "vi", lang: "vi" }, item.nameVi)),
    el(doc, "p", {}, item.summary),
    item.timeNote ? el(doc, "p", { class: "muted" }, item.timeNote) : null,
    item.places ? el(doc, "p", {}, `Where: ${item.places.join("; ")}.`) : el(doc, "p", { class: "muted" }, `Where: ${item.venue ? `${item.venue.name}, ${item.venue.street}` : item.area}`),
    item.closes ? el(doc, "p", {}, el(doc, "strong", {}, "What closes: "), item.closes) : null,
    sources);
}

async function start(doc) {
  linkSites(doc);
  const data = await (await fetch(DATA)).json();
  const service = new EventsService(data);
  const $ = (id) => doc.getElementById(id);
  const draw = () => {
    const shown = listed(data.items, { from: $("from").value || data.range.from, to: $("to").value || data.range.to, kind: $("kind").value, hideWeekly: $("hide-weekly").checked });
    $("event-list").replaceChildren(...shown.map((item) => card(doc, item)));
    $("event-count").textContent = `${shown.length} of ${data.items.length} listed`;
  };
  $("event-filters").addEventListener("input", draw);
  draw();
  const banner = bannerFor(data.items, Calendar.today());
  if (banner) $("holiday-banner").textContent = banner;
  $("holiday-list").replaceChildren(...data.items.filter((e) => e.kind === "holiday" || e.kind === "day-note").map((e) =>
    el(doc, "li", {}, el(doc, "strong", {}, `${whenText(e)}: ${e.name}. `), e.closes ?? e.summary)));
  return service;
}

if (typeof document !== "undefined") {
  App.ready = start(document);
}
