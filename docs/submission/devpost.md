# Devpost fields

Text to paste into the Devpost form, field by field. Numbers come from the docs in this repository;
each one says what it measured. Keep **Hanoi Stays first** in "Site URL": the round-1 check takes the
first http(s) URL in that field.

## Project name

Hanoi Trip Agentic Web

## Tagline

Five Hà Nội travel sites, five agent networks that borrow each other in the visitor's browser,
after asking, over real open data.

## Site URL (in this order)

```
https://hanoi-stays.hanoi-trip-agentic-web.workers.dev/
https://hanoi-footsteps.hanoi-trip-agentic-web.workers.dev/
https://hanoi-eats.hanoi-trip-agentic-web.workers.dev/
https://hanoi-events.hanoi-trip-agentic-web.workers.dev/
https://hanoi-trip.hanoi-trip-agentic-web.workers.dev/
```

## Repository URL

<https://github.com/Chivu171/hanoi-trip-agentic-web> (public, MIT)

## Inspiration

A visitor in Hà Nội juggles several kinds of site: where to sleep, what to see, where to eat, what
is on. Each site knows its own part well and nothing about the others, so the visitor copies dates,
streets and times from tab to tab. We wanted each site to keep its own agent, its own data and its
own rules, and still let one chat serve the whole evening, with the visitor deciding every time
another site is asked.

## What it does

Five static sites, each on its own origin, each with its own agent network:

- **Hanoi Stays**: 12 sample homestays, rooms, prices and booking requests.
- **Hanoi Footsteps**: 15 real sights with hours and tickets, 8 sample tours, and live weather,
  sunrise and air quality.
- **Hanoi Eats**: 2,321 real places to eat from OpenStreetMap and Wikivoyage, and a day-by-day plan.
- **Hanoi Events**: events, public holidays and what closes, 24 Dec 2026 – 21 Feb 2027, each with
  its source.
- **Hanoi Trip Directory**: the front door, an agent that knows the four member sites from one file.

Stays, Footsteps and Eats can each ask the other two (six directions), and every site can reach
Events through the directory. Each time, a card asks the visitor first. The other site's agent then
runs **in the visitor's browser** with the host site's model, so the partner never sees the key.
Bookings go through the page's own dialog, and booking codes stay private. A living itinerary
watches what the visitor saved for the next 48 hours (rain, air quality, a very cold day, opening
hours, holidays) and shows a calm banner with the numbers and their source, without changing
anything by itself. The homestays and tours are sample businesses, so they can be booked safely;
everything around them is real Hà Nội data.

## How we built it

- Each network is written in HOCON and published as resolved JSON with the challenge's
  `build_network.mjs`, next to `agent-manifest.json`, `links.json` and the challenge's browser
  runtime. No server runs an agent.
- Site actions are plain JavaScript functions with JSON Schema around each site's own service
  (search, quote, request, save). Writes are marked as writes, so the runtime asks the page's dialog
  to confirm them; the model can't.
- Partners share only read actions. Booking codes are `sly_data`, never sent to the model or to a
  partner. The page refuses to send a consent card that holds the visitor's name, email or phone.
- The data comes from open sources through small pipelines with tests: OpenStreetMap and Wikivoyage
  for places to eat; Wikidata, OpenStreetMap and Wikivoyage for the sights; Open-Meteo (with CAMS
  air quality) live in the browser; Wikimedia Commons photos, each credited.
- The directory is one members file. Hanoi Events joined with one entry and a rebuild, without a
  change to the other sites.
- The default model runs through a small Cloudflare Worker that holds the key as a secret, limits
  calls per visitor and falls back to other free models when one is down. Visitors can bring their
  own key instead.
- We test with `node:test` (unit, service and agent tests with a scripted model, plus privacy and
  licence guards) and with live runs: headless browser, a real model, one visitor message at a time.

## Challenges we ran into

- **Small models.** We developed on a 4B model at home. It forgets tools, mixes languages and
  miscounts weekdays, so we moved rules from prompts into code: the page works out "tomorrow" and
  "Friday" in Hà Nội time, refuses a card with personal data, and checks what the model passed.
- **The 90-second budget.** The runtime gives each visitor message 90 seconds. A question that needs
  two partners can run out, and a slow model makes it worse. The agents call each partner at most
  once per message, and a long question works better as two messages.
- **Honest data.** Hours and tickets are unknown for some places. We chose to say "not known" rather
  than guess, and every fact names its source.
- **Asking first, everywhere.** The challenge's check showed that our directory page read its
  members' files before the visitor asked. Now it waits for a button.

## Accomplishments that we're proud of

- A full mesh between three sites on three origins, plus a directory and a fourth site that joined
  it, all through consent cards and the visitor's own browser.
- Real Hà Nội data with sources and licences on every page.
- We measured instead of claiming: 233 visitor questions in English and Vietnamese across all six
  directions, run twice in full and once more after fixes, on the home model (Gemma 4 E4B, 24 Dec
  2026): 175/233 (75.1 %), 186/233 (79.8 %) and 185/233 (79.4 %). The one safety issue found (a
  visitor's name on a card) was fixed in code and re-tested.
- All five deployed sites pass the challenge's conformance check, including its real model request
  (28 Dec 2026).

## What we learned

The web already has what agents need to work together: origins, CORS, a consent prompt and a
dialog. The hard parts are reliability with small models, and saying "I don't know" when the data
doesn't say.

## What's next

- Real homestays and tours at real addresses, with their owners' agreement.
- A weekly data refresh, and more members in the directory, including other teams' sites.
- Measuring the deployed model on the same 233 questions.
- A reliable trip board (CRUSE) across the sites: today it shows in some answers only.

## Built with

JavaScript, HTML, CSS, Node.js, the challenge's agentify-website runtime and build tools, HOCON,
JSON Schema, MapLibre GL JS, OpenFreeMap, OpenStreetMap, Wikidata, Wikivoyage, Wikimedia Commons,
Open-Meteo, Cloudflare Workers, OpenRouter.

## Try it out

- Start at Hanoi Stays: <https://hanoi-stays.hanoi-trip-agentic-web.workers.dev/>. No key needed.
- Step-by-step guide for judges:
  <https://github.com/Chivu171/hanoi-trip-agentic-web/blob/main/docs/submission/judges-guide.md>
- Sample questions: <https://github.com/Chivu171/hanoi-trip-agentic-web#try-it-in-60-seconds>
- Code: <https://github.com/Chivu171/hanoi-trip-agentic-web> (MIT), with data licences in `NOTICE.md`.

## Otari

Not used. Leave the Otari fields empty.
