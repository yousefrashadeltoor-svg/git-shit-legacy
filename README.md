# Git Shit

**GitHub, but ridiculously easy.** تطبيق متكامل لجيتهب يعمل بالكامل في المتصفح — بدون سيرفر وبدون قاعدة بيانات.

🌐 **الموقع المباشر (GitHub Pages):** https://yousefrashadeltoor-svg.github.io/git-shit/

## المزايا
- **4 طرق لتوصيل الحساب:** رمز الوصول الشخصي (PAT)، تدفق الأجهزة (Device Flow)، تدفق الويب OAuth مع PKCE، ومصادقة Supabase.
- **رفع مجلد كامل كما هو** مع الحفاظ على الشجرة، والتزام (commit) واحد ذرّي لكل عملية عبر Git Data API.
- **رفع ملفات كبيرة** حتى حد GitHub (100 ميجا للملف) عبر Git Blobs.
- **عمليات ملفات حقيقية:** إعادة تسمية/تغيير الامتداد، نقل، إنشاء ملف/مجلد، حذف، وفك ضغط `.zip` / `.tar` / `.tar.gz` / `.tgz` داخل المستودع.
- **معاينة كل شيء:** صور، SVG (مع الكود)، فيديو، صوت، PDF، HTML حي، Markdown، JSON، CSV، كود، أرشيف، خطوط، وملفات ثنائية (Hex dump).
- **أيقونة الامتداد الرسمية** بجانب كل ملف (Simple Icons CDN) مع بديل محلي.
- **محرران بشكل VS Code:** محرر المشروع (محلي مع حفظ/تصدير ZIP/رفع للمستودع) ومحرر المستودع (كل حفظ = التزام مباشر في الفرع).
- **إشعارات** مع تحديد كمقروء وتحديث تلقائي، **استكشاف** وبحث، **ملف شخصي**، **إدارة مستودعات** كاملة (إنشاء/حذف/تغيير الظهور/الإعدادات/الأفرع/سجل الالتزامات).
- **عربي/إنجليزي** مع دعم RTL كامل، وثلاث سمات ألوان.

## التقنيات
Next.js 16 (App Router, static export) · React 19 · TypeScript · Tailwind CSS 4 · Framer Motion · CodeMirror 6 · GitHub REST API v2022-11-28 · fflate · IndexedDB.

## التشغيل محلياً
```bash
npm install
npm run dev
```

## النشر على GitHub Pages
```bash
STATIC_EXPORT=1 NEXT_PUBLIC_BASE_PATH=/git-shit npx next build
# ثم ادفع محتويات المجلد out إلى فرع gh-pages
```
