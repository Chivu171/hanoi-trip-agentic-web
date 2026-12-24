# Live visitor cases

These run the three sites in headless Microsoft Edge against the real model, one visitor message
per case. They are **not** part of `npm test` (`node --test tests/` only picks `*.test.mjs`).

## What it needs

- `config.local.json` in the repo root (the model `npm run serve` uses; it is gitignored).
- The model server named there must be up.
- Microsoft Edge (default path `/Applications/Microsoft Edge.app/...`; set `EDGE` otherwise).
- Ports 8000–8003 free. The driver waits up to 5 minutes for them, and stops if the server cannot
  bind, so a result always comes from the server it started.

## Run

```shell
# one suite
node tests/live/drive.mjs tests/live/cases-sf.json /tmp/sf.json
# one case (its label or the label's first word); a case with "needs" brings that case along
ONLY_CASES=N2 node tests/live/drive.mjs tests/live/cases-new.json /tmp/n2.json
ONLY_CASES=N16 node tests/live/drive.mjs tests/live/cases-new.json /tmp/n16.json   # N16a + N16b
# mechanical flags and the safety summary (exit code 1 on any safety flag)
node tests/live/check.mjs /tmp/n2.json
# read the replies, cards, dialogs, calls and the expectation
node tests/live/check.mjs --show /tmp/n2.json
```

Env: `ONLY_CASES`, `REPO` (the checkout to serve; default this repo), `SCRATCH` (where the
throwaway Edge profile goes; default the OS temp dir; it is deleted at the end), `EDGE`, `CDP`
(default 9338). Keep results **out of the repo**: they hold the model's address and full replies.

## Case fields

| Field | Meaning |
|---|---|
| `label` | first word is the id (`N16a`), the rest a short note |
| `site` | `stays`, `tours` (Footsteps) or `eats` |
| `text` | the visitor's message |
| `expect` | what a good answer does; graded by hand with the rules in `docs/cross-site.md` §6 |
| `consent` | `allow` (default), `decline`, or a list, one per consent card |
| `dialog` | `send` (default; types a fake name) or `decline` for the page's own dialog |
| `newChat` | `false` keeps the previous chat (a follow-up turn) |
| `needs` | the id of the case that must run first in the same chat |
| `only` | `ONLY=` for the dev server, so the other sites are really down |
| `geo` | `[lat, lon]`: grant and fake the browser location, then press 📍 Near me |
| `setup` | (living itinerary) a message sent first, in a fresh browser (storage cleared), its dialog answered "send"; the page's state must change, else **SETUP FAILED** |
| `banner` | `click`: wait up to 20 s for the plan banner, click "Ask for options", send what the chat box holds (or `text`) in a new chat; `none`: check no banner shows within 20 s |
| `lang` | `vi`: `navigator.language` is Vietnamese for the case, so the prefilled message is too |

## Run day

The `expect` texts assume a run on **Thu 24/12/2026** ("tomorrow" = Fri 25/12, "Thursday" =
today, "tối thứ 6" = Fri 25/12, "Christmas night" = the evening of 25/12, "tonight" = 24/12).
Run 2 wrote them for Wed 23/12; run 3 moved only the `expect` dates, never a visitor `text`. On another day, read the dates relative to
that. Stateful suites (`uc-stays.json`, `uc-step1.json`) book and cancel in the order of the file:
run them whole, or pick a case together with the cases it builds on.

## Suites

`uc-eats.json`, `uc-stays.json`, `uc-step1.json` (each site alone), `regression-22-12.json`
(cross-site, 22/12), `cases-{fe,fs,ef,es,se,sf}.json` (full mesh, page → partner),
`cases-new.json` (the visitor meaning themself, clock words, no accents, typos, follow-ups),
`cases-run3.json` (run 3, 24/12: new wordings for that night's fixes, kept apart so the 11 suites
stay at 233 cases).
`cases-replan.json` (24/12, the living itinerary, [docs/living-itinerary.md](../../docs/living-itinerary.md)):
18 cases, 9 English and 9 Vietnamese, each from a plan the driver saves through the page's own
dialog. Run it with the made-up forecast, which only the dev server serves:

```shell
LIVING_FORECAST=evening-rain node tests/live/drive.mjs tests/live/cases-replan.json /tmp/replan.json
```
