# عکس‌های کاتالوگ EMPARS v2.66

در تنظیمات، فقط مدیر اصلی بخش «عکس‌های کاتالوگ» را می‌بیند و می‌تواند برای هر طرح عکس را حذف، جایگزین یا به عکس اصلی برگرداند. حساب شرکت (`empars`) این بخش را نمی‌بیند و API هم نوشتن را برایش با 403 رد می‌کند.

عکس جایگزین بدون فیلتر رنگ، کنتراست یا نرمال‌سازی پردازش می‌شود: فقط برش وسط به نسبت واقعی کاشی، سقف ضلع بلند ۱۲۰۰ پیکسل و JPEG با کیفیت ۰٫۹۲. عکس اول در IndexedDB همان گوشی ماندگار ذخیره می‌شود تا با بستن/بازکردن و آپدیت برنامه نماند.

برای اینکه اصلاح روی گوشی شرکت هم دیده شود، ذخیرهٔ سرور لازم است. همان دو متغیر Supabase گزارش فعالیت استفاده می‌شود (`KASHICHIN_SUPABASE_URL` و `KASHICHIN_SUPABASE_SERVICE_ROLE_KEY`؛ فقط در Vercel و هرگز در مرورگر/چت). این جدول را یک بار در Supabase SQL Editor بساز:

```sql
create table if not exists public.kashichin_catalog_photos (
  design_id text primary key,
  image_data text not null default '',
  deleted boolean not null default false,
  updated_at timestamptz not null default now()
);
alter table public.kashichin_catalog_photos enable row level security;
```

بدون این جدول/متغیرها برنامه صادقانه می‌گوید اصلاح فقط روی همان گوشی است و ادعای همگام‌سازی نمی‌کند.
