# Screenshots for Devpost

Taken at 1440×900 on the deployed sites on 28/12/2026, by `tests/live/devpost-shots.mjs`. The home model
answered the chats in place of the deployed one, so the run spent none of the provider's daily calls.
The PNGs are not in the repository. They are in `~/Documents/hanoi-trip-devpost-shots/` on the owner's
machine. Upload them to Devpost in this order, with these captions.

To retake them (`config.local.json` present, the home model running):

```sh
node tests/live/devpost-shots.mjs ~/Documents/hanoi-trip-devpost-shots          # all nine
ONLY_SHOTS=03,05 node tests/live/devpost-shots.mjs ~/Documents/hanoi-trip-devpost-shots
```

Before the script keeps a picture, it checks the text visible in it: no address, no `localhost` or
`127.0.0.1` name, no brand (model makers, the browser, chains), the Developer view closed, and the words
the picture is about. A picture that fails goes to `rejected/`, with the reason in `shots.json`, and the
run ends with exit code 1. The script hides the chat header's model badge, because the badge names the
model and its maker. The model writes the answers, so a retake shows other words. Look at each picture
before you upload it.

Shot 07 uses the real forecast. Shot 08 uses a made-up one, and its caption says so.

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
