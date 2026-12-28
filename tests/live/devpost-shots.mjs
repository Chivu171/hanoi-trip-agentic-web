// Screenshots for Devpost (docs/submission/screenshots.md): 1440x900 PNGs of the flows the video and
// the judges' guide use, taken on the deployed sites. Not part of `npm test`: it needs Edge and the
// home model (config.local.json). The page's calls to the sites' LLM proxy are answered by the home
// model instead, so a run spends none of the provider's daily calls; everything else is the deployed
// site. Shot 08 alone gets a made-up forecast (scripts/dev/forecast-stub.js), and its caption says so.
// The headless Edge and its throwaway profile are removed at the end (also on Ctrl-C / SIGTERM).
// Before saving, each shot's visible text is checked: no address, no localhost name, no brand, no
// Developer view, and the words the shot is about (EXPECTED). A shot that fails goes to <out dir>/rejected/ with its reasons in shots.json, and the run ends
// with exit code 1, as it does when a shot was never taken.
// The chat header's model badge names the model (and its maker), so it is hidden while shooting.
// Usage: node tests/live/devpost-shots.mjs <out dir>
// Env: ONLY_SHOTS=01,04  SCRATCH (profile dir), EDGE, CDP.
import { spawn, execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { localLlm } from "../../scripts/serve.mjs";
import { SITES } from "../../shared/js/core/sites.js";

const REPO = fileURLToPath(new URL("../../", import.meta.url));
const SCRATCH = process.env.SCRATCH ?? tmpdir();
const EDGE = process.env.EDGE ?? "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge";
const CDP = process.env.CDP ?? "9340";
const ONLY = process.env.ONLY_SHOTS ? new Set(process.env.ONLY_SHOTS.split(",")) : null;
const HOAN_KIEM = [21.0287, 105.8524];
const deployed = (key) => `${SITES[key].deployed}/`;
// Events joined through the hub's members.json, not through SITES.
const URL_OF = { hub: deployed("hub"), stays: deployed("stays"), tours: deployed("tours"), eats: deployed("eats"), events: "https://hanoi-events.hanoi-trip-agentic-web.workers.dev/" };
const PROXY = JSON.parse(readFileSync(join(REPO, "sites/stays/agent-manifest.json"), "utf8")).llm_router.base_url;

/** What must not be on a Devpost picture (docs/challenge-overview.md 4: no third-party brands). */
export const FORBIDDEN = [
  { what: "an address", re: /\b(100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])|192\.168|10\.\d{1,3})\.\d{1,3}\.\d{1,3}\b/ },
  { what: "a localhost name", re: /localhost|127\.0\.0\.1|\[::1\]|:800[0-4]\b/i },
  { what: "a brand", re: /\b(Google|Gemma|NVIDIA|Nemotron|OpenRouter|Microsoft|Edge|Chrome|Cloudflare|Katinat|Phê La|Highlands|Starbucks|Sofitel|Hilton|KFC|Lotteria|Grab)\b/i },
];

/** What each picture must show: a model that asked back or a banner that never came is no picture. */
export const EXPECTED = {
  "01-hub-directory": /4 answering now/,
  "02-eats-map": /Found you/,
  "03-footsteps-tours": /The 36 Streets on Foot/,
  "04-consent-card": /Contact Hanoi Footsteps on your behalf\?.*Allow/,
  "05-partner-answer": /Allowed.*08:00.*17:00/,
  "06-booking-dialog": /Free cancellation until /,
  "07-footsteps-air": /AQI.*\d/,
  "08-plan-banner": /Rain likely/,
  "09-events": /Next public holiday/,
};

/** The reasons a visible text can't be published, empty when it can. */
export function refusals(text, name) {
  const missing = name && !EXPECTED[name].test(text) ? [`the picture lacks what it is about: ${EXPECTED[name]}`] : [];
  return missing.concat(FORBIDDEN.filter((rule) => rule.re.test(text)).map((rule) => {
    const m = text.match(rule.re);
    return `${rule.what}: "${m[0]}" in "…${text.slice(Math.max(0, m.index - 40), m.index + m[0].length + 20)}…"`;
  }));
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date());
// The banner looks only at what is still ahead: after 18:00 the staged 19:00 dinner is tomorrow's.
const lateNow = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", hourCycle: "h23" }).format(new Date())) >= 18;
const dinnerDay = lateNow ? new Date(Date.parse(`${today}T12:00:00Z`) + 86400000).toISOString().slice(0, 10) : today;

async function main() {
  const [outDir] = process.argv.slice(2);
  if (!outDir) { console.error("usage: node tests/live/devpost-shots.mjs <out dir>"); process.exit(2); }
  const llm = localLlm();
  if (!llm) { console.error("no config.local.json: the home model answers the chats"); process.exit(3); }
  mkdirSync(join(outDir, "rejected"), { recursive: true });
  const profile = mkdtempSync(join(SCRATCH, "edge-devpost-"));
  const edge = spawn(EDGE, ["--headless=new", `--remote-debugging-port=${CDP}`, `--user-data-dir=${profile}`, "--use-angle=swiftshader", "--enable-unsafe-swiftshader",
    "--hide-scrollbars", "--window-size=1440,900", "about:blank"], { stdio: "ignore" });
  let cleaned = false;
  const cleanup = async () => {
    if (cleaned) return; cleaned = true;
    try { edge.kill(); } catch {}
    await sleep(1500);
    rmSync(profile, { recursive: true, force: true });
    console.log("cleaned: Edge, profile");
  };
  process.on("SIGINT", async () => { await cleanup(); process.exit(130); });
  process.on("SIGTERM", async () => { await cleanup(); process.exit(143); });

  const shots = [];
  try {
    await sleep(1500);
    let targets;
    for (let i = 0; i < 40; i++) { try { targets = await (await fetch(`http://127.0.0.1:${CDP}/json`)).json(); break; } catch { await sleep(300); } }
    const ws = new WebSocket(targets.find((t) => t.type === "page").webSocketDebuggerUrl);
    await new Promise((r) => ws.addEventListener("open", r));
    let id = 0; const pending = new Map();
    ws.addEventListener("message", (e) => { const m = JSON.parse(e.data); if (m.id) pending.get(m.id)?.(m); if (m.method === "Fetch.requestPaused") answerFromHome(m.params); });
    const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
    const js = async (expr) => (await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true })).result?.result?.value;
    // The deployed page's model calls, answered by the home model. No reasoning_effort: with
    // the proxy's "none" this model called no tool (0 of 3 on 28/12, 3 of 3 without it).
    const answerFromHome = async ({ requestId, request }) => {
      const headers = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "POST, OPTIONS" };
      let status = 204, body = Buffer.alloc(0);
      if (request.method === "POST") {
        const r = await fetch(`${llm.base_url}/chat/completions`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...JSON.parse(request.postData), model: llm.model }) });
        status = r.status; body = Buffer.from(await r.arrayBuffer()); headers["content-type"] = r.headers.get("content-type");
        homeCalls++;
      }
      await send("Fetch.fulfillRequest", { requestId, responseCode: status, responseHeaders: Object.entries(headers).map(([name, value]) => ({ name, value })), body: body.toString("base64") });
    };
    let homeCalls = 0;
    await send("Runtime.enable"); await send("Page.enable");
    await send("Fetch.enable", { patterns: [{ urlPattern: `${PROXY}/*` }] });
    await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });

    const open = async (url) => {
      await send("Page.navigate", { url });
      await sleep(2000);
      for (let i = 0; i < 60 && !/connected/i.test(await js(`document.getElementById('assistant-status')?.textContent ?? ''`)); i++) await sleep(1000);
      await js(`document.fonts?.ready.then(() => 1)`);
      await js(`(() => { const s = document.createElement('style'); s.textContent = '.ns-llmbadge{visibility:hidden !important}'; document.head.append(s); return 1; })()`);
      await sleep(2500);
    };
    const toTop = (selector, offset = 0) => js(`(() => { const e = document.querySelector(${JSON.stringify(selector)}); if (!e) return false; scrollTo(0, e.getBoundingClientRect().top + scrollY - ${offset}); return true; })()`);
    // A long answer: the visitor's last question at the top of the chat, the answer under it.
    const chatToQuestion = () => js(`(() => { const m = document.getElementById('ns-msgs'); const q = [...m.querySelectorAll('.ns-msg.user')].at(-1); if (q) m.scrollTop = q.offsetTop - m.offsetTop - 8; return 1; })()`);
    const chatToEnd = () => js(`(() => { const m = document.getElementById('ns-msgs'); if (m) m.scrollTop = m.scrollHeight; return 1; })()`);
    // The text a visitor sees in the window now: text nodes that are rendered and inside the viewport.
    const visibleText = () => js(`(() => { const out = []; const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      for (let n = w.nextNode(); n; n = w.nextNode()) { const p = n.parentElement; if (!p || !n.textContent.trim() || p.closest('details:not([open]) > :not(summary)')) continue;
        const cs = getComputedStyle(p); if (cs.visibility === 'hidden' || cs.display === 'none') continue;
        const r = document.createRange(); r.selectNodeContents(n);
        if ([...r.getClientRects()].some((b) => b.width > 0 && b.bottom > 0 && b.right > 0 && b.top < innerHeight && b.left < innerWidth)) out.push(n.textContent.trim()); }
      return out.join(' '); })()`);
    const shoot = async (name, caption) => {
      await sleep(600);
      const text = await visibleText();
      const dev = await js(`(() => { const d = document.querySelector('.ns-dev'); return !!d && getComputedStyle(d).display !== 'none' && d.getBoundingClientRect().height > 0; })()`);
      const why = [...refusals(text, name), ...(dev ? ["the Developer view is open"] : [])];
      const r = await send("Page.captureScreenshot", { format: "png" });
      const file = why.length ? join(outDir, "rejected", `${name}.png`) : join(outDir, `${name}.png`);
      writeFileSync(file, Buffer.from(r.result.data, "base64"));
      shots.push({ name, caption, ok: !why.length, why });
      console.log(`  ${name}.png ${why.length ? `REJECTED: ${why.join("; ")}` : "ok"}`);
    };
    // One visitor message; onCard runs once when a consent card shows, before it is allowed; onDialog
    // runs when the page's own dialog opens, before it is filled with a sample name and sent.
    const turn = async (text, { onCard, onDialog } = {}) => {
      await js(`(() => { const i = document.getElementById('ns-input'); i.value = ${JSON.stringify(text)}; i.dispatchEvent(new Event('input', {bubbles:true})); document.getElementById('ns-send').click(); })()`);
      const start = Date.now(); let carded = false;
      while (Date.now() - start < 170000) {
        await sleep(1000);
        const card = await js(`!![...document.querySelectorAll('#ns-msgs .ns-consent-actions button')].find(x => x.textContent.trim() === 'Allow')`);
        if (card) {
          if (onCard && !carded) { carded = true; await onCard(); }
          await js(`[...document.querySelectorAll('#ns-msgs .ns-consent-actions button')].find(x => x.textContent.trim() === 'Allow')?.click()`);
        }
        if (await js(`!!document.querySelector('dialog.assistant-review[open]')`)) {
          await js(`(() => { const f = { firstName: "Alex", lastName: "Sample", email: "alex.sample@example.com" };
            for (const [k, v] of Object.entries(f)) { const i = document.querySelector('dialog.assistant-review[open] [name=' + k + ']'); if (i) { i.value = v; i.dispatchEvent(new Event('input', {bubbles:true})); } } return 1; })()`);
          if (onDialog) { await onDialog(); onDialog = null; }
          await js(`document.querySelector('dialog.assistant-review[open] button:not(.assistant-decline)')?.click()`);
        }
        const active = await js(`document.querySelector('.ns-inputbar')?.dataset.turnActive`);
        const status = await js(`!!document.querySelector('#ns-msgs .ns-turn-status')`);
        if (Date.now() - start > 2500 && active === "false" && !status) break;
      }
      console.log(`  turn ${Math.round((Date.now() - start) / 1000)} s: ${text.slice(0, 60)}`);
    };
    const want = (n) => !ONLY || ONLY.has(n);

    if (want("01")) {
      console.log("01 hub");
      await open(URL_OF.hub); await toTop("#member-grid", 160);
      await js(`document.getElementById('member-check')?.click()`); await sleep(4000);
      await shoot("01-hub-directory", "The Hanoi Trip Directory: four member sites, each with its own agent network, joined through one members file. Check now asks each site whether it answers.");
    }
    if (want("02")) {
      console.log("02 eats map");
      await open(URL_OF.eats);
      await send("Browser.grantPermissions", { origin: new URL(URL_OF.eats).origin, permissions: ["geolocation"] });
      await send("Emulation.setGeolocationOverride", { latitude: HOAN_KIEM[0], longitude: HOAN_KIEM[1], accuracy: 20 });
      // Vegetarian-friendly: the nearest places of all kinds near the lake include coffee chains.
      await js(`(() => { const c = document.getElementById('veg-only'); if (c && !c.checked) c.click(); return 1; })()`); await sleep(1500);
      await toTop("#map", 120); await js(`document.getElementById('near-me')?.click()`); await sleep(3500);
      await shoot("02-eats-map", "Hanoi Eats: 2,321 real places to eat from OpenStreetMap and Wikivoyage; here the vegetarian-friendly ones near Hoàn Kiếm Lake.");
      await send("Emulation.clearGeolocationOverride");
    }
    if (want("04") || want("05")) {
      // Eats → Footsteps: the cross-site flow that finished within 90 s on the slow home model (25/12).
      console.log("04–05 eats → footsteps");
      await open(URL_OF.eats); await toTop("#assistant", 0);
      await turn("Ask Hanoi Footsteps: is the Temple of Literature open on Friday?", {
        onCard: async () => { if (want("04")) { await toTop("#assistant", 0); await chatToEnd(); await shoot("04-consent-card", "Before Eats contacts another site, a card names the site and shows the exact request. Decline sends nothing."); } },
      });
      await toTop("#assistant", 0); await chatToEnd();
      if (want("05")) await shoot("05-partner-answer", "After Allow, the Footsteps agent runs in the visitor's browser with Eats' model and answers from Footsteps' data. The panel shows which agents worked.");
    }
    if (want("03")) {
      console.log("03 footsteps tours");
      await open(URL_OF.tours); await toTop("#assistant", 0);
      await turn("Which tours have seats on Saturday for 2 people?");
      await toTop("#assistant", 0); await chatToQuestion();
      await shoot("03-footsteps-tours", "Hanoi Footsteps' own agent answers from its own data: the sample tours on Saturday, with times, prices and seats left.");
    }
    if (want("06")) {
      console.log("06 stays");
      await open(URL_OF.stays); await toTop("#assistant", 0);
      {
        await turn("Book the Courtyard Double at Lantern Lane House for 2 people, check-in Tuesday next week, 2 nights", {
          onDialog: async () => { await shoot("06-booking-dialog", "Every booking goes through the page's own dialog. The name and email are typed here, never in the chat. The homestay is a sample: nothing is paid."); },
        });
      }
    }
    if (want("07")) {
      console.log("07 footsteps air");
      await open(URL_OF.tours); await toTop("#assistant", 0);
      await turn("How's the air today? OK to jog round the lake?");
      await toTop("#assistant", 0); await chatToEnd();
      await shoot("07-footsteps-air", "Hanoi Footsteps: live US AQI for Hà Nội from Open-Meteo (CAMS forecasts), and advice that follows the level.");
    }
    if (want("08")) {
      console.log("08 eats banner");
      const stub = await send("Page.addScriptToEvaluateOnNewDocument", { source: readFileSync(join(REPO, "scripts/dev/forecast-stub.js"), "utf8") });
      await open(URL_OF.eats);
      console.log("  seed:", await js(`import('/js/app.js').then(async ({ App }) => { await App.ready; const r = App.page.savePlace({ place: 'Bánh Mỳ Patê, 11 Hàng Cá', date: '${dinnerDay}', time: '19:00' }); return r.ok ? 'ok' : JSON.stringify(r).slice(0, 200); })`));
      await open(URL_OF.eats);
      for (let i = 0; i < 20 && !(await js(`!!document.querySelector('.risk-banner:not([hidden])')`)); i++) await sleep(1000);
      await toTop(".risk-banner", 140);
      await shoot("08-plan-banner", "The living itinerary: a saved street-stall dinner meets a rain forecast, and the page says so with the numbers and their source. (Forecast simulated for this picture.)");
      await send("Page.removeScriptToEvaluateOnNewDocument", { identifier: stub.result.identifier });
    }
    if (want("09")) {
      console.log("09 events");
      await open(URL_OF.events);
      await shoot("09-events", "Hanoi Events: what is on, public holidays and what closes, 24 Dec 2026 – 21 Feb 2027, each with its source. It joined the directory with one entry.");
    }
    const missing = Object.keys(EXPECTED).filter((name) => want(name.slice(0, 2)) && !shots.some((s) => s.name === name && s.ok));
    if (missing.length) { console.error(`NOT TAKEN: ${missing.join(", ")}`); process.exitCode = 1; }
    console.log(`model calls answered at home: ${homeCalls}`);
    writeFileSync(join(outDir, "shots.json"), JSON.stringify({ taken: new Date().toISOString(), commit: (() => { try { return execFileSync("git", ["-C", REPO, "rev-parse", "--short", "HEAD"], { encoding: "utf8" }).trim(); } catch { return "?"; } })(), shots }, null, 2));
    ws.close();
  } finally {
    await cleanup();
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) await main();
