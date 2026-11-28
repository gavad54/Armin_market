# ARMIN_MARKET Owner and AI Command Center API

Dedicated product-owned API service. It does not share databases or control planes with other products.

Required environment: `DATABASE_URL`, `OWNER_JWT_SECRET`, `OWNER_USER_IDS`, optional `PORT`. JWT must be signed by the product's trusted identity issuer with issuer `armin_market-auth` and audience `armin_market-owner`. Subject must match the owner allowlist. No login or token-minting endpoint is exposed.

Routes: `GET /health`, `GET /api/owner/profile`, `GET|POST /api/owner/modules`, `PATCH /api/owner/modules/:key`, `GET|POST /api/owner/revenue-engines`, `POST /api/ai-command/analyze`, `GET /api/owner/audit`.

New entries are drafts. Activation requires explicit owner approval. AI performs dependency-integrity analysis only; no production deployment, data deletion, payments, or business mutations. Deploy only after connecting the existing app authentication, dedicated PostgreSQL, TLS, backups/restore, monitoring, rate limiting and integration tests.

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
