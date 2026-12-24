// The site-paid LLM proxy for the three Hanoi Trip sites (docs/architecture.md §5, stage 5).
// A Cloudflare Worker: the sites' agent-manifest.json names it as llm_router.base_url
// (publisher_funded), so a visitor with no key of their own still gets answers.
//
// What it does, and nothing else:
// - only POST <base>/chat/completions (with or without /v1), and its CORS preflight;
// - only from the three sites' origins (ALLOWED_ORIGINS), with CORS for exactly that origin;
// - a rate limit per visitor IP (the RATE_LIMITER binding, 20 calls per 60 s in wrangler.jsonc);
// - forces the one chosen MODEL; when its provider fails (404, 408, 429 or 5xx) it asks the
//   FALLBACK_MODELS in order (the caller's own `models`, `route` and `provider` are dropped),
//   sets reasoning_effort (REASONING_EFFORT, default "none": a
//   small model then skips its thinking, 9 s → 2 s at home, docs/schedule.md 21/12), drops any
//   other reasoning settings, caps max_tokens (MAX_TOKENS);
// - sends the request upstream with the provider key from the Worker secret PROVIDER_KEY, never
//   the visitor's Authorization, and streams the answer back.
// The key is never in this repo, in a response or in a log. The spending cap is set on the key
// itself at the provider (docs/deploy.md).
//
// Tested in Node with fakes (tests/llm-proxy.test.mjs): no wrangler, no account, no network.

const DEFAULTS = { UPSTREAM: "https://openrouter.ai/api/v1", REASONING_EFFORT: "none", MAX_TOKENS: 1024, MAX_BODY: 256 * 1024 };
const PATHS = new Set(["/chat/completions", "/v1/chat/completions"]);
// Provider answers after which the next fallback model is asked (and any 5xx).
const RETRY = new Set([404, 408, 429]);

export default {
  async fetch(request, env) {
    return handle(request, env);
  },
};

/** The Worker's answer to one request. Exported for the tests. */
export async function handle(request, env = {}) {
  const url = new URL(request.url);
  const origin = request.headers.get("Origin") ?? "";
  const allowed = allowedOrigins(env).includes(origin);
  const cors = allowed ? corsHeaders(origin) : {};
  const reply = (status, message, extra = {}) =>
    new Response(JSON.stringify({ error: { message } }), { status, headers: { "content-type": "application/json", ...cors, ...extra } });

  if (!PATHS.has(url.pathname)) return reply(404, "Not found.");
  if (!allowed) return reply(403, "This proxy answers only the Hanoi Trip sites.");
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (request.method !== "POST") return reply(405, "Use POST.", { allow: "POST, OPTIONS" });

  // Set up wrong: say so without naming what is missing in detail, and never the key.
  if (!env.PROVIDER_KEY || !env.MODEL || !env.RATE_LIMITER?.limit) return reply(500, "The proxy is not set up.");

  const ip = request.headers.get("CF-Connecting-IP") ?? "unknown";
  const { success } = await env.RATE_LIMITER.limit({ key: ip });
  if (!success) return reply(429, "Too many requests from this address. Wait a minute and try again.", { "retry-after": "60" });

  const text = await request.text();
  if (text.length > Number(env.MAX_BODY ?? DEFAULTS.MAX_BODY)) return reply(413, "The request is too large.");
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    return reply(400, "The body must be JSON.");
  }
  if (!body || typeof body !== "object" || Array.isArray(body) || !Array.isArray(body.messages)) return reply(400, "The body needs messages.");

  // MODEL first, then each fallback while the provider fails in a way another model may not.
  const base = (env.UPSTREAM ?? DEFAULTS.UPSTREAM).replace(/\/$/, "");
  const models = [env.MODEL, ...fallbackModels(env).filter((m) => m !== env.MODEL)];
  let upstream;
  for (const [i, model] of models.entries()) {
    upstream = await fetch(`${base}/chat/completions`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${env.PROVIDER_KEY}`,
        ...(origin ? { "http-referer": origin } : {}),
        "x-title": "Hanoi Trip Agentic Web",
      },
      body: JSON.stringify(shape(body, env, model)),
    });
    if (!RETRY.has(upstream.status) && upstream.status < 500) break;
    if (i < models.length - 1) await upstream.body?.cancel();
  }
  // Stream the provider's answer through (server-sent events when stream is true).
  const headers = { ...cors, "content-type": upstream.headers.get("content-type") ?? "application/json", "cache-control": "no-store" };
  return new Response(upstream.body, { status: upstream.status, headers });
}

/** The request the provider gets: the site's model (MODEL, or a fallback), the reasoning setting, a capped answer. */
export function shape(body, env = {}, model = env.MODEL) {
  const out = { ...body, model };
  delete out.models;
  delete out.route;
  delete out.provider;
  delete out.reasoning;
  delete out.max_completion_tokens;
  const effort = env.REASONING_EFFORT ?? DEFAULTS.REASONING_EFFORT;
  if (effort) out.reasoning_effort = effort;
  else delete out.reasoning_effort;
  const cap = Number(env.MAX_TOKENS ?? DEFAULTS.MAX_TOKENS);
  const asked = Number(body.max_tokens);
  out.max_tokens = Number.isFinite(asked) && asked > 0 ? Math.min(asked, cap) : cap;
  return out;
}

/** FALLBACK_MODELS: a comma-separated list, tried in order when MODEL's providers fail. */
export function fallbackModels(env = {}) {
  return String(env.FALLBACK_MODELS ?? "").split(",").map((m) => m.trim()).filter(Boolean);
}

/** ALLOWED_ORIGINS: a comma-separated list, such as "https://a.example,https://b.example". */
export function allowedOrigins(env = {}) {
  return String(env.ALLOWED_ORIGINS ?? "").split(",").map((o) => o.trim()).filter(Boolean);
}

function corsHeaders(origin) {
  return {
    "access-control-allow-origin": origin,
    "access-control-allow-methods": "POST, OPTIONS",
    "access-control-allow-headers": "content-type, authorization",
    "access-control-max-age": "86400",
    vary: "Origin",
  };
}
