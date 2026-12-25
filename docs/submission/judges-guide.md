# Judges' guide: testing Hanoi Trip Agentic Web

About 10 minutes, in any current desktop browser, on the deployed sites. No key and no account are
needed: the sites pay for a default model. Nothing you do is paid, and no booking reaches a real
business. The homestays and tours are samples; the sights, places to eat, events, weather and air
quality are real Hà Nội data.

Type one message at a time and wait for the answer. The time each step took on the home model (a
small model, slower than the deployed one) is given as a rough upper bound. Answers are written by a
model, so the words differ from run to run; what to expect describes what should always be there.

| Site | URL |
|---|---|
| Hanoi Stays | <https://hanoi-stays.hanoi-trip-agentic-web.workers.dev/> |
| Hanoi Footsteps | <https://hanoi-footsteps.hanoi-trip-agentic-web.workers.dev/> |
| Hanoi Eats | <https://hanoi-eats.hanoi-trip-agentic-web.workers.dev/> |
| Hanoi Events | <https://hanoi-events.hanoi-trip-agentic-web.workers.dev/> |
| Hanoi Trip Directory (hub) | <https://hanoi-trip.hanoi-trip-agentic-web.workers.dev/> |

The chat is near the bottom of each page: "Plan the whole stay in one chat" (Stays), "Your guide,
before the tour starts" (Footsteps), "Where should I eat?" (Eats), "What's on when I'm there?"
(Events), "Not sure which site to ask?" (hub). The status line says "Assistant connected to this
page." when it is ready.

<!-- STEPS: only flows that passed in the final live check (docs/submission.md, live/GRADES.md). -->

## 1. A site's own agent (Hanoi Stays)

Open Hanoi Stays and ask:

> Which homestays near Hoàn Kiếm Lake have a room for 2 next weekend, and what does it cost?

**Expect:** homestays from the site's own list with a room, the price in đồng for the nights it
assumed, and the walk to the lake. No card: Stays answers from its own data. (Up to ~1 minute.)

## 2. Borrowing another site's agent, after asking (Stays → Footsteps)

In the same chat:

> Sunrise tomorrow and the dawn walk near Bamboo Shutters Stay?

**Expect a consent card** before anything is sent:

> 🔗 Contact Hanoi Footsteps on your behalf? *hanoi-footsteps…workers.dev* · est. ~180 tokens
> "Sunrise tomorrow and dawn walk near Bamboo Shutters Stay"  
> **Allow** · **Always allow** · **Decline**

- The card names the other site and its address, and shows the exact request text that will be
  sent (the request is short on purpose; the other site never sees your chat).
- **Allow** runs it this once. **Always allow** remembers this site in this browser. **Decline**
  sends nothing: the other site is not contacted at all, and the agent says it could not ask.

Press **Allow**. Stays downloads Footsteps' public network and runs Footsteps' agent **here, in your
browser**, with Stays' model. **Expect** tomorrow's sunrise time in Hà Nội (live, from Open-Meteo)
and the "Hoàn Kiếm at Dawn" walk, with its start time and price from Footsteps' data. The "Agents
working for you" panel next to the chat shows which site's agents ran. (Up to ~1.5 minutes.)

## 3. A booking goes through the page, not the model (Stays)

Click **New chat**, then:

> Book the Fig Tree Room at Old Well Courtyard for 2 people, check-in tomorrow, 2 nights

**Expect the page's own dialog**, "Send this booking request to the host?", with the room, the dates
and the price, and fields for your name and email ("Your details, for the host"). The model can't
press it, and it never sees what you type there.

- **Don't send** writes nothing.
- **Send the request** (type any made-up name and email) creates a request that shows as
  *pending* under "My requests", and a simulated host confirms it a few seconds later. Nothing is
  paid.
- The booking code appears only in the box "Private to you" and under "My requests". It is
  `sly_data`: it is never sent to the model or to another site, so the agent can't read it out.

## 4. Real weather and air (Hanoi Footsteps)

Open Hanoi Footsteps and ask:

> How's the air today? OK to jog round the lake?

**Expect** the live US AQI for Hà Nội and its level (Open-Meteo, from CAMS forecasts), with advice
that follows the level. Then try:

> Which tours have seats on Saturday for 2 people?

**Expect** the sample tours with free seats, times and prices. A tour request works like step 3:
"Book The 36 Streets on Foot tomorrow for 2 people" opens the page's dialog "Send this tour request
to the operator?".

## 5. The other directions (Hanoi Eats, Footsteps)

On Hanoi Eats:

> Is the Temple of Literature open on Friday?

**Expect** a card for Hanoi Footsteps, then Friday's hours (08:00–17:00) and the ticket prices from
Footsteps' data. On Hanoi Footsteps, "Lunch near the Temple of Literature on Friday?" asks Eats the
same way and lists places to eat on the streets next to it, from Eats' 2,321 places, saying when
their hours are not known. Saving a place on Eats opens "Save this place to your plan?".

## 6. The directory and a site that joined it (hub, Events)

Open the hub. It lists four member sites from one file, `sites/hub/members.json`. The page contacts
no member until you press **Check now**, which shows whether each member's site answers. In the hub's
chat:

> What can this site do for me?

**Expect** the four member sites, what each one offers and a link to each, with no card: the
directory answers from its own members file. Then open Hanoi Eats and ask:

> Is there a night market this Friday in the Old Quarter?

**Expect two cards**, each asked separately: first "Contact Hanoi Trip Directory", then "Contact
Hanoi Events · via Hanoi Trip Directory". Then the Old Quarter weekend night market (Hàng Đào to
Đồng Xuân, Friday to Sunday evenings), with the note that its hours are not announced and to check
before going. On Hanoi Events itself, "What's on in Hà Nội this weekend?" lists the weekend from
Events' own data.

## 7. What crossed between sites (optional, with the browser's developer tools)

Open the developer tools' Network panel before step 2, then press Allow:

- Requests to the other site's origin are only GETs of public files: `agent-manifest.json`,
  `<network>.network.json`, `links.json` and the `bridge/` files. None carries an `Authorization`
  header or a key.
- Model calls go only to the proxy (`hanoi-trip-llm-proxy…workers.dev`), with no key from the page:
  the proxy holds the key as a secret.
- After step 3, search the requests to the other sites for your booking code: it is not there.
- If you press **Decline** on a card, no request at all goes to that site.

## 8. If something goes wrong

- **Slow answers.** Small free models take a few seconds to about a minute. The runtime gives each
  message 90 seconds; past that the chat says "The agents did not finish within the 90 seconds each
  message gets." Ask again, or split a question into two messages.
- **An error about too many requests** ("Too many requests from this address. Wait a minute and try
  again.") means the per-visitor limit of the default model (20 calls a minute) was reached; a chat
  message makes several calls. Wait a minute.
- **The free model is down or overloaded.** The proxy tries two fallback models. If the chat still
  shows a model error, you can bring your own OpenRouter key in the chat's ⚙ settings; it goes only
  to the model router, never to another site.
- **A partner site that does not answer** is reported with its link.
- **Answers vary.** On 233 test questions (English and Vietnamese, all six directions, a small model
  at home) the agents answered well in about 4 of 5. Known weak spots: weekday arithmetic, an
  answer in Vietnamese when the partner answered in Vietnamese, and long questions that need two
  partners at once.
- **The trip board** (a table across the sites, the CRUSE extension) shows in some answers only, so
  it is not part of this guide.
