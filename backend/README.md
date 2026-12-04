# ARMIN_MARKET Owner and AI Command Center API

Dedicated product-owned API service. It does not share databases or control planes with other products.

Required environment: `DATABASE_URL`, `OWNER_JWT_SECRET`, `OWNER_USER_IDS`, `SELLER_JWT_SECRET`, `BUYER_JWT_SECRET`, optional `PORT`. Owner JWT must be signed by the trusted owner identity issuer with issuer `armin_market-auth` and audience `armin_market-owner`; subject must match the owner allowlist. Seller JWT must be signed by the trusted seller identity issuer with issuer `armin_market-seller-auth`, audience `armin_market-seller-api`, and claim `role=seller`; subject is the seller ID. Buyer JWT must be signed by the trusted buyer identity issuer with issuer `armin_market-buyer-auth`, audience `armin_market-buyer-api`, and claim `role=buyer`; subject is the buyer ID. No login or token-minting endpoint is exposed.

Routes: `GET /health`; public catalog `GET /api/marketplace/listings?q=&limit=`; seller-scoped `GET|POST /api/seller/listings`; buyer-scoped `GET|DELETE /api/buyer/cart`, `POST /api/buyer/cart/items`, `DELETE /api/buyer/cart/items/:listingId`, `GET|POST /api/buyer/orders`; owner order transitions `PATCH /api/owner/orders/:id/status`; owner listing moderation `PATCH /api/owner/listings/:id/status`; owner center `GET /api/owner/profile`, `GET|POST /api/owner/modules`, `PATCH /api/owner/modules/:key`, `GET|POST /api/owner/revenue-engines`, `POST /api/ai-command/analyze`, `GET /api/owner/audit`.

The backend cart and order routes are API-level capabilities only; the current Android client is not yet integrated with these endpoints, and no Android buyer/seller end-to-end test is claimed. New entries are drafts. Activation requires explicit owner approval. AI performs dependency-integrity analysis only; no production deployment, data deletion, payments, or autonomous business mutations. Deploy only after connecting the existing app authentication, dedicated PostgreSQL, TLS, backups/restore, monitoring, rate limiting and integration tests.

Run: `npm install && npm run check && npm start`.

## راه‌اندازی مرکز مالک ARMIN MARKET

### متغیرهای لازم در سرویس مستقل
- `DATABASE_URL`: اتصال PostgreSQL مستقل همین محصول؛ آن را با پایگاه داده محصول دیگری مشترک نکنید.
- `OWNER_JWT_SECRET`: کلید امضای JWT که با صادرکننده نشست مالک هماهنگ شده باشد.
- `OWNER_USER_IDS`: شناسه‌های دقیق و مجاز حساب مالک، جداشده با ویرگول.
- `PORT`: پورت سرویس میزبان.

### قرارداد احراز هویت فعلی
این سرویس فقط JWT دارای امضای معتبر، `iss=armin_market-auth`، `aud=armin_market-owner` و `sub` موجود در `OWNER_USER_IDS` را می‌پذیرد. سرویس فعلی endpoint صدور توکن مالک ندارد و هنوز به ورود Android یا صادرکننده هویت اصلی محصول متصل نشده است. بنابراین تا زمان تطبیق واقعی صادرکننده توکن، کلید امضا، issuer، audience و شناسه مالک، اتصال پنل به حساب اصلی محصول اثبات‌شده نیست. توکن ساختگی یا شناسه حدسی استفاده نکنید.

### مسیرها و مرز عملکرد
- پنل مالک: `/owner-center`
- سلامت سرویس: `/health`
- APIهای مالک و تشخیص وابستگی: `/api/owner/*` و `/api/ai-command/*`

تحلیل AI در این نسخه بررسی قاعده‌محور وابستگی ماژول‌ها و موتورهای درآمدی است؛ پایش کامل زیرساخت، تحلیل علت ریشه‌ای مبتنی بر مدل، صورتحساب، دریافت وجه و انتشار خودکار هنوز فعال نیست. همه ماژول‌ها و موتورهای جدید ابتدا پیش‌نویس‌اند و فعال‌سازی نیازمند تأیید صریح مالک است.

### گیت پیش از استقرار
پیش از اتصال به کاربران واقعی، اتصال به صادرکننده هویت اصلی محصول، PostgreSQL اختصاصی، TLS، پشتیبان و بازیابی آزمایش‌شده، محدودسازی نرخ، آزمون قرارداد API و آزمون end-to-end باید اثبات شوند.

## Marketplace catalog API (initial vertical slice)

- Public read-only catalog: GET /api/marketplace/listings; only owner-approved published listings are visible. Optional q search and bounded limit (1–50).
- Seller listing creation: POST /api/seller/listings; seller identity comes only from the verified JWT subject, never from request JSON. New listings enter pending_review.
- Seller listing read: GET /api/seller/listings; database query is scoped to the verified seller subject.
- Owner moderation: PATCH /api/owner/listings/:id/status; publishing requires owner_approved: true; seller listing creation and owner moderation are written to the owner audit table.
- Seller JWT contract is a proposed integration boundary, not evidence that Android seller sign-in currently issues these tokens. Connect the actual seller identity provider before any live deployment.
- Persistent buyer cart API: `GET|DELETE /api/buyer/cart`, `POST /api/buyer/cart/items`, and `DELETE /api/buyer/cart/items/:listingId`. Cart identity is derived from the buyer JWT. Cart item quantities are checked against currently published listing stock; checkout revalidates stock under row locks.
- `POST /api/buyer/orders` accepts either explicit lines or `{fromCart:true}`. Successful cart checkout creates the order and line snapshots, reserves stock, and empties the buyer cart in one transaction.
- Payment provider, shipment tracking, refunds, and Android buyer/seller UI wiring remain unimplemented. No payment is represented as received.

### مسیرهای بازارگاه و مرز عملکرد
- کاتالوگ عمومی فقط کالاهای تأییدشده و منتشرشده را نشان می‌دهد: GET /api/marketplace/listings.
- فروشنده با JWT معتبر و نقش seller می‌تواند آگهی بسازد و فقط آگهی‌های خودش را ببیند: POST و GET /api/seller/listings.
- آگهی جدید ابتدا pending_review است؛ انتشار فقط با تأیید صریح مالک از مسیر PATCH /api/owner/listings/:id/status ممکن است و در audit ثبت می‌شود.
- قرارداد JWT فروشنده هنوز باید به صادرکننده هویت واقعی اپ متصل شود؛ توکن آزمایشی CI مدرک اتصال Android نیست.
- سبد خرید، هویت خریدار، سفارش، رزرو موجودی، پرداخت، ارسال و بازپرداخت هنوز پیاده‌سازی نشده‌اند.


## Buyer order API (transactional initial checkout)

- Buyer identity is verified by a separately scoped JWT; buyer ID is taken only from the verified subject.
- `POST /api/buyer/orders` accepts listing IDs and quantities, then locks published listings in PostgreSQL, validates stock and integer minor-unit totals, creates the order and immutable line snapshots, and decrements stock in one transaction.
- If any listing is unavailable, the quantity is invalid, stock is insufficient, currencies differ, or an amount exceeds safe integer bounds, the transaction is rolled back.
- `GET /api/buyer/orders` returns only orders belonging to the authenticated buyer.
- Seller listing creation and buyer order creation are both written to the owner audit table. Owner order lifecycle is explicit: pending → confirmed → processing → fulfilled, with cancellation permitted only before terminal state. Cancellation restores reserved stock in a transaction and is audited.
- New orders have `payment_status=unpaid`. This API does not charge money, create a payment session, or claim that payment was received.
- This is a direct order-creation API, not a persisted cart UI. Payment provider, shipping integration, refunds, buyer registration/login issuer, and Android UI wiring remain out of scope until their providers and identity contract are connected.


### قرارداد سفارش و خریدار
- متغیر `BUYER_JWT_SECRET` باید از صادرکننده هویت واقعی خریدار تأمین شود؛ `iss=armin_market-buyer-auth`، `aud=armin_market-buyer-api` و `role=buyer` الزامی است.
- `POST /api/buyer/orders` سفارش را در یک تراکنش PostgreSQL ثبت می‌کند؛ موجودی کالاهای منتشرشده قفل و کنترل می‌شود و موجودی فقط پس از اعتبارسنجی کامل کاهش می‌یابد.
- در صورت کمبود موجودی یا خطای اعتبارسنجی، کل تراکنش بازگردانی می‌شود.
- `GET /api/buyer/orders` فقط سفارش‌های خریدار احراز هویت‌شده را برمی‌گرداند.
- وضعیت سفارش: pending، confirmed، processing، fulfilled؛ لغو در مراحل مجاز، موجودی رزروشده را بازمی‌گرداند و رویداد ممیزی ایجاد می‌کند.
- وضعیت پرداخت همه سفارش‌های جدید unpaid است؛ هیچ درگاه یا دریافت وجهی متصل نشده است.
- این API هنوز سبد خرید پایدار یا رابط Android نیست. اتصال ورود واقعی خریدار، UI، پرداخت، حمل، بازپرداخت و UAT باقی مانده‌اند.


## Persistent buyer cart and checkout

- Buyer cart routes are authenticated with the buyer JWT contract and scoped by verified `sub`.
- `POST /api/buyer/cart/items` sets the desired quantity for one published listing; `GET /api/buyer/cart` reads only the current buyer's items; DELETE routes remove one item or clear the cart.
- Checkout can use explicit order lines or `{ "fromCart": true }`. Cart contents are re-read in the checkout transaction, listing rows are locked, stock is checked again, order lines are snapshotted, stock is decremented, and the cart is cleared only after all writes succeed.
- Any invalid item, unavailable listing, insufficient stock or failed insert rolls the entire transaction back.
- CI verifies buyer cart isolation, cart checkout, concurrent attempts to buy the last unit (only one succeeds), order cancellation and stock restoration against PostgreSQL 16.
- This is the backend contract only; the Android buyer cart and checkout screens still need to be wired to these endpoints.
