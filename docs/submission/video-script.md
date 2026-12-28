# Video script: "One evening in Hà Nội" (main cut ≈ 105 seconds)

Rules (challenge-overview.md §4): under 2 minutes, in English, in your own voice (no AI voice), no
music, no third-party brands, logos or copyrighted material on screen. Upload to YouTube as Public.

Every scene's message except those of scenes 4 and 5 passed 3 of 3 graded tries in the final live check on
25/12/2026 and again in the rerun on 26–27/12/2026 on the fixed home model (`live/GRADES.md` in each
night's task folder). Scenes 4 and 5 were reworded on 28/12. Scene 5's message passed 3 of 3 on the home
model that day and has not run on the deployed model yet. Its room is free, and its free-cancellation
deadline still ahead, on every day until 18/01/2027. With "check-in tomorrow" the dialog would say that
the deadline has passed.
Scene 6 shows the page's banner, which passed 3 of 3 both nights; the agent's answer after "Ask for
options" did not (1 of 3 on 25/12), so it is not shown. Scene 3 used to ask Stays for *Sunrise
tomorrow and the dawn walk near Bamboo Shutters Stay?*; on 26/12 that answer once listed sights instead
of the dawn walk (2 of 3), so scene 3 now asks for dinner (Stays → Eats), the old scene 4 fallback.

## Before recording

- Record on the **deployed** sites after the deploy (docs/submission.md step 5), in a fresh browser
  profile, window 1440×900, page zoom 100 %. Or on the local dev sites with the home model, but then
  keep the address bar out of the frame (it shows `localhost`).
- Crop the browser's own toolbar and tabs out of the frame (the browser's name is a brand). Record the
  page area only.
- The **⚙ Developer** view stays closed. Keep the chat header's model badge out of the frame or blur
  it: it names the model and its maker.
- Don't show the "Open in Google Maps" link in a place's details, the browser's developer tools, or
  any answer that names a chain café, hotel or restaurant brand. If an answer names one, re-ask in a
  new chat.
- The day before, type each message below once on the deployed site. Note how long it takes; cut the
  waits in editing and show a small "sped up" label while the video is sped up.
- Start each scene scrolled to the chat. The photo heroes rotate: on Eats the phở photo (it shows a
  soft drink's logo) is no longer in the hero since 25/12, and the other six were checked; Footsteps'
  sight photos were not checked for signs or logos, so look at them once before recording.
- Use a made-up name in the dialog: "Alex Sample", alex.sample@example.com.
- Before you record scene 5 again, cancel the earlier request under **My requests**. It holds the room.
- Speak about 2.3 words a second. Each scene's words fit its time at that pace.

## Main cut

| Time | On screen (site, what to type or click) | Words to say | Keep off screen |
|---|---|---|---|
| 0:00–0:10 | **Hub**, scroll to the four member cards. Press **Check now**. | "Five websites for Hà Nội, each on its own address. Each one has its own AI agent, and they can work together." | address bar, model badge |
| 0:10–0:25 | **Hanoi Footsteps**, chat: *Which tours have seats on Saturday for 2 people?* Answer with the tours, times, prices and seats (sped up). | "This is a sights and tours site. Its own agent answers from its own tours and seats, here in my browser. The tours and homestays are samples, so booking is safe." | model badge |
| 0:25–0:50 | **Hanoi Stays**, chat: *Dinner near Lakeview Tube House tonight?* The consent card for Hanoi Eats appears: hold 2 seconds on it, then press **Allow**. Answer with places to eat by the homestay, from Eats' data; pan to "Agents working for you". | "Now a homestay site. Dinner is not its business. So before it asks another site, it asks me, and shows exactly what it will send. When I allow it, it downloads the food site's agent and runs it right here, with its own model. The other site never sees a key." | developer tools, brand names in the answer |
| 0:50–1:03 | **Hanoi Eats**, chat: *Ask Hanoi Footsteps: is the Temple of Literature open on Friday?* (reworded 28/12: without "Ask Hanoi Footsteps" the deployed model opened the card in 1 of 4 tries) Card for Hanoi Footsteps → **Allow** → Friday's hours (the ticket prices too in 1 of 3 tries on 26–27/12). | "Every site can ask the others: six directions between three sites. The food site has two thousand three hundred real places, from open data." | brand names in any answer |
| 1:03–1:22 | **Hanoi Stays**, same chat or **New chat**: *Book the Courtyard Double at Lantern Lane House for 2 people, check-in Tuesday next week, 2 nights*. The page's dialog opens; type Alex Sample and the email; **Send the request**. "My requests" shows pending, then confirmed. | "Booking is never up to the model. The page itself asks me, and I type my name here, not in the chat. The booking code stays private: it never goes to the model or to another site." | real names or emails |
| 1:22–1:35 | **Hanoi Eats** with a street-stall dinner saved for tomorrow evening: the plan banner with rain and its numbers. Press **Ask for options** and stop there: the agent's answer to it passed 1 of 3 tries on 25/12, the banner 3 of 3. Label on screen: "forecast simulated for this demo". | "The page also watches my plan for the next two days: rain, air quality, opening hours, holidays. It tells me, with the numbers, and changes nothing by itself." | the label must stay visible |
| 1:35–1:45 | The five URLs on a plain slide, or the hub again. | "Real Hà Nội data, open agents, and the visitor decides every time. Try it at Hanoi Stays: the link is below." | |

Total: about 1:45 with the waits cut, leaving 15 seconds of room under the 2-minute limit. If it
runs long, shorten scene 4 (0:50–1:03) first; it is the one that repeats an idea.

## Fallbacks on the day

- **An answer differs or is wrong:** press **New chat** and ask again; record the try that works.
  Don't edit an answer's text.
- **A scene times out** ("did not finish within the 90 seconds"): ask again; if it times out twice,
  drop the scene and stretch the neighbours by a few seconds.
- **Scene 4 (Eats → Footsteps) fails twice:** drop it and stretch scenes 3 and 5 (scene 3 now shows
  the same idea, Stays → Eats). Avoid *Lunch near the Temple of Literature on Friday?* on camera: its
  answers can name a restaurant award brand that is in the data. Avoid the old scene 3, *Sunrise
  tomorrow and the dawn walk near Bamboo Shutters Stay?*: 2 of 3 on 26/12.
- **The banner (scene 6) needs a saved dinner ahead:** save one first on Eats ("Save Bánh Mỳ Patê in
  the Old Quarter to my plan for tomorrow at 19:00", dialog → Save; the banner looks only at what is still ahead in the next 48 hours). On the deployed site the banner
  only shows if the real forecast has rain, poor air or a closing; if it doesn't, record this scene on
  the local dev site with `LIVING_FORECAST=evening-rain npm run serve`, which makes the forecast up,
  and keep the "forecast simulated" label.

## Not in the main cut

- **The trip board (CRUSE).** It showed in 2 of 10 tries on 25/12/2026, and in 7 of 20 on 26/12 after a
  fix, with its Save buttons in 1 of those; this message gave a board with working buttons in 1 of 3
  tries on 26–27/12 (and that time the buttons read "Review action"). So it is not a reliable scene.
  If it works on the day, it can replace scene 4: on Eats, *Plan my food day tomorrow near Hoàn Kiếm
  Lake: breakfast, lunch and dinner, and show it as one trip board.*
- **Developer tools as proof.** They show the browser's own interface. The judges' guide (step 7)
  tells judges how to check the key and the booking code themselves.
