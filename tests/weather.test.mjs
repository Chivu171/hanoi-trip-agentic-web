import { test } from "node:test";
import assert from "node:assert/strict";
import { pinClock, dataset } from "./helpers.mjs";
import { WeatherService, WMO, WEATHER_SOURCE } from "../shared/js/core/weather.js";

await pinClock(); // Thursday 10 Dec 2026: forecasts reach Fri 25 Dec

/** A real Open-Meteo answer for Hà Nội, 17–20 Dec 2026, saved on 17 Dec. */
const SAMPLE = dataset("tests/fixtures/open-meteo-hanoi.json");

/** A fetch that answers with `body` and remembers the URLs asked for. */
function fakeFetch(body, status = 200) {
  const urls = [];
  const fn = async (url) => {
    urls.push(url);
    return { ok: status === 200, status, json: async () => body };
  };
  return Object.assign(fn, { urls });
}

test("weather: a real Open-Meteo answer becomes one plain day per date", async () => {
  const fetchFn = fakeFetch(SAMPLE);
  const result = await new WeatherService({ fetchFn }).forecast({ date: "2026-12-17", until: "2026-12-20" });
  assert.ok(result.ok);
  assert.equal(result.source, WEATHER_SOURCE);
  assert.equal(result.days.length, 4);
  assert.deepEqual(result.days[0], { date: "2026-12-17", code: 51, summary: "Light drizzle", wet: true, tempMin: 12.9, tempMax: 16.7, rainChance: 87, rainMm: 1.2, sunrise: null, sunset: null });
  assert.equal(result.days[3].summary, "Overcast");
  assert.equal(result.days[3].wet, false);
  assert.equal(WeatherService.describe(result.days[0]), "Thu 17 Dec: Light drizzle, 13–17°C, 87% chance of rain");
  const url = new URL(fetchFn.urls[0]);
  assert.equal(url.origin + url.pathname, "https://api.open-meteo.com/v1/forecast");
  assert.equal(url.searchParams.get("start_date"), "2026-12-17");
  assert.equal(url.searchParams.get("end_date"), "2026-12-20");
  assert.equal(url.searchParams.get("timezone"), "Asia/Ho_Chi_Minh");
  assert.equal(url.searchParams.get("latitude"), "21.0287", "Hoàn Kiếm Lake unless told otherwise");
});

test("weather: asking twice within half an hour calls the service once", async () => {
  let now = 0;
  const fetchFn = fakeFetch(SAMPLE);
  const weather = new WeatherService({ fetchFn, clock: () => now });
  await weather.forecast({ date: "2026-12-17", until: "2026-12-20" });
  now = 29 * 60 * 1000;
  await weather.forecast({ date: "2026-12-17", until: "2026-12-20" });
  assert.equal(fetchFn.urls.length, 1);
  now = 31 * 60 * 1000;
  await weather.forecast({ date: "2026-12-17", until: "2026-12-20" });
  assert.equal(fetchFn.urls.length, 2);
});

test("weather: days outside the forecast are refused before any call", async () => {
  const fetchFn = fakeFetch(SAMPLE);
  const weather = new WeatherService({ fetchFn });
  assert.match((await weather.forecast({ date: "2026-12-09" })).errors.date, /passed/);
  assert.match((await weather.forecast({ date: "2026-12-26" })).errors.until, /only reach Fri 25 Dec/);
  assert.ok((await weather.forecast({ date: "24 Dec" })).errors.date);
  assert.ok((await weather.forecast({ date: "2026-12-20", until: "2026-12-18" })).errors.until);
  assert.equal(fetchFn.urls.length, 0);
});

test("weather: the service's errors and a dead network come back as a message", async () => {
  const refused = await new WeatherService({ fetchFn: fakeFetch({ error: true, reason: "Parameter 'start_date' is out of allowed range" }, 400) }).forecast({ date: "2026-12-12" });
  assert.match(refused.errors.weather, /out of allowed range/);
  const offline = await new WeatherService({ fetchFn: async () => { throw new TypeError("fetch failed"); } }).forecast({ date: "2026-12-12" });
  assert.match(offline.errors.weather, /couldn't reach/);
});

test("weather: missing values are null, unknown codes say so", () => {
  const [day] = WeatherService.parse({ daily: { time: ["2026-12-12"], weather_code: [42], temperature_2m_max: [null] } });
  assert.equal(day.summary, "Unknown");
  assert.equal(day.tempMax, null);
  assert.equal(day.rainChance, null);
  assert.equal(WeatherService.describe(day), "Sat 12 Dec: Unknown");
  assert.equal(WMO[95], "Thunderstorm");
  assert.deepEqual(WeatherService.parse({}), []);
});

test("weather: sunrise and sunset come as Hà Nội clock times", async () => {
  // A real answer for 22–25 Dec 2026 with sunrise and sunset, saved on 22 Dec.
  const fetchFn = fakeFetch(dataset("tests/fixtures/open-meteo-hanoi-sun.json"));
  const result = await new WeatherService({ fetchFn }).forecast({ date: "2026-12-22", until: "2026-12-25" });
  assert.deepEqual(result.days.map((d) => [d.date, d.sunrise, d.sunset]), [
    ["2026-12-22", "06:29", "17:20"], ["2026-12-23", "06:30", "17:21"], ["2026-12-24", "06:30", "17:21"], ["2026-12-25", "06:31", "17:22"],
  ]);
  assert.equal(new URL(fetchFn.urls[0]).searchParams.get("daily").split(",").slice(-2).join(), "sunrise,sunset");
});
