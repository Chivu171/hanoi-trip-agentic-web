import { TripBoard } from "./trip-board.js";

/**
 * What the partner sites answered in this chat, for the trip board (docs/cruse-trip-board.md 5).
 *
 * The runtime puts every agent's answer on the engine's trace bus ("agent_result"), partner
 * networks included, and a partner network runs only after the visitor allowed its card. The
 * chat's history keeps text only, so this is how the page knows what a partner really said.
 * Memory only: never saved, never sent, emptied on New chat.
 *
 * It also keeps the boards this page built, and tells when the assistant showed a board that
 * is none of them (the copy check, docs/cruse-trip-board.md 6).
 */
export class PartnerLedger {
  /** The one this page uses: site.js attaches it to the engine, site-actions.js reads it. */
  static page = new PartnerLedger();

  /** @param network  this page's own network: its answers are not a partner's. */
  constructor(network = "") {
    this.network = network;
    this.answers = [];
    this.names = new Map();
    this.built = [];
    this.onChanged = () => {};
  }

  /** Listen to a runtime TraceBus (engine.trace). */
  attach(trace, network = this.network) {
    this.network = network;
    trace.addEventListener("event", (e) => this.take(e.detail));
    return this;
  }

  /** One trace event. */
  take(ev) {
    if (!ev || typeof ev !== "object") return;
    // The partner's name, from its manifest, when its network was fetched.
    if (ev.kind === "remote_fetch" && ev.phase === "end" && ev.network && ev.brand) {
      this.names.set(ev.network, String(ev.brand).replace(/\s+Assistant$/i, ""));
      return;
    }
    if (ev.phase !== "note") return;
    if (ev.kind === "agent_result" && ev.network && ev.network !== this.network) {
      const text = String(ev.text ?? "").trim();
      if (!text) return;
      this.answers.push({ network: ev.network, origin: ev.origin ?? "", agent: ev.agent ?? "", text, at: new Date(ev.wall ?? Date.now()) });
      return;
    }
    if (ev.kind === "presentation_proposal" && ev.network === this.network && TripBoard.changed(ev.presentation, this.built)) this.onChanged(ev);
  }

  /** The answers with each partner's name: [{network, name, origin, text, at}]. */
  entries() {
    return this.answers.map((a) => ({ ...a, name: this.names.get(a.network) ?? nameOf(a.network) }));
  }

  /** Keep a board this page built, for the copy check. */
  keep(presentation) {
    const md = TripBoard.markdownOf(presentation);
    if (md !== null) this.built.push(md);
  }

  /** New chat: forget everything. */
  clear() {
    this.answers = [];
    this.built = [];
  }
}

/** "hanoi_old_town" → "Hanoi Old Town", when the manifest's name was not seen. */
function nameOf(network) {
  return String(network).split("_").map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
}
