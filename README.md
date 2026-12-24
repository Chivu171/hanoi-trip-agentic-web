# Hanoi Trip Agentic Web

Entry for the **Open Agentic Web Challenge** (Track 1: agentify an existing website).
Deadline: **11 Jan 2027, 16:00 UTC (23:00 Hanoi time)**.

## Idea

Three Hanoi travel sites for visitors from abroad. Each one lists many places, not a single
business, and each has its own browser-run AI agent. The agents can borrow each other to plan
a trip in one chat:

| Site | Agent network | What a visitor does there |
|---|---|---|
| `sites/stays` · **Hanoi Stays** | `hanoi_stays` | Browse 12 homestays on a map, compare rooms, send a booking request |
| `sites/tours` · **Hanoi Footsteps** | `hanoi_footsteps` | See 15 real sights (hours, tickets, tips) and request seats on 8 tours |
| `sites/eats` · **Hanoi Eats** | `hanoi_eats` | Find among 2,321 real places to eat (by name, food, open at a time, veggie, price, near you), save them to a day-by-day plan |

Places to eat are real, from OpenStreetMap and Wikivoyage (`npm run data`, see
[docs/data-pipeline-eats.md](docs/data-pipeline-eats.md)); they can't be booked here, only saved to a
plan. The sights are real places, their hours, tickets and locations from Wikidata, OpenStreetMap,
Wikivoyage and each sight's own website, every fact naming its source (`npm run data:sights`, see
[docs/data-pipeline-footsteps.md](docs/data-pipeline-footsteps.md)). Homestays and tours are fictional samples, so they can be
booked: bookings are **requests** that start `pending`, and a simulated host confirms them a
few seconds later. Nothing is paid. Weather, sunrise and air quality come from Open-Meteo (`shared/js/core/weather.js`, `shared/js/core/air-quality.js`; CC BY 4.0, air quality from CAMS).

Demo question: *"A room near the lake for 2 nights. Is there a food tour on Saturday night?
And a vegetarian dinner on Sunday."* The Hanoi Stays agent answers with its own data, asks the
guest for consent, then loads `hanoi_footsteps` and `hanoi_eats` from the other sites and runs them
**in the guest's browser**, with Hanoi Stays' model. The other sites never see the key.

## How it works (per the challenge MVP spec)

- Each site publishes static, public files: `agent-manifest.json`, `<name>.network.json`, `links.json`, plus `runtime/`.
- `<name>.network.json` and the files under `bridge/` and `.well-known/` are generated from `.hocon` sources with the `agentify-website` skill's `build_network.mjs` (Node ≥ 22). Never hand-edit them.
- Hanoi Eats has its assistant working: see [docs/eats-agent.md](docs/eats-agent.md) for the diagram, the actions and a test run with a real model.
- Hanoi Stays has a two-agent assistant (`stays_desk` + `stays_bookings`) that books with the guest's confirmation and asks Hanoi Eats with their consent: see [docs/stays-agent.md](docs/stays-agent.md). The guest types their name and email in the confirmation dialog, never in the chat, and the booking code reaches only them (`sly_data`).
- Hanoi Footsteps has a two-agent assistant (`footsteps_guide` + `footsteps_bookings`): sights with hours and tickets on the visitor's day, tours with free seats, weather, sunrise and air quality from Open-Meteo, and tour requests after the guest confirms. It asks Hanoi Eats for food near a sight, and Hanoi Stays asks it what to see near a homestay: see [docs/footsteps-agent.md](docs/footsteps-agent.md).
- The hub is the front door: an agent directory (`hanoi_directory`) that knows every member site from one file, `sites/hub/members.json`. A new business joins with one entry there and `npm run agents`, without any change to the three sites. The fourth site, Hanoi Events (events, public holidays and what closes, 24 Dec 2026 – 21 Feb 2027, real dates with sources), joined that way: see [docs/agent-directory.md](docs/agent-directory.md).
- Site actions (`website_*`) are JS functions with JSON Schema. Write actions need the guest's confirmation.
- No server and no API keys in the repo. Hosted on GitHub Pages over HTTPS.

## Run locally

```shell
npm run serve        # hub :8000, stays :8001, tours :8002, eats :8003, events :8004
LOCAL_LLM=off npm run serve   # as deployed: ignore config.local.json, visitors bring a key in ⚙
npm run data         # Eats: places to eat from OpenStreetMap and Wikivoyage
npm run data:sights  # Footsteps: the 15 sights' facts from Wikidata, OSM, Wikivoyage, official sites
npm test             # domain, service and agent tests (node:test, Node >= 22)
npm run runtime      # copy the agent runtime from the skill (pinned commit) into sites with agents
npm run agents       # build agents/*.hocon into network files (add -- --check to only compare)
node scripts/fetch-photos.mjs tours   # sight photos (Footsteps), from Wikimedia Commons
node scripts/fetch-photos.mjs eats    # dish photos (Eats); add --force or --only=pho,coffee
```

Each site has one address on this machine, for its page and for its partners alike: Stays
`http://localhost:8001`, Footsteps `http://127.0.0.1:8002`, Eats `http://[::1]:8003`, the hub `http://localhost:8000`, Events `http://127.0.0.1:8004` (the server
binds `127.0.0.1` and `::1`). Open each site under that name: the three assistants call each
other there, and the runtime then knows which site the visitor is on (docs/cross-site.md).
`ONLY=hub,stays,tours npm run serve` serves some sites only, e.g. to try a partner that is down.

To open it from a phone or tablet on your tailnet: `BIND="127.0.0.1 ::1 $(tailscale ip -4)" npm run serve`.

The agents need the challenge repo cloned next to this one (`../agentic-web`, or set
`AGENTIC_WEB`). To use your own model while developing, put a gitignored `config.local.json`
at the root: `{"llm": {"base_url": "http://<host>:1234/v1", "model": "<model id>", "byok_router": "https://openrouter.ai/api/v1"}}`.
`npm run serve` then serves it as the sites' default model; the files on disk stay unchanged.
Otherwise visitors enter their own OpenRouter key in the chat's ⚙ settings.

Each site gets its own port, so each is its own origin, like separate domains. Use the server
rather than opening files: browsers don't run JavaScript modules from `file://`.

Sites link to each other with the trip's details, e.g. a sent tour request offers
`http://localhost:8003/?date=2026-12-12&people=2&near=21.03,105.85#browse` (places to eat near
the meeting point). Stays reads `checkIn, checkOut, guests`; Footsteps reads `date, until, people`;
Eats reads `date, people, near`.

## Layout

Small modules, one job each (SOLID). Business rules never touch the DOM; the UI never decides
a rule. Every operation returns `{ok: true, ...}` or `{ok: false, errors: {field: message}}` and
changes nothing when it refuses, which is what the agents' site actions will wrap.

```
sites/hub/                 the hub: agent directory (members.json), network map, member cards
shared/                   the one place to edit shared code; copied into each site
  js/core/                no DOM: calendar, money, geo, opening hours, weather (Open-Meteo),
                          request ledger, host simulator, storage, repository, dataset loader, site list
  js/ui/                  DOM pieces: map view (MapLibre GL), drawer, results list, filters,
                          contact fields, request list, …
  css/base.css            shared styles (each site adds css/theme.css)
  vendor/maplibre/        MapLibre GL JS 5.24.2 (BSD-3); map style in js/ui/map-style.js (OpenFreeMap, no key)
sites/<site>/             stays | tours | eats | events, each deployable on its own
  index.html, css/theme.css, favicon.svg
  data/*.json             {source: {name, url, license, fetchedAt, sample}, items: [...]}
  img/places/, img/dishes/   sight photos (tours), dish photos (eats); credits in data/photos.json
  js/domain/              rules: filters, pricing, availability, booking limits
  js/services/            one service per site: search, quote, request, look up, cancel
  js/ui/                  cards, detail drawer, request form, page filters
  js/app.js               composition root: builds and connects the pieces, no rules
  js/shared/, vendor/, css/base.css   copies from shared/ (don't edit)
  agents/                 hocon sources → built network files (Eats so far)
  js/agent/               what the assistant sees: a page object and the action definitions
  site-actions.js, site.js, bridge/   register actions, mount the chat, share reads with other sites
  runtime/                the challenge's agent runtime, copied by npm run runtime (don't edit)
scripts/
  serve.mjs               serve the hub + 4 sites (Node, no dependencies)
  fetch-photos.mjs        fetch free-licence photos; which ones: photo-sources.mjs
  sync-shared.sh          copy shared/ into every site
  copy-runtime.sh         npm run runtime
  build-agents.sh         npm run agents
tests/                    node:test; a test fails if a site's copy of shared/ is stale
docs/                     notes, schedule, spec checklist
```

All three pages share one layout (in `shared/css/base.css`): a search bar, a strip of filter
chips, a list of rows and a big map. Each site's `css/theme.css` gives it its own look:
lacquer red for Eats, ocean blue for Stays, jade and gold for Footsteps. Eats and Footsteps
open with a photo hero that slowly changes picture, then a row of postcards.

Photos come only from Wikimedia Commons under a free licence (CC0, CC BY, CC BY-SA,
public domain), each credited on the page. A test fails if one isn't. Dish photos show the
dish, not the listed (sample) place, and the page says so.

Edit shared code in `shared/`, then run `./scripts/sync-shared.sh`.

## Status

Schedule: [docs/schedule.md](docs/schedule.md). Where everything runs, why Cloudflare, and how the data gets from the pipelines to the sites: [docs/deploy-architecture.md](docs/deploy-architecture.md).

- [x] UI for the three sites + hub: aggregators with map, filters, details, booking requests (no agents yet)
- [ ] Run the upstream example `marrow_point_pizza_agentified` locally
- [ ] Data pipeline: real context data (sights, weather, holidays) with provenance
- [x] Hanoi Stays + `hanoi_stays` network (≥ 2 agents) — 20/12
- [x] Hanoi Footsteps + `hanoi_footsteps` network (≥ 2 agents) on a second origin — 22/12
- [ ] Cross-site borrow with consent (Stays → Eats 20/12; Footsteps → Eats and Stays → Footsteps 22/12, locally); prove the key isn't leaked (DevTools Network)
- [ ] Error cases: wrong network, loops, limits, blocked domain
- [ ] Extension: CRUSE UI or cross-site booking via `bridge/`
- [ ] Deploy to GitHub Pages, record < 2 min video, submit on Devpost

## License

Code: [MIT](LICENSE). Data, text and photos keep their own licences: places to eat are ODbL
(© OpenStreetMap contributors) with Wikivoyage text under CC BY-SA 4.0, and photos are under
their Wikimedia Commons licences. See [NOTICE.md](NOTICE.md).

Upstream: <https://github.com/cognizant-ai-labs/agentic-web>
