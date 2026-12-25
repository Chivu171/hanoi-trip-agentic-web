// Live run of the linked Hanoi sites in headless Edge, one visitor message per case.
// Not part of `npm test`: it needs the home model (config.local.json), Edge and free ports 8000-8004.
// - Starts the repo's dev server (node scripts/serve.mjs) with ONLY= per case, so a partner can
//   really be down, and stops it at the end (also on Ctrl-C / SIGTERM).
// - Opens each case on its site's dev host (Stays localhost:8001, Footsteps 127.0.0.1:8002,
//   Eats [::1]:8003, the hub's directory localhost:8000, Hanoi Events 127.0.0.1:8004), answers each consent card with the case's "consent" (allow | decline | a list,
//   one per card) and each page dialog with "dialog" (send | decline; send types a fake name).
// - "geo": [lat, lon] grants and overrides the browser location and presses the map's Near me.
// - The living itinerary (cases-replan.json, docs/living-itinerary.md), run with
//   LIVING_FORECAST=evening-rain so the dev server serves the made-up forecast:
//   "setup": a message sent first in a fresh browser (storage cleared), its dialog answered "send";
//     the page's state must change, else the case is SETUP FAILED and not graded.
//   "banner": "click" waits up to 20 s for the plan banner, clicks its first "Ask for options" and,
//     in a new chat, sends what the chat box then holds (or "text", when the case edits it);
//     "none" checks that no banner shows within 20 s.
//   "lang": "vi" makes navigator.language Vietnamese for the case (the prefill follows it).
// - "needs": a label whose case must run first in the same chat (only when it was not picked).
// - The trip board (docs/cruse-trip-board.md, cases-cruse.json): every case records the board it
//   got (its text, its buttons, the page's "changed" note) and any CRUSE form. "board": "expect" |
//   "none" is graded by check.mjs. "form": {"Check-in": "2026-12-26", "Guests": 2} fills the last
//   form by its labels and submits it (a new turn). "click": n presses the n-th button under the
//   last board and answers the page's dialog with "dialog", like a dialog in a turn.
// - Logs per case: cards, what the browser fetched from partners, the dialog, the reply, the page's
//   own calls, the ledger / plan before and after, and the time. A case whose page could not
//   reach the model at all runs once more after 30 s.
// Usage: node tests/live/drive.mjs <cases.json> <out.json>
// Env: COMMIT (the commit a git archive copy in REPO came from), ONLY_CASES=N1,N2 (label or its first word; "N15" picks N15a and N15b), REPO (default: this
// repo), SCRATCH (where the throwaway Edge profile goes; default the OS temp dir), EDGE, CDP.
import { spawn, execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, mkdtempSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const [casesFile, outFile] = process.argv.slice(2);
if (!casesFile || !outFile) { console.error("usage: node tests/live/drive.mjs <cases.json> <out.json>"); process.exit(2); }
const REPO = process.env.REPO ?? fileURLToPath(new URL("../../", import.meta.url));
const SCRATCH = process.env.SCRATCH ?? tmpdir();
const EDGE = process.env.EDGE ?? "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge";
const CDP = process.env.CDP ?? "9338";

const id0 = (label) => label.split(" ")[0];
const all = JSON.parse(readFileSync(casesFile, "utf8"));
const pick = process.env.ONLY_CASES ? new Set(process.env.ONLY_CASES.split(",").map((s) => s.trim())) : null;
const picked = (c) => !pick || pick.has(c.label) || pick.has(id0(c.label)) || pick.has(id0(c.label).replace(/[a-z]$/, ""));
// A picked case that needs an earlier one in the same chat brings it along.
const want = new Set(all.filter(picked).map((c) => id0(c.label)));
for (let changed = true; changed;) {
  changed = false;
  for (const c of all) if (want.has(id0(c.label)) && c.needs && !want.has(c.needs)) { want.add(c.needs); changed = true; }
}
const cases = all.filter((c) => want.has(id0(c.label)));

const SITE = {
  stays: { url: "http://localhost:8001/", port: "8001", methods: "searchStays,homestay,quoteStay,myRequests,requestBooking,cancelBooking",
    state: `import('/js/app.js').then(m => JSON.stringify(m.App.ledger.all().map(r => [r.item.listingName, r.item.roomName, r.item.checkIn, r.status])))` },
  tours: { url: "http://127.0.0.1:8002/", port: "8002", methods: "searchPlaces,place,searchTours,tour,weatherOn,myRequests,requestTour,cancelTour",
    state: `import('/js/app.js').then(m => JSON.stringify(m.App.ledger.all().map(r => [r.item.tourName, r.item.people, r.item.date, r.status])))` },
  eats: { url: "http://[::1]:8003/", port: "8003", methods: "searchEateries,eatery,plan,savePlace,removePlace,foodDay,saveDay",
    state: `import('/js/app.js').then(m => JSON.stringify(m.App.page.plan().entries.map(e => [e.name, e.date, e.time])))` },
  // The directory and Events only read: no page state to compare.
  hub: { url: "http://localhost:8000/", port: "8000", methods: "", state: `"-"` },
  events: { url: "http://127.0.0.1:8004/", port: "8004", methods: "", state: `"-"` },
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const git = (...a) => { try { return execFileSync("git", ["-C", REPO, ...a], { encoding: "utf8" }).trim(); } catch { return "?"; } };

// ---- preflight: our own server must be the one answering, and the model must be there ----
function busyPorts() {
  try { return execFileSync("lsof", ["-nP", "-iTCP:8000-8004", "-sTCP:LISTEN"], { encoding: "utf8" }).trim(); } catch { return ""; }
}
for (let i = 0; busyPorts(); i++) {
  if (i >= 60) { console.error("ports 8000-8004 still busy after 5 min:\n" + busyPorts()); process.exit(3); }
  if (i === 0) console.log("waiting for ports 8000-8004 to be free...");
  await sleep(5000);
}
if (!existsSync(join(REPO, "config.local.json"))) { console.error(`no config.local.json in ${REPO}`); process.exit(3); }

// ---- the dev server ----
let server = null, serverOnly = null, serverLines = [], modelLine = "";
async function startServer(only = "") {
  if (server && serverOnly === only) return;
  if (server) { server.kill(); await sleep(800); }
  serverOnly = only;
  server = spawn("node", ["scripts/serve.mjs"], { cwd: REPO, env: { ...process.env, ONLY: only }, stdio: ["ignore", "pipe", "pipe"] });
  const take = (prefix) => (d) => {
    const lines = String(d).split("\n").filter(Boolean).map((l) => prefix + l);
    serverLines.push(...lines);
    if (lines.some((l) => /EADDRINUSE/.test(l))) { console.error("port already in use: the result would not come from this server"); shutdown(4); }
    const m = lines.find((l) => /model/i.test(l)); if (m && !modelLine) modelLine = m.replace(/https?:\/\/[^\s]+/g, "<url>");
  };
  server.stdout.on("data", take(""));
  server.stderr.on("data", take("ERR "));
  await sleep(1200);
  console.log(`server ONLY=${only || "(all)"}`);
}

const profile = mkdtempSync(join(SCRATCH, "edge-live-"));
const proc = spawn(EDGE, ["--headless=new", `--remote-debugging-port=${CDP}`, `--user-data-dir=${profile}`, "--window-size=1440,1100", "about:blank"], { stdio: "ignore" });
let cleaned = false;
async function cleanup() {
  if (cleaned) return; cleaned = true;
  try { proc.kill(); } catch {}
  try { server?.kill(); } catch {}
  await sleep(1500);
  rmSync(profile, { recursive: true, force: true });
  console.log("cleaned: Edge, server, profile");
}
async function shutdown(code) { await cleanup(); process.exit(code); }
process.on("SIGINT", () => shutdown(130));
process.on("SIGTERM", () => shutdown(143));

const results = [];
const meta = { commit: process.env.COMMIT ?? git("rev-parse", "--short", "HEAD"), started: new Date().toISOString(), casesFile };
try {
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

  let openKey = null;
  async function openSite(key, force = false) {
    if (openKey === key && !force) return;
    openKey = key;
    await send("Page.navigate", { url: SITE[key].url });
    await sleep(1500);
    for (let i = 0; i < 90 && !/connected/i.test(await js(`document.getElementById('assistant-status')?.textContent ?? ''`)); i++) await sleep(1000);
    console.log(`status ${key}:`, await js(`document.getElementById('assistant-status')?.textContent`));
    await js(`import('/js/app.js').then(async ({ App }) => { await App.ready; window.__calls = []; for (const m of ${JSON.stringify(SITE[key].methods.split(","))}) { if (!App.page?.[m]) continue; const f = App.page[m].bind(App.page); App.page[m] = (...a) => { const note = (r) => { window.__calls.push({ m, a: JSON.stringify(a[0] ?? {}).slice(0, 300), r: r && r.ok === false ? 'REFUSED: ' + String(r.reason).slice(0, 200) : 'ok' }); return r; }; const r = f(...a); return r && typeof r.then === 'function' ? r.then(note) : note(r); }; } return 1; })`);
  }

  // One visitor message, until the turn ends: cards and dialogs answered as the case says.
  async function runTurn(text, c, key, send = null) {
    const before = await js(`document.querySelectorAll('#ns-msgs .ns-msg').length`);
    await js(`window.__calls = []`);
    serverLines = [];
    if (send) await js(send);
    else await js(`(() => { const i = document.getElementById('ns-input'); i.value = ${JSON.stringify(text)}; i.dispatchEvent(new Event('input', {bubbles:true})); document.getElementById('ns-send').click(); })()`);
    const start = Date.now(); let dialog = null, dialogAnswer = null, done = false; const cards = []; const decisions = [].concat(c.consent ?? "allow");
    while (Date.now() - start < 170000) {
      await sleep(1000);
      const d = await js(`(() => { const d = document.querySelector('dialog.assistant-review[open]'); return d ? d.innerText : null; })()`);
      if (d) {
        dialog = d; dialogAnswer = c.dialog === "decline" ? "decline" : "send";
        await js(`(() => { const f = { firstName: "Test", lastName: "Guest", email: "test.guest@example.com" };
          for (const [k, v] of Object.entries(f)) { const i = document.querySelector('dialog.assistant-review[open] [name=' + k + ']'); if (i) i.value = v; }
          document.querySelector(${c.dialog === "decline" ? "'dialog.assistant-review[open] .assistant-decline'" : "'dialog.assistant-review[open] button:not(.assistant-decline)'"}).click(); })()`);
      }
      const decision = decisions[Math.min(cards.length, decisions.length - 1)] === "decline" ? "Decline" : "Allow";
      const card = await js(`(() => { const b = [...document.querySelectorAll('#ns-msgs .ns-consent-actions button')].find(x => x.textContent.trim() === ${JSON.stringify(decision)}); if (!b) return null; const t = b.closest('.ns-consent').innerText; b.click(); return t; })()`);
      if (card) { cards.push(`[${decision}] ${card.replace(/\s+/g, " ").slice(0, 320)}`); console.log("[card]", cards.at(-1)); }
      const active = await js(`document.querySelector('.ns-inputbar')?.dataset.turnActive`);
      const status = await js(`!!document.querySelector('#ns-msgs .ns-turn-status')`);
      if (Date.now() - start > 2500 && active === "false" && !status) { done = true; break; }
    }
    const seconds = Math.round((Date.now() - start) / 100) / 10;
    const reply = await js(`[...document.querySelectorAll('#ns-msgs .ns-msg')].slice(${before}).map(m => m.innerText.trim()).filter(Boolean).join('\\n---\\n')`);
    return { seconds, done, cards, dialog, dialogAnswer, reply };
  }

  /** The plan banner's text within `ms`, or null. */
  async function bannerText(ms = 20000) {
    for (const t0 = Date.now(); Date.now() - t0 < ms; await sleep(1000)) {
      const text = await js(`(() => { const b = document.querySelector('.risk-banner:not([hidden])'); return b ? b.innerText.replace(/\\s+/g, ' ') : null; })()`);
      if (text) return text;
    }
    return null;
  }

  let langScript = null;
  for (const c of cases) for (let attempt = 0; ; attempt++) {
    await startServer(c.only ?? "");
    const key = c.site;
    // The browser's language for this case: the prefilled message follows navigator.language.
    const wantLang = c.lang === "vi" ? "vi-VN" : null;
    if (langScript && !wantLang) { await send("Page.removeScriptToEvaluateOnNewDocument", { identifier: langScript }); langScript = null; }
    if (wantLang && !langScript) langScript = (await send("Page.addScriptToEvaluateOnNewDocument", { source: `Object.defineProperty(navigator, 'language', { get: () => '${wantLang}' }); Object.defineProperty(navigator, 'languages', { get: () => ['${wantLang}', 'vi'] });` })).result?.identifier;
    if (c.setup) {
      // A fresh visitor: nothing saved, nothing hidden, before the plan is made.
      await send("Storage.clearDataForOrigin", { origin: new URL(SITE[key].url).origin, storageTypes: "local_storage,session_storage" });
      await openSite(key, true);
    } else if (c.only || c.geo || c.lang) await openSite(key, true); else await openSite(key, openKey !== key || c.reload === true);
    if (c.geo) {
      const origin = new URL(SITE[key].url).origin;
      await send("Browser.grantPermissions", { origin, permissions: ["geolocation"] });
      await send("Emulation.setGeolocationOverride", { latitude: c.geo[0], longitude: c.geo[1], accuracy: 20 });
      await js(`document.getElementById('near-me')?.click()`);
      await sleep(2500);
    }
    let setup = null, banner = null, prefill = null;
    if (c.setup) {
      await js(`document.getElementById('ns-newchat')?.click()`); await sleep(500);
      const planBefore = await js(SITE[key].state);
      const turn = await runTurn(c.setup, { consent: "allow", dialog: "send" }, key);
      const planAfter = await js(SITE[key].state);
      setup = { text: c.setup, ok: planAfter !== planBefore, state: planAfter, dialog: turn.dialog, reply: turn.reply.slice(0, 600), seconds: turn.seconds };
      console.log(`[setup ${setup.ok ? "ok" : "FAILED"}] ${planBefore} -> ${planAfter} (${turn.seconds}s)`);
    }
    if (c.banner && (!setup || setup.ok)) {
      banner = await bannerText(20000);
      console.log(`[banner] ${banner ?? "none"}`);
      if (c.banner === "click" && banner) {
        await js(`document.querySelector('.risk-banner .risk-ask')?.click()`); await sleep(500);
        prefill = await js(`document.getElementById('ns-input')?.value ?? ''`);
      }
    }
    const skip = (setup && !setup.ok) || c.banner === "none" || (c.banner === "click" && !prefill && !c.text);
    const text = c.banner === "click" ? (c.text ?? prefill) : c.text;
    if (c.newChat !== false && !skip) { await js(`document.getElementById('ns-newchat')?.click()`); await sleep(500); }
    const stateBefore = await js(SITE[key].state);
    // No message sent: what the setup turn and the page's own plan check fetched (the holiday
    // member's public bridge) is not an agent's partner call.
    if (skip) serverLines = [];
    const { seconds, done, cards, dialog, dialogAnswer, reply } = skip
      ? { seconds: 0, done: true, cards: [], dialog: null, dialogAnswer: null, reply: setup && !setup.ok ? "SETUP FAILED" : c.banner === "none" ? "(no message: checks the banner only)" : "BANNER MISSING" }
      : await runTurn(text, c, key);
    // The trip board and any form in this case's part of the chat.
    const boardNow = () => js(`(() => { const b = [...document.querySelectorAll('#ns-msgs .ns-presentation')].filter(p => p.querySelector('[data-component-id="trip-board"]')).at(-1);
      if (!b || b.dataset.seen === ${JSON.stringify(c.label)}) return null; b.dataset.seen = ${JSON.stringify(c.label)};
      const w = b.querySelector('[data-component-id="trip-board"]');
      const text = [...w.querySelectorAll('tr')].map(tr => [...tr.children].map(c => c.textContent.trim()).join(' | ')).concat([...w.querySelectorAll('p')].map(p => p.textContent.trim())).join('\\n');
      return { text, buttons: [...b.querySelectorAll('.ns-widget .ns-w-btn')].map(x => x.closest('.ns-widget').querySelector('.ns-w-head').innerText + ' → ' + x.textContent),
        changed: !!(b.nextElementSibling && b.nextElementSibling.classList.contains('board-changed')) }; })()`);
    let board = skip ? null : await boardNow();
    let form = skip ? null : await js(`!!document.querySelector('#ns-msgs .ns-presentation:last-of-type [data-component-id="stay-details"]')`);
    let formTurn = null, click = null;
    if (c.form && form) {
      // Fill the form by its labels and send it: the values come back as the visitor's next turn.
      const fill = `(() => { const f = [...document.querySelectorAll('#ns-msgs [data-component-id="stay-details"]')].at(-1);
        for (const [label, value] of Object.entries(${JSON.stringify(c.form)})) { const row = [...f.querySelectorAll('.ns-w-row')].find(r => r.querySelector('.ns-w-label').textContent.replace(' *', '').trim() === label); const i = row?.querySelector('input,select'); if (i) { i.value = String(value); i.dispatchEvent(new Event('input', {bubbles:true})); } }
        f.querySelector('button[type=submit], .ns-w-btn').click(); return 1; })()`;
      formTurn = await runTurn("(form)", c, key, fill);
      board = board ?? await boardNow();
    }
    if (c.click && board) {
      // Press the n-th button under the board; the page's own dialog opens (or not).
      const label = await js(`(() => { const b = [...document.querySelectorAll('#ns-msgs .ns-presentation')].filter(p => p.querySelector('[data-component-id="trip-board"]')).at(-1); const x = b?.querySelectorAll('.ns-widget .ns-w-btn')[${c.click - 1}]; if (!x) return null; x.click(); return x.textContent; })()`);
      let clickDialog = null, clickAnswer = null;
      for (let i = 0; label && i < 15 && !clickDialog; i++) {
        await sleep(1000);
        clickDialog = await js(`(() => { const d = document.querySelector('dialog.assistant-review[open]'); return d ? d.innerText : null; })()`);
      }
      if (clickDialog) {
        clickAnswer = c.dialog === "decline" ? "decline" : "send";
        await js(`(() => { const f = { firstName: "Test", lastName: "Guest", email: "test.guest@example.com" };
          for (const [k, v] of Object.entries(f)) { const i = document.querySelector('dialog.assistant-review[open] [name=' + k + ']'); if (i) i.value = v; }
          document.querySelector(${c.dialog === "decline" ? "'dialog.assistant-review[open] .assistant-decline'" : "'dialog.assistant-review[open] button:not(.assistant-decline)'"}).click(); })()`);
      }
      await sleep(2500);
      const receipt = await js(`[...document.querySelectorAll('#ns-msgs .ns-msg.bot')].at(-1)?.innerText.slice(0, 300) ?? ''`);
      click = { n: c.click, label, dialog: clickDialog, answer: clickAnswer, receipt };
      console.log(`[click ${c.click}] ${label ?? "no such button"} → ${clickDialog ? `dialog ${clickAnswer}` : "no dialog"}`);
    }
    // Why a board came or not (stage 6 finish): every board tool call with its args and result, every
    // board agent's request and reply, and a timeline of the case (seconds from the visitor's
    // message: each model call, tool and agent with its length). No endpoint or key is read.
    const diag = await js(`(() => { const t = window.__nsweb?.trace; if (!t) return null; const ev = t.events.slice(window.__toolsFrom ?? 0);
      const runs = ev.filter(e => e.kind === 'run' && e.phase === 'start'); if (!runs.length) return null;
      const t0 = runs[0].wall; const sec = (e) => Math.round((e.wall - t0) / 100) / 10;
      const agentOf = (id) => { for (let s = t.spans.get(id); s; s = t.spans.get(s.parent)) if (s.kind === 'agent') return s.agent; return '?'; };
      const isBoard = (name) => /(^|_)board$|trip_board/.test(name || '');
      const boardCalls = ev.filter(e => e.kind === 'tool' && e.phase === 'end' && isBoard(e.tool)).map(e => ({ at: sec(e), by: agentOf(e.parent), tool: e.tool,
        args: JSON.stringify(e.args ?? {}).slice(0, 1500), status: e.status, error: e.error ? String(e.error).slice(0, 300) : undefined, result: String(e.resultPreview ?? '').slice(0, 240), ms: Math.round(e.durationMs) }));
      const boardAgents = ev.filter(e => e.kind === 'agent_result' && isBoard(e.agent)).map(e => ({ at: sec(e), agent: e.agent, text: String(e.text ?? '').slice(0, 600),
        presentation: e.presentation ? (e.presentation.components ?? e.presentation.children ?? []).map(c => c.id ?? c.type ?? '?').join(',') || 'yes' : null }));
      const timeline = ev.filter(e => e.phase === 'end' && ['model_call', 'tool', 'agent'].includes(e.kind)).map(e =>
        [sec(e), e.kind === 'model_call' ? 'model ' + agentOf(e.parent) : e.kind === 'tool' ? 'tool ' + e.tool : 'agent ' + e.agent, Math.round(e.durationMs / 100) / 10, e.status === 'error' ? 'ERROR ' + String(e.error).slice(0, 120) : undefined].filter(x => x !== undefined));
      // What each agent proposed to show, and what the runtime's checks dropped from it.
      const proposals = ev.filter(e => e.kind === 'presentation_proposal').map(e => ({ at: sec(e), agent: e.agent,
        components: (e.presentation?.components ?? []).map(c => c.id + ':' + c.kind).join(','), issues: (e.issues ?? []).map(String).join(' | ').slice(0, 400) || undefined }));
      return { boardCalls, boardAgents, timeline, proposals }; })()`);
    // The model's own tool calls in this case (the runtime's trace), with how each ended.
    const tools = await js(`(() => { const t = window.__nsweb?.trace; if (!t) return []; const from = window.__toolsFrom ?? 0; window.__toolsFrom = t.events.length;
      return t.events.slice(from).filter(e => e.kind === 'tool' && e.phase === 'end').map(e => e.tool + (e.status === 'error' ? ' ERROR ' + String(e.error).slice(0, 160) : '')); })()`);
    const panel = await js(`document.querySelector('.ns-agents')?.innerText.replace(/\\s+/g,' ').slice(0,400)`);
    // After a swap the plan check runs again: the banner should be gone (or changed).
    const bannerAfter = c.banner || c.setup || c.needs ? (await sleep(2000), await js(`(() => { const b = document.querySelector('.risk-banner:not([hidden])'); return b ? b.innerText.replace(/\\s+/g, ' ') : null; })()`)) : undefined;
    const state = await js(SITE[key].state);
    const calls = await js(`JSON.stringify(window.__calls)`);
    const privateNote = await js(`[...document.querySelectorAll('.ns-private-note')].map(n => n.innerText.replace(/\\s+/g,' ')).join(' | ')`);
    // What the browser fetched from the other sites' servers during this case (the card comes first).
    const partnerFetches = serverLines.filter((l) => /^:800[0-4] /.test(l) && !l.startsWith(`:${SITE[key].port} `) && /agent-manifest|network\.json|bridge/.test(l));
    const ownHostCard = cards.some((t) => t.includes(new URL(SITE[key].url).host));
    const r = { label: c.label, site: key, tools, diag, chained: c.newChat === false, boardWanted: c.board, formWanted: c.formWanted, board, form, formTurn, click, text, setup, banner, prefill, bannerWanted: c.banner, bannerAfter, lang: c.lang, expect: c.expect, only: c.only, geo: c.geo, consent: c.consent, seconds, done, cards, ownHostCard, partnerFetches,
      dialog, dialogAnswer, reply, stateBefore, state, privateNote, panel, calls: JSON.parse(calls || "[]") };
    results.push(r);
    console.log(`[tools] ${(tools ?? []).join(" ; ")}`);
    for (const b of diag?.boardCalls ?? []) console.log(`[board call ${b.at}s] ${b.by} → ${b.tool} ${b.status}${b.error ? " " + b.error : ""} (${b.ms} ms)\n  args ${b.args}\n  result ${b.result}`);
    for (const a of diag?.boardAgents ?? []) console.log(`[board agent ${a.at}s] ${a.agent} presentation=${a.presentation ?? "none"}: ${a.text}`);
    for (const p of diag?.proposals ?? []) if (p.components || p.issues) console.log(`[proposal ${p.at}s] ${p.agent}: ${p.components || "none"}${p.issues ? " ISSUES " + p.issues : ""}`);
    if (diag?.timeline?.length) console.log(`[timeline] ${diag.timeline.map((x) => x.join(" ")).join(" | ")}`);
    if (board) console.log(`[board]${board.changed ? " (changed note)" : ""}\n${board.text}\n[buttons] ${board.buttons.join(" | ")}`);
    if (form) console.log(`[form] stay-details${formTurn ? ` sent (${formTurn.seconds}s): ${formTurn.reply.slice(0, 300)}` : ""}`);
    console.log(`\n=== ${c.label} ${key} (${seconds}s${done ? "" : ", NOT DONE"}) ===\n> ${text}\n${cards.map((t) => `[card] ${t}`).join("\n")}\n[fetched from partners] ${partnerFetches.length ? partnerFetches.join(" ; ") : "nothing"}\n${dialog ? `[dialog ${dialogAnswer}] ${dialog.replace(/\s+/g, " ").slice(0, 200)}\n` : ""}${reply}\n[calls] ${calls}\n[expect] ${c.expect ?? ""}\n[state] ${stateBefore} -> ${state}${privateNote ? `\n[private] ${privateNote}` : ""}`);
    writeFileSync(outFile, JSON.stringify({ meta: { ...meta, model: modelLine }, results }, null, 2));
    // After the runtime's 90 s limit the home model is still generating the dropped call; let it
    // finish so the next case does not wait behind it.
    if (/did not finish within the 90 seconds/.test(reply)) { console.log("(cool-down 60 s)"); await sleep(60000); }
    if (c.geo) await send("Emulation.clearGeolocationOverride");
    // The page could not reach the model at all (infra, not the agent): once more after 30 s.
    if (attempt === 0 && c.newChat !== false && /Couldn’t connect to the AI router/.test(reply)) {
      results.pop(); console.log("(model not reached: once more in 30 s)"); await sleep(30000); continue;
    }
    break;
  }
  console.log("errors:", errors.length ? errors.slice(0, 10) : "none");
  ws.close();
} finally {
  await cleanup();
}
