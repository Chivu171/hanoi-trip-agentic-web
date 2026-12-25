// Every source a page uses is credited where the visitor can see it, and NOTICE.md names every
// data file, the runtime's licence and each outside service (docs/challenge-overview.md 4).
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";

const ROOT = new URL("../", import.meta.url);
const read = (path) => readFileSync(new URL(path, ROOT), "utf8");
const SITES = ["hub", "stays", "tours", "eats", "events"];
const NOTICE = read("NOTICE.md");

/** Whether a site's own page code (not its copy of shared/) loads the weather or air services. */
function usesWeather(site) {
  const dir = new URL(`sites/${site}/js/`, ROOT);
  if (!existsSync(dir)) return false;
  return readdirSync(dir, { recursive: true })
    .filter((f) => f.endsWith(".js") && !f.startsWith("shared"))
    .some((f) => /risk-banner\.js|core\/weather\.js|core\/air-quality\.js/.test(read(`sites/${site}/js/${f}`)));
}

test("licences: a page that uses Open-Meteo credits it, its licence and CAMS in its footer", () => {
  const using = SITES.filter(usesWeather);
  assert.deepEqual(using, ["stays", "tours", "eats"]);
  for (const site of using) {
    const footer = read(`sites/${site}/index.html`).match(/<footer[\s\S]*?<\/footer>/)?.[0] ?? "";
    assert.match(footer, /Weather data by Open-Meteo\.com<\/a> \(CC BY 4\.0\)/, site);
    assert.match(footer, /Copernicus Atmosphere Monitoring Service<\/a> \(CAMS\)/, site);
    assert.match(footer, /Map © OpenStreetMap contributors/, site);
  }
});

test("licences: NOTICE names every data file with the licence the file itself states", () => {
  for (const site of SITES) {
    const dir = new URL(`sites/${site}/data/`, ROOT);
    if (!existsSync(dir)) continue;
    for (const file of readdirSync(dir).filter((f) => f.endsWith(".json"))) {
      assert.ok(NOTICE.includes(`sites/${site}/data/${file}`), `NOTICE.md does not name sites/${site}/data/${file}`);
    }
  }
  const places = JSON.parse(read("sites/tours/data/places.json")).source;
  assert.equal(places.license, "ODbL-1.0");
  const section = NOTICE.slice(NOTICE.indexOf("`sites/tours/data/places.json`"));
  assert.match(section.slice(0, 800), /Open Database License|ODbL/);
  assert.doesNotMatch(NOTICE.match(/## Hand-written data[\s\S]*?(?=\n## )/)[0], /places\.json/, "places.json is not hand-written CC0");
});

test("licences: NOTICE credits the runtime (Apache-2.0), Open-Meteo, CAMS and Wikidata", () => {
  for (const site of SITES) assert.ok(existsSync(new URL(`sites/${site}/runtime/LICENSE.txt`, ROOT)), `${site} runtime licence`);
  assert.match(NOTICE, /Apache License 2\.0/);
  assert.match(NOTICE, /Open-Meteo[\s\S]{0,200}CC BY 4\.0/);
  assert.match(NOTICE, /Copernicus Atmosphere Monitoring Service/);
  assert.match(NOTICE, /Wikidata[\s\S]{0,120}CC0/);
});
