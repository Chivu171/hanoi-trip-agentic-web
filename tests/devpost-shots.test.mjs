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

test("devpost shots: a picture without what it is about is kept out, even when its words are clean", () => {
  assert.match(refusals("What date is this coming Saturday? I can check the available tours for you.", "03-footsteps-tours")[0], /lacks what it is about/);
  assert.deepEqual(refusals("The 36 Streets on Foot 09:00 780.000 ₫ 3 seats", "03-footsteps-tours"), []);
  assert.match(refusals("Free cancellation none: the deadline, Sun, 27 Dec 2026, has passed", "06-booking-dialog")[0], /lacks what it is about/);
});
