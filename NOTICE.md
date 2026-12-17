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

## Map tiles

Maps on every site are vector tiles and styles from [OpenFreeMap](https://openfreemap.org/),
built with [OpenMapTiles](https://openmaptiles.org/) from data © OpenStreetMap contributors
(ODbL). The map credits them in its corner. The data preview page (`scripts/data/preview.html`,
for development only) uses OpenStreetMap's own tiles under its
[tile usage policy](https://operations.osmfoundation.org/policies/tiles/).

## Photos: `sites/*/img/` and `sites/*/data/photos.json`

Every photo comes from [Wikimedia Commons](https://commons.wikimedia.org/) under a free
licence: CC BY, CC BY-SA (2.0, 3.0 or 4.0) or the public domain. Each one keeps the licence its
author chose, not MIT. The author, the licence and the Commons page of each photo are in the
`photos.json` file next to it, and each page credits the photos it shows. A test fails if a
photo has no credit or a licence outside that list.

## Hand-written data

`sites/stays/data/homestays.json`, `sites/tours/data/tours.json` and
`sites/tours/data/places.json` were written by hand for this project and are released under
[CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). The homestays and tours are
samples, not real businesses.

## Bundled code

- `shared/vendor/maplibre/` (copied into each site's `vendor/`) is
  [MapLibre GL JS](https://maplibre.org/) 5.24.2, © MapLibre contributors, under the BSD
  3-Clause License; its licence file is next to it.
- `scripts/data/vendor/leaflet/` is [Leaflet](https://leafletjs.com/), © Volodymyr Agafonkin and
  CloudMade, under the BSD 2-Clause License; its licence file is next to it.
