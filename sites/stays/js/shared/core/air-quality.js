import { ok, fail, hasErrors } from "./result.js";
import { Calendar } from "./calendar.js";
import { Geo } from "./geo.js";

const API = "https://air-quality-api.open-meteo.com/v1/air-quality";
/** Open-Meteo's air-quality forecast reaches today and the next 6 days (forecast_days=8 is refused). */
export const AIR_DAYS = 7;
const CACHE_MS = 30 * 60 * 1000;
/** The hours a visitor is out and about: the day's worst hour from 06:00 to 21:00 counts. */
const FIRST_HOUR = 6;
const LAST_HOUR = 21;

export const AIR_SOURCE = {
  name: "Open-Meteo Air Quality (CAMS)", url: "https://open-meteo.com/en/docs/air-quality-api", license: "CC BY 4.0",
  text: "Air quality by Open-Meteo.com, from Copernicus Atmosphere Monitoring Service (CAMS) forecasts",
};

/**
 * US AQI bands (US EPA), each with plain advice for a walk or a bike ride. The advice is
 * the EPA's general guidance in short, not medical advice.
 */
export const AQI_LEVELS = [
  { upTo: 50, level: "Good", advice: "Fine for walking, cycling and jogging outdoors." },
  { upTo: 100, level: "Moderate", advice: "Fine for most people; people unusually sensitive to air pollution may take it easier on long exertion outdoors." },
  { upTo: 150, level: "Unhealthy for sensitive groups", advice: "Children, older people and people with asthma or heart or lung conditions should cut long or hard exertion outdoors. Others are usually fine." },
  { upTo: 200, level: "Unhealthy", advice: "Everyone should cut long or hard exertion outdoors, such as jogging; prefer indoor sights. Sensitive groups should avoid it." },
  { upTo: 300, level: "Very unhealthy", advice: "Everyone should avoid long or hard exertion outdoors; prefer indoor sights." },
  { upTo: Infinity, level: "Hazardous", advice: "Everyone should avoid exertion outdoors and stay indoors where they can." },
];

/** The band an AQI number falls in. */
export function aqiLevel(usAqi) {
  return AQI_LEVELS.find((band) => usAqi <= band.upTo);
}

/**
 * The air-quality forecast for Hà Nội (or any point), from Open-Meteo: free, no key, built on
 * CAMS. Open-Meteo has hourly values only, so each day is the worst hour while visitors are
 * out (06:00–21:00), with PM2.5 at that hour. Answers are kept for half an hour.
 * Day: {date, usAqi, level, advice, pm25, worstHour}, or {date, usAqi: null, ...} when the
 * service gave no values for that day.
 */
export class AirQualityService {
  constructor({ fetchFn = (...args) => globalThis.fetch(...args), clock = () => Date.now() } = {}) {
    this.fetchFn = fetchFn;
    this.clock = clock;
    this.cache = new Map();
  }

  /** {date, until?, near?: {lat, lng}} → {ok, days, source} or {ok: false, errors}. */
  async forDays({ date, until = date, near = Geo.LAKE } = {}) {
    const got = await this.load({ date, until, near });
    return got.ok ? ok({ days: AirQualityService.parse(got.data), source: AIR_SOURCE }) : got;
  }

  /**
   * Hour by hour, for the plan checks (plan-risk.js): {date, until?, near?} → {ok, hours, source}.
   * Hour: {time: "2026-12-24T09:00", usAqi, level, pm25}; usAqi null when the service gave none.
   * Same call and cache as forDays.
   */
  async hours({ date, until = date, near = Geo.LAKE } = {}) {
    const got = await this.load({ date, until, near });
    return got.ok ? ok({ hours: AirQualityService.parseHours(got.data), source: AIR_SOURCE }) : got;
  }

  /** The service's raw answer, kept for half an hour: → {ok, data} or {ok: false, errors}. */
  async load({ date, until, near }) {
    const errors = AirQualityService.check(date, until);
    if (hasErrors(errors)) return fail(errors);
    const url = AirQualityService.url({ date, until, near });
    const hit = this.cache.get(url);
    if (hit && this.clock() - hit.at < CACHE_MS) return ok({ data: hit.data });
    let data;
    try {
      const response = await this.fetchFn(url);
      data = await response.json();
      if (!response.ok || data.error) return fail({ air: `The air-quality service refused: ${data.reason ?? `HTTP ${response.status}`}.` });
    } catch {
      return fail({ air: "We couldn't reach the air-quality service. Try again in a minute." });
    }
    this.cache.set(url, { at: this.clock(), data });
    return ok({ data });
  }

  /** Dates must be from today to 6 days ahead, in order. */
  static check(date, until) {
    const today = Calendar.today();
    const last = Calendar.addDays(today, AIR_DAYS - 1);
    if (!Calendar.isDate(date)) return { date: "Choose a day, like 2026-12-24." };
    if (!Calendar.isDate(until) || until < date) return { until: "The last day must be on or after the first." };
    if (date < today) return { date: "That day has passed: we only have forecasts." };
    if (date > last) return { date: `Air-quality forecasts only reach ${Calendar.short(last)}.` };
    return {};
  }

  /** The days the service can answer for, trimmed to its 7 days; null when none is left. */
  static within(date, until) {
    const last = Calendar.addDays(Calendar.today(), AIR_DAYS - 1);
    return date > last ? null : { date, until: until > last ? last : until };
  }

  static url({ date, until, near }) {
    const params = new URLSearchParams({
      latitude: near.lat.toFixed(4), longitude: near.lng.toFixed(4), hourly: "us_aqi,pm2_5",
      timezone: "Asia/Ho_Chi_Minh", start_date: date, end_date: until,
    });
    return `${API}?${params}`;
  }

  /** Open-Meteo's hourly columns → one object per hour. */
  static parseHours(data) {
    const h = data.hourly ?? {};
    return (Array.isArray(h.time) ? h.time : []).map((time, i) => {
      const aqi = typeof h.us_aqi?.[i] === "number" ? h.us_aqi[i] : null;
      const pm = h.pm2_5?.[i];
      return { time: String(time).slice(0, 16), usAqi: aqi, level: aqi === null ? "Unknown" : aqiLevel(aqi).level, pm25: typeof pm === "number" ? Math.round(pm) : null };
    });
  }

  /** Open-Meteo's hourly columns → one object per day, the worst hour from 06:00 to 21:00. */
  static parse(data) {
    const h = data.hourly ?? {};
    const times = Array.isArray(h.time) ? h.time : [];
    const byDay = new Map();
    times.forEach((time, i) => {
      const date = String(time).slice(0, 10);
      if (!byDay.has(date)) byDay.set(date, null);
      const hour = Number(String(time).slice(11, 13));
      const aqi = h.us_aqi?.[i];
      if (hour < FIRST_HOUR || hour > LAST_HOUR || typeof aqi !== "number") return;
      const worst = byDay.get(date);
      if (!worst || aqi > worst.usAqi) {
        const pm = h.pm2_5?.[i];
        byDay.set(date, { usAqi: aqi, pm25: typeof pm === "number" ? Math.round(pm) : null, worstHour: String(time).slice(11, 16) });
      }
    });
    return [...byDay].map(([date, worst]) => {
      if (!worst) return { date, usAqi: null, level: "Unknown", advice: "No air-quality values for that day.", pm25: null, worstHour: null };
      const band = aqiLevel(worst.usAqi);
      return { date, usAqi: worst.usAqi, level: band.level, advice: band.advice, pm25: worst.pm25, worstHour: worst.worstHour };
    });
  }
}
