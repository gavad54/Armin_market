"use strict";

const ORDER_TRANSITIONS = Object.freeze({
  pending: new Set(["confirmed", "cancelled"]),
  confirmed: new Set(["processing", "cancelled"]),
  processing: new Set(["fulfilled", "cancelled"]),
  fulfilled: new Set(),
  cancelled: new Set()
});

function fail(code) { throw new Error(code); }

function validateListing(input) {
  const x = input && typeof input === "object" ? input : {};
  const sellerId = String(x.sellerId || "").trim();
  const title = String(x.title || "").trim();
  const currency = String(x.currency || "").trim().toUpperCase();
  if (!sellerId) fail("seller_required");
  if (!title || title.length > 180) fail("invalid_title");
  if (!Number.isSafeInteger(x.priceMinor) || x.priceMinor <= 0) fail("invalid_price");
  if (!Number.isSafeInteger(x.stock) || x.stock < 0) fail("invalid_stock");
  if (!/^[A-Z]{3}$/.test(currency)) fail("invalid_currency");
  return Object.freeze({
    sellerId,
    title,
    description: String(x.description || "").trim().slice(0, 4000),
    priceMinor: x.priceMinor,
    currency,
    stock: x.stock,
    status: x.status === "draft" ? "draft" : "pending_review"
  });
}

function quoteOrder(lines, options = {}) {
  if (!Array.isArray(lines) || lines.length === 0) fail("empty_order");
  const seen = new Set();
  let subtotalMinor = 0;
  let currency = null;
  for (const line of lines) {
    const id = String(line && line.listingId || "").trim();
    if (!id || seen.has(id)) fail("invalid_or_duplicate_listing");
    seen.add(id);
    if (!Number.isSafeInteger(line.unitPriceMinor) || line.unitPriceMinor <= 0) fail("invalid_price");
    if (!Number.isSafeInteger(line.quantity) || line.quantity <= 0) fail("invalid_quantity");
    if (!Number.isSafeInteger(line.availableStock) || line.availableStock < 0) fail("invalid_stock");
    if (line.quantity > line.availableStock) fail("insufficient_stock");
    const lineTotal = line.unitPriceMinor * line.quantity;
    if (!Number.isSafeInteger(lineTotal) || !Number.isSafeInteger(subtotalMinor + lineTotal)) fail("amount_overflow");
    subtotalMinor += lineTotal;
    const lineCurrency = String(line.currency || options.currency || "IRR").toUpperCase();
    if (!/^[A-Z]{3}$/.test(lineCurrency)) fail("invalid_currency");
    if (currency && currency !== lineCurrency) fail("mixed_currency");
    currency = lineCurrency;
  }
  const shippingMinor = options.shippingMinor === undefined ? 0 : options.shippingMinor;
  const discountMinor = options.discountMinor === undefined ? 0 : options.discountMinor;
  if (!Number.isSafeInteger(shippingMinor) || shippingMinor < 0) fail("invalid_shipping");
  if (!Number.isSafeInteger(discountMinor) || discountMinor < 0 || discountMinor > subtotalMinor + shippingMinor) fail("invalid_discount");
  const totalMinor = subtotalMinor + shippingMinor - discountMinor;
  if (!Number.isSafeInteger(totalMinor)) fail("amount_overflow");
  return Object.freeze({ subtotalMinor, shippingMinor, discountMinor, totalMinor, currency: currency || String(options.currency || "IRR").toUpperCase() });
}

function transitionOrder(current, next) {
  if (!Object.prototype.hasOwnProperty.call(ORDER_TRANSITIONS, current)) fail("invalid_order_state");
  if (current === "fulfilled" || current === "cancelled") fail("terminal_order");
  if (!ORDER_TRANSITIONS[current].has(next)) fail("invalid_transition");
  return next;
}

module.exports = { validateListing, quoteOrder, transitionOrder };
