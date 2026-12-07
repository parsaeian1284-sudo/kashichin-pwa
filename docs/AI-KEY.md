# راه‌اندازی «تبدیل رندر به عکس واقعی»

رندر سه‌بعدی **بدون هیچ کلیدی** کار می‌کند. این سند فقط برای حالت
فوتورئال است.

کد به ترتیب زیر دنبال کلید می‌گردد و اولین کلید موجود برنده است:

| اولویت | متغیر | سرویس | هزینه |
|---|---|---|---|
| ۱ | `GEMINI_API_KEY` | Google Gemini | سهمیهٔ رایگان روزانه |
| ۲ | `OPENAI_API_KEY` | OpenAI | پرداختی (هر تصویر چند سنت) |
| ۳ | `DASHSCOPE_API_KEY` | Qwen / علی‌بابا | اعتبار آزمایشی |

می‌توانی با `AI_PROVIDER` انتخاب را قفل کنی: `gemini` / `openai` / `dashscope`.
اگر قفل کنی و کلیدش نباشد، سیستم **به سرویس دیگر نمی‌پرد** — عمداً، تا
هزینهٔ ناخواسته نسازی.

---

## مسیر رایگان: Google Gemini

1. برو به **aistudio.google.com**
2. با حساب گوگل وارد شو → **Get API key** → **Create API key**
3. کلید را کپی کن (با `AIza` شروع می‌شود)

در Vercel → پروژه → **Settings → Environment Variables**:

```
Name : GEMINI_API_KEY
Value: AIza...
Envs : Production, Preview, Development
```

بعد **Redeploy** کن.

مدل پیش‌فرض `gemini-2.5-flash-image` است. اگر نام مدل عوض شد،
با `GEMINI_IMAGE_MODEL` می‌توانی بدون تغییر کد جایگزینش کنی.

### سهمیه
سهمیهٔ رایگان روزانه دارد و اعدادش را گوگل مرتب عوض می‌کند — عدد دقیق را
در همان صفحهٔ AI Studio ببین. کد ما جدا از آن، سقف خودش را دارد:
**۴ تصویر در دقیقه** و **۸۰ تصویر در روز** برای هر IP.

---

## مسیر چین: Qwen (DashScope)

1. برو به **bailian.console.aliyun.com** (یا `dashscope.aliyuncs.com`)
2. ثبت‌نام → **API-KEY Management** → ساخت کلید (با `sk-` شروع می‌شود)
3. اعتبار آزمایشی رایگان معمولاً به حساب جدید داده می‌شود

```
Name : DASHSCOPE_API_KEY
Value: sk-...
```

مدل پیش‌فرض `qwen-image-edit`. برای منطقهٔ چین می‌توانی آدرس را هم عوض کنی:

```
DASHSCOPE_BASE_URL = https://dashscope.aliyuncs.com/api/v1
```
(پیش‌فرض نسخهٔ بین‌المللی است: `dashscope-intl.aliyuncs.com`)

---

## مسیر پرداختی: OpenAI

1. **platform.openai.com** → ثبت‌نام
2. **Settings → Billing** → کارت و اعتبار
3. **API keys → Create new secret key** → کلید را همان لحظه کپی کن

```
Name : OPENAI_API_KEY
Value: sk-...
```

نام قدیمی `AI_API_KEY` هم هنوز کار می‌کند و به OpenAI می‌رود.

---

## تست کردن بدون Vercel

روی کامپیوتر خودت:

```bash
GEMINI_API_KEY=AIza... node -e "
  const p = require('./lib/providers.js');
  console.log('provider:', p.pickProvider(process.env));
"
```

یا سرور محلی که تابع Vercel را اجرا کند:

```bash
npm i -g vercel
vercel dev
# سپس http://localhost:3000/api/render
```

---

## اگر کار نکرد

| نشانه | معنی |
|---|---|
| دکمهٔ AI دیده نمی‌شود | هیچ کلیدی در محیط آن دیپلوی وجود ندارد → Redeploy یادت رفته |
| «کد ۴۰۱» | کلید غلط یا پاک‌شده |
| «کد ۴۲۹» | سهمیهٔ رایگان آن روز تمام شده |
| «کد ۴۰۰» | مدل تصویری برای این حساب باز نیست |
| عکس می‌آید ولی چیدمان عوض شده | با Gemini یک بار دیگر بزن؛ دمای مدل را ۰٫۴ گذاشته‌ام |

هیچ‌کدام از این‌ها رندر سه‌بعدی را خراب نمی‌کند؛ آن موتور مستقل و آفلاین است.
