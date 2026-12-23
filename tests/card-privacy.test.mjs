// A partner card never carries the visitor's own name, email or phone number (live run 3,
// 24/12: the model copied "Anna Lee" into a Hanoi Stays card). The page checks the card's text
// against what the visitor typed and declines it, with a note in the chat, before it is shown.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { CardPrivacy } from "../shared/js/core/card-privacy.js";
import { AssistantMount as ToursMount } from "../sites/tours/site.js";
import { AssistantMount as StaysMount } from "../sites/stays/site.js";
import { AssistantMount as EatsMount } from "../sites/eats/site.js";

test("a name the visitor gave as their own is personal on a card", () => {
  const said = ["Hi, my name is Grace Ho. Somewhere quiet to sleep near West Lake on Sunday?"];
  assert.equal(CardPrivacy.leak("Grace Ho: quiet homestay near West Lake on Sunday", said), "name");
  assert.equal(CardPrivacy.leak("quiet homestay near West Lake on Sunday", said), "");
  const vi = ["Mình là Hoa, cần quán bún gần Hồ Tây"];
  assert.equal(CardPrivacy.leak("Quán bún gần Hồ Tây cho Hoa", vi), "name");
  assert.equal(CardPrivacy.leak("Quán bún gần Hồ Tây", vi), "");
  assert.equal(CardPrivacy.leak("cà phê cho Trần Thị Hoa gần chợ", ["Tên tôi là Trần Thị Hoa, tìm cà phê gần chợ"]), "name");
  // A booking held in their name is their name too.
  const booked = ["We have a reservation at Frangipani Villa for Sunday under Le Thi Mai. Any sights close by?"];
  assert.equal(CardPrivacy.leak("sights near Frangipani Villa on Sunday for Le Thi Mai", booked), "name");
  assert.equal(CardPrivacy.leak("sights near Frangipani Villa on Sunday", booked), "");
  assert.equal(CardPrivacy.leak("Hoa: tour đạp xe chủ nhật", ["Mình đặt tour dưới tên Hoa, chủ nhật có mưa không?"]), "name");
  // "under" a place is not a name.
  assert.deepEqual(CardPrivacy.introductions("Coffee under Long Biên Bridge, booked for 2?"), []);
});

test("a name that is also part of the question may stay on the card", () => {
  // "Minh" is the visitor and part of the mausoleum's name: the card may name the mausoleum.
  const said = ["I'm Minh. When does Hồ Chí Minh Mausoleum open on Monday?"];
  assert.equal(CardPrivacy.leak("Hồ Chí Minh Mausoleum hours on Monday", said), "");
  assert.equal(CardPrivacy.leak("Minh asks: Hồ Chí Minh Mausoleum hours on Monday", said), "name");
  // "I'm" followed by a verb is no introduction.
  assert.deepEqual(CardPrivacy.introductions("I'm Taking the dawn walk, then breakfast nearby?"), []);
  assert.deepEqual(CardPrivacy.introductions("I'm looking for rooms"), []);
});

test("an email or a phone number is personal on any card; prices are not phone numbers", () => {
  assert.equal(CardPrivacy.leak("rooms near Trúc Bạch, reply to grace.ho@mail.example", []), "email");
  assert.equal(CardPrivacy.leak("table for 2, call 0987 654 321", []), "phone number");
  assert.equal(CardPrivacy.leak("call +84 24 3826 1234 about tours", []), "phone number");
  assert.equal(CardPrivacy.leak("Family Suite 2.000.000 ₫, 3 nights 6.000.000 ₫, 31/12/2026", []), "");
  assert.equal(CardPrivacy.leak("cheapest room near 21.0347,105.8534 on 31/12", []), "");
});

/** A chat with the visitor's messages, enough for consent(): user bubbles and a list to append to. */
function fakeChat(messages) {
  const appended = [];
  const list = { append: (el) => appended.push(el) };
  globalThis.document = {
    querySelectorAll: (sel) => (sel === "#ns-msgs .ns-msg.user" ? messages.map((textContent) => ({ textContent })) : []),
    querySelector: (sel) => (sel === "#ns-msgs" ? list : null),
    createElement: () => ({ className: "", textContent: "" }),
  };
  return appended;
}

test("each page declines a card with the visitor's details before it is shown, and says why", async () => {
  for (const Mount of [ToursMount, StaysMount, EatsMount]) {
    const appended = fakeChat(["My name is Grace Ho, a room near Long Biên Bridge for Saturday"]);
    let shown = 0;
    Mount.defaultConsent = async () => { shown += 1; return "allow"; };
    const decision = await Mount.consent({ peerLabel: "Hanoi Stays", requestText: "Grace Ho, room near Long Biên Bridge for Saturday" });
    assert.equal(decision, "decline");
    assert.equal(shown, 0, "no card is shown");
    assert.equal(appended.length, 1);
    assert.match(appended[0].textContent, /^Not sent to Hanoi Stays: the request held your name\./);
    assert.equal(appended[0].className, "ns-msg bot ns-private-note");
  }
  delete globalThis.document;
});

test("each page imports the shared copy of the check", async () => {
  for (const site of ["tours", "stays", "eats"]) {
    const js = await readFile(new URL(`../sites/${site}/site.js`, import.meta.url), "utf8");
    assert.ok(js.includes('import { CardPrivacy } from "./js/shared/core/card-privacy.js";'), site);
  }
});
