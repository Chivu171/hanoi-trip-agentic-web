// Dev only: a made-up forecast for live runs (docs/living-itinerary.md 8). scripts/serve.mjs puts
// this script first in every page when LIVING_FORECAST names a scenario; it lives outside sites/,
// so it is never deployed. It answers Open-Meteo's forecast and air-quality URLs in Open-Meteo's
// own shape, for whatever dates were asked, so the page's banner and the agent's get_weather see
// the same weather. Every other request goes to the network as usual.
(() => {
  const scenario = document.currentScript?.dataset.scenario ?? "evening-rain";
  const SCENARIOS = {
    // 85 % and 3.2 mm an hour from 17:00 to 22:00 every day; US AQI 175 from 07:00 to 12:00.
    "evening-rain": (h) => ({
      chance: h >= 17 && h <= 22 ? 85 : 10, mm: h >= 17 && h <= 22 ? 3.2 : 0,
      aqi: h >= 7 && h <= 12 ? 175 : 90, pm: h >= 7 && h <= 12 ? 98 : 32,
    }),
    dry: () => ({ chance: 5, mm: 0, aqi: 60, pm: 18 }),
  };
  const weatherAt = SCENARIOS[scenario] ?? SCENARIOS["evening-rain"];
  // 15 °C before dawn to 20 °C mid-afternoon.
  const temp = (h) => Math.round((17.5 - 2.5 * Math.cos(((h - 3) / 24) * 2 * Math.PI)) * 10) / 10;

  const days = (from, to) => {
    const out = [];
    for (let d = new Date(`${from}T00:00:00Z`); d <= new Date(`${to}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + 1)) out.push(d.toISOString().slice(0, 10));
    return out;
  };

  function answer(url) {
    const p = url.searchParams;
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date());
    const dates = days(p.get("start_date") ?? today, p.get("end_date") ?? p.get("start_date") ?? today);
    const hours = dates.flatMap((date) => Array.from({ length: 24 }, (_, h) => ({ date, h, time: `${date}T${String(h).padStart(2, "0")}:00`, ...weatherAt(h) })));
    const body = { latitude: 21.05448, longitude: 105.807106, timezone: "Asia/Ho_Chi_Minh", stub: scenario };
    if (url.hostname.startsWith("air-quality")) {
      body.hourly = { time: hours.map((x) => x.time), us_aqi: hours.map((x) => x.aqi), pm2_5: hours.map((x) => x.pm) };
      return body;
    }
    if (p.get("hourly")) {
      body.hourly = {
        time: hours.map((x) => x.time), precipitation_probability: hours.map((x) => x.chance), precipitation: hours.map((x) => x.mm),
        temperature_2m: hours.map((x) => temp(x.h)), weather_code: hours.map((x) => (x.mm > 0 ? 63 : 3)),
      };
    }
    if (p.get("daily")) {
      const of = (date) => hours.filter((x) => x.date === date);
      body.daily = {
        time: dates,
        weather_code: dates.map((d) => (of(d).some((x) => x.mm > 0) ? 63 : 3)),
        temperature_2m_max: dates.map((d) => Math.max(...of(d).map((x) => temp(x.h)))),
        temperature_2m_min: dates.map((d) => Math.min(...of(d).map((x) => temp(x.h)))),
        precipitation_probability_max: dates.map((d) => Math.max(...of(d).map((x) => x.chance))),
        precipitation_sum: dates.map((d) => Math.round(of(d).reduce((n, x) => n + x.mm, 0) * 10) / 10),
        sunrise: dates.map((d) => `${d}T06:32`), sunset: dates.map((d) => `${d}T17:22`),
      };
    }
    return body;
  }

  const real = window.fetch.bind(window);
  window.fetch = (input, init) => {
    const url = new URL(typeof input === "string" ? input : input.url, location.href);
    if (url.hostname === "api.open-meteo.com" || url.hostname === "air-quality-api.open-meteo.com") {
      return Promise.resolve(new Response(JSON.stringify(answer(url)), { status: 200, headers: { "content-type": "application/json" } }));
    }
    return real(input, init);
  };
  console.info(`Forecast stub (dev only): ${scenario}`);
})();
