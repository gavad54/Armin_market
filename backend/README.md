# ARMIN MARKET — Owner and AI Command Center API

این سرویس Backend مستقل محصول ARMIN MARKET است و پایگاه داده یا مرکز فرماندهی مشترکی با چهار محصول دیگر ندارد.

## قابلیت‌های پیاده‌سازی‌شده در این شاخه

- **کاتالوگ عمومی:** فقط آگهی‌های منتشرشده و تأییدشده؛ جست‌وجو و محدودسازی تعداد نتایج.
- **فروشنده:** ثبت آگهی با هویت استخراج‌شده از JWT معتبر؛ مشاهده فقط آگهی‌های متعلق به همان فروشنده. آگهی جدید با وضعیت `pending_review` ثبت می‌شود.
- **مدیریت مالک:** بررسی و انتشار آگهی با تأیید صریح مالک؛ مدیریت ماژول‌ها و موتورهای درآمدی در حالت پیش‌نویس؛ ثبت رویدادهای ممیزی.
- **خریدار:** سبد خرید پایدار، مشاهده و حذف اقلام، ثبت سفارش مستقیم یا Checkout از سبد.
- **موجودی و سفارش:** Checkout در تراکنش PostgreSQL، قفل‌گذاری ردیف کالا، اعتبارسنجی مجدد موجودی، snapshot اقلام سفارش، جلوگیری از oversell، لغو سفارش در وضعیت‌های مجاز و بازگرداندن موجودی در تراکنش.
- **AI Command Center:** تحلیل قاعده‌محور وابستگی‌ها و ثبت یافته‌ها؛ این نسخه عامل عمومی RCA یا عامل اصلاح خودکار Production نیست.

## احراز هویت

متغیرهای محیطی لازم:
- `DATABASE_URL`
- `OWNER_JWT_SECRET` و `OWNER_USER_IDS`
- `SELLER_JWT_SECRET`
- `BUYER_JWT_SECRET`
- `PORT` (اختیاری؛ پیش‌فرض 3000)

قرارداد JWT:
- مالک: issuer برابر `armin_market-auth`، audience برابر `armin_market-owner` و subject در allowlist مالک.
- فروشنده: issuer برابر `armin_market-seller-auth`، audience برابر `armin_market-seller-api` و claim برابر `role=seller`.
- خریدار: issuer برابر `armin_market-buyer-auth`، audience برابر `armin_market-buyer-api` و claim برابر `role=buyer`.

این سرویس endpoint ورود یا صدور توکن ندارد. اتصال واقعی صادرکننده هویت به Android هنوز اثبات نشده است؛ توکن‌های CI فقط برای آزمون‌اند.

## مسیرهای API

- `GET /health`
- `GET /api/marketplace/listings?q=&limit=`
- `GET|POST /api/seller/listings`
- `GET|DELETE /api/buyer/cart`
- `POST /api/buyer/cart/items`
- `DELETE /api/buyer/cart/items/:listingId`
- `GET|POST /api/buyer/orders`
- مسیرهای مدیریتی مالک و AI زیر `/api/owner/*` و `/api/ai-command/*`

سفارش‌های جدید با `payment_status=unpaid` ایجاد می‌شوند. هیچ پرداختی دریافت یا تأیید نمی‌شود. درگاه پرداخت، حمل، رهگیری و بازپرداخت در این شاخه پیاده‌سازی نشده‌اند.

## اجرای محلی و آزمون

```bash
cd backend
npm install
npm run check
npm start
```

CI این شاخه آزمون‌های واحد و آزمون HTTP متصل به PostgreSQL 16 را اجرا می‌کند. این آزمون‌ها شامل جداسازی هویت خریدار/فروشنده، کاتالوگ، moderation، سبد، checkout و رقابت برای خرید آخرین واحد موجودی هستند.

## محدودیت‌های انتشار

- رابط Android هنوز به APIهای خریدار و فروشنده متصل نشده و آزمون end-to-end روی دستگاه انجام نشده است.
- صادرکننده JWT واقعی و حساب مالک/خریدار/فروشنده هنوز به سرویس متصل نشده‌اند.
- PostgreSQL عملیاتی مستقل، TLS، rate limiting، backup و restore، monitoring و UAT هنوز اثبات نشده‌اند.
- **هشدار مهاجرت:** در حال حاضر `server.js` هنگام راه‌اندازی، جدول‌ها و indexها را با `CREATE TABLE/INDEX IF NOT EXISTS` ایجاد می‌کند. این bootstrap ساده، جایگزین migration ledger نسخه‌بندی‌شده و بازبینی‌شده نیست؛ پیش از هر استقرار واقعی باید به migrationهای کنترل‌شده با برنامه rollback تبدیل شود.
- این شاخه مجوز استقرار Production، تغییر داده واقعی یا دریافت وجه ایجاد نمی‌کند.

## مراکز مستقل محصول

- **مرکز مدیریت مالک:** تنظیمات، نقش‌ها، ماژول‌ها، موتورهای درآمدی و گزارش ممیزی همین محصول.
- **مرکز فرماندهی هوش مصنوعی:** تحلیل و یافته‌های محدود به همین محصول، بدون دسترسی مشترک به سایر محصولات و بدون اختیار تغییر Production.

هر ماژول و موتور درآمدی جدید ابتدا Draft است و فعال‌سازی آن نیازمند تأیید صریح مالک است.
