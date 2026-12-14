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
- `WORKER_DATABASE_URL`: اتصال runtime با نقش اختصاصی Worker و حداقل مجوز؛ حساب API یا superuser نباشد.
- `MIGRATION_DATABASE_URL`: اتصال موقت مسئول دیتابیس برای اجرای migration توسعه پس از تأیید مالک.

## آماده‌سازی دیتابیس توسعه
پس از بازبینی SQL و تأیید مالک برای دیتابیس توسعه ARMIN MARKET، از پوشه `backend` اجرا کنید:

```bash
psql "$MIGRATION_DATABASE_URL" -v ON_ERROR_STOP=1 -f migrations/001_worker_queue.sql
```

پس از ایجاد نقش runtime با secret manager، فقط این مجوزها را بدهید:

```sql
GRANT USAGE ON SCHEMA public TO armin_market_worker_runtime;
GRANT SELECT, INSERT, UPDATE ON armin_market_worker_jobs TO armin_market_worker_runtime;
GRANT SELECT, INSERT, UPDATE ON armin_market_worker_instances TO armin_market_worker_runtime;
GRANT SELECT ON armin_market_listings, armin_market_orders TO armin_market_worker_runtime;
```

Migration خودکار نیست و در startup اجرا نمی‌شود. آن را روی Production اجرا نکنید.

از پوشه `backend` یک فایل محلی بسازید و مقدار نمونه را با اتصال واقعی محیط توسعه جایگزین کنید:

```bash
cp .env.worker.example .env.worker
```

پس از اجرای migration و ایجاد نقش runtime محدود:

```bash
docker compose --env-file .env.worker -f compose.worker.yaml config -q
docker compose --env-file .env.worker -f compose.worker.yaml up -d --build
docker compose --env-file .env.worker -f compose.worker.yaml ps
```

کانتینر با کاربر غیرریشه، بدون پورت عمومی، با filesystem فقط‌خواندنی و heartbeat healthcheck اجرا می‌شود. restart policy خروج فرایند را پوشش می‌دهد؛ healthcheck فقط وضعیت را گزارش می‌کند و به‌تنهایی unhealthy را restart نمی‌کند. برای restart خودکار در صورت unhealthy باید supervisor/monitoring میزبان تنظیم شود.

## اجرای مستقل
از پوشه `backend`:

```bash
ARMIN_MARKET_WORKER_ENABLED=true npm run worker
```

متغیرهای لازم:
- `WORKER_DATABASE_URL`: اتصال runtime با نقش اختصاصی Worker و حداقل مجوز؛ حساب API یا superuser نباشد.
- `MIGRATION_DATABASE_URL`: اتصال موقت مسئول دیتابیس برای اجرای migration توسعه پس از تأیید مالک.
- `ARMIN_MARKET_WORKER_ENABLED=true`: فعال‌سازی صریح.
- `WORKER_ID`: شناسه اختیاری و یکتای نمونه.

فرایند با SIGTERM/SIGINT به‌صورت کنترل‌شده متوقف می‌شود. در این تغییر هنوز سرویس supervisor یا استقرار دائمی ساخته نشده است. برای اجرای مداوم، باید سرویس Worker مستقل در میزبان تعریف و restart/recovery آن در محیط آزمایش بررسی شود.

## آزمون
CI روی branch شامل تست واحد و آزمون PostgreSQL برای dedupe، claim رقابتی، بازیابی lease، retry، DLQ و heartbeat است.
