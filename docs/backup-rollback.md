# النسخ الاحتياطي وخطة التراجع

## قبل أي نشر

1. شغّل `npm run check` وتأكد أن Typecheck والاختبارات وBuild ناجحين.
2. احتفظ بنسخة من بيانات Supabase قبل تطبيق أي migration جديد:

```powershell
npx supabase db query --remote --read-only `
  "select jsonb_build_object('courses',(select jsonb_agg(to_jsonb(t)) from public.courses t));
   -- أضف باقي الجداول المطلوبة هنا" `
  > backups\pre-release.json
```

3. احفظ رقم آخر Cloudflare deployment ناجح:

```powershell
npx wrangler deployments list
```

4. احفظ commit hash الحالي:

```powershell
git rev-parse HEAD
```

## أثناء النشر

- طبّق migrations الإضافية فقط أولًا.
- شغّل `npm run build`.
- ارفع الناتج إلى Cloudflare.
- افتح `/api/health` وتأكد أنه يرجع `200`.

## اختبار Smoke بعد النشر

- الرئيسية: تظهر 12 كورس بدون أسعار.
- الدخول: يعمل حساب QA.
- تفعيل كود: ينشئ اشتراكًا.
- الدرس: يفتح الفيديو والملخص.
- الكويز: يبدأ جلسة، يحفظ وقت السيرفر، ويقبل التسليم.
- لوحة الأدمن: الطلاب، الأكواد، التحليلات، وجاهزية المحتوى.
- الإشعارات: يظهر إشعار التفعيل للطالب بعد الموافقة.
- Analytics: تظهر أحداث جديدة بدون بيانات شخصية.

## التراجع

### تراجع كود الواجهة

```powershell
npx wrangler rollback <DEPLOYMENT_ID>
```

### تراجع الكود من Git

- أنشئ PR عكسيًا للـcommit الذي تسبب في المشكلة.
- شغّل نفس فحوصات CI قبل الدمج.

### تراجع قاعدة البيانات

- الـmigrations مكتوبة كإضافات غير هدّامة قدر الإمكان.
- عند فشل خطوة SQL، لا تكرر تنفيذها قبل مراجعة الخطأ.
- استخدم بيانات `pre-release.json` لاستعادة الصفوف التي تغيّرت.
- لا تحذف أعمدة أو جداول قديمة أثناء أول إصدار إنتاجي.

## ملاحظات

- ملفات `backups/` مستثناة من Git.
- لا تُرفع مفاتيح Supabase السرية أو Cloudflare أو Sentry إلى المستودع.
- يجب أخذ Backup جديد قبل كل migration إنتاجي.
