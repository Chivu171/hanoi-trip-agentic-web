import { siteUrl } from "./sites.js";

const LOCAL_HOSTS = ["localhost", "127.0.0.1", "[::1]", "::1", ""];
/** A hidden frame that has not answered in this long gives no holiday information. */
const TIMEOUT_MS = 10000;
/** The answers are the same all day: ask again at most every half hour. */
const CACHE_MS = 30 * 60 * 1000;

/**
 * Public holidays for the plan checks (docs/living-itinerary.md 2.5), from the directory member
 * that shares the read day_info (its members.json entry lists it in "shares"). Members are not
 * in sites.js and no file of the three sites names one: joining must not change them. So the
 * member is found at run time in the directory's public members.json, and its own name is the
 * source the banner gives. day_info runs in a hidden frame through the runtime's
 * ActionBridgeClient (passed in: shared code cannot import a site's runtime), never in a window.
 * Any failure gives no answer for that day, so no holiday is ever claimed.
 */
export class HolidaySource {
  constructor({ Client, fetchFn = (...args) => globalThis.fetch(...args), location = globalThis.location, clock = () => Date.now(), timeoutMs = TIMEOUT_MS } = {}) {
    this.Client = Client;
    this.fetchFn = fetchFn;
    this.location = location;
    this.clock = clock;
    this.timeoutMs = timeoutMs;
    this.cache = new Map();
  }

  /** {date: day_info answer, with `from`: the member's name} for the dates it answered; {} when it could not be reached. */
  async days(dates) {
    const out = {};
    const missing = dates.filter((date) => {
      const hit = this.cache.get(date);
      if (hit && this.clock() - hit.at < CACHE_MS) { out[date] = hit.day; return false; }
      return true;
    });
    if (!missing.length || !this.Client) return out;
    let client = null;
    try {
      const member = await this.member();
      if (!member) return out;
      const { origin, name } = member;
      const manifest = await this.json(`${origin}/agent-manifest.json`);
      client = new this.Client(new URL(manifest.actions?.bridge ?? "./bridge/action-bridge.html", `${origin}/`).href, manifest.brand);
      await this.timed(client.connect(false));
      // One at a time: the bridge runs one request at once.
      for (const date of missing) {
        const day = await this.timed(client.request("execute", { name: "day_info", args: { date }, requestId: `plan-check-${date}-${this.clock()}`, slyData: {} }));
        if (day?.ok) {
          day.from = name;
          out[date] = day;
          this.cache.set(date, { at: this.clock(), day });
        }
      }
    } catch {
      // Hub or member down, no such member, refused or too slow: no holiday information.
    } finally {
      client?.dispose();
    }
    return out;
  }

  /** {origin, name} of the member that shares day_info, its address picked the way siteUrl does; null if none. */
  async member() {
    const { members = [] } = await this.json(`${siteUrl("hub", this.location)}members.json`);
    const found = members.find((m) => Array.isArray(m.shares) && m.shares.includes("day_info"));
    const host = this.location?.hostname ?? "";
    const origin = found && (LOCAL_HOSTS.includes(host) ? found.dev : found.deployed);
    return origin ? { origin: origin.replace(/\/$/, ""), name: found.name } : null;
  }

  async json(url) {
    const response = await this.timed(this.fetchFn(url));
    if (!response.ok) throw new Error(`${url} answered ${response.status}`);
    return response.json();
  }

  timed(promise) {
    let timer;
    return Promise.race([promise, new Promise((_, reject) => { timer = setTimeout(() => reject(new Error("timed out")), this.timeoutMs); })]).finally(() => clearTimeout(timer));
  }
}
