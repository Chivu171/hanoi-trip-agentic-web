import { test } from "node:test";
import assert from "node:assert/strict";
import { dataset } from "./helpers.mjs";
import { Calendar } from "../shared/js/core/calendar.js";
import { AirQualityService, AIR_SOURCE, aqiLevel, AIR_DAYS } from "../shared/js/core/air-quality.js";

// The fixture was saved on Tue 22 Dec 2026: pin that day, so it is inside the 7 days.
Calendar.fixedToday = "2026-12-22";
Calendar.fixedNow = "00:10";

/** A real Open-Meteo air-quality answer for Hà Nội, 22–23 Dec 2026 (CC BY 4.0, CAMS). */
const SAMPLE = dataset("tests/fixtures/open-meteo-air-hanoi.json");

function fakeFetch(body, status = 200) {
  const urls = [];
  const fn = async (url) => {
    urls.push(url);
    return { ok: status === 200, status, json: async () => body };
  };
  return Object.assign(fn, { urls });
}

test("air quality: a real answer becomes one day each, the worst hour from 06:00 to 21:00", async () => {
  const fetchFn = fakeFetch(SAMPLE);
  const result = await new AirQualityService({ fetchFn }).forDays({ date: "2026-12-22", until: "2026-12-23" });
  assert.ok(result.ok);
  assert.equal(result.source, AIR_SOURCE);
  assert.equal(result.days.length, 2);
  const h = SAMPLE.hourly;
  const worst = Math.max(...h.time.map((t, i) => (t.startsWith("2026-12-22") && Number(t.slice(11, 13)) >= 6 && Number(t.slice(11, 13)) <= 21 ? h.us_aqi[i] : 0)));
  assert.equal(result.days[0].usAqi, worst);
  assert.equal(result.days[0].level, aqiLevel(worst).level);
  assert.equal(typeof result.days[0].pm25, "number");
  const url = new URL(fetchFn.urls[0]);
  assert.equal(url.origin + url.pathname, "https://air-quality-api.open-meteo.com/v1/air-quality");
  assert.equal(url.searchParams.get("hourly"), "us_aqi,pm2_5");
  assert.equal(url.searchParams.get("timezone"), "Asia/Ho_Chi_Minh");
  assert.match(AIR_SOURCE.text, /Open-Meteo.*Copernicus Atmosphere Monitoring Service/);
});

test("air quality: US AQI bands at their edges", () => {
  for (const [aqi, level] of [[0, "Good"], [50, "Good"], [51, "Moderate"], [100, "Moderate"], [101, "Unhealthy for sensitive groups"], [150, "Unhealthy for sensitive groups"], [151, "Unhealthy"], [201, "Very unhealthy"], [301, "Hazardous"]]) {
    assert.equal(aqiLevel(aqi).level, level, String(aqi));
  }
  for (const band of [aqiLevel(10), aqiLevel(180)]) assert.ok(!/doctor|medic|diagnos/i.test(band.advice), "no medical claims");
});

test("air quality: 7 days at most; past days and bad ranges are refused before any call", async () => {
  const fetchFn = fakeFetch(SAMPLE);
  const service = new AirQualityService({ fetchFn });
  assert.equal(AIR_DAYS, 7);
  assert.match((await service.forDays({ date: "2026-12-29" })).errors.date, /only reach Mon 28 Dec/);
  assert.match((await service.forDays({ date: "2026-12-21" })).errors.date, /has passed/);
  assert.match((await service.forDays({ date: "2026-12-23", until: "2026-12-22" })).errors.until, /on or after/);
  assert.equal(fetchFn.urls.length, 0);
  assert.deepEqual(AirQualityService.within("2026-12-26", "2027-01-02"), { date: "2026-12-26", until: "2026-12-28" });
  assert.equal(AirQualityService.within("2027-01-01", "2027-01-02"), null);
});

test("air quality: errors in words, a dead network too; a day with no values says so; answers are cached", async () => {
  const refused = await new AirQualityService({ fetchFn: fakeFetch({ error: true, reason: "Bad dates" }, 400) }).forDays({ date: "2026-12-22" });
  assert.match(refused.errors.air, /refused: Bad dates/);
  const dead = await new AirQualityService({ fetchFn: async () => { throw new Error("offline"); } }).forDays({ date: "2026-12-22" });
  assert.match(dead.errors.air, /couldn't reach/);
  const empty = AirQualityService.parse({ hourly: { time: ["2026-12-22T03:00"], us_aqi: [null], pm2_5: [null] } });
  assert.deepEqual([empty[0].usAqi, empty[0].level], [null, "Unknown"]);
  let now = 0;
  const fetchFn = fakeFetch(SAMPLE);
  const service = new AirQualityService({ fetchFn, clock: () => now });
  await service.forDays({ date: "2026-12-22" });
  now += 10 * 60 * 1000;
  await service.forDays({ date: "2026-12-22" });
  assert.equal(fetchFn.urls.length, 1);
});

test("air quality: hour by hour for the plan checks, one call shared with forDays", async () => {
  const fetchFn = fakeFetch(SAMPLE);
  const air = new AirQualityService({ fetchFn });
  const result = await air.hours({ date: "2026-12-22", until: "2026-12-23" });
  assert.ok(result.ok);
  assert.equal(result.source, AIR_SOURCE);
  assert.equal(result.hours.length, SAMPLE.hourly.time.length);
  const i = SAMPLE.hourly.us_aqi.findIndex((v) => typeof v === "number");
  assert.deepEqual(result.hours[i], { time: SAMPLE.hourly.time[i], usAqi: SAMPLE.hourly.us_aqi[i], level: aqiLevel(SAMPLE.hourly.us_aqi[i]).level, pm25: Math.round(SAMPLE.hourly.pm2_5[i]) });
  await air.forDays({ date: "2026-12-22", until: "2026-12-23" });
  assert.equal(fetchFn.urls.length, 1, "the daily view reads the same kept answer");
  const empty = await new AirQualityService({ fetchFn: fakeFetch({ hourly: { time: ["2026-12-22T09:00"], us_aqi: [null], pm2_5: [null] } }) }).hours({ date: "2026-12-22" });
  assert.deepEqual(empty.hours, [{ time: "2026-12-22T09:00", usAqi: null, level: "Unknown", pm25: null }]);
});
