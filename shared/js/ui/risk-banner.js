import { el } from "./dom.js";
import { PlanRisk } from "../core/plan-risk.js";
import { RiskText } from "../core/risk-text.js";
import { PlanWatch } from "../core/plan-watch.js";
import { WeatherService } from "../core/weather.js";
import { AirQualityService } from "../core/air-quality.js";
import { HolidaySource } from "../core/holiday-source.js";

/** Items the banner shows at once, soonest first; the rest are "and N more". */
export const SHOWN = 3;
const HIDDEN_KEY = "living-itinerary:hidden";

/**
 * The calm banner of the living itinerary (docs/living-itinerary.md 4): at the top of the page,
 * one entry per saved item at risk, each reason with its numbers and source, a button that puts a
 * ready message in the chat box (never sends it) and "Hide" for this browser session until the
 * reason changes. It changes nothing in the plan.
 */
export class RiskBanner {
  constructor(doc, { storage = globalThis.sessionStorage, lang = globalThis.navigator?.language ?? "en" } = {}) {
    this.doc = doc;
    this.storage = storage;
    this.lang = lang;
    this.root = el("section", { class: "risk-banner", role: "status", "aria-label": "Heads-up for your plan", hidden: true });
    this.muted = el("p", { class: "risk-muted", hidden: true });
    const header = doc.querySelector(".site-header");
    if (header) header.after(this.root, this.muted);
    else doc.body.prepend(this.root, this.muted);
    this.last = null;
  }

  /**
   * What the banner shows, without the DOM: {items: [{key, title, when, lines, prefill}], more, muted}.
   * `hidden`: keys the visitor hid this session.
   */
  static view(result, now, { hidden = new Set(), lang = "en" } = {}) {
    const visible = result.risks.filter((risk) => !hidden.has(PlanRisk.key(risk)));
    const items = visible.slice(0, SHOWN).map((risk) => ({ key: PlanRisk.key(risk), ...RiskText.item(risk, now), prefill: RiskText.prefill(risk, now, lang) }));
    const down = result.down ?? [];
    const what = down.length === 2 ? "the weather and air quality" : down[0] === "air" ? "the air quality" : "the weather";
    return {
      items, more: Math.max(0, visible.length - SHOWN),
      muted: down.length ? `Couldn't check ${what} just now; trying again in 30 minutes.` : "",
    };
  }

  /**
   * Put the message in the runtime's chat box (#ns-input), tell the runtime it changed, and bring
   * the box into view. Never sends: the visitor reads it, may edit it, and sends. → true if placed.
   */
  static ask(doc, text) {
    const input = doc.getElementById("ns-input");
    if (!input) return false;
    input.value = text;
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.scrollIntoView?.({ behavior: "smooth", block: "center" });
    input.focus?.({ preventScroll: true });
    return true;
  }

  hidden() {
    try {
      return new Set(JSON.parse(this.storage?.getItem(HIDDEN_KEY) ?? "[]"));
    } catch {
      return new Set();
    }
  }

  hide(key) {
    const keys = this.hidden();
    keys.add(key);
    try {
      this.storage?.setItem(HIDDEN_KEY, JSON.stringify([...keys]));
    } catch {
      // Storage blocked: hidden until the page reloads.
    }
    if (this.last) this.render(this.last.result, this.last.now);
  }

  render(result, now) {
    this.last = { result, now };
    const view = RiskBanner.view(result, now, { hidden: this.hidden(), lang: this.lang });
    this.muted.textContent = view.muted;
    this.muted.hidden = !view.muted;
    this.root.hidden = view.items.length === 0;
    if (!view.items.length) return this.root.replaceChildren();
    const note = el("p", { class: "risk-note", hidden: true });
    this.root.replaceChildren(
      el("h2", { class: "risk-title" }, "Heads-up for your plan"),
      el("ul", { class: "risk-list" }, view.items.map((item) => el("li", { class: "risk-item" },
        el("p", { class: "risk-what" }, el("b", {}, item.title), ` · ${item.when}`),
        item.lines.map((line) => el("p", { class: "risk-why" }, line)),
        el("p", { class: "risk-actions" },
          el("button", { type: "button", class: "risk-ask", onclick: () => {
            if (RiskBanner.ask(this.doc, item.prefill)) return;
            note.textContent = "Open the assistant to ask for options.";
            note.hidden = false;
          } }, "Ask for options"),
          el("button", { type: "button", class: "risk-hide", onclick: () => this.hide(item.key) }, "Hide"),
        ),
      ))),
      ...(view.more ? [el("p", { class: "risk-more" }, `and ${view.more} more`)] : []),
      note,
    );
  }
}

/**
 * Start the checks on a page: on start, every half hour, and whenever `subscribe` reports a
 * change to the site's own store. `items` returns the site's saved items (living/*-items.js);
 * `Client` is the site's runtime ActionBridgeClient, for the directory's holidays.
 */
export function watchPlan(doc, { items, subscribe, Client = null }) {
  const banner = new RiskBanner(doc);
  const watch = new PlanWatch({
    items, weather: new WeatherService(), air: new AirQualityService(), holidays: Client ? new HolidaySource({ Client }) : null,
    onResult: (result) => banner.render(result, PlanWatch.now()),
  });
  subscribe?.(() => watch.run().catch(() => {}));
  watch.start().catch((error) => console.warn("Plan check failed:", error));
  return { banner, watch };
}
