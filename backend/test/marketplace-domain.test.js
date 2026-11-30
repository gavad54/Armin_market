"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { validateListing, quoteOrder, transitionOrder } = require("../marketplace-domain");

test("listing validation rejects invalid price, missing seller, and unsafe stock", () => {
  assert.throws(() => validateListing({ sellerId:"", title:"کالا", priceMinor:100, currency:"IRR", stock:1 }), /seller_required/);
  assert.throws(() => validateListing({ sellerId:"seller-1", title:"کالا", priceMinor:0, currency:"IRR", stock:1 }), /invalid_price/);
  assert.throws(() => validateListing({ sellerId:"seller-1", title:"کالا", priceMinor:100, currency:"IRR", stock:-1 }), /invalid_stock/);
});

test("order quote uses integer minor units and refuses stock overrun", () => {
  const quote = quoteOrder([{ listingId:"item-1", unitPriceMinor:12500, quantity:2, availableStock:4 }], { shippingMinor:1500, discountMinor:500 });
  assert.deepEqual(quote, { subtotalMinor:25000, shippingMinor:1500, discountMinor:500, totalMinor:26000, currency:"IRR" });
  assert.throws(() => quoteOrder([{ listingId:"item-1", unitPriceMinor:12500, quantity:5, availableStock:4 }]), /insufficient_stock/);
  assert.throws(() => quoteOrder([{ listingId:"item-1", unitPriceMinor:12500, quantity:1.5, availableStock:4 }]), /invalid_quantity/);
});

test("order transitions are explicit and terminal states cannot be reopened", () => {
  assert.equal(transitionOrder("pending","confirmed"), "confirmed");
  assert.equal(transitionOrder("confirmed","processing"), "processing");
  assert.equal(transitionOrder("processing","fulfilled"), "fulfilled");
  assert.throws(() => transitionOrder("pending","fulfilled"), /invalid_transition/);
  assert.throws(() => transitionOrder("cancelled","confirmed"), /terminal_order/);
});
