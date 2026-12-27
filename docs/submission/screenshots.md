# Screenshots for Devpost

Taken at 1440×900 from the local dev sites with the home model, by `tests/live/devpost-shots.mjs`.
The PNGs are not in the repository. They are in the night's task folder, `shots/` (see
docs/submission.md §0). Upload them to Devpost in this order, with these captions.

To retake them, for example after the deploy (ports 8000–8004 free, `config.local.json` present):

```sh
node tests/live/devpost-shots.mjs ../shots          # all nine
ONLY_SHOTS=03,05 node tests/live/devpost-shots.mjs ../shots
```

Before a picture is kept, the script checks the text visible in it: no address, no `localhost` or
`127.0.0.1` name, no brand (model makers, the browser, chains), and the Developer view closed. A
picture that fails goes to `shots/rejected/` with the reason in `shots/shots.json`. The chat
header's model badge is hidden while shooting, because it names the model and its maker. Two
runtime lines are left out of the check because they show a partner site's own address, which on
the dev sites is a local name: the host line on a consent card and the network line under each
partner in "Agents working for you". On the deployed sites both show the `…workers.dev` names; retake
shots 3–7 after the deploy if you want those instead. Headless
shots have no address bar. Answers are written by the model, so a retake shows other words.

All nine were taken on 25/12/2026 from the branch (`shots/shots.json` names the commit of each),
checked by the script, and looked at one by one. Shot 07 uses the real forecast; shot 08 uses the
made-up one (`LIVING_FORECAST=evening-rain`) and says so in its caption. Each message in shots 3–7
passed 3 of 3 graded tries in the final live check, and again in the rerun of 26–27/12/2026.

| # | File | Caption |
|---|---|---|
| 1 | `01-hub-directory.png` | The Hanoi Trip Directory: four member sites, each with its own agent network, joined through one members file. Check now asks each site whether it answers. |
| 2 | `02-eats-map.png` | Hanoi Eats: 2,321 real places to eat from OpenStreetMap and Wikivoyage; here the vegetarian-friendly ones near Hoàn Kiếm Lake. |
| 3 | `03-footsteps-tours.png` | Hanoi Footsteps' own agent answers from its own data: the sample tours on Saturday, with times, prices and seats left. |
| 4 | `04-consent-card.png` | Before Eats contacts another site, a card names the site and shows the exact request. Decline sends nothing. |
| 5 | `05-partner-answer.png` | After Allow, the Footsteps agent runs in the visitor's browser with Eats' model and answers from Footsteps' data. The panel shows which agents worked. |
| 6 | `06-booking-dialog.png` | Every booking goes through the page's own dialog. The name and email are typed here, never in the chat. The homestay is a sample: nothing is paid. |
| 7 | `07-footsteps-air.png` | Hanoi Footsteps: live US AQI for Hà Nội from Open-Meteo (CAMS forecasts), and advice that follows the level. |
| 8 | `08-plan-banner.png` | The living itinerary: a saved street-stall dinner meets a rain forecast, and the page says so with the numbers and their source. (Forecast simulated for this picture.) |
| 9 | `09-events.png` | Hanoi Events: what is on, public holidays and what closes, 24 Dec 2026 – 21 Feb 2027, each with its source. It joined the directory with one entry. |
