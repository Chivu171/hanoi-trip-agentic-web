// The living itinerary (docs/living-itinerary.md): the page's plan checks with fixed forecasts,
// the banner's words and the prefilled message, Hanoi Events' holidays, the filters the agents
// use and the data they read. No network, a pinned clock.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Calendar } from "../shared/js/core/calendar.js";
import { PlanRisk, RAIN_CHANCE, RAIN_MM, AQI_LIMIT, COLD_MEAN } from "../shared/js/core/plan-risk.js";
import { RiskText, PREFILL_MAX } from "../shared/js/core/risk-text.js";
import { PlanWatch } from "../shared/js/core/plan-watch.js";
import { HolidaySource } from "../shared/js/core/holiday-source.js";
import { WeatherService } from "../shared/js/core/weather.js";
import { AirQualityService } from "../shared/js/core/air-quality.js";
import { GUEST } from "./helpers.mjs";

// Thursday 24 Dec 2026, 15:00 in Hà Nội.
Calendar.fixedToday = "2026-12-24";
Calendar.fixedNow = "15:00";
const NOW = { date: "2026-12-24", time: "15:00" };
const DAYS = ["2026-12-24", "2026-12-25", "2026-12-26"];

/**
 * Open-Meteo-shaped hourly answers for 24–26 Dec. `wet`: [from, to, chance, mm] by hour stamp;
 * `aqi`: [from, to, value]; `temp`: every hour's temperature.
 */
function forecast({ wet = null, aqi = null, temp = 17 } = {}) {
  const time = [], chance = [], mm = [], temps = [], codes = [], us = [], pm = [];
  for (const date of DAYS) {
    for (let h = 0; h < 24; h++) {
      const stamp = `${date}T${String(h).padStart(2, "0")}:00`;
      const inWet = wet && date === wet[0].slice(0, 10) && stamp >= wet[0] && stamp <= wet[1];
      const inAqi = aqi && date === aqi[0].slice(0, 10) && stamp >= aqi[0] && stamp <= aqi[1];
      time.push(stamp);
      chance.push(inWet ? wet[2] : 10);
      mm.push(inWet ? wet[3] : 0);
      temps.push(typeof temp === "function" ? temp(date, h) : temp);
      codes.push(inWet ? 63 : 3);
      us.push(inAqi ? aqi[2] : 90);
      pm.push(inAqi ? 98 : 30);
    }
  }
  return {
    weather: { hourly: { time, precipitation_probability: chance, precipitation: mm, temperature_2m: temps, weather_code: codes } },
    air: { hourly: { time, us_aqi: us, pm2_5: pm } },
  };
}

/** Hourly arrays the way the services return them. */
function hoursOf(answer) {
  return { hours: WeatherService.parseHours(answer.weather), air: AirQualityService.parseHours(answer.air) };
}

const STALL = { id: "osm-node-9931517984", site: "eats", kind: "meal", name: "Bánh Mỳ Patê", area: "Old Quarter", date: "2026-12-24", start: "19:00", end: "20:00", weather: true, closed: null };
const CAFE = { ...STALL, id: "osm-node-1", name: "Cộng Cà Phê", weather: false };
const TOUR = { id: "HF-ABC123", site: "tours", kind: "tour", name: "Old Quarter Street Food Night", where: "Corner of Hàng Bạc and Mã Mây", date: "2026-12-24", start: "18:00", end: "21:00", weather: true, closed: null };
const PUPPETS = { ...TOUR, id: "HF-PUP", name: "Water Puppets & Dinner", weather: false };
const HALF_DAY = { ...TOUR, id: "HF-IMP", name: "Imperial Hà Nội Half Day", date: "2026-12-25", start: "07:45", end: "12:15" };
const STAY = { id: "HS-XYZ", site: "stays", kind: "stay", name: "Lantern Lane House", area: "Old Quarter", date: "2026-12-25", start: "14:00", end: "21:00", weather: true, closed: null };

const NEW_YEAR = {
  ok: true, publicHoliday: true, from: "Hanoi Events",
  holidays: [{ name: "New Year's Day (public holiday)", nameVi: "Tết Dương lịch", closes: "Government offices and banks are closed Fri 1 – Sun 3 Jan. Sights, shops and restaurants set their own hours: check before going." }],
};

test("living: rain at 19:00 on a street stall gives one reason with its numbers", () => {
  const { hours, air } = hoursOf(forecast({ wet: ["2026-12-24T17:00", "2026-12-24T22:00", 85, 3.2] }));
  const result = PlanRisk.check({ items: [STALL], hours, air, now: NOW });
  assert.equal(result.risks.length, 1);
  assert.deepEqual(result.risks[0].reasons, [{ type: "rain", chance: 85, mm: 3.2, at: "19:00", heavy: false, source: "Open-Meteo" }]);
  const shown = RiskText.item(result.risks[0], NOW);
  assert.deepEqual(shown, { title: "Dinner at Bánh Mỳ Patê", when: "tonight 19:00", lines: ["Rain likely: 85% chance, 3.2 mm around 19:00 (Open-Meteo)."] });
  assert.equal(RiskText.prefill(result.risks[0], NOW, "en-GB"),
    "My dinner at Bánh Mỳ Patê (Old Quarter) tonight 19:00 may get rain: 85% chance, 3.2 mm around 19:00. Find me a place nearby that is not a street stall, open then, and an indoor sight near it from Hanoi Footsteps.");
});

test("living: the wettest hour is named, heavy rain says so, drizzle never raises a banner", () => {
  const heavy = WeatherService.parseHours(forecast({ wet: ["2026-12-24T20:00", "2026-12-24T20:00", 95, 9.1] }).weather);
  const reason = PlanRisk.check({ items: [STALL], hours: heavy, air: [], now: NOW }).risks[0].reasons[0];
  assert.deepEqual([reason.at, reason.heavy], ["20:00", true]);
  assert.match(RiskText.reason(reason), /^Heavy rain likely: 95% chance, 9.1 mm around 20:00/);
  // Winter drizzle: a high chance of a trace of rain.
  const drizzle = WeatherService.parseHours(forecast({ wet: ["2026-12-24T17:00", "2026-12-24T22:00", 90, 0.2] }).weather);
  assert.deepEqual(PlanRisk.check({ items: [STALL], hours: drizzle, air: [], now: NOW }).risks, []);
  // Both conditions: plenty of rain at a low chance is not "likely".
  const unlikely = WeatherService.parseHours(forecast({ wet: ["2026-12-24T17:00", "2026-12-24T22:00", RAIN_CHANCE - 1, 4] }).weather);
  assert.deepEqual(PlanRisk.check({ items: [STALL], hours: unlikely, air: [], now: NOW }).risks, []);
  assert.deepEqual([RAIN_CHANCE, RAIN_MM], [60, 0.5]);
  // Rain only after the meal ends (stamps 19:00 and 20:00 are covered, 21:00 is not).
  const later = WeatherService.parseHours(forecast({ wet: ["2026-12-24T21:00", "2026-12-24T22:00", 85, 3.2] }).weather);
  assert.deepEqual(PlanRisk.check({ items: [STALL], hours: later, air: [], now: NOW }).risks, []);
});

test("living: US AQI 180 on an outdoor tour gives the air reason with band and PM2.5", () => {
  const { hours, air } = hoursOf(forecast({ aqi: ["2026-12-25T07:00", "2026-12-25T12:00", 180] }));
  const result = PlanRisk.check({ items: [HALF_DAY], hours, air, now: NOW });
  const [reason] = result.risks[0].reasons;
  assert.deepEqual(reason, { type: "air", aqi: 180, level: "Unhealthy", pm25: 98, at: "07:00", source: "Open-Meteo, CAMS" }, "the first worst hour: 06:00–07:00, getting there");
  assert.equal(RiskText.reason(reason), "Air unhealthy: US AQI 180 at 07:00, PM2.5 98 µg/m³ (Open-Meteo, CAMS).");
  assert.equal(RiskText.when(HALF_DAY, NOW), "tomorrow 07:45");
  assert.match(RiskText.prefill(result.risks[0], NOW), /^My tour Imperial Hà Nội Half Day tomorrow 07:45 \(meets at Corner of Hàng Bạc and Mã Mây\) may have unhealthy air: US AQI 180 at 07:00\. Suggest an indoor option/);
  // 150 itself is not over the limit.
  const edge = hoursOf(forecast({ aqi: ["2026-12-25T07:00", "2026-12-25T12:00", AQI_LIMIT] }));
  assert.deepEqual(PlanRisk.check({ items: [HALF_DAY], ...edge, now: NOW }).risks, []);
});

test("living: a holiday closure, in both shapes of Hanoi Events' day_info", () => {
  const item = { ...CAFE, date: "2027-01-01", start: "12:00", end: "13:00" };
  const now = { date: "2026-12-31", time: "20:00" };
  // Today's shape: what closes in words, no places: "check before going".
  const words = PlanRisk.check({ items: [item], hours: [], air: [], days: { "2027-01-01": NEW_YEAR }, now });
  const [reason] = words.risks[0].reasons;
  assert.equal(reason.closedHere, false);
  assert.equal(RiskText.reason(reason), "Fri 1 Jan is a public holiday (New Year's Day): Government offices and banks are closed Fri 1 – Sun 3 Jan. Sights, shops and restaurants set their own hours: check before going. (Hanoi Events)");
  assert.match(RiskText.prefill(words.risks[0], now), /falls on a public holiday \(New Year's Day\), when places may set their own hours\. Find me a place nearby that is open then\.$/);
  assert.match(RiskText.prefill(words.risks[0], now, "vi"), /rơi vào ngày lễ \(Tết Dương lịch\)/);
  // A record that lists the place: closed, per Hanoi Events.
  const listed = { ...NEW_YEAR, holidays: [{ ...NEW_YEAR.holidays[0], places: ["Cộng Cà Phê"] }] };
  const closed = PlanRisk.check({ items: [item], hours: [], air: [], days: { "2027-01-01": listed }, now });
  assert.equal(closed.risks[0].reasons[0].closedHere, true);
  assert.equal(RiskText.reason(closed.risks[0].reasons[0]), "Closed for New Year's Day (per Hanoi Events).");
  // A day note (25/12 is not a public holiday) is no reason.
  const note = { ok: true, publicHoliday: false, holidays: [], notes: [{ name: "Christmas" }] };
  assert.deepEqual(PlanRisk.check({ items: [{ ...item, date: "2026-12-25" }], hours: [], air: [], days: { "2026-12-25": note }, now: NOW }).risks, []);
});

test("living: nothing at risk gives no banner; indoor and unknown places in the rain neither", () => {
  const dry = hoursOf(forecast());
  assert.deepEqual(PlanRisk.check({ items: [STALL, TOUR, STAY], ...dry, now: NOW }).risks, []);
  const wet = hoursOf(forecast({ wet: ["2026-12-24T17:00", "2026-12-24T22:00", 85, 3.2] }));
  assert.deepEqual(PlanRisk.check({ items: [CAFE, PUPPETS], ...wet, now: NOW }).risks, [], "an unknown-setting eatery and an indoor tour");
});

test("living: items outside 48 hours, already past or without a time are left out of the weather", () => {
  const wet = hoursOf(forecast({ wet: ["2026-12-24T00:00", "2026-12-24T23:00", 85, 3.2] }));
  const past = { ...STALL, start: "12:00", end: "13:00" };
  const far = { ...STALL, date: "2026-12-26", start: "16:00", end: "17:00" }; // 49 h from now
  const edge = { ...STALL, date: "2026-12-26", start: "15:00", end: "16:00" }; // exactly 48 h
  assert.deepEqual(PlanRisk.due([past, far, edge, STALL], NOW).map((i) => i.start), ["19:00", "15:00"]);
  assert.equal(PlanRisk.check({ items: [past, far], ...wet, now: NOW }).due.length, 0);
  // No time saved: no weather (a banner must name an hour), but closure still checked.
  const untimed = { ...STALL, start: null, end: null };
  assert.deepEqual(PlanRisk.check({ items: [untimed], ...wet, now: NOW }).risks, []);
  const shut = { ...untimed, closed: { hours: "Closed", source: "OpenStreetMap" } };
  const [risk] = PlanRisk.check({ items: [shut], ...wet, now: NOW }).risks;
  assert.deepEqual(RiskText.item(risk, NOW), { title: "Bánh Mỳ Patê (no time saved)", when: "today", lines: ["Closed that day (hours from OpenStreetMap)."] });
});

test("living: the place's own hours, known closed, are a reason; unknown hours never are", () => {
  const item = { ...CAFE, start: "22:30", end: "23:30", closed: { hours: "10:30–21:30", source: "OpenStreetMap" } };
  const [risk] = PlanRisk.check({ items: [item], hours: [], air: [], now: NOW }).risks;
  assert.equal(RiskText.reason(risk.reasons[0]), "Closed at that time: open 10:30–21:30 that day (hours from OpenStreetMap).");
  assert.match(RiskText.prefill(risk, NOW), /may be closed then: open 10:30–21:30 that day\. Find me a place nearby that is open then\.$/);
  assert.deepEqual(PlanRisk.check({ items: [CAFE], hours: [], air: [], now: NOW }).risks, []);
});

test("living: a very cold day (rét hại, mean 13 °C or less) on an outdoor item", () => {
  const cold = hoursOf(forecast({ temp: (date, h) => (date === "2026-12-25" ? 9 + (h > 12 ? 6 : 0) : 17) }));
  const [risk] = PlanRisk.check({ items: [STAY], ...cold, now: NOW }).risks;
  assert.deepEqual(risk.reasons, [{ type: "cold", mean: 12, low: 9, source: "Open-Meteo" }]);
  assert.equal(RiskText.reason(risk.reasons[0]), "Very cold day: mean 12 °C, low 9 °C (Open-Meteo).");
  assert.equal(COLD_MEAN, 13);
  const chilly = hoursOf(forecast({ temp: 14 })); // rét đậm only
  assert.deepEqual(PlanRisk.check({ items: [STAY], ...chilly, now: NOW }).risks, []);
});

test("living: a Stays check-in day is checked from check-in to 21:00", () => {
  const evening = hoursOf(forecast({ wet: ["2026-12-25T20:00", "2026-12-25T21:00", 80, 2] }));
  const [risk] = PlanRisk.check({ items: [STAY], ...evening, now: NOW }).risks;
  assert.equal(risk.reasons[0].at, "20:00");
  assert.equal(RiskText.title(STAY), "Check-in at Lantern Lane House");
  assert.equal(RiskText.prefill(risk, NOW),
    "My check-in day at Lantern Lane House (Old Quarter), tomorrow from 14:00, may get rain: 80% chance, 2 mm around 20:00. What indoor things can I do near the homestay that evening?");
  const late = hoursOf(forecast({ wet: ["2026-12-25T23:00", "2026-12-25T23:00", 80, 2] }));
  assert.deepEqual(PlanRisk.check({ items: [STAY], ...late, now: NOW }).risks, []);
});

test("living: the forecast service down (throws, HTTP 500) gives no weather reason, says so, still checks closures", async () => {
  const shut = { ...CAFE, start: "22:30", end: "23:30", closed: { hours: "10:30–21:30", source: "OpenStreetMap" } };
  for (const fetchFn of [async () => { throw new Error("offline"); }, async () => ({ ok: false, status: 500, json: async () => ({}) })]) {
    const watch = new PlanWatch({
      items: async () => [STALL, shut], now: () => NOW,
      weather: new WeatherService({ fetchFn }), air: new AirQualityService({ fetchFn }),
    });
    const result = await watch.run();
    assert.deepEqual(result.down, ["weather", "air"]);
    assert.equal(result.weatherChecked, false);
    assert.deepEqual(result.risks.map((r) => r.reasons.map((x) => x.type)), [["closed"]]);
  }
});

test("living: nothing due in 48 hours makes no outside call at all", async () => {
  const calls = [];
  const fetchFn = async (url) => { calls.push(url); return { ok: true, status: 200, json: async () => ({}) }; };
  const holidays = { days: async () => { calls.push("events"); return {}; } };
  const watch = new PlanWatch({ items: async () => [{ ...STALL, date: "2026-12-30" }], now: () => NOW, weather: new WeatherService({ fetchFn }), air: new AirQualityService({ fetchFn }), holidays });
  assert.deepEqual((await watch.run()).risks, []);
  assert.deepEqual(calls, []);
});

test("living: the watch asks for the city point and the same three days, whatever the plan", async () => {
  const answer = forecast({ wet: ["2026-12-24T17:00", "2026-12-24T22:00", 85, 3.2] });
  const urls = [];
  const fetchFn = async (url) => { urls.push(url); return { ok: true, status: 200, json: async () => (url.includes("air-quality") ? answer.air : answer.weather) }; };
  const asked = [];
  const holidays = { days: async (dates) => { asked.push(dates); return {}; } };
  const results = [];
  const watch = new PlanWatch({ items: async () => [STALL], now: () => NOW, weather: new WeatherService({ fetchFn }), air: new AirQualityService({ fetchFn }), holidays, onResult: (r) => results.push(r) });
  await watch.run();
  assert.equal(results[0].risks.length, 1);
  assert.deepEqual(asked, [DAYS]);
  for (const url of urls.map((u) => new URL(u))) {
    assert.deepEqual([url.searchParams.get("latitude"), url.searchParams.get("longitude")], ["21.0287", "105.8524"], "Hoàn Kiếm Lake, never the place");
    assert.deepEqual([url.searchParams.get("start_date"), url.searchParams.get("end_date")], ["2026-12-24", "2026-12-26"]);
  }
  await watch.run();
  assert.equal(urls.length, 2, "a second check within half an hour reuses the answers");
});

test("living: Hanoi Events through the directory's members.json, in a hidden frame, three fixed days", async () => {
  const calls = [];
  class FakeClient {
    constructor(url) { this.url = url; calls.push(["new", url]); }
    async connect(popup) { calls.push(["connect", popup]); }
    async request(type, payload) { assert.equal(typeof payload.requestId, "string", "the bridge refuses an execute without one"); calls.push([type, payload.name, payload.args.date]); return payload.args.date === "2027-01-01" ? NEW_YEAR : { ok: true, publicHoliday: false, holidays: [] }; }
    dispose() { calls.push(["dispose"]); }
  }
  const files = {
    "http://localhost:8000/members.json": { members: [{ name: "Hanoi Stays", network: "hanoi_stays", dev: "http://localhost:8001" }, { name: "Hanoi Events", network: "hanoi_events", shares: ["day_info"], dev: "http://127.0.0.1:8004", deployed: "https://events.example" }] },
    "http://127.0.0.1:8004/agent-manifest.json": { brand: "Hanoi Events Assistant", actions: { bridge: "./bridge/action-bridge.html" } },
  };
  const fetchFn = async (url) => (files[url] ? { ok: true, json: async () => files[url] } : { ok: false, status: 404 });
  const source = new HolidaySource({ Client: FakeClient, fetchFn, location: { hostname: "[::1]" } });
  const days = await source.days(["2026-12-31", "2027-01-01", "2027-01-02"]);
  assert.deepEqual(Object.keys(days), ["2026-12-31", "2027-01-01", "2027-01-02"]);
  assert.equal(days["2027-01-01"].publicHoliday, true);
  assert.equal(days["2027-01-01"].from, "Hanoi Events", "the source is the member's own name");
  assert.deepEqual(calls, [
    ["new", "http://127.0.0.1:8004/bridge/action-bridge.html"], ["connect", false],
    ["execute", "day_info", "2026-12-31"], ["execute", "day_info", "2027-01-01"], ["execute", "day_info", "2027-01-02"], ["dispose"],
  ], "a hidden frame (connect(false)), never a window");
  await source.days(["2026-12-31"]);
  assert.equal(calls.length, 6, "kept for half an hour");
});

test("living: Hanoi Events unreachable, absent or slow gives no holiday claim", async () => {
  const down = new HolidaySource({ Client: class {}, fetchFn: async () => { throw new Error("offline"); }, location: { hostname: "localhost" } });
  assert.deepEqual(await down.days(DAYS), {});
  const noMember = new HolidaySource({ Client: class {}, fetchFn: async () => ({ ok: true, json: async () => ({ members: [{ name: "Hanoi Eats", network: "hanoi_eats", dev: "http://[::1]:8003" }] }) }), location: { hostname: "localhost" } });
  assert.deepEqual(await noMember.days(DAYS), {});
  let disposed = false;
  class Slow { async connect() { await new Promise(() => {}); } dispose() { disposed = true; } }
  const files = { members: { members: [{ name: "Hanoi Events", shares: ["day_info"], dev: "http://127.0.0.1:8004" }] }, manifest: {} };
  const slow = new HolidaySource({ Client: Slow, timeoutMs: 20, location: { hostname: "localhost" }, fetchFn: async (url) => ({ ok: true, json: async () => (url.endsWith("members.json") ? files.members : files.manifest) }) });
  assert.deepEqual(await slow.days(DAYS), {});
  assert.ok(disposed, "the frame is removed");
  // And the check itself: no days, no holiday reason.
  const item = { ...CAFE, date: "2026-12-25", start: "12:00", end: "13:00" };
  assert.deepEqual(PlanRisk.check({ items: [item], hours: [], air: [], days: {}, now: NOW }).risks, []);
});

test("living: the prefilled message: Vietnamese when asked, short, never contact data or codes", () => {
  const { hours, air } = hoursOf(forecast({ wet: ["2026-12-24T17:00", "2026-12-24T22:00", 85, 3.2], aqi: ["2026-12-24T17:00", "2026-12-24T22:00", 210] }));
  const stallRisk = PlanRisk.check({ items: [STALL], hours, air, now: NOW }).risks[0];
  assert.equal(RiskText.prefill(stallRisk, NOW, "vi-VN"),
    "Bữa tối của tôi ở Bánh Mỳ Patê (Old Quarter) tối nay 19:00 có thể gặp mưa: khả năng 85%, 3.2 mm khoảng 19:00 và có thể gặp không khí xấu: US AQI 210 lúc 19:00. Tìm giúp tôi một quán gần đó không phải quán vỉa hè, mở lúc đó, và một điểm tham quan trong nhà gần đó từ Hanoi Footsteps.");
  // Long names in every site, every reason: always within one chat line.
  const long = "Nhà Hàng Ẩm Thực Truyền Thống Phố Cổ Hà Nội Ba Miền Đặc Sản";
  const items = [{ ...STALL, name: long, area: "Hoàn Kiếm Lake" }, { ...TOUR, name: long, where: long }, { ...STAY, name: long, start: "18:00", date: "2026-12-24" }];
  const cold = forecast({ wet: ["2026-12-24T17:00", "2026-12-24T23:00", 85, 3.2], aqi: ["2026-12-24T17:00", "2026-12-24T23:00", 210], temp: 10 });
  const all = PlanRisk.check({ items: items.map((i) => ({ ...i, closed: { hours: "10:30–21:30", source: "OpenStreetMap" } })), ...hoursOf(cold), days: { "2026-12-24": NEW_YEAR }, now: NOW });
  assert.equal(all.risks.length, 3);
  for (const risk of all.risks) {
    for (const lang of ["en", "vi"]) {
      const text = RiskText.prefill(risk, NOW, lang);
      assert.ok(text.length <= PREFILL_MAX, `${text.length}: ${text}`);
      for (const secret of [GUEST.firstName, GUEST.lastName, GUEST.email, GUEST.phone, "HF-", "HS-", "@"]) assert.ok(!text.includes(secret), `${secret} in ${text}`);
    }
  }
});

test("living: a risk's key changes when its reason or numbers change (for Hide)", () => {
  const a = hoursOf(forecast({ wet: ["2026-12-24T17:00", "2026-12-24T22:00", 85, 3.2] }));
  const b = hoursOf(forecast({ wet: ["2026-12-24T17:00", "2026-12-24T22:00", 90, 4.1] }));
  const key = (h) => PlanRisk.key(PlanRisk.check({ items: [STALL], ...h, now: NOW }).risks[0]);
  assert.equal(key(a), key(a));
  assert.notEqual(key(a), key(b));
});

test("living: no semicolons in the design doc's sequence diagram messages", () => {
  const doc = readFileSync(new URL("../docs/living-itinerary.md", import.meta.url), "utf8");
  const blocks = [...doc.matchAll(/```mermaid\n(sequenceDiagram[\s\S]*?)```/g)].map((m) => m[1]);
  assert.ok(blocks.length >= 2);
  for (const line of blocks.join("\n").split("\n").filter((l) => /->>|-->>|->|-->/.test(l))) assert.ok(!line.includes(";"), line);
});

test("living: the holiday member is named only in members.json (\"shares\": [\"day_info\"]), checked like the rest", async () => {
  const { problems } = await import("../sites/hub/js/domain/members.js");
  const file = JSON.parse(readFileSync(new URL("../sites/hub/members.json", import.meta.url), "utf8"));
  assert.deepEqual(problems(file), []);
  assert.deepEqual(file.members.filter((m) => m.shares?.includes("day_info")).map((m) => m.name), ["Hanoi Events"]);
  const bad = structuredClone(file);
  bad.members[0].shares = "day_info";
  assert.ok(problems(bad).some((p) => /shares must be a list/.test(p)));
});

// ── The page: items, banner, button, stub ─────────────────────────────────────────────────

const EATERIES = JSON.parse(readFileSync(new URL("../sites/eats/data/eateries.json", import.meta.url), "utf8")).items;
const TOURS = JSON.parse(readFileSync(new URL("../sites/tours/data/tours.json", import.meta.url), "utf8")).items;
const HOMESTAYS = JSON.parse(readFileSync(new URL("../sites/stays/data/homestays.json", import.meta.url), "utf8")).items;
const repo = (items) => ({ byId: (id) => items.find((i) => i.id === id) ?? null });

test("living: each site's saved items become plan items; weather only where it matters", async () => {
  const { eatsItems } = await import("../sites/eats/js/living/eats-items.js");
  const { tourItems } = await import("../sites/tours/js/living/tour-items.js");
  const { stayItems } = await import("../sites/stays/js/living/stay-items.js");
  const stall = EATERIES.find((e) => e.name === "Bánh Mỳ Patê");
  const shut = EATERIES.find((e) => e.hours && e.hours.thu?.length && e.hours.thu.every(([, close]) => close <= "21:00" && close > "12:00") && !e.setting);
  const entries = [
    { eateryId: stall.id, name: stall.name, area: stall.area, date: "2026-12-24", time: "19:00" },
    { eateryId: shut.id, name: shut.name, area: shut.area, date: "2026-12-24", time: "22:30" },
  ];
  const service = { eateries: repo(EATERIES), savedPlaces: () => ({ entries }), entryStatus: (e) => (e.eateryId === shut.id ? { open: false, hours: "08:00–21:00" } : { open: null, hours: null }) };
  const [a, b] = eatsItems(service);
  assert.deepEqual([a.weather, a.start, a.end, a.closed], [true, "19:00", "20:00", null]);
  assert.deepEqual([b.weather, b.end, b.closed], [false, "23:30", { hours: "08:00–21:00", source: "OpenStreetMap" }]);
  const record = { code: "HF-ABC123", status: "pending", item: { tourId: "street-food-night", tourName: "Old Quarter Street Food Night", date: "2026-12-24", start: "18:00", meetingPoint: "Corner of Hàng Bạc and Mã Mây" } };
  const puppets = { code: "HF-PUP111", status: "confirmed", item: { ...record.item, tourId: "puppets-and-dinner", tourName: "Water Puppets & Dinner" } };
  const [walk, show] = tourItems({ holding: () => [record, puppets] }, repo(TOURS));
  assert.deepEqual([walk.end, walk.weather, show.weather], ["21:00", true, false]);
  const stay = { code: "HS-XYZ999", status: "pending", item: { listingId: "lantern-lane", listingName: "Lantern Lane House", checkIn: "2026-12-25", checkOut: "2026-12-27" } };
  const [arrival] = stayItems({ holding: () => [stay] }, repo(HOMESTAYS));
  assert.deepEqual([arrival.date, arrival.start, arrival.end, arrival.area, arrival.weather], ["2026-12-25", "14:00", "21:00", "Old Quarter", true]);
  // The demo, end to end on the data: the street stall at 19:00 in the evening rain.
  const { hours, air } = hoursOf(forecast({ wet: ["2026-12-24T17:00", "2026-12-24T22:00", 85, 3.2] }));
  const result = PlanRisk.check({ items: [a, b, walk, show, arrival], hours, air, now: NOW });
  assert.deepEqual(result.risks.map((r) => [r.item.name, r.reasons.map((x) => x.type)]), [
    ["Old Quarter Street Food Night", ["rain"]], ["Bánh Mỳ Patê", ["rain"]], [shut.name, ["closed"]],
  ], "the indoor show is dry; the check-in is tomorrow, when this forecast has no rain");
});

test("living: the banner shows three items, soonest first, 'and N more', Hide until the reason changes, and a muted line", async () => {
  const { RiskBanner, SHOWN } = await import("../shared/js/ui/risk-banner.js");
  const { hours, air } = hoursOf(forecast({ wet: ["2026-12-24T17:00", "2026-12-24T22:00", 85, 3.2] }));
  const items = [STALL, TOUR, { ...STALL, id: "b", start: "21:00", end: "22:00" }, { ...STALL, id: "c", start: "17:00", end: "18:00" }];
  const result = { ...PlanRisk.check({ items, hours, air, now: NOW }), down: [] };
  const view = RiskBanner.view(result, NOW);
  assert.equal(SHOWN, 3);
  assert.deepEqual(view.items.map((i) => i.when), ["tonight 17:00", "tonight 18:00", "tonight 19:00"]);
  assert.equal(view.more, 1);
  assert.equal(view.muted, "");
  assert.match(view.items[2].prefill, /^My dinner at Bánh Mỳ Patê/);
  // Hidden: gone; a new reason (other numbers) brings it back.
  const hidden = new Set([view.items[0].key]);
  assert.equal(RiskBanner.view(result, NOW, { hidden }).items.length, 3);
  assert.equal(RiskBanner.view(result, NOW, { hidden }).more, 0);
  const wetter = { ...PlanRisk.check({ items, ...hoursOf(forecast({ wet: ["2026-12-24T17:00", "2026-12-24T22:00", 95, 6] })), now: NOW }), down: [] };
  assert.equal(RiskBanner.view(wetter, NOW, { hidden }).more, 1);
  assert.equal(RiskBanner.view({ risks: [], down: ["weather", "air"] }, NOW).muted, "Couldn't check the weather and air quality just now; trying again in 30 minutes.");
  assert.equal(RiskBanner.view({ risks: [], down: ["weather"] }, NOW).muted, "Couldn't check the weather just now; trying again in 30 minutes.");
  assert.equal(RiskBanner.view(result, NOW, { lang: "vi" }).items[2].prefill.slice(0, 9), "Bữa tối c");
});

test("living: 'Ask for options' fills the chat box and never sends; no chat box, no harm", async () => {
  const { RiskBanner } = await import("../shared/js/ui/risk-banner.js");
  const events = [];
  const input = { value: "", dispatchEvent: (e) => events.push(e.type), scrollIntoView: () => events.push("scroll"), focus: () => events.push("focus") };
  const doc = { getElementById: (id) => (id === "ns-input" ? input : null) };
  assert.equal(RiskBanner.ask(doc, "My dinner at Bánh Mỳ Patê may get rain."), true);
  assert.equal(input.value, "My dinner at Bánh Mỳ Patê may get rain.");
  assert.deepEqual(events, ["input", "scroll", "focus"], "no submit, no click on Send");
  assert.equal(RiskBanner.ask({ getElementById: () => null }, "x"), false);
  const source = readFileSync(new URL("../shared/js/ui/risk-banner.js", import.meta.url), "utf8");
  assert.doesNotMatch(source, /\.click\(|submit|requestSubmit|keydown|Enter/, "the banner never sends a message");
  for (const forbidden of [/savePlace|removePlace|\.put\(|\.remove\(|cancel\(|\.add\(\{/]) {
    for (const file of ["shared/js/ui/risk-banner.js", "shared/js/core/plan-watch.js", "sites/eats/js/living/eats-items.js", "sites/tours/js/living/tour-items.js", "sites/stays/js/living/stay-items.js"]) {
      assert.doesNotMatch(readFileSync(new URL(`../${file}`, import.meta.url), "utf8"), forbidden, `${file} changes nothing`);
    }
  }
});

test("living: the forecast stub is dev only: outside sites/, injected only with LIVING_FORECAST", async () => {
  const { withForecastStub, STUB_PATH, SCENARIOS } = await import("../scripts/serve.mjs");
  const page = "<!doctype html><html><head><meta charset=\"utf-8\"></head><body></body></html>";
  assert.equal(withForecastStub("/index.html", page, null), page);
  assert.equal(withForecastStub("/index.html", page, ""), page);
  const served = withForecastStub("/index.html", page, "evening-rain");
  assert.match(served, new RegExp(`<head>\\n<script src="${STUB_PATH}" data-scenario="evening-rain"></script><meta`));
  assert.equal(withForecastStub("/data/eateries.json", "{}", "evening-rain"), "{}", "only pages");
  assert.throws(() => withForecastStub("/", page, "monsoon"), /unknown scenario/);
  assert.deepEqual(SCENARIOS, ["evening-rain", "dry"]);
  const { execSync } = await import("node:child_process");
  const hits = execSync("grep -rl 'forecast-stub\\|LIVING_FORECAST' sites/ || true", { cwd: new URL("..", import.meta.url), encoding: "utf8" }).trim();
  assert.equal(hits, "", "nothing under sites/ (what gets deployed) knows the stub");
  // The stub answers in Open-Meteo's shape, so the services parse it as a real answer.
  const stub = readFileSync(new URL("../scripts/dev/forecast-stub.js", import.meta.url), "utf8");
  const fakeWindow = { fetch: async () => { throw new Error("network"); } };
  const run = new Function("window", "document", "location", "Response", "console", stub);
  run(fakeWindow, { currentScript: { dataset: { scenario: "evening-rain" } } }, { href: "http://[::1]:8003/" }, Response, { info() {} });
  const weather = new WeatherService({ fetchFn: (url) => fakeWindow.fetch(url) });
  const air = new AirQualityService({ fetchFn: (url) => fakeWindow.fetch(url) });
  const h = await weather.hourly({ date: "2026-12-24", until: "2026-12-26" });
  assert.deepEqual(h.hours.find((x) => x.time === "2026-12-24T19:00"), { time: "2026-12-24T19:00", rainChance: 85, rainMm: 3.2, temp: h.hours[19].temp, code: 63 });
  assert.equal((await air.hours({ date: "2026-12-25" })).hours.find((x) => x.time === "2026-12-25T09:00").usAqi, 175);
  const daily = await weather.forecast({ date: "2026-12-24" });
  assert.equal(daily.days[0].rainChance, 85, "get_weather sees the same rain as the banner");
  const result = PlanRisk.check({ items: [STALL, HALF_DAY], hours: h.hours, air: (await air.hours({ date: "2026-12-24", until: "2026-12-26" })).hours, now: NOW });
  assert.deepEqual(result.risks.map((r) => RiskText.reason(r.reasons[0])), ["Rain likely: 85% chance, 3.2 mm around 19:00 (Open-Meteo).", "Air unhealthy: US AQI 175 at 07:00, PM2.5 98 µg/m³ (Open-Meteo, CAMS)."]);
});

// ── The agents' reads and the Eats swap ───────────────────────────────────────────────────

async function pinSites() {
  for (const site of ["eats", "tours", "stays"]) {
    const { Calendar: C } = await import(`../sites/${site}/js/shared/core/calendar.js`);
    C.fixedToday = NOW.date;
    C.fixedNow = NOW.time;
  }
}

test("living: Eats' noOutdoor drops exactly the 4 known outdoor places, shared through the bridge as a read", async () => {
  await pinSites();
  const { EateryFilter } = await import("../sites/eats/js/domain/eatery-filter.js");
  assert.equal(EATERIES.filter((e) => !EateryFilter.matches(e, { noOutdoor: true })).length, 4);
  assert.deepEqual(EATERIES.filter((e) => e.setting).map((e) => e.setting), ["outdoor", "outdoor", "outdoor", "outdoor"], "never \"indoor\"");
  const bridge = await import("../sites/eats/bridge/bridge-actions.js");
  const defs = [];
  await bridge.registerActions({ register: (d) => defs.push(d) }, EATERIES);
  const search = defs.find((d) => d.name === "search_eateries");
  assert.equal(search.effect, "read");
  assert.equal(search.inputSchema.properties.noOutdoor.type, "boolean");
  const stall = await search.execute({ query: "Bánh Mỳ Patê" });
  assert.equal(stall.places[0].setting, "outdoor", "results say which places are outdoors");
  const near = await search.execute({ nearPlace: "Bánh Mỳ Patê", date: NOW.date, time: "19:00", openOnly: true, noOutdoor: true });
  assert.ok(near.places.length > 0);
  assert.ok(near.places.every((p) => p.setting !== "outdoor" && p.open === "open"));
});

test("living: Footsteps' indoorOnly reads the typed setting: the 5 indoor sights, notes in results", async () => {
  await pinSites();
  const bridge = await import("../sites/tours/bridge/bridge-actions.js");
  const PLACES = JSON.parse(readFileSync(new URL("../sites/tours/data/places.json", import.meta.url), "utf8")).items;
  const defs = [];
  await bridge.registerActions({ register: (d) => defs.push(d) }, { places: PLACES, tours: TOURS });
  const search = defs.find((d) => d.name === "search_places");
  assert.equal(search.effect, "read");
  const indoor = await search.execute({ indoorOnly: true, date: NOW.date });
  assert.deepEqual(indoor.places.map((p) => p.name).sort(), ["Hỏa Lò Prison", "St Joseph's Cathedral", "Thăng Long Water Puppet Theatre", "Vietnam Museum of Ethnology", "Đồng Xuân Market"].sort());
  assert.ok(indoor.places.every((p) => p.indoor === true));
  assert.match(indoor.places.find((p) => p.name === "Vietnam Museum of Ethnology").settingNote, /garden/);
  for (const place of PLACES) {
    assert.ok(["indoor", "outdoor"].includes(place.setting), place.id);
    assert.ok(place.sources.some((s) => s.fields.includes("setting") && /^https:\/\//.test(s.url)), `${place.id}: a source for its setting`);
  }
  assert.deepEqual(TOURS.map((t) => t.setting).filter((s) => s === "indoor").length, 2);
  assert.ok(TOURS.every((t) => ["indoor", "outdoor"].includes(t.setting)));
});

test("living: Eats' save_to_plan with replaces swaps in one dialog, all or nothing", async () => {
  await pinSites();
  const { MemoryStorage } = await import("../sites/eats/js/shared/core/storage.js");
  const { Repository } = await import("../sites/eats/js/shared/core/repository.js");
  const { TripPlan } = await import("../sites/eats/js/domain/trip-plan.js");
  const { EatsService } = await import("../sites/eats/js/services/eats-service.js");
  const { EatsPage } = await import("../sites/eats/js/agent/eats-page.js");
  const { App } = await import("../sites/eats/js/app.js");
  const { AssistantMount } = await import("../sites/eats/site.js");
  const plan = new TripPlan({ storage: new MemoryStorage() });
  const page = new EatsPage({ service: new EatsService({ eateries: new Repository(EATERIES), plan }) });
  App.page = page;
  const stall = EATERIES.find((e) => e.name === "Bánh Mỳ Patê");
  const other = EATERIES.find((e) => e.name.includes("Hương Liên")) ?? EATERIES.find((e) => !e.setting && e.area === "Old Quarter");
  assert.ok(page.savePlace({ place: stall.id, date: NOW.date, time: "19:00" }).ok);
  // The dialog: one confirmation that names both places.
  const content = AssistantMount.dialogContent({ action: "save_to_plan", origin: "http://[::1]:8003", effect: "irreversible", arguments: { place: other.id, date: NOW.date, time: "19:00", replaces: "Bánh Mỳ Patê" } });
  assert.equal(content.title, `Replace Bánh Mỳ Patê (19:00) with ${other.name}?`);
  assert.equal(content.confirm, "Replace it");
  assert.equal(content.details.Replaces, "Bánh Mỳ Patê (19:00)");
  // A place not saved that day: refused, nothing saved or removed.
  const wrong = page.savePlace({ place: other.id, date: NOW.date, time: "19:00", replaces: "Phở Thìn Lò Đúc" });
  assert.equal(wrong.ok, false);
  assert.deepEqual(plan.all().map((e) => e.eateryId), [stall.id]);
  // The swap.
  const done = page.savePlace({ place: other.id, date: NOW.date, time: "19:00", replaces: stall.id });
  assert.equal(done.ok, true);
  assert.equal(done.replaced, "Bánh Mỳ Patê (19:00)");
  assert.deepEqual(plan.all().map((e) => [e.eateryId, e.time]), [[other.id, "19:00"]]);
  // Without replaces the dialog is the usual one.
  assert.equal(AssistantMount.dialogContent({ action: "save_to_plan", origin: "x", effect: "irreversible", arguments: { place: stall.id, date: NOW.date } }).title, "Save this place to your plan?");
});

test("living: 'bữa tối' in query is the meal, not a name (live R2, 24/12: it searched for places called 'bua')", async () => {
  await pinSites();
  const { Repository } = await import("../sites/eats/js/shared/core/repository.js");
  const { MemoryStorage } = await import("../sites/eats/js/shared/core/storage.js");
  const { TripPlan } = await import("../sites/eats/js/domain/trip-plan.js");
  const { EatsService } = await import("../sites/eats/js/services/eats-service.js");
  const { EatsPage } = await import("../sites/eats/js/agent/eats-page.js");
  const page = new EatsPage({ service: new EatsService({ eateries: new Repository(EATERIES), plan: new TripPlan({ storage: new MemoryStorage() }) }) });
  const result = page.searchEateries({ nearPlace: "Bánh Mỳ Patê", noOutdoor: true, openOnly: true, query: "bữa tối" });
  assert.ok(result.places.length > 0, JSON.stringify(result).slice(0, 300));
  assert.match(result.when, /at 19:00/, "the meal's usual time");
  assert.ok(result.places.every((p) => p.open === "open" && p.setting !== "outdoor"));
});
