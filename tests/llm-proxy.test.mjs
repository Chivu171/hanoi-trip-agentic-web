// The site-paid LLM proxy (llm-proxy/worker.js), run in Node with a fake rate limiter and a
// fake provider: no wrangler, no Cloudflare account, no network.
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import worker, { handle, shape, allowedOrigins, fallbackModels } from "../llm-proxy/worker.js";

const SITE = "https://stays.example";
const KEY = "sk-test-not-a-real-key";
const BASE = "https://proxy.example";

/** A rate limiter that allows `left` calls, then refuses, and records the keys it saw. */
function limiter(left = 100) {
  return { keys: [], async limit({ key }) { this.keys.push(key); return { success: left-- > 0 }; } };
}

function env(extra = {}) {
  return { PROVIDER_KEY: KEY, MODEL: "chosen/model", ALLOWED_ORIGINS: `${SITE}, https://tours.example,https://eats.example`, RATE_LIMITER: limiter(), ...extra };
}

/** The provider: records what it got and answers with `body` (a string or a stream). */
let sent = [];
const realFetch = globalThis.fetch;
function provider({ status = 200, body = '{"choices":[{"message":{"content":"hi"}}]}', type = "application/json" } = {}) {
  sent = [];
  globalThis.fetch = async (url, init) => {
    sent.push({ url, init, body: JSON.parse(init.body) });
    return new Response(body, { status, headers: { "content-type": type } });
  };
}
afterEach(() => { globalThis.fetch = realFetch; });

function call({ path = "/v1/chat/completions", method = "POST", origin = SITE, body = { model: "visitor/model", messages: [{ role: "user", content: "hi" }] }, headers = {} } = {}) {
  return new Request(`${BASE}${path}`, {
    method, headers: { ...(origin ? { origin } : {}), "content-type": "application/json", "cf-connecting-ip": "203.0.113.7", ...headers },
    ...(method === "POST" ? { body: typeof body === "string" ? body : JSON.stringify(body) } : {}),
  });
}

test("proxy: a site's call goes upstream with the chosen model and the secret key, CORS for that site only", async () => {
  provider();
  const e = env();
  const response = await worker.fetch(call({ headers: { authorization: "Bearer visitor-key" } }), e);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("access-control-allow-origin"), SITE);
  assert.equal((await response.json()).choices[0].message.content, "hi");
  assert.equal(sent.length, 1);
  assert.equal(sent[0].url, "https://openrouter.ai/api/v1/chat/completions");
  assert.equal(sent[0].init.headers.authorization, `Bearer ${KEY}`, "the secret, never the visitor's Authorization");
  assert.equal(sent[0].body.model, "chosen/model", "the model is forced");
  assert.equal(sent[0].body.reasoning_effort, "none");
  assert.deepEqual(e.RATE_LIMITER.keys, ["203.0.113.7"], "limited by the visitor's IP");
  // Both base URL forms work: the manifest may name the Worker with or without /v1.
  assert.equal((await handle(call({ path: "/chat/completions" }), env())).status, 200);
});

test("proxy: other origins, other paths and other methods are refused before anything is sent", async () => {
  provider();
  const stranger = await handle(call({ origin: "https://evil.example" }), env());
  assert.equal(stranger.status, 403);
  assert.equal(stranger.headers.get("access-control-allow-origin"), null);
  assert.equal((await handle(call({ origin: "" }), env())).status, 403, "no Origin: no browser page of ours");
  assert.equal((await handle(call({ path: "/v1/models" }), env())).status, 404);
  assert.equal((await handle(call({ path: "/" }), env())).status, 404);
  const get = await handle(call({ method: "GET" }), env());
  assert.equal(get.status, 405);
  assert.equal(get.headers.get("allow"), "POST, OPTIONS");
  assert.equal(sent.length, 0);
});

test("proxy: the CORS preflight is answered for the three sites only", async () => {
  const ok = await handle(call({ method: "OPTIONS", origin: "https://eats.example" }), env());
  assert.equal(ok.status, 204);
  assert.equal(ok.headers.get("access-control-allow-origin"), "https://eats.example");
  assert.match(ok.headers.get("access-control-allow-methods"), /POST/);
  assert.match(ok.headers.get("access-control-allow-headers"), /content-type/);
  assert.equal(ok.headers.get("vary"), "Origin");
  assert.equal((await handle(call({ method: "OPTIONS", origin: "https://evil.example" }), env())).status, 403);
});

test("proxy: over the rate limit → 429 with Retry-After, nothing sent", async () => {
  provider();
  const e = env({ RATE_LIMITER: limiter(1) });
  assert.equal((await handle(call(), e)).status, 200);
  const second = await handle(call(), e);
  assert.equal(second.status, 429);
  assert.equal(second.headers.get("retry-after"), "60");
  assert.equal(second.headers.get("access-control-allow-origin"), SITE, "the page can read why");
  assert.equal(sent.length, 1);
});

test("proxy: a missing secret, model or rate-limit binding is a 500 that names no key", async () => {
  provider();
  for (const missing of ["PROVIDER_KEY", "MODEL", "RATE_LIMITER"]) {
    const e = env();
    delete e[missing];
    const response = await handle(call(), e);
    assert.equal(response.status, 500, missing);
    assert.doesNotMatch(await response.text(), /sk-|PROVIDER_KEY/);
  }
  assert.equal(sent.length, 0);
});

test("proxy: bad bodies are refused: not JSON, no messages, too large", async () => {
  provider();
  assert.equal((await handle(call({ body: "not json" }), env())).status, 400);
  assert.equal((await handle(call({ body: { model: "x" } }), env())).status, 400);
  assert.equal((await handle(call({ body: { messages: [{ role: "user", content: "x".repeat(300000) }] } }), env())).status, 413);
  assert.equal(sent.length, 0);
});

test("proxy: reasoning settings and answer length are the site's, not the caller's", () => {
  const body = { model: "big/model", messages: [], reasoning: { effort: "high" }, reasoning_effort: "high", max_tokens: 99999, max_completion_tokens: 99999 };
  const out = shape(body, { MODEL: "chosen/model" });
  assert.deepEqual(
    { model: out.model, reasoning: out.reasoning, reasoning_effort: out.reasoning_effort, max_tokens: out.max_tokens, max_completion_tokens: out.max_completion_tokens },
    { model: "chosen/model", reasoning: undefined, reasoning_effort: "none", max_tokens: 1024, max_completion_tokens: undefined });
  assert.equal(shape({ messages: [], max_tokens: 200 }, { MODEL: "m", MAX_TOKENS: "512" }).max_tokens, 200, "a smaller ask stays");
  assert.equal(shape({ messages: [] }, { MODEL: "m", MAX_TOKENS: "512" }).max_tokens, 512);
  // An empty REASONING_EFFORT leaves it out, for a model that must reason (docs/deploy.md).
  assert.equal("reasoning_effort" in shape({ messages: [], reasoning_effort: "high" }, { MODEL: "m", REASONING_EFFORT: "" }), false);
  assert.deepEqual(allowedOrigins({ ALLOWED_ORIGINS: " https://a.example ,https://b.example," }), ["https://a.example", "https://b.example"]);
});

test("proxy: the caller cannot pick models; the site's fallbacks follow its model", () => {
  const body = { messages: [], models: ["paid/huge"], route: "fallback", provider: { order: ["x"] } };
  const none = shape(body, { MODEL: "chosen/model" });
  assert.deepEqual([none.model, none.models, none.route, none.provider], ["chosen/model", undefined, undefined, undefined]);
  assert.equal(shape(body, { MODEL: "chosen/model" }, "b/one").model, "b/one");
  assert.deepEqual(fallbackModels({ FALLBACK_MODELS: " b/one, ,c/two," }), ["b/one", "c/two"]);
  assert.deepEqual(fallbackModels({}), []);
});

test("proxy: a failing provider makes it ask the fallback models in order, a caller error does not", async () => {
  const statuses = { "chosen/model": 404, "b/one": 503, "c/two": 200 };
  sent = [];
  globalThis.fetch = async (url, init) => {
    const body = JSON.parse(init.body);
    sent.push({ url, init, body });
    return new Response(`{"from":"${body.model}"}`, { status: statuses[body.model], headers: { "content-type": "application/json" } });
  };
  const fb = { FALLBACK_MODELS: "b/one,c/two" };
  const ok = await handle(call(), env(fb));
  assert.equal(ok.status, 200);
  assert.equal((await ok.json()).from, "c/two");
  assert.deepEqual(sent.map((s) => s.body.model), ["chosen/model", "b/one", "c/two"]);
  assert.ok(sent.every((s) => s.body.models === undefined));
  // All fail: the last answer comes back as it is.
  statuses["c/two"] = 429;
  assert.equal((await handle(call(), env(fb))).status, 429);
  // A bad request is the caller's: no other model is asked.
  statuses["chosen/model"] = 400;
  sent = [];
  assert.equal((await handle(call(), env(fb))).status, 400);
  assert.equal(sent.length, 1);
  // No fallbacks: one call, as before.
  statuses["chosen/model"] = 404;
  sent = [];
  assert.equal((await handle(call(), env())).status, 404);
  assert.equal(sent.length, 1);
});

test("proxy: a streamed answer passes through as it comes; provider errors keep their status", async () => {
  const chunks = ["data: {\"choices\":[{\"delta\":{\"content\":\"Xin\"}}]}\n\n", "data: [DONE]\n\n"];
  const stream = new ReadableStream({ start(c) { for (const chunk of chunks) c.enqueue(new TextEncoder().encode(chunk)); c.close(); } });
  provider({ body: stream, type: "text/event-stream" });
  const response = await handle(call({ body: { messages: [], stream: true } }), env());
  assert.equal(response.headers.get("content-type"), "text/event-stream");
  assert.equal(await response.text(), chunks.join(""));
  assert.equal(sent[0].body.stream, true);
  provider({ status: 402, body: '{"error":{"message":"Insufficient credits"}}' });
  const broke = await handle(call(), env());
  assert.equal(broke.status, 402);
  assert.doesNotMatch(await broke.text(), new RegExp(KEY));
});

test("proxy: the repo holds no key: wrangler.jsonc has vars and the binding, no secret", async () => {
  const config = await readFile(new URL("../llm-proxy/wrangler.jsonc", import.meta.url), "utf8");
  assert.match(config, /"RATE_LIMITER"/);
  assert.match(config, /"limit": 20, "period": 60/);
  assert.doesNotMatch(config, /PROVIDER_KEY"\s*:|sk-[a-z0-9]/i);
  const source = await readFile(new URL("../llm-proxy/worker.js", import.meta.url), "utf8");
  assert.doesNotMatch(source, /sk-[a-z0-9-]{10,}/i);
});
