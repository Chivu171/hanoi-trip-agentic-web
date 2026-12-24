import { Calendar } from "./calendar.js";
import { PlanRisk } from "./plan-risk.js";

/** How often an open page checks again. The forecast services keep answers this long too. */
export const EVERY_MS = 30 * 60 * 1000;

/**
 * Runs the plan checks for one site's page (docs/living-itinerary.md): its saved items, the
 * hourly forecast for the city, the air, and the directory's public holidays for today and the next two
 * days (the same three dates for every visitor). Nothing due in 48 hours: no outside call at all.
 * Reads only; `onResult` gets PlanRisk.check's answer plus which service could not be reached.
 */
export class PlanWatch {
  constructor({ items, weather, air, holidays = null, onResult = () => {}, now = PlanWatch.now }) {
    this.items = items;
    this.weather = weather;
    this.air = air;
    this.holidays = holidays;
    this.onResult = onResult;
    this.now = now;
    this.timer = null;
    this.running = null;
  }

  /** Hà Nội's date and time now. */
  static now() {
    return { date: Calendar.today(), time: Calendar.toTime(Calendar.nowMinutes()) };
  }

  /** Check once; a check asked for while one runs waits for it and runs again. */
  async run() {
    const previous = this.running;
    this.running = (async () => {
      await previous?.catch(() => {});
      const result = await this.check();
      this.onResult(result);
      return result;
    })();
    return this.running;
  }

  async check() {
    const now = this.now();
    const items = await this.items();
    const due = PlanRisk.due(items, now);
    if (!due.length) return { ...PlanRisk.check({ items: [], now }), down: [] };
    const from = now.date;
    const until = Calendar.addDays(now.date, 2);
    const needsWeather = due.some((item) => item.weather && item.start);
    const [weather, air, days] = await Promise.all([
      needsWeather ? this.weather.hourly({ date: from, until }).catch(() => ({ ok: false })) : { ok: true, hours: [] },
      needsWeather ? this.air.hours({ date: from, until }).catch(() => ({ ok: false })) : { ok: true, hours: [] },
      this.holidays ? this.holidays.days([from, Calendar.addDays(from, 1), until]).catch(() => ({})) : {},
    ]);
    const result = PlanRisk.check({ items: due, hours: weather.ok ? weather.hours : null, air: air.ok ? air.hours : null, days, now });
    return { ...result, down: [...(weather.ok ? [] : ["weather"]), ...(air.ok ? [] : ["air"])] };
  }

  /** Check now and every half hour; `stop()` ends it. */
  start() {
    this.stop();
    this.timer = setInterval(() => this.run().catch(() => {}), EVERY_MS);
    return this.run();
  }

  stop() {
    clearInterval(this.timer);
    this.timer = null;
  }
}
