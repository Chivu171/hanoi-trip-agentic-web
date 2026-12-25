# Notices: data, text, photos and bundled code

The code in this repository is under the MIT License (see [LICENSE](LICENSE)). The files
below are not ours, or not only ours, and keep their own licences.

## Places to eat: `sites/eats/data/eateries.json`

Built by `scripts/data/run.mjs` from two sources. The file as a whole is a database under the
**Open Database License 1.0** (ODbL), because most of it comes from OpenStreetMap.

| Part | Source | Licence |
|---|---|---|
| Names, points, addresses, opening hours, phones, websites, cuisine and diet tags | © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) | [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) |
| `summary`, `priceText` and the Wikivoyage-only places | [Wikivoyage contributors, "Hanoi"](https://en.wikivoyage.org/wiki/Hanoi) (the revision is in the file's `source.attribution`) | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |

If you reuse the file, credit both sources and keep it under the ODbL. If you reuse the
Wikivoyage text, keep it under CC BY-SA 4.0. Each place lists its own sources in `sources`.

## Sights: `sites/tours/data/places.json`

Built by `scripts/data/sights.mjs` (21/12/2026) from Wikidata, OpenStreetMap, Wikivoyage and the
sights' own websites. The file as a whole is under the **ODbL 1.0**, as its `source.license` says.
Footsteps' footer shows these credits.

| Part | Source | Licence |
|---|---|---|
| Points, Wikidata ids, indoor or outdoor | [Wikidata](https://www.wikidata.org/) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| Opening hours | © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) | [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) |
| Hours, tickets, indoor or outdoor | [Wikivoyage contributors, "Hanoi" (See, Do)](https://en.wikivoyage.org/wiki/Hanoi) (the revision is in the file's `source.attribution`) | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |
| Indoor or outdoor, for a few sights | the sight's English Wikipedia article | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) (a fact read from it, no text copied) |
| Hours and tickets | each sight's own website | facts |

Each sight lists its own sources, field by field, in `sources`.

## Events: `sites/events/data/events.json`

Built by `scripts/data/events.mjs` from `scripts/data/events/seed.json`. The dates, times and
places are facts typed by hand from the pages each event links to, with the day they were seen.
Venue points come from [Wikidata](https://www.wikidata.org/) (CC0 1.0). Events' footer says so.

## Weather, sunrise and air quality (live, not stored)

Footsteps' assistant and the plan banner on Stays, Footsteps and Eats ask
[Open-Meteo](https://open-meteo.com/) in the visitor's browser. Weather data by Open-Meteo.com,
under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Air quality comes from
Open-Meteo's air quality service, built on the Copernicus Atmosphere Monitoring Service (CAMS)
forecasts. The footer of each of those three sites credits both. Nothing is stored in the repo.

## Map tiles

Maps on every site are vector tiles and styles from [OpenFreeMap](https://openfreemap.org/),
built with [OpenMapTiles](https://openmaptiles.org/) from data © OpenStreetMap contributors
(ODbL). The map credits them in its corner. The data preview page (`scripts/data/preview.html`,
for development only) uses OpenStreetMap's own tiles under its
[tile usage policy](https://operations.osmfoundation.org/policies/tiles/).

## Photos: `sites/*/img/`, `sites/tours/data/photos.json` and `sites/eats/data/photos.json`

Every photo comes from [Wikimedia Commons](https://commons.wikimedia.org/) under a free
licence: CC BY, CC BY-SA (2.0, 3.0 or 4.0) or the public domain. Each one keeps the licence its
author chose, not MIT. The author, the licence and the Commons page of each photo are in the
`photos.json` file next to it, and each page credits the photos it shows. A test fails if a
photo has no credit or a licence outside that list.

## Hand-written data

`sites/stays/data/homestays.json` and `sites/tours/data/tours.json` were written by hand for
this project and are released under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).
The homestays and tours are samples, not real businesses.

## Bundled code

- `sites/*/runtime/` is the browser agent runtime from the challenge's
  [agentic-web](https://github.com/cognizant-ai-labs/agentic-web) repository
  (`skills/agentify-website/runtime/`, commit `b33d11b`), copied as is by `npm run runtime`, under
  the **Apache License 2.0**. Its licence is in each `runtime/LICENSE.txt`. We do not change it.

- `shared/vendor/maplibre/` (copied into each site's `vendor/`) is
  [MapLibre GL JS](https://maplibre.org/) 5.24.2, © MapLibre contributors, under the BSD
  3-Clause License; its licence file is next to it.
- `scripts/data/vendor/leaflet/` is [Leaflet](https://leafletjs.com/), © Volodymyr Agafonkin and
  CloudMade, under the BSD 2-Clause License; its licence file is next to it.
