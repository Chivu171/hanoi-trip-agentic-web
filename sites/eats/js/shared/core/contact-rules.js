/** Checks the contact details a guest gives with a request. Returns messages by field. */
export class ContactRules {
  static EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  static PHONE = /^\+?[\d\s()-]{6,20}$/;

  static check(contact) {
    const errors = {};
    if (!String(contact.firstName || "").trim()) errors.firstName = "Enter your first name.";
    if (!String(contact.lastName || "").trim()) errors.lastName = "Enter your last name.";
    if (!ContactRules.EMAIL.test(String(contact.email || "").trim())) errors.email = "Enter an email address such as name@example.com.";
    if (contact.phone && !ContactRules.PHONE.test(String(contact.phone).trim())) {
      errors.phone = "Enter a phone number with country code, such as +44 7700 900123.";
    }
    if (String(contact.message || "").length > 500) errors.message = "Keep the message under 500 characters.";
    return errors;
  }

  /** The trimmed contact details, without anything else the form sent. */
  static clean(contact) {
    return {
      firstName: String(contact.firstName || "").trim(),
      lastName: String(contact.lastName || "").trim(),
      email: String(contact.email || "").trim(),
      phone: String(contact.phone || "").trim(),
      message: String(contact.message || "").trim(),
    };
  }
}
