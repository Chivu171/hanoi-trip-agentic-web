import { ok, fail, hasErrors } from "./result.js";
import { Calendar } from "./calendar.js";
import { Geo } from "./geo.js";

/** WMO weather codes, as Open-Meteo gives them, in words. `wet` means rain, drizzle, snow or storms. */
export const WMO = {
  0: "Clear sky", 1: "Mainly clear", 2: "Partly cloudy", 3: "Overcast",
  45: "Fog", 48: "Freezing fog",
  51: "Light drizzle", 53: "Drizzle", 55: "Heavy drizzle", 56: "Light freezing drizzle", 57: "Freezing drizzle",
  61: "Light rain", 63: "Rain", 65: "Heavy rain", 66: "Light freezing rain", 67: "Freezing rain",
  71: "Light snow", 73: "Snow", 75: "Heavy snow", 77: "Snow grains",
  80: "Light showers", 81: "Showers", 82: "Violent showers", 85: "Light snow showers", 86: "Snow showers",
  95: "Thunderstorm", 96: "Thunderstorm with light hail", 99: "Thunderstorm with heavy hail",
};

const API = "https://api.open-meteo.com/v1/forecast";
const DAILY = ["weather_code", "temperature_2m_max", "temperature_2m_min", "precipitation_probability_max", "precipitation_sum", "sunrise", "sunset"];
/** Each hour's value is for the hour before it: rain stamped 19:00 fell from 18:00 to 19:00. */
const HOURLY = ["precipitation_probability", "precipitation", "temperature_2m", "weather_code"];
/** Open-Meteo forecasts today and the next 15 days. */
export const FORECAST_DAYS = 16;
const MAX_SPAN = 14;
const CACHE_MS = 30 * 60 * 1000;

export const WEATHER_SOURCE = {
  name: "Open-Meteo", url: "https://open-meteo.com/", license: "CC BY 4.0", text: "Weather data by Open-Meteo.com",
};

/**
 * The daily weather forecast for Hà Nội (or any point), from Open-Meteo: free, no key. The
 * agent's get_weather tool will wrap `forecast`. Answers are kept for half an hour, so asking
 * twice doesn't call the service twice.
 * Day: {date, code, summary, wet, tempMin, tempMax, rainChance, rainMm, sunrise, sunset}; a value
 * the service leaves out is null. Sunrise and sunset are Hà Nội clock times, "06:29".
 */
export class WeatherService {
  constructor({ fetchFn = (...args) => globalThis.fetch(...args), clock = () => Date.now() } = {}) {
    this.fetchFn = fetchFn;
    this.clock = clock;
    this.cache = new Map();
  }

  /** {date, until?, near?: {lat, lng}} → {ok, days, source} or {ok: false, errors}. */
  async forecast({ date, until = date, near = Geo.LAKE } = {}) {
    const errors = WeatherService.check(date, until);
    if (hasErrors(errors)) return fail(errors);
    const got = await this.load(WeatherService.url({ date, until, near }), WeatherService.parse);
    return got.ok ? ok({ days: got.value, source: WEATHER_SOURCE }) : got;
  }

  /**
   * Hour by hour, for the plan checks (plan-risk.js): {date, until?, near?} → {ok, hours, source}.
   * Hour: {time: "2026-12-24T19:00", rainChance, rainMm, temp, code}; a value left out is null.
   */
  async hourly({ date, until = date, near = Geo.LAKE } = {}) {
    const errors = WeatherService.check(date, until);
    if (hasErrors(errors)) return fail(errors);
    const got = await this.load(WeatherService.url({ date, until, near, hourly: true }), WeatherService.parseHours);
    return got.ok ? ok({ hours: got.value, source: WEATHER_SOURCE }) : got;
  }

  /** One call to the service, kept for half an hour: → {ok, value} or {ok: false, errors}. */
  async load(url, parse) {
    const hit = this.cache.get(url);
    if (hit && this.clock() - hit.at < CACHE_MS) return ok({ value: hit.value });
    let data;
    try {
      const response = await this.fetchFn(url);
      data = await response.json();
      if (!response.ok || data.error) return fail({ weather: `The forecast service refused: ${data.reason ?? `HTTP ${response.status}`}.` });
    } catch {
      return fail({ weather: "We couldn't reach the forecast service. Try again in a minute." });
    }
    const value = parse(data);
    this.cache.set(url, { at: this.clock(), value });
    return ok({ value });
  }

  /** Dates must be from today to 15 days ahead, in order, at most two weeks at once. */
  static check(date, until) {
    const today = Calendar.today();
    const last = Calendar.addDays(today, FORECAST_DAYS - 1);
    if (!Calendar.isDate(date)) return { date: "Choose a day, like 2026-12-24." };
    if (!Calendar.isDate(until) || until < date) return { until: "The last day must be on or after the first." };
    if (date < today) return { date: "That day has passed: we only have forecasts." };
    if (until > last) return { until: `Forecasts only reach ${Calendar.short(last)}. Ask again closer to the day.` };
    if (Calendar.daysBetween(date, until) > MAX_SPAN) return { until: "Ask for two weeks at most." };
    return {};
  }

  static url({ date, until, near, hourly = false }) {
    const params = new URLSearchParams({
      latitude: near.lat.toFixed(4), longitude: near.lng.toFixed(4), ...(hourly ? { hourly: HOURLY.join(",") } : { daily: DAILY.join(",") }),
      timezone: "Asia/Ho_Chi_Minh", start_date: date, end_date: until,
    });
    return `${API}?${params}`;
  }

  /** Open-Meteo's columns → one object per day. */
  static parse(data) {
    const d = data.daily ?? {};
    const value = (column, i) => (Array.isArray(d[column]) && typeof d[column][i] === "number" ? d[column][i] : null);
    // "2026-12-22T06:29" → "06:29": the times are already in the asked time zone.
    const clock = (column, i) => (Array.isArray(d[column]) && /T\d{2}:\d{2}/.test(d[column][i] ?? "") ? d[column][i].slice(11, 16) : null);
    return (d.time ?? []).map((date, i) => {
      const code = value("weather_code", i);
      return {
        date, code, summary: WMO[code] ?? "Unknown", wet: code !== null && code >= 51,
        tempMin: value("temperature_2m_min", i), tempMax: value("temperature_2m_max", i),
        rainChance: value("precipitation_probability_max", i), rainMm: value("precipitation_sum", i),
        sunrise: clock("sunrise", i), sunset: clock("sunset", i),
      };
    });
  }

  /** Open-Meteo's hourly columns → one object per hour. */
  static parseHours(data) {
    const h = data.hourly ?? {};
    const value = (column, i) => (Array.isArray(h[column]) && typeof h[column][i] === "number" ? h[column][i] : null);
    return (Array.isArray(h.time) ? h.time : []).map((time, i) => ({
      time: String(time).slice(0, 16),
      rainChance: value("precipitation_probability", i), rainMm: value("precipitation", i),
      temp: value("temperature_2m", i), code: value("weather_code", i),
    }));
  }

  /** "Thu 17 Dec: Light drizzle, 13–17°C, 87% chance of rain" */
  static describe(day) {
    const round = (n) => Math.round(n);
    const temp = day.tempMin !== null && day.tempMax !== null ? `${round(day.tempMin)}–${round(day.tempMax)}°C` : null;
    const rain = day.rainChance !== null ? `${day.rainChance}% chance of rain` : null;
    return `${Calendar.short(day.date)}: ${[day.summary, temp, rain].filter(Boolean).join(", ")}`;
  }
}
