# راهنمای اجرای آزمایشی Worker مستقل ARMIN MARKET

## مرزهای اجرا
- صف و Worker فقط متعلق به ARMIN MARKET هستند و نباید به دیتابیس یا سرویس محصول دیگری متصل شوند.
- Worker یک فرایند جدا از API است.
- handlerهای فعلی فقط ping و بررسی‌های read-only کاتالوگ/وضعیت سفارش هستند؛ هیچ پرداخت، بازپرداخت یا تغییر وضعیت سفارش اجرا نمی‌شود.
- این راهنما برای محیط توسعه/آزمایش است، نه Production.

## پیش‌نیاز
- Node.js نسخه 22 یا بالاتر.
- PostgreSQL اختصاصی ARMIN MARKET.
- حساب دیتابیس مجزا با حداقل مجوزهای لازم؛ از superuser استفاده نکنید.
- `DATABASE_URL` محرمانه است و نباید در Git، log یا پیام‌ها قرار گیرد.

## آماده‌سازی دیتابیس توسعه
پس از بازبینی SQL و تأیید مالک برای دیتابیس توسعه ARMIN MARKET، از پوشه `backend` اجرا کنید:

```bash
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f migrations/001_worker_queue.sql
```

Migration خودکار نیست و در startup اجرا نمی‌شود. آن را روی Production اجرا نکنید.

## اجرای مستقل
از پوشه `backend`:

```bash
ARMIN_MARKET_WORKER_ENABLED=true npm run worker
```

متغیرهای لازم:
- `DATABASE_URL`: فقط دیتابیس مستقل ARMIN MARKET.
- `ARMIN_MARKET_WORKER_ENABLED=true`: فعال‌سازی صریح.
- `WORKER_ID`: شناسه اختیاری و یکتای نمونه.

فرایند با SIGTERM/SIGINT به‌صورت کنترل‌شده متوقف می‌شود. در این تغییر هنوز سرویس supervisor یا استقرار دائمی ساخته نشده است. برای اجرای مداوم، باید سرویس Worker مستقل در میزبان تعریف و restart/recovery آن در محیط آزمایش بررسی شود.

## آزمون
CI روی branch شامل تست واحد و آزمون PostgreSQL برای dedupe، claim رقابتی، بازیابی lease، retry، DLQ و heartbeat است.
