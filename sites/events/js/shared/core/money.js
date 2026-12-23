/**
 * Prices are whole Vietnamese đồng. Visitors also see a rough US dollar figure.
 * VND_PER_USD is approximate; the data pipeline will refresh it.
 */
export class Money {
  static VND_PER_USD = 26000;
  static VND = new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" });
  static USD = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

  static vnd(amount) {
    return Money.VND.format(amount);
  }

  static usd(amount) {
    return `≈ ${Money.USD.format(Math.max(1, Math.round(amount / Money.VND_PER_USD)))}`;
  }

  /** Short form for map pins: "650k", "1.1M" */
  static compact(amount) {
    if (amount >= 1000000) return `${(amount / 1000000).toFixed(amount % 1000000 === 0 ? 0 : 1)}M`;
    return `${Math.round(amount / 1000)}k`;
  }

  /** "650.000 ₫ (≈ $25)" */
  static both(amount) {
    return amount === 0 ? "Free" : `${Money.vnd(amount)} (${Money.usd(amount)})`;
  }
}
