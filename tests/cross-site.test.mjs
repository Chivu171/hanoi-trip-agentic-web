// The full mesh (23/12): each of the three sites asks the other two, for reads only, after the
// visitor's card. One host name per site on this machine (shared/js/core/sites.js `dev`), so the
// runtime's cycle check knows the page the visitor is on and A → B → A never shows a card for A.
// Also: the street gazetteer, Stays' `near`, Footsteps placing a restaurant's street, the
// dev server's ONLY= filter, and the instruction budgets on every agent.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { pinClock, dataset, ledger } from "./helpers.mjs";
import { ScriptedModel } from "./helpers/scripted-model.mjs";
import { SITES, siteUrl } from "../shared/js/core/sites.js";
import { STREET_POINTS, streetPointIn } from "../shared/js/core/street-points.js";
import { askPartnerHint, siteFor } from "../shared/js/core/partner-hint.js";
import { streetPoints, moduleText, OUT } from "../scripts/data/streets.mjs";
import { chosenSites } from "../scripts/serve.mjs";
import { RemoteRegistry } from "../sites/eats/runtime/remote.js";
import * as eatsBridge from "../sites/eats/bridge/bridge-actions.js";
import * as staysBridge from "../sites/stays/bridge/bridge-actions.js";
import * as toursBridge from "../sites/tours/bridge/bridge-actions.js";
import { Calendar as StaysCalendar } from "../sites/stays/js/shared/core/calendar.js";
import { Calendar as ToursCalendar } from "../sites/tours/js/shared/core/calendar.js";
import { Calendar as EatsCalendar } from "../sites/eats/js/shared/core/calendar.js";
import { Repository } from "../sites/tours/js/shared/core/repository.js";
import { RequestLedger } from "../sites/tours/js/shared/core/request-ledger.js";
import { SeatInventory } from "../sites/tours/js/domain/seat-inventory.js";
import { PlaceService } from "../sites/tours/js/services/place-service.js";
import { TourService } from "../sites/tours/js/services/tour-service.js";
import { FootstepsPage } from "../sites/tours/js/agent/footsteps-page.js";

await pinClock([StaysCalendar, ToursCalendar, EatsCalendar]); // Thursday 10 Dec 2026, 09:30

/** Each site: its folder, network, front agent, the runtime it ships, and its partners: the two
 * sister sites and the hub's directory (docs/agent-directory.md). */
const MESH = {
  stays: { folder: "stays", front: "stays_desk", partners: ["eats", "tours", "hub"] },
  tours: { folder: "tours", front: "footsteps_guide", partners: ["eats", "stays", "hub"] },
  eats: { folder: "eats", front: "eats_guide", partners: ["tours", "stays", "hub"] },
};
const networkUrl = (key) => `${SITES[key].dev}/${SITES[key].network}`;
const INSTRUCTIONS_BUDGET = 5000;

async function load(key) {
  const { folder } = MESH[key];
  const site = new URL(`../sites/${folder}/`, import.meta.url);
  const config = JSON.parse(await readFile(new URL(`${SITES[key].network}.network.json`, site), "utf8"));
  const manifest = JSON.parse(await readFile(new URL("agent-manifest.json", site), "utf8"));
  const { AgentNetwork } = await import(`../sites/${folder}/runtime/kernel.js`);
  return { config, manifest, network: new AgentNetwork(config, SITES[key].network) };
}

/** The front agent's tool table, as the runtime builds it inside a call chain. */
async function frontTools(key, chain) {
  const loaded = await load(key);
  const { buildToolTable } = await import(`../sites/${MESH[key].folder}/runtime/runner.js`);
  const { ActionRegistry } = await import(`../sites/${MESH[key].folder}/runtime/actions.js`);
  const { TraceBus } = await import(`../sites/${MESH[key].folder}/runtime/trace.js`);
  const base = SITES[key].dev;
  const ctx = {
    network: loaded.network, manifest: loaded.manifest, actions: new ActionRegistry(), baseOrigin: base, displayOrigin: new URL(base).host,
    trace: new TraceBus(), isTop: chain.length <= 1, frontMan: MESH[key].front, history: [], llm: new ScriptedModel([]), slyData: {},
  };
  return (await buildToolTable(ctx, loaded.network.getAgentSpec(MESH[key].front), chain, null)).toolByName;
}

const keyOf = (key) => RemoteRegistry.keyOf(SITES[key].dev, SITES[key].network);

test("mesh: every front agent has both sister sites and the directory as partners, labelled, allowed, closed policy", async () => {
  for (const key of Object.keys(MESH)) {
    const { config, manifest, network } = await load(key);
    const spec = network.getAgentSpec(MESH[key].front);
    const partners = MESH[key].partners.map(networkUrl);
    assert.deepEqual(spec.tools.filter((tool) => /^https?:/.test(tool)), partners, `${key}: partner tools`);
    for (const [i, url] of partners.entries()) assert.equal(config.link_labels[url], SITES[MESH[key].partners[i]].name, `${key}: label for ${url}`);
    assert.deepEqual(manifest.allowed_peers, MESH[key].partners.map((p) => SITES[p].dev), `${key}: allowed_peers`);
    assert.equal(manifest.peer_policy.mode, "closed");
    // A partner on another origin always gets a card (runtime: same origin → no card).
    for (const url of partners) assert.notEqual(new URL(url).origin, SITES[key].dev, `${key}: ${url} would skip the card`);
    // The page panel "Agents working for you" is drawn from these remote tools: all three partners.
    const table = await frontTools(key, [keyOf(key)]);
    const remotes = [...table.values()].filter((entry) => entry.kind === "remote").map((entry) => entry.label).sort();
    assert.deepEqual(remotes, MESH[key].partners.map((p) => SITES[p].name).sort(), `${key}: panel lists every partner`);
  }
});

test("mesh: sly_data never crosses sites; the bridges share reads only", async () => {
  for (const key of Object.keys(MESH)) {
    const { config, network } = await load(key);
    for (const agent of config.tools.filter((t) => t.instructions).map((t) => t.name)) {
      const spec = network.getAgentSpec(agent);
      assert.equal(spec?.allow?.to_downstream, undefined, `${key}/${agent}: nothing goes to a partner`);
      assert.equal(spec?.allow?.from_downstream, undefined, `${key}/${agent}: nothing comes back from a partner`);
    }
  }
  const bridges = [
    [eatsBridge, dataset("sites/eats/data/eateries.json").items],
    [staysBridge, dataset("sites/stays/data/homestays.json").items],
    [toursBridge, { places: dataset("sites/tours/data/places.json").items, tours: dataset("sites/tours/data/tours.json").items }],
  ];
  for (const [bridge, data] of bridges) {
    const definitions = [];
    await bridge.registerActions({ register: (d) => definitions.push(d) }, data);
    assert.ok(definitions.length > 0);
    for (const d of definitions) {
      assert.equal(d.effect, "read", `${d.name} is a read`);
      assert.equal(d.availability, "bridge", d.name);
    }
  }
});

test("mesh: a loop A → B → A hides A's tool inside B, because each site has one host name", async () => {
  // Footsteps' page asks Eats: inside Eats, Footsteps is already in the chain, Stays is not.
  const insideEats = await frontTools("eats", [keyOf("tours"), keyOf("eats")]);
  assert.ok(insideEats.has("hanoi_stays"));
  assert.ok(!insideEats.has("hanoi_footsteps"), "no call back to the page the visitor is on");
  // Stays' page → Footsteps → Eats: inside Eats, both are hidden; only the directory is left,
  // and the "Called by another site … call no partner" line keeps Eats from asking it.
  const third = await frontTools("eats", [keyOf("stays"), keyOf("tours"), keyOf("eats")]);
  assert.deepEqual([...third].filter(([, e]) => e.kind === "remote").map(([name]) => name), ["hanoi_directory"]);
  // Why the host names matter: a Footsteps page opened as localhost:8002 is another key, and
  // Eats would offer a call back to it (with a card for the page itself).
  const otherHost = await frontTools("eats", [RemoteRegistry.keyOf("http://localhost:8002", "hanoi_footsteps"), keyOf("eats")]);
  assert.ok(otherHost.has("hanoi_footsteps"));
  // Every front agent is told what to do when a partner tool is missing, and not to chain calls.
  for (const key of Object.keys(MESH)) {
    const { network } = await load(key);
    const { instructions } = network.getAgentSpec(MESH[key].front);
    assert.match(instructions, /A partner tool missing: that site answers that part; give its link\./, key);
    assert.match(instructions, /call no partner/, key);
    assert.match(instructions, /Partners: /, key);
    assert.match(instructions, /Anything else in Hà Nội \(events, holidays, other businesses\): hanoi_directory\./, key);
    assert.doesNotMatch(instructions, /hanoi_events|Hanoi Events/, `${key}: the rule names kinds of question, never a member`);
  }
});

test("mesh: every agent's instructions stay within 5,000 characters", async () => {
  for (const key of Object.keys(MESH)) {
    const { config, network } = await load(key);
    for (const tool of config.tools.filter((t) => t.instructions)) {
      const { instructions } = network.getAgentSpec(tool.name);
      assert.ok(instructions.length <= INSTRUCTIONS_BUDGET, `${key}/${tool.name}: ${instructions.length}`);
    }
  }
});

test("sites: one dev address per site on this machine; another device keeps its host; deployed wins elsewhere", () => {
  assert.deepEqual(Object.values(SITES).map((s) => s.dev), ["http://localhost:8001", "http://127.0.0.1:8002", "http://[::1]:8003", "http://localhost:8000"]);
  for (const hostname of ["localhost", "127.0.0.1", "[::1]"]) {
    assert.equal(siteUrl("eats", { hostname }), "http://[::1]:8003/");
    assert.equal(siteUrl("tours", { hostname }), "http://127.0.0.1:8002/");
    assert.equal(siteUrl("stays", { hostname }), "http://localhost:8001/");
  }
  const saved = SITES.eats.deployed;
  SITES.eats.deployed = "";
  try {
    assert.equal(siteUrl("eats", { hostname: "" }), "http://[::1]:8003/", "not deployed: the dev site");
    assert.equal(siteUrl("eats", { hostname: "100.64.1.2" }), "http://100.64.1.2:8003/", "another device keeps its host");
  } finally {
    SITES.eats.deployed = saved;
  }
  SITES.eats.deployed = "https://eats.example/";
  try {
    assert.equal(siteUrl("eats", { hostname: "stays.example" }), "https://eats.example/");
    assert.equal(siteUrl("eats", { hostname: "127.0.0.1" }), "http://[::1]:8003/", "on this machine, the dev site");
  } finally {
    SITES.eats.deployed = saved;
  }
});

test("dev server: ONLY= serves some sites, so a partner can really be stopped", () => {
  assert.deepEqual(chosenSites("").map((s) => s.key), ["hub", "stays", "tours", "eats", "events"]);
  assert.deepEqual(chosenSites("hub,stays, tours").map((s) => s.key), ["hub", "stays", "tours"]);
  assert.throws(() => chosenSites("food"), /unknown site food/);
});

test("street gazetteer: equals what scripts/data/streets.mjs writes from eateries.json", async () => {
  const points = streetPoints(dataset("sites/eats/data/eateries.json").items);
  assert.equal(await readFile(OUT, "utf8"), moduleText(points), "run npm run data:streets, then npm run sync");
  assert.ok(STREET_POINTS.length > 200);
  assert.equal(streetPointIn("Phở Thìn, 13 Lò Đúc")?.street, "Lò Đúc");
  assert.equal(streetPointIn("Bún Chả Hương Liên (24 Lê Văn Hưu)")?.street, "Lê Văn Hưu");
  assert.equal(streetPointIn("nowhere at all"), null);
});

/** A Footsteps page on the site's own data, as a new tab would have. */
function footsteps() {
  const places = new Repository(dataset("sites/tours/data/places.json").items);
  const tours = new Repository(dataset("sites/tours/data/tours.json").items);
  const requests = ledger("HF", RequestLedger);
  const seats = new SeatInventory(() => requests.holding().map((r) => r.item));
  return new FootstepsPage({ places: new PlaceService({ places, tours }), tours: new TourService({ tours, places, seats, ledger: requests }) });
}

test("footsteps: sights near a restaurant's street, a point in the text, or the restaurant as Eats writes it", () => {
  const page = footsteps();
  const byStreet = page.searchPlaces({ near: "Phở Thìn (Lò Đúc)", date: "2026-12-12" });
  assert.ok(byStreet.ok, byStreet.reason);
  assert.match(byStreet.places[0].walk, /Lò Đúc street/);
  const byPoint = page.searchPlaces({ near: "Phở Thìn (Lò Đúc, 21.01706,105.85563)", date: "2026-12-12" });
  assert.ok(byPoint.ok);
  assert.match(byPoint.places[0].walk, /from Phở Thìn \(Lò Đúc\)$/);
  const hoaLo = page.searchPlaces({ near: "Katinat, 21.02505,105.84533" });
  assert.equal(hoaLo.places[0].name, "Hỏa Lò Prison", "Katinat's point is ~120 m from Hỏa Lò");
  const unknown = page.searchPlaces({ near: "cf katinat" });
  assert.equal(unknown.ok, false);
  assert.match(unknown.reason, /Ask hanoi_eats about it/);
});

test("stays: homestays near a sight, a street, a place to eat or a point; no dates → tonight, said", async () => {
  const definitions = [];
  await staysBridge.registerActions({ register: (d) => definitions.push(d) }, dataset("sites/stays/data/homestays.json").items);
  const search = definitions.find((d) => d.name === "search_stays");
  assert.ok(!search.inputSchema.required?.includes("checkIn"), "a partner cannot ask the visitor for dates");
  assert.ok(search.inputSchema.properties.near);
  const nearSight = await search.execute({ near: "Temple of Literature", checkIn: "2026-12-11", nights: 2 });
  assert.ok(nearSight.ok, nearSight.reason);
  assert.equal(nearSight.homestays[0].name, "Literature Garden Homestay");
  assert.match(nearSight.homestays[0].walk, /min walk from Temple of Literature/);
  assert.equal(nearSight.datesAssumed, undefined);
  const nearEatery = await search.execute({ near: "Bún Chả Hương Liên, Lê Văn Hưu", checkIn: "2026-12-11" });
  assert.ok(nearEatery.ok, nearEatery.reason);
  assert.match(nearEatery.near, /Lê Văn Hưu/);
  const nearPoint = await search.execute({ near: "Phở Thìn (Lò Đúc, 21.01706,105.85563)" });
  assert.ok(nearPoint.ok, nearPoint.reason);
  assert.match(nearPoint.datesAssumed, /tonight, for 1 night/);
  assert.match(nearPoint.checkIn, /^2026-12-10/);
  const nowhere = await search.execute({ near: "Katinat" });
  assert.equal(nowhere.ok, false);
  assert.match(nowhere.reason, /Ask hanoi_eats about it/);
});

test("eats: one place in full gives its point and both partners' links", async () => {
  const definitions = [];
  const items = dataset("sites/eats/data/eateries.json").items;
  await eatsBridge.registerActions({ register: (d) => definitions.push(d) }, items);
  const one = await definitions.find((d) => d.name === "get_eatery").execute({ place: items.find((e) => e.address)?.id });
  assert.ok(one.ok);
  assert.match(one.point, /^21\.\d{5},105\.\d{5}$/);
  assert.deepEqual(Object.keys(one.links).sort(), ["Hanoi Footsteps", "Hanoi Stays"]);
});

test("partner hint: a name that is not this site's points to the partner that knows it", () => {
  assert.equal(siteFor("cf katinat", "tours"), "eats");
  assert.equal(siteFor("Lantern Lane House", "eats"), "stays");
  assert.equal(siteFor("Văn Miếu", "stays"), "tours");
  assert.equal(siteFor("Văn Miếu", "tours"), null, "its own kind of place is no hint");
  assert.match(askPartnerHint("xyz", "stays"), /ask hanoi_eats .* or hanoi_footsteps/);
  assert.match(askPartnerHint("cf katinat", "tours"), /Keep the visitor's own times and order/);
});

test("live run 1 fixes (FS4, FS7, FS1): a homestay sends rooms to Stays, holidays are dates, the nearest is named", async () => {
  // FS4: "Is Lantern Lane House free on 26/12?" became free sights near it.
  const lantern = footsteps().searchPlaces({ near: "Lantern Lane House" });
  assert.ok(lantern.ok, lantern.reason);
  assert.match(lantern.homestay, /Lantern Lane House is a Hanoi Stays homestay: .*ask hanoi_stays/);
  // FS7: "Christmas night" was no date; the year is the next to come.
  const { dayOf } = await import("../shared/js/core/day-words.js");
  for (const [said, day] of [["Christmas night", "-12-25"], ["đêm Noel", "-12-24"], ["Giáng sinh", "-12-25"], ["New Year's Eve", "-12-31"], ["Tết dương lịch", "-01-01"]]) {
    assert.ok(dayOf(said).endsWith(day), `${said} → ${dayOf(said)}`);
  }
  // FS1: Stays names the nearest homestay with its walk, so the model leads with it.
  const definitions = [];
  await staysBridge.registerActions({ register: (d) => definitions.push(d) }, dataset("sites/stays/data/homestays.json").items);
  const near = await definitions.find((d) => d.name === "search_stays").execute({ near: "Temple of Literature", checkIn: "2026-12-11" });
  assert.match(near.nearest, /^Literature Garden Homestay, .*min walk/);
});

test("every front agent answers Vietnamese written without accents in Vietnamese (live run 2, N10)", async () => {
  const { readFile } = await import("node:fs/promises");
  for (const [site, network, front] of [["eats", "hanoi_eats", "eats_guide"], ["stays", "hanoi_stays", "stays_desk"], ["tours", "hanoi_footsteps", "footsteps_guide"]]) {
    const config = JSON.parse(await readFile(new URL(`../sites/${site}/${network}.network.json`, import.meta.url), "utf8"));
    const agent = (config.tools ?? config.agents ?? []).find((t) => t.name === front) ?? JSON.stringify(config);
    assert.match(typeof agent === "string" ? agent : agent.instructions, /Vietnamese, accents or not → Vietnamese/, site);
  }
});

test("a room or tour read shared with another site says it is booked only on its own page (FS13, X21 live, 23/12)", async () => {
  const stays = [];
  await staysBridge.registerActions({ register: (d) => stays.push(d) }, dataset("sites/stays/data/homestays.json").items);
  const search = await stays.find((d) => d.name === "search_stays").execute({ near: "Hàng Gai", checkIn: "2026-12-12", nights: 2, guests: 2 });
  assert.match(search.bookOn, /only on the Hanoi Stays page, http:\/\/localhost:8001\/: the site asking cannot send one/);
  const refused = await stays.find((d) => d.name === "get_homestay").execute({ homestay: "Nowhere Inn" });
  assert.equal(refused.ok, false);
  assert.equal(refused.bookOn, undefined, "a refusal stays as it is");
  const tours = [];
  await toursBridge.registerActions({ register: (d) => tours.push(d) }, { places: dataset("sites/tours/data/places.json").items, tours: dataset("sites/tours/data/tours.json").items });
  const found = await tours.find((d) => d.name === "search_tours").execute({ date: "2026-12-12", people: 2 });
  assert.match(found.bookOn, /only on the Hanoi Footsteps page, http:\/\/127\.0\.0\.1:8002\//);
  assert.equal((await tours.find((d) => d.name === "get_weather").execute({ date: "2026-12-12" })).bookOn, undefined, "weather books nothing");
});

test("a place read shared with another site says it is saved to a plan only on Hanoi Eats' page (SE14 live, 24/12)", async () => {
  const eats = [];
  await eatsBridge.registerActions({ register: (d) => eats.push(d) }, dataset("sites/eats/data/eateries.json").items);
  const found = await eats.find((d) => d.name === "search_eateries").execute({ cuisine: "Coffee", nearPlace: "Hàng Bè" });
  assert.match(found.saveOn, /only on the Hanoi Eats page, http:\/\/\[::1\]:8003\/: the site asking cannot save one/);
  assert.match((await eats.find((d) => d.name === "plan_food_day").execute({ date: "2026-12-12" })).saveOn, /Hanoi Eats page/);
  const refused = await eats.find((d) => d.name === "get_eatery").execute({ place: "Nowhere Diner Xyz" });
  assert.equal(refused.ok, false);
  assert.equal(refused.saveOn, undefined, "a refusal stays as it is");
});

test("stays through the bridge: an unknown place also asks a calling partner for its street (live run 2)", async () => {
  const defs = [];
  await staysBridge.registerActions({ register: (d) => defs.push(d) }, dataset("sites/stays/data/homestays.json").items);
  const refused = await defs.find((d) => d.name === "search_stays").execute({ near: "Quán Ăn Ngon Xyz" });
  assert.equal(refused.ok, false);
  assert.match(refused.reason, /Ask hanoi_eats about it.+If that site is the one asking, it should ask again with the place's street or lat,lng\./);
});
