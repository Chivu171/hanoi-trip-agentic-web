// The Devpost screenshots' text check (tests/live/devpost-shots.mjs): what a picture may not show.
import { test } from "node:test";
import assert from "node:assert/strict";
import { refusals } from "./live/devpost-shots.mjs";

test("devpost shots: an address, a localhost name or a brand keeps a picture out", () => {
  assert.equal(refusals(`model at ${["100", "101", "2", "3"].join(".")}:1234`).length, 1);
  assert.match(refusals("Link: http://localhost:8001/")[0], /localhost name/);
  assert.match(refusals("see http://[::1]:8003/ for more")[0], /localhost name/);
  assert.match(refusals("● real LLM (google/gemma-4-e4b)")[0], /brand/);
  assert.match(refusals("Coffee at Highlands Coffee, Hàng Gai")[0], /brand/);
  assert.match(refusals("Open in Google Maps")[0], /brand/);
});

test("devpost shots: the sites' own words pass", () => {
  const page = "Hanoi Stays · Lakeview Tube House, Hoàn Kiếm Lake, 4 min walk, 900.000 ₫. Weather data by Open-Meteo.com (CC BY 4.0). Map © OpenStreetMap contributors. 🔗 Contact Hanoi Footsteps on your behalf? hanoi-footsteps.hanoi-trip-agentic-web.workers.dev";
  assert.deepEqual(refusals(page), []);
});
