// Screenshots of every page, for the look of the chat frame and the pages (docs/schedule.md stage 6).
// Not part of `npm test`: it needs Edge and free ports 8000-8004, and the "open" views need the home
// model (config.local.json). It starts the repo's dev server with LIVING_FORECAST=evening-rain and a
// headless Edge with a throwaway profile, and stops both at the end (also on Ctrl-C / SIGTERM).
// Views, at 1440x900 and 390x844 (a phone):
// - closed: the whole page, the chat idle.
// - map (Stays, Footsteps, Eats): the map in view after 📍 Near me at Hoàn Kiếm; pin: then the first pin pressed.
// - open: the chat section with a long 8 x 7 table drawn by the runtime's own renderMarkdown (the
//   worst case for a phone), then one visitor message that asks a partner (its card allowed).
// - board (after the trip board exists): the chat after the board messages, only when a board really
//   rendered in the last answer (else a new chat, up to 3 tries; "board" and "attempt" in shots.json),
//   then board-dialog: its first button pressed and the page's own dialog open (declined after).
// - link: the page opened from a partner's board link (?open=<name>&date=…), its detail open.
// Staged so two runs compare fairly: a saved dinner tonight at 19:00 on Eats and a street food tour
// tonight on Footsteps, so the rain banner shows. The replies differ from run to run (the model).
// Per shot it writes whether the page scrolls sideways (scrollWidth > innerWidth) to shots.json.
// Usage: node tests/live/shots.mjs <out dir>
// Env: ONLY_SITES=stays,eats  VIEWS=closed,map,open,board  SCRATCH (profile dir), EDGE, CDP, NO_MODEL=1
// (skip the "open" turns: the chat is drawn without a model answer).
import { spawn, execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const [outDir] = process.argv.slice(2);
if (!outDir) { console.error("usage: node tests/live/shots.mjs <out dir>"); process.exit(2); }
const REPO = process.env.REPO ?? fileURLToPath(new URL("../../", import.meta.url));
const SCRATCH = process.env.SCRATCH ?? tmpdir();
const EDGE = process.env.EDGE ?? "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge";
const CDP = process.env.CDP ?? "9339";
const VIEWS = new Set((process.env.VIEWS ?? "closed,map,open").split(","));
const HOAN_KIEM = [21.0287, 105.8524];

const SITES = [
  { key: "hub", url: "http://localhost:8000/", map: false, ask: "What events are on in Hà Nội this weekend?" },
  { key: "stays", url: "http://localhost:8001/", map: true, ask: "What can we see near Hoàn Kiếm Lake on Saturday?" },
  { key: "tours", url: "http://127.0.0.1:8002/", map: true, ask: "A vegetarian dinner near Hoàn Kiếm Lake tonight at 19:00?" },
  { key: "eats", url: "http://[::1]:8003/", map: true, ask: "A homestay for 2 near the Old Quarter tonight?" },
  { key: "events", url: "http://127.0.0.1:8004/", map: false, ask: "What's on in Hà Nội this weekend?" },
];
const only = process.env.ONLY_SITES ? new Set(process.env.ONLY_SITES.split(",")) : null;
const VIEWPORTS = [
  { name: "desktop", width: 1440, height: 900, deviceScaleFactor: 1, mobile: false },
  { name: "mobile", width: 390, height: 844, deviceScaleFactor: 2, mobile: true },
];
// The board views (stage 6 B): the messages that lead to it, per site.
const BOARD = {
  eats: ["Plan my food day tomorrow near Hoàn Kiếm Lake: breakfast, lunch and dinner, and show it as one trip board."],
  stays: ["A room near Hoàn Kiếm Lake for 2, two nights from Friday", "What can we see on Saturday near it?", "Put it all in one plan"],
  tours: ["Plan my Saturday: the 36 Streets walk in the morning for 2 people, and a vegetarian dinner near the Old Quarter at 19:00. Show one trip board."],
};
// Shorter ways to the same board for tries 2 and 3, when the model is slow (live 25/12: the home model
// was ~3× slower and every try of the messages above hit the 90 s limit). shots.json says which was used.
const BOARD_ALT = {
  eats: ["Lên lịch ăn cả ngày thứ 7 gần phố cổ: sáng, trưa và tối, cho vào một bảng."],
  stays: ["A room near Hoàn Kiếm Lake for 2, two nights from Friday", "Put it all in one plan"],
};
// Deep links from a partner's trip board (docs/cruse-trip-board.md 4).
const saturday = (() => { const d = new Date(`${new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date())}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + ((6 - d.getUTCDay() + 7) % 7 || 7)); return d.toISOString().slice(0, 10); })();
const LINK = {
  eats: `open=${encodeURIComponent("Bún Chả Đắc Kim")}&date=${saturday}&time=19:00`,
  stays: `open=${encodeURIComponent("Lantern Lane House")}&checkIn=${saturday}`,
  tours: `open=${encodeURIComponent("The 36 Streets on Foot")}&date=${saturday}`,
};
// One long table, the worst case for a phone (8 rows, 7 columns).
const LONG_TABLE = ["| # | Day | Time | Place | Site | Why | Source |", "|---|---|---|---|---|---|---|",
  ...Array.from({ length: 8 }, (_, i) => `| ${i + 1} | Sat 26 Dec | ${String(8 + i).padStart(2, "0")}:00 | Phở Gia Truyền Bát Đàn, 49 Bát Đàn | Hanoi Eats | A long reason that wraps on a phone screen | Hanoi Eats data |`)].join("\n");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date());
function busyPorts() {
  try { return execFileSync("lsof", ["-nP", "-iTCP:8000-8004", "-sTCP:LISTEN"], { encoding: "utf8" }).trim(); } catch { return ""; }
}
if (busyPorts()) { console.error("ports 8000-8004 are busy:\n" + busyPorts()); process.exit(3); }
mkdirSync(outDir, { recursive: true });

const server = spawn("node", ["scripts/serve.mjs"], { cwd: REPO, env: { ...process.env, LIVING_FORECAST: "evening-rain" }, stdio: ["ignore", "pipe", "pipe"] });
server.stdout.on("data", () => {}); server.stderr.on("data", (d) => { if (/EADDRINUSE/.test(String(d))) console.error("port in use"); });
const profile = mkdtempSync(join(SCRATCH, "edge-shots-"));
const edge = spawn(EDGE, ["--headless=new", `--remote-debugging-port=${CDP}`, `--user-data-dir=${profile}`, "--use-angle=swiftshader", "--enable-unsafe-swiftshader",
  "--hide-scrollbars", "--window-size=1440,900", "about:blank"], { stdio: "ignore" });
let cleaned = false;
async function cleanup() {
  if (cleaned) return; cleaned = true;
  try { edge.kill(); } catch {}
  try { server.kill(); } catch {}
  await sleep(1500);
  rmSync(profile, { recursive: true, force: true });
  console.log("cleaned: Edge, server, profile");
}
process.on("SIGINT", async () => { await cleanup(); process.exit(130); });
process.on("SIGTERM", async () => { await cleanup(); process.exit(143); });

const shots = [];
try {
  await sleep(1500);
  let targets;
  for (let i = 0; i < 40; i++) { try { targets = await (await fetch(`http://127.0.0.1:${CDP}/json`)).json(); break; } catch { await sleep(300); } }
  const ws = new WebSocket(targets.find((t) => t.type === "page").webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener("open", r));
  let id = 0; const pending = new Map(); const errors = [];
  ws.addEventListener("message", (e) => {
    const m = JSON.parse(e.data); if (m.id) pending.get(m.id)?.(m);
    if (m.method === "Runtime.exceptionThrown") errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
  });
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const js = async (expr) => { const r = await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true }); return r.result?.result?.value; };
  await send("Runtime.enable"); await send("Page.enable");

  const viewport = (v) => send("Emulation.setDeviceMetricsOverride", { width: v.width, height: v.height, deviceScaleFactor: v.deviceScaleFactor, mobile: v.mobile });
  async function open(url) {
    await send("Page.navigate", { url });
    await sleep(2000);
    for (let i = 0; i < 60 && !/connected/i.test(await js(`document.getElementById('assistant-status')?.textContent ?? ''`)); i++) await sleep(1000);
    await js(`document.fonts?.ready.then(() => 1)`);
    await sleep(2500); // map tiles, photos
  }
  async function shoot(name, { full = false, clipSelector = null, extra = {} } = {}) {
    const overflow = await js(`({ scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth })`);
    let params = { format: "jpeg", quality: 82 };
    if (full) {
      const { result } = await send("Page.getLayoutMetrics");
      const h = Math.min(Math.ceil(result.cssContentSize.height), 14000);
      params = { ...params, captureBeyondViewport: true, clip: { x: 0, y: 0, width: result.cssLayoutViewport.clientWidth, height: h, scale: 1 } };
    } else if (clipSelector) {
      const box = await js(`(() => { const e = document.querySelector(${JSON.stringify(clipSelector)}); if (!e) return null; e.scrollIntoView({ block: 'start' }); const r = e.getBoundingClientRect(); return { x: r.left + scrollX, y: r.top + scrollY, width: r.width, height: Math.min(r.height, 5000) }; })()`);
      await sleep(400);
      if (box) params = { ...params, captureBeyondViewport: true, clip: { ...box, scale: 1 } };
    }
    const r = await send("Page.captureScreenshot", params);
    if (!r.result?.data) { console.log(`  ${name}: FAILED ${JSON.stringify(r.error ?? {})}`); return; }
    writeFileSync(join(outDir, `${name}.jpg`), Buffer.from(r.result.data, "base64"));
    const sideways = overflow.scrollWidth > overflow.innerWidth;
    shots.push({ name, ...overflow, sideways, ...extra });
    console.log(`  ${name}.jpg${sideways ? `  SIDEWAYS ${overflow.scrollWidth} > ${overflow.innerWidth}` : ""}`);
  }
  // One visitor message until the turn ends, every consent card allowed and every page dialog sent.
  async function turn(text) {
    await js(`(() => { const i = document.getElementById('ns-input'); i.value = ${JSON.stringify(text)}; i.dispatchEvent(new Event('input', {bubbles:true})); document.getElementById('ns-send').click(); })()`);
    const start = Date.now();
    while (Date.now() - start < 170000) {
      await sleep(1000);
      await js(`(() => { const b = [...document.querySelectorAll('#ns-msgs .ns-consent-actions button')].find(x => x.textContent.trim() === 'Allow'); if (b) b.click(); })()`);
      const active = await js(`document.querySelector('.ns-inputbar')?.dataset.turnActive`);
      const status = await js(`!!document.querySelector('#ns-msgs .ns-turn-status')`);
      if (Date.now() - start > 2500 && active === "false" && !status) break;
    }
    console.log(`  turn ${Math.round((Date.now() - start) / 1000)} s: ${text.slice(0, 60)}`);
  }
  const longTable = () => js(`import('/runtime/cruse-render.js').then(({ renderMarkdown }) => { const msgs = document.getElementById('ns-msgs'); const b = document.createElement('div'); b.className = 'ns-msg bot'; msgs.append(b); renderMarkdown(b, ${JSON.stringify("A long table, to check the chat on a phone:\n\n" + LONG_TABLE)}); msgs.scrollTop = msgs.scrollHeight; return 1; })`);

  // ---- staged plan items, so the rain banner shows on Eats and Footsteps ----
  await viewport(VIEWPORTS[0]);
  await open("http://[::1]:8003/");
  console.log("seed eats:", await js(`import('/js/app.js').then(async ({ App }) => { await App.ready; const r = App.page.savePlace({ place: 'Bánh Mỳ Patê, 11 Hàng Cá', date: '${today}', time: '19:00' }); return r.ok ? 'ok' : JSON.stringify(r).slice(0, 200); })`));
  await open("http://127.0.0.1:8002/");
  console.log("seed tours:", await js(`import('/js/app.js').then(async ({ App }) => { await App.ready; App.page.rememberContact({ firstName: 'Test', lastName: 'Guest', email: 'test.guest@example.com' }); const r = App.page.requestTour({ tour: 'Old Quarter Street Food Night', date: '${today}', people: 2 }); return r.ok ? 'ok' : JSON.stringify(r).slice(0, 200); })`));

  for (const site of SITES) {
    if (only && !only.has(site.key)) continue;
    console.log(site.key);
    if (VIEWS.has("closed")) for (const v of VIEWPORTS) {
      // Scale 1: a whole phone page at scale 2 is taller than the browser can draw in one picture.
      await viewport({ ...v, deviceScaleFactor: 1 }); await open(site.url);
      await shoot(`${site.key}-closed-${v.name}`, { full: true });
    }
    if (VIEWS.has("map") && site.map) for (const v of VIEWPORTS) {
      await viewport(v); await open(site.url);
      const origin = new URL(site.url).origin;
      await send("Browser.grantPermissions", { origin, permissions: ["geolocation"] });
      await send("Emulation.setGeolocationOverride", { latitude: HOAN_KIEM[0], longitude: HOAN_KIEM[1], accuracy: 20 });
      await js(`document.getElementById('map')?.scrollIntoView({ block: 'center' })`);
      await js(`document.getElementById('near-me')?.click()`);
      await sleep(3000);
      await shoot(`${site.key}-map-${v.name}`);
      await js(`document.querySelector('#map .map-pin')?.click()`);
      await sleep(2000);
      await shoot(`${site.key}-pin-${v.name}`);
      await send("Emulation.clearGeolocationOverride");
    }
    if (VIEWS.has("open")) {
      await viewport(VIEWPORTS[0]); await open(site.url);
      // The table first, so the end of the chat shows the visitor's message, its card and the reply.
      await longTable(); await sleep(500);
      if (!process.env.NO_MODEL) await turn(site.ask);
      // The end of the chat in view at each width (a narrower chat is taller).
      for (const v of VIEWPORTS) { await viewport(v); await sleep(800); await js(`(() => { const m = document.getElementById('ns-msgs'); m.scrollTop = m.scrollHeight; return 1; })()`); await shoot(`${site.key}-open-${v.name}`, { clipSelector: "#assistant" }); }
    }
    if (VIEWS.has("link") && LINK[site.key]) {
      // A partner's board links here (?open=): the page opens that item's own detail.
      for (const v of VIEWPORTS) {
        await viewport(v); await open(`${site.url}?${LINK[site.key]}`);
        const title = await js(`document.querySelector('dialog.drawer[open] #drawer-title, dialog.drawer[open] h2')?.textContent ?? null`);
        console.log(`  link ${site.key}: ${title ? `opened "${title}"` : "NOT OPENED"}`);
        await shoot(`${site.key}-link-${v.name}`);
      }
    }
    if (VIEWS.has("board") && BOARD[site.key]) {
      // A board shot must show a board (last night's "board" shot was a timeout): after the
      // messages, the last answer must hold a rendered trip-board; else a new chat, up to 3 tries.
      const hasBoard = () => js(`(() => { const msgs = [...document.querySelectorAll('#ns-msgs .ns-msg.user')].at(-1); const p = [...document.querySelectorAll('#ns-msgs .ns-presentation')].filter(x => x.querySelector('[data-component-id="trip-board"]')).at(-1);
        return !!(p && msgs && (msgs.compareDocumentPosition(p) & Node.DOCUMENT_POSITION_FOLLOWING)); })()`);
      let board = false, attempt = 0, messages = BOARD[site.key];
      await viewport(VIEWPORTS[0]); await open(site.url);
      for (attempt = 1; attempt <= 3 && !board; attempt++) {
        if (attempt > 1) { console.log(`  no board: new chat, try ${attempt} of 3`); await js(`document.getElementById('ns-newchat')?.click()`); await sleep(60000); }
        messages = attempt > 1 && BOARD_ALT[site.key] ? BOARD_ALT[site.key] : BOARD[site.key];
        for (const text of messages) await turn(text);
        board = await hasBoard();
      }
      attempt--;
      if (!board) console.log(`  NO BOARD after 3 tries: ${site.key}-board-* not taken`);
      else {
        // Scrolled after each resize: on the phone a scroll made at 1440 px left the board below the
        // view (live 25/12). "buttons" says how many buttons came with the board.
        const toBoard = `(() => { const p = [...document.querySelectorAll('#ns-msgs .ns-presentation')].filter(x => x.querySelector('[data-component-id="trip-board"]')).at(-1); p?.scrollIntoView({ block: 'start' }); return p ? p.querySelectorAll('.ns-widget .ns-w-btn').length : 0; })()`;
        for (const v of VIEWPORTS) { await viewport(v); await sleep(800); const buttons = await js(toBoard); await sleep(300); await shoot(`${site.key}-board-${v.name}`, { clipSelector: "#assistant", extra: { board, attempt, messages, buttons } }); }
        // The first button under the board pressed: the page's own dialog, shot, then closed with "Don't".
        await viewport(VIEWPORTS[0]);
        const pressed = await js(`(() => { const p = [...document.querySelectorAll('#ns-msgs .ns-presentation')].filter(x => x.querySelector('[data-component-id="trip-board"]')).at(-1); const b = p?.querySelector('.ns-widget .ns-w-btn'); if (!b) return null; b.click(); return b.textContent; })()`);
        let dialog = false;
        for (let i = 0; pressed && i < 15 && !dialog; i++) { await sleep(1000); dialog = await js(`!!document.querySelector('dialog.assistant-review[open]')`); }
        console.log(`  pressed ${pressed ?? "no button"} → ${dialog ? "dialog" : "no dialog"}`);
        if (dialog) {
          for (const v of VIEWPORTS) { await viewport(v); await sleep(800); await shoot(`${site.key}-board-dialog-${v.name}`, { extra: { board, attempt, messages, dialog } }); }
          await js(`document.querySelector('dialog.assistant-review[open] .assistant-decline')?.click()`);
        }
      }
    }
  }
  console.log("errors:", errors.length ? errors.slice(0, 10) : "none");
  // A run of some views only keeps the other views' entries from the last run.
  const file = join(outDir, "shots.json");
  const earlier = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")).shots.filter((s) => !shots.some((n) => n.name === s.name)) : [];
  writeFileSync(file, JSON.stringify({ taken: new Date().toISOString(), commit: process.env.COMMIT ?? (() => { try { return execFileSync("git", ["-C", REPO, "rev-parse", "--short", "HEAD"], { encoding: "utf8" }).trim(); } catch { return "?"; } })(), errors: errors.slice(0, 20), shots: [...earlier, ...shots] }, null, 2));
  ws.close();
} finally {
  await cleanup();
}
