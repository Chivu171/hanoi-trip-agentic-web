# Hanoi Trip Agentic Web

An entry for the **Open Agentic Web Challenge**, Track 1 (agentify an existing website).

Five small websites for visitors to Hà Nội, each on its own origin and each with its own agent
network that runs in the visitor's browser. A homestay site, a sights-and-tours site, a site with
the city's places to eat, a site of events and public holidays, and a directory that knows them
all. When a question is outside one site's knowledge, its agent asks the visitor, then borrows the
other site's agent and runs it locally, with its own model. The places to eat, the sights, the
events, the weather and the air quality are real Hà Nội data with their sources. The homestays and
tours are sample businesses, so they can be "booked" safely: nothing is paid or sent to anyone.

**How it all works, end to end:** [docs/architecture-en.md](docs/architecture-en.md), one document in
English with diagrams: the sites and their agents, one message, cross-site consent, privacy, the model
proxy, data, hosting and testing.

## The five sites

| Site | URL | What it has |
|---|---|---|
| **Hanoi Stays** (start here) | <https://hanoi-stays.hanoi-trip-agentic-web.workers.dev/> | 12 sample homestays on a map, rooms, prices, booking requests |
| **Hanoi Footsteps** | <https://hanoi-footsteps.hanoi-trip-agentic-web.workers.dev/> | 15 real sights (hours, tickets, tips), 8 sample tours, live weather, sunrise and air quality |
| **Hanoi Eats** | <https://hanoi-eats.hanoi-trip-agentic-web.workers.dev/> | 2,321 real places to eat (OpenStreetMap + Wikivoyage), a day-by-day plan |
| **Hanoi Events** | <https://hanoi-events.hanoi-trip-agentic-web.workers.dev/> | events, public holidays and what closes, 24 Dec 2026 – 21 Feb 2027, each with its source |
| **Hanoi Trip Directory** (hub) | <https://hanoi-trip.hanoi-trip-agentic-web.workers.dev/> | the front door: an agent directory of the four member sites |

No key is needed: the sites pay for a default model through a small proxy. You can also bring
your own OpenRouter key in the chat's ⚙ settings.

## Try it in 60 seconds

Open Hanoi Stays and type, one message at a time:

1. *"Dinner near Lakeview Tube House tonight?"* A card asks whether Stays may contact Hanoi Eats.
   Press **Allow**. The Eats agent runs in your browser and answers with places to eat next to that
   homestay, by Hoàn Kiếm Lake, from Eats' data.
2. *"Book the Fig Tree Room at Old Well Courtyard for 2 people, check-in tomorrow, 2 nights"*. The
   page's own dialog opens. Type a made-up name and email there (never in the chat) and send. The
   request starts as *pending*, and a simulated host confirms it a few seconds later.

Then on Hanoi Footsteps: *"Which tours have seats on Saturday for 2 people?"* (its own sample
tours) and *"How's the air today? OK to jog round the lake?"* (live US AQI for Hà Nội). On Hanoi
Eats: *"Is the Temple of Literature open on Friday?"* (Eats asks Footsteps, after a card).
Answers take from a few seconds to about a minute. The full walk-through is in
[docs/submission/judges-guide.md](docs/submission/judges-guide.md).

## How the agents work together

Every site publishes the files the challenge's MVP spec asks for: `agent-manifest.json`, its
network as resolved JSON (`<name>.network.json`, built from a `.hocon` source with the challenge's
`build_network.mjs`), `links.json` and the challenge's browser runtime in `runtime/`.

| Site | Network | Agents | Site actions (`website_*`) | Can ask |
|---|---|---|---|---|
| Stays | `hanoi_stays` | `stays_desk` (front), `stays_bookings`, `stays_board` | search, homestay, quote, my requests, request and cancel a booking, trip board | Eats, Footsteps, Directory |
| Footsteps | `hanoi_footsteps` | `footsteps_guide` (front), `footsteps_bookings`, `footsteps_board` | search and get sights and tours, weather, my requests, request and cancel a tour, trip board | Eats, Stays, Directory |
| Eats | `hanoi_eats` | `eats_guide` | search and get places, the plan (get, save, remove, a food day, save a day, export), trip board | Footsteps, Stays, Directory |
| Events | `hanoi_events` | `events_guide` | find events, day info (holidays, closures) | Directory |
| Directory | `hanoi_directory` | `directory_desk` | list members, find a member | Stays, Footsteps, Eats, Events |

Stays, Footsteps and Eats form a full mesh: each can ask the other two (six directions). Each
borrow happens only after the visitor agrees on a card. The borrowed agent runs **in the visitor's
browser**, with the host site's model, so the partner site never sees the key and can't change the
model. Partners only share read actions. How a borrow runs, step by step:
[architecture §5](docs/architecture-en.md#5-cross-site-borrowing) (detail, in Vietnamese: [docs/cross-site.md](docs/cross-site.md)).

## The directory, and how a new site joins

The hub's network, `hanoi_directory`, knows every member site from one file,
[`sites/hub/members.json`](sites/hub/members.json). To join, a site adds one entry (name, what it
offers, its network URL) and runs `npm run agents`. The directory's agent then routes questions to
it, and every member can reach it through the directory, with no change to the other sites. Hanoi
Events joined that way. A visitor on another member's page reaches Events through the directory
with two cards, one for the directory and one for Events ("· via Hanoi Trip Directory"); this
two-hop route worked in some tries only on 25/12 (see Limits), so it is not in the sample
questions. The hub
page contacts no member before the visitor asks; its **Check now** button checks which member
sites answer. Details: [architecture §6](docs/architecture-en.md#6-the-hanoi-trip-directory-and-how-a-site-joins)
(detail, in Vietnamese: [docs/agent-directory.md](docs/agent-directory.md)).

## The living itinerary

Stays, Footsteps and Eats look at what the visitor saved for the **next 48 hours** (a meal, a tour,
a check-in) and compare it with a fresh forecast: rain (a chance of at least 60 % and at least
0.5 mm in an hour), air quality (US AQI above 150), a very cold day (daily mean at or below 13 °C),
the place's own hours, and public holidays from Hanoi Events. When something is at risk the page
shows a calm banner with the numbers and their source, and an **Ask for options** button that puts
a question in the chat. It never changes the plan by itself. This runs in the page, with no model.
Details: [architecture §8](docs/architecture-en.md#8-the-living-itinerary) (detail, in Vietnamese:
[docs/living-itinerary.md](docs/living-itinerary.md)).

## The trip board (CRUSE extension)

The agents can answer with a trip board: one table across the sites, with buttons that open the
page's own dialog (for example "Save to my plan" on Eats). It is built on the runtime's CRUSE
support. With the small model we test on, it is not reliable yet: on 25/12/2026 the board showed in
2 of 10 tries, and the Stays booking form in 2 of 6; on 26/12, on a faster home model and after a
fix, in 7 of 20 (with its Save buttons in 1) and 2 of 8. So it is not in the sample questions above.
Details: [architecture §9](docs/architecture-en.md#9-the-cruse-trip-board-and-the-stays-form) (detail, in Vietnamese:
[docs/cruse-trip-board.md](docs/cruse-trip-board.md)).

## Privacy and consent

- **A card before any other site is contacted.** It names the site and shows the request. Allow
  runs it once, Always allow remembers the site, Decline sends nothing.
- **No personal data on a card.** The page refuses to send a request that holds the visitor's name,
  email or phone number, and says so.
- **Every write goes through the page's own dialog.** The model cannot confirm it. The name and
  email are typed in the dialog, never in the chat.
- **Booking codes stay private.** They are `sly_data`, shown under "Private to you" and never sent
  to the model or to a partner.
- **The key never reaches a partner.** The default model's key is a secret of the proxy (a
  Cloudflare Worker); the pages hold no key. A visitor's own key goes only to the BYOK router.
- The "Agents working for you" panel shows which sites' agents ran for the current answer.

## Run it locally

Needs Node.js 22 or newer and the challenge repository cloned next to this one
(`../agentic-web`, or set `AGENTIC_WEB`).

```shell
npm test                       # unit, service and agent tests (node:test, no network)
LOCAL_LLM=off npm run serve    # as deployed: hub :8000, Stays :8001, Footsteps :8002, Eats :8003, Events :8004
npm run agents -- --check      # the network files match their .hocon sources
```

Open each site under its own dev name, so each is its own origin: hub `http://localhost:8000`,
Stays `http://localhost:8001`, Footsteps `http://127.0.0.1:8002`, Eats `http://[::1]:8003`, Events
`http://127.0.0.1:8004`. With `LOCAL_LLM=off` the chat asks for your own key in ⚙. To use a model on
your machine instead, put a gitignored `config.local.json` at the root:
`{"llm": {"base_url": "http://<host>:1234/v1", "model": "<model id>"}}`. `npm run serve` then
serves it as the default model; the files on disk stay unchanged.

Other commands: `npm run data` (rebuild the places to eat), `npm run data:sights`, `npm run
data:events`, `npm run runtime` (copy the runtime from the challenge repo at the pinned commit),
`./scripts/sync-shared.sh` (copy `shared/` into each site). The live visitor runs (headless Edge
and a real model) are in [tests/live/](tests/live/README.md), outside `npm test`.

## Data sources and licences

The code is under the [MIT License](LICENSE). Data, text and photos keep their own licences, and
each page credits what it shows. Full list: [NOTICE.md](NOTICE.md).

| Data | Source | Licence |
|---|---|---|
| Places to eat | © OpenStreetMap contributors; Wikivoyage "Hanoi" | ODbL 1.0; Wikivoyage text CC BY-SA 4.0 |
| Sights | Wikidata, OpenStreetMap, Wikivoyage, the sights' own sites | ODbL 1.0 (Wikidata CC0) |
| Events and holidays | typed by hand from the linked pages; venue points from Wikidata | facts; CC0 |
| Weather, sunrise, air quality | Open-Meteo (air quality from CAMS forecasts), live in the browser | CC BY 4.0 |
| Photos | Wikimedia Commons, credited one by one | CC BY, CC BY-SA or public domain |
| Map | OpenFreeMap tiles from OpenStreetMap data; MapLibre GL JS | ODbL; BSD-3-Clause |
| Agent runtime | the challenge's `agentify-website` skill, copied unchanged | Apache-2.0 |
| Homestays and tours | written for this project, sample businesses | CC0 |

## Limits

- **The homestays and tours are samples.** Booking requests are simulated and stay in your browser.
- **Answers vary.** We measured 233 visitor questions in English and Vietnamese, across all six
  directions, on a small model at home (Gemma 4 E4B, 24/12/2026): 175/233 (75.1 %) in a first full
  run, 186/233 (79.8 %) in a second, and 185/233 (79.4 %) after the fixes of that night. Every
  failure and its cause is listed in [docs/cross-site.md](docs/cross-site.md) §6 (in Vietnamese). The deployed
  sites use a different, larger free model (NVIDIA Nemotron 3 Ultra through OpenRouter, with two
  fallbacks), which we have not measured on those questions.
- **The free model can be busy or limited.** The proxy allows 20 model calls a minute per visitor
  (one message makes several) and tries two fallback models when the first fails. If the chat shows
  a model error, wait a minute and try again, or use your own key in ⚙.
- **The runtime gives one message 90 seconds.** A question that needs two partners at once can run
  out of time; asking in two messages works better.
- **A partner that hangs is not timed out** by the runtime, so the chat waits. A partner that is
  down is reported with its link.
- **The trip board** works only sometimes (see above). So does the two-hop route through the
  directory: on 25/12, both two-card questions we ran failed at least once (the small
  model sent the question to another member, or answered with links instead of asking).
- Commit hashes cited in `docs/` before 26/12/2026 refer to the history before publication and may
  not exist in this repository.

## Repository layout

```
sites/<site>/      hub | stays | tours (Footsteps) | eats | events: each deployable on its own
  agents/          .hocon sources; <name>.network.json, bridge/, .well-known/ are built from them
  js/domain/       rules (filters, prices, availability, limits), no DOM
  js/services/     one service per site; js/agent/ wraps it as site actions
  data/, img/      the site's data and photos, with their sources
  runtime/         the challenge's runtime (copied, never edited)
shared/            code shared by the sites (calendar, weather, map, request ledger, chat pieces)
scripts/           dev server, data pipelines, agent build, deploy
llm-proxy/         the Cloudflare Worker that holds the default model's key
tests/             node:test; tests/live/ has the live visitor runs
docs/              architecture-en.md (start here), design notes (mostly in Vietnamese), the
                   schedule and the submission material
```

Challenge repository: <https://github.com/cognizant-ai-labs/agentic-web>
