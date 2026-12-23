# LLM proxy (Cloudflare Worker)

The site-paid model for the three Hanoi Trip sites: a visitor with no key of their own still gets
answers. Each site's `agent-manifest.json` names this Worker as `llm_router.base_url` with
`publisher_funded: true`; a visitor's own key goes to `byok_router` instead, never here.

`worker.js` does only this:

- `POST <worker>/chat/completions` (or `/v1/chat/completions`) and its CORS preflight; 404 otherwise;
- only from `ALLOWED_ORIGINS` (the three sites), with CORS for that origin; 403 otherwise;
- a rate limit per visitor IP through the `RATE_LIMITER` binding (20 calls / 60 s); 429 with `Retry-After`;
- forces `MODEL`, sets `reasoning_effort` (`REASONING_EFFORT`, default `none`; empty leaves it out),
  drops other reasoning settings, caps `max_tokens` (`MAX_TOKENS`, default 1024);
- calls `UPSTREAM` with the secret `PROVIDER_KEY`, never the caller's `Authorization`, and streams the
  answer back.

No key is in this folder. Set it as a Worker secret:

```shell
cd llm-proxy
npx wrangler deploy
npx wrangler secret put PROVIDER_KEY
```

Put the spending cap on the key itself at the provider. `ALLOWED_ORIGINS` is written by
`node scripts/partners.mjs --deploy` from `shared/js/core/sites.js`. The full checklist is in
[docs/deploy.md](../docs/deploy.md).

Tests run in Node with a fake rate limiter and provider (no wrangler, no account):
`node --test tests/llm-proxy.test.mjs`.
