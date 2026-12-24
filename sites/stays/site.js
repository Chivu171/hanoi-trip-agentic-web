// Mounts the assistant inside the existing page. Load it with:
//   <script type="module" src="site.js"></script>
// The page needs the mount markup from assistant-section.html.
// App is imported by the URL index.html loads it from (js/app.js), so there is one page state.
// reviewDetails() below runs the page's own checks before a dialog opens.
import { App } from "./js/app.js";
import { CardPrivacy } from "./js/shared/core/card-privacy.js";
import { labelChatTables } from "./js/shared/ui/chat-tables.js";
import { startBoardChat } from "./js/shared/ui/board-chat.js";
import { tidyReceipts } from "./js/shared/ui/receipt-line.js";

/**
 * Boots the browser runtime in the page's assistant section.
 *
 * It points the runtime at this folder, so the manifest, network and actions load from
 * the same place as the page. Before each irreversible action, it shows its own
 * confirmation dialog, written for the visitor.
 */
export class AssistantMount {
  /**
   * The first chat message once the visitor has a key: what the assistant can do here.
   */
  static GREETING = "Xin chào! Tell me when you arrive, for how many nights and how many of you, in English or Vietnamese. I find homestays with a free room, compare prices for the whole stay and send a booking request once you confirm and type your name. With your OK, I can also ask Hanoi Eats where to eat nearby.";

  /**
   * The confirmation dialog's words for each irreversible action. Name each button after
   * what it does, so that "Cancel" never has two meanings.
   */
  static DIALOGS = {
    request_booking: {
      title: "Send this booking request to the host?",
      sentence: "Nothing to pay now. The host confirms or declines on this page, under My requests. Your name and email go to the host only: the assistant never sees them.",
      confirm: "Send the request",
      decline: "Don't send",
    },
    cancel_booking: {
      title: "Cancel this booking request?",
      sentence: "The room is let go for those nights. To stay there after all, you send a new request.",
      confirm: "Cancel the request",
      decline: "Keep it",
    },
  };

  /**
   * Boot the runtime and report the result in the status line.
   *
   * :return: The runtime engine, or null when boot failed.
   */
  static async start() {
    const status = document.querySelector("#assistant-status");
    const siteBase = new URL("./", import.meta.url).href;
    try {
      // The actions need the page's data: wait for it, so they register with the real lists.
      await App.ready;
      // Load the runtime here, so a missing or broken runtime is reported too.
      const { boot } = await import("./runtime/index.js");
      const booted = await boot("#agent-app", {
        originUrl: siteBase,
        sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", siteBase).href,
      });
      AssistantMount.engine = booted.engine;
      AssistantMount.defaultReview = booted.engine.onActionConfirm;
      booted.engine.onActionConfirm = AssistantMount.review;
      AssistantMount.defaultConsent = booted.engine.onConsent;
      booted.engine.onConsent = AssistantMount.consent;
      // Chat tables stack on a phone: each cell gets its column's name (look only).
      labelChatTables(document.querySelector("#ns-msgs"));
      // The trip board: what partners answered in this chat, and the check of each board shown.
      startBoardChat(document, booted.engine, { name: "Hanoi Stays", network: "hanoi_stays" });
      // After a board button: one line in the page's words instead of the raw receipt.
      tidyReceipts(document.querySelector("#ns-msgs"), `${new URL(document.URL).origin}/hanoi_stays`, {
        request_booking: (r) => `Request sent to the host: ${r.homestay}, ${r.room}. Its code and the host's answer are under My requests on this page.`,
      });
      const needsKey = AssistantMount.needsKey(booted.engine);
      status.textContent = needsKey
        ? "Assistant needs your AI provider key. Add it in AI model settings below."
        : "Assistant connected to this page.";
      if (!needsKey) {
        AssistantMount.greet();
      }
      return booted.engine;
    } catch (error) {
      // The page must keep working without the assistant.
      status.textContent = "The assistant could not load. You can still use the page directly.";
      console.error("Assistant startup failed", error);
      return null;
    }
  }

  /**
   * Tell whether the chat needs the visitor's key before it can answer. This is the same
   * test as the runtime's "API key required" badge in runtime/ui.js.
   *
   * :param engine: The runtime's engine.
   * :return: True when the site uses a real model, does not pay for it, and has no key.
   */
  static needsKey(engine) {
    return !engine.mockLLM
      && !engine.publisherFundedLLM
      && (!engine.byokKey || engine.byokKey === "demo");
  }

  /**
   * Replace the runtime's general first chat message with GREETING. "New chat" keeps the
   * first message, so the greeting stays for the whole visit.
   */
  static greet() {
    const first = document.querySelector("#ns-msgs .ns-msg.bot");
    if (first) {
      first.textContent = AssistantMount.GREETING;
    }
  }

  /**
   * Ask the visitor to confirm actions before they run. One of this page's actions listed
   * in DIALOGS gets this page's dialog. Anything else, such as a partner site's action,
   * gets the runtime's own dialog.
   *
   * :param items: The actions waiting for confirmation, each with action, origin, effect
   *   and arguments.
   * :return: True when the visitor confirms.
   * :raises Error: The site's reason, when its own check refuses the action, or when a
   *   chat form bundles one of this page's DIALOGS actions with other actions.
   */
  static async review(items) {
    let confirmed = false;
    const pageOrigin = new URL(document.URL).origin;
    // This page's dialog shows one action with its details and runs the site's own check.
    // A chat form that bundles such an action with others would skip both, so nothing
    // runs.
    if (items.length > 1) {
      for (const item of items) {
        if (item.origin === pageOrigin && Object.hasOwn(AssistantMount.DIALOGS, item.action)) {
          throw new Error(`Nothing ran. "${AssistantMount.DIALOGS[item.action].confirm}" needs its own confirmation, so ask the assistant to do that on its own.`);
        }
      }
    }
    // A partner's action can have the same name as one of this page's. It gets the
    // runtime's dialog, which names the partner's origin, and this page's check never runs.
    const own = items.length === 1 && items[0].origin === pageOrigin;
    if (own && Object.hasOwn(AssistantMount.DIALOGS, items[0].action)) {
      const content = AssistantMount.dialogContent(items[0]);
      if (content.refusal) {
        // A dialog would offer a button that cannot work. The runtime runs nothing
        // and gives the agent this reason as an "Error from tool" message.
        throw new Error(content.refusal);
      }
      confirmed = await new Promise(AssistantMount.openDialog.bind(null, content));
    } else {
      confirmed = await AssistantMount.defaultReview(items);
    }
    AssistantMount.keepFocusInChat();
    return confirmed;
  }

  /**
   * Ask the visitor, with the runtime's consent card, whether to contact a partner site.
   * Focus the card while it waits, then put focus back in the chat.
   *
   * :param info: What the card shows, such as the partner's label and host and the request.
   * :return: The card's answer, unchanged: "allow", "always" or "decline". The runtime
   *   allows the call when this returns nothing. "decline" with no card when the request
   *   holds the visitor's own name, email or phone number (card-privacy.js).
   */
  static async consent(info) {
    const leak = CardPrivacy.leak(info?.requestText, AssistantMount.visitorMessages());
    if (leak) {
      AssistantMount.notePrivateCard(info, leak);
      return "decline";
    }
    // defaultConsent() adds the card at once. The card has no role, and the stylesheet
    // hides the status line while it waits, so name the card and focus its title.
    const answer = AssistantMount.defaultConsent(info);
    AssistantMount.focusConsentCard();
    const decision = await answer;
    // Answering the card removes its buttons, so focus may fall to the page body.
    AssistantMount.keepFocusInChat();
    return decision;
  }

  /** What the visitor typed in this chat, oldest first. */
  static visitorMessages() {
    return [...document.querySelectorAll("#ns-msgs .ns-msg.user")].map((el) => el.textContent);
  }

  /**
   * Say in the chat why no card was shown: the request held the visitor's own details.
   *
   * :param info: The card the runtime asked for.
   * :param leak: What it held: "name", "email" or "phone number".
   */
  static notePrivateCard(info, leak) {
    const list = document.querySelector("#ns-msgs");
    if (!list) return;
    const note = document.createElement("div");
    note.className = "ns-msg bot ns-private-note";
    note.textContent = `Not sent to ${info?.peerLabel || "the partner site"}: the request held your ${leak}. Partner sites never get your name, email or phone number.`;
    list.append(note);
  }

  /**
   * Name the newest consent card after its title, for screen readers. Move focus to that
   * title when focus is in the chat or on the page body, not from the page's own form.
   */
  static focusConsentCard() {
    const cards = document.querySelectorAll("#ns-msgs .ns-consent");
    const card = cards[cards.length - 1];
    const title = card ? card.querySelector(".ns-consent-title") : null;
    if (!title) {
      return;
    }
    card.setAttribute("role", "group");
    card.setAttribute("aria-label", title.textContent);
    // A visitor typing in the page's own form keeps focus, and their keystrokes.
    const active = document.activeElement;
    if (active && active !== document.body && !active.closest("#agent-app")) {
      return;
    }
    // tabIndex -1 lets the title take focus. Enter cannot activate a title, so a stray
    // Enter answers nothing.
    title.tabIndex = -1;
    title.focus();
  }

  /**
   * Work out what the dialog says for one action: its words from DIALOGS, the readable
   * details and the exact call. This is plain data, so tests can check it.
   *
   * :param item: An action waiting for confirmation, with action, origin, effect and
   *   arguments.
   * :return: The title, sentence, button labels, details, exact call text and the
   *   site's refusal, if any.
   */
  static dialogContent(item) {
    let details = {};
    try {
      details = AssistantMount.reviewDetails(item.action, item.arguments) || {};
    } catch (error) {
      // The dialog then opens the exact call, and the visitor decides.
      console.error("Could not add details to the confirmation dialog", error);
    }
    return {
      ...AssistantMount.DIALOGS[item.action],
      details: details,
      refusal: details.refusal,
      exact: `${item.action} on ${item.origin} (${item.effect})\n${JSON.stringify(item.arguments, null, 2)}`,
      contact: details.refusal ? null : AssistantMount.contactFields(item),
    };
  }

  /**
   * Give the readable details of one irreversible action, such as items, total, name,
   * email and what undoing it would cost, from the page's own read-only operations, so
   * no rule is copied here. When the operation's own check refuses the call, return
   * {refusal: reason}, and review() opens no dialog.
   *
   * :param action: The action name.
   * :param args: The action's arguments.
   * :return: Details by label, {refusal: reason}, or {} when the action has none.
   */
  static reviewDetails(action, args) {
    if (action === "request_booking") {
      const check = App.page.checkBooking(args);
      if (!check.ok) {
        return { refusal: check.reason };
      }
      const v = check.view;
      return {
        "Homestay": v.homestay,
        "Room": `${v.room} (${v.beds})`,
        "Check-in": `${inWords(v.checkIn)}, from ${v.checkInFrom}`,
        "Check-out": `${inWords(v.checkOut)}, by ${v.checkOutBy}`,
        "Guests": String(v.guests),
        "Price": `${v.lines.join("; ")}. Total ${v.total} (${v.totalUsd}), paid at the homestay`,
        "Free cancellation": `until ${v.freeCancelUntil}`,
      };
    }
    if (action === "cancel_booking") {
      const check = App.page.checkCancel(args);
      if (!check.ok) {
        return { refusal: check.reason };
      }
      const v = check.view;
      return {
        "Homestay": `${v.homestay}, ${v.room}`,
        "Dates": `${inWords(v.checkIn)} → ${inWords(v.checkOut)}, ${v.nights} night${v.nights === 1 ? "" : "s"}`,
        "Guests": String(v.guests),
        "Status now": v.status,
      };
    }
    return {};
  }

  /**
   * The guest's details for a booking request, asked in the dialog so they never pass
   * through the assistant: filled in with the last request's, checked by the page's rules.
   *
   * :param item: The action waiting for confirmation.
   * :return: The fields to show, or null for an action that needs none.
   */
  static contactFields(item) {
    if (item.action !== "request_booking") {
      return null;
    }
    const last = App.page.lastContact() || {};
    return [
      { name: "firstName", label: "First name", autocomplete: "given-name", value: last.firstName },
      { name: "lastName", label: "Last name", autocomplete: "family-name", value: last.lastName },
      { name: "email", label: "Email", type: "email", autocomplete: "email", value: last.email },
      { name: "phone", label: "Phone or WhatsApp (optional)", type: "tel", autocomplete: "tel", value: last.phone },
      { name: "message", label: "Message to the host (optional)", value: item.arguments?.note || "" },
    ];
  }

  /**
   * Open the confirmation dialog: a question, a plain sentence, the readable details,
   * the exact call under "Technical details", and two buttons.
   *
   * :param content: What the dialog says, from dialogContent().
   * :param resolve: Receives true when the visitor confirms, and false otherwise.
   */
  static openDialog(content, resolve) {
    const dialog = document.createElement("dialog");
    dialog.className = "assistant-review";
    dialog.setAttribute("aria-labelledby", "assistant-review-title");
    const heading = document.createElement("h2");
    heading.id = "assistant-review-title";
    heading.textContent = content.title;
    // Start on the heading, which Enter cannot activate, so a stray Enter confirms nothing.
    heading.tabIndex = -1;
    heading.autofocus = true;
    const sentence = document.createElement("p");
    sentence.textContent = content.sentence;
    dialog.append(heading, sentence);
    const exact = document.createElement("details");
    const exactLabel = document.createElement("summary");
    exactLabel.textContent = "Technical details";
    const exactText = document.createElement("pre");
    exactText.textContent = content.exact;
    exact.append(exactLabel, exactText);
    const entries = Object.entries(content.details);
    if (entries.length) {
      const list = document.createElement("dl");
      for (const [label, value] of entries) {
        const term = document.createElement("dt");
        term.textContent = label;
        const description = document.createElement("dd");
        description.textContent = String(value);
        list.append(term, description);
      }
      dialog.append(list);
    } else {
      // Without readable details, open the exact call, so the visitor still sees it.
      exact.open = true;
    }
    const form = content.contact ? AssistantMount.contactForm(content.contact) : null;
    if (form) {
      dialog.append(form.fieldset);
    }
    const confirmButton = document.createElement("button");
    confirmButton.textContent = content.confirm;
    confirmButton.addEventListener("click", AssistantMount.confirmDialog.bind(null, dialog, form));
    const declineButton = document.createElement("button");
    declineButton.className = "assistant-decline";
    declineButton.textContent = content.decline;
    declineButton.addEventListener("click", dialog.close.bind(dialog, "decline"));
    // Escape also closes the dialog, without "confirm".
    dialog.addEventListener("close", AssistantMount.finishDialog.bind(null, dialog, resolve));
    dialog.append(exact, confirmButton, declineButton);
    document.body.append(dialog);
    dialog.showModal();
  }

  /**
   * The dialog's "Your details" fields, built from contactFields().
   *
   * :param fields: The fields, each with name, label, type, autocomplete and value.
   * :return: {fieldset, inputs, errors}: the fieldset, its inputs and error lines by name.
   */
  static contactForm(fields) {
    const fieldset = document.createElement("fieldset");
    fieldset.className = "assistant-contact";
    const legend = document.createElement("legend");
    legend.textContent = "Your details, for the host";
    fieldset.append(legend);
    const inputs = {};
    const errors = {};
    for (const field of fields) {
      const id = `assistant-contact-${field.name}`;
      const label = document.createElement("label");
      label.htmlFor = id;
      label.textContent = field.label;
      const input = document.createElement(field.name === "message" ? "textarea" : "input");
      input.id = id;
      input.name = field.name;
      if (field.name !== "message") {
        input.type = field.type || "text";
      }
      input.autocomplete = field.autocomplete || "off";
      input.value = field.value || "";
      const error = document.createElement("span");
      error.className = "field-error";
      error.id = `${id}-error`;
      input.setAttribute("aria-describedby", error.id);
      fieldset.append(label, input, error);
      inputs[field.name] = input;
      errors[field.name] = error;
    }
    return { fieldset, inputs, errors };
  }

  /**
   * The confirm button. With contact fields, check them with the page's rules first: on a
   * mistake, say what is wrong next to the field and keep the dialog open.
   *
   * :param dialog: The open dialog.
   * :param form: contactForm()'s result, or null.
   */
  static confirmDialog(dialog, form) {
    if (form) {
      const values = Object.fromEntries(Object.entries(form.inputs).map(([name, input]) => [name, input.value]));
      const checked = App.page.rememberContact(values);
      for (const [name, error] of Object.entries(form.errors)) {
        error.textContent = checked.ok ? "" : checked.errors[name] || "";
        form.inputs[name].setAttribute("aria-invalid", checked.ok || !checked.errors[name] ? "false" : "true");
      }
      if (!checked.ok) {
        form.inputs[Object.keys(checked.errors)[0]]?.focus();
        return;
      }
    }
    dialog.close("confirm");
  }

  /**
   * Remove the closed dialog and report the visitor's choice.
   *
   * :param dialog: The dialog that just closed.
   * :param resolve: Receives true when the visitor pressed the confirm button.
   */
  static finishDialog(dialog, resolve) {
    dialog.remove();
    if (dialog.returnValue !== "confirm") {
      // Details typed and then not sent are not kept for a later request.
      App.page.forgetContact();
    }
    resolve(dialog.returnValue === "confirm");
  }

  /**
   * Put focus back in the chat input when a dialog or the consent card left it on the
   * page body. A chat form disables its controls when it is sent, so focus can fall to
   * the body, and the next Tab would start at the top of the page.
   */
  static keepFocusInChat() {
    if (document.activeElement === document.body || document.activeElement === null) {
      document.querySelector("#ns-input")?.focus();
    }
  }
}

/** "2026-12-24 (Thu, 24 Dec 2026)" → "Thu, 24 Dec 2026", as the dialog says a day. */
function inWords(day) {
  return String(day).replace(/^.*\((.*)\)$/, "$1");
}

// Boot only in a browser. Node tests import this file to check the dialog's words.
if (typeof window !== "undefined") {
  await AssistantMount.start();
}
