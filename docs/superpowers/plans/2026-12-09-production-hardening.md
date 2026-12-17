# خطة رفع جاهزية منصة المستر للإنتاج

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** رفع جاهزية المنصة التقنية من 7.5/10 إلى 9/10 قبل استقبال دفعة الطلاب الجديدة، مع استبعاد محتوى الكورسات الحقيقي وتدفق Reset Password من النطاق.

**Architecture:** نغلق مخاطر الأمان والتشغيل أولًا، ثم نضيف اختبارات Integration حقيقية ضد Supabase، ثم نصلح Accessibility والأداء، وأخيرًا نجهز Staging وRelease Checklist. كل تغيير يبدأ باختبار فاشل ثم تنفيذ ثم إثبات نجاح.

**Tech Stack:** React 19, TypeScript, Vite, Playwright, Vitest, Supabase Postgres/Auth/RLS, Cloudflare Workers, Hono, GitHub Actions.

**Spec:** تقييم الجاهزية المرفق في محادثة 2026-12-09، والأدلة الحية: `/api/health = 200`، 10 اختبارات Vitest، 3 اختبارات Playwright، Supabase db lint ناجح، وSupabase Advisors: 5 anon security warnings، 29 authenticated definer warnings، 21 RLS/performance warnings.

> **Implementation status (2026-12-09):** This plan contains illustrative snippets from the planning phase. The current source code, migrations, tests, and operational docs are authoritative where they differ. The RLS function grants were verified after splitting the public catalogue policy; anonymous catalogue reads still return published courses successfully.

## Global Constraints

- خارج النطاق: رفع الفيديوهات أو PDFs أو الكويزات الحقيقية؛ هذه مسؤولية إعداد المحتوى قبل الإطلاق.
- خارج النطاق: تدفق Reset Password والبريد الخاص به واختبار وصول رسالة إعادة التعيين.
- ممنوع إضافة أسعار أو تغيير هوية التصميم الحالية.
- ممنوع استخدام `Math.random()` لتوليد أكواد أو Tokens أو أي قيمة أمنية.
- ممنوع تطبيق Migration أو تغيير Production بدون Backup جديد.
- كل تغيير في السلوك يجب أن يبدأ باختبار فاشل، ثم تنفيذ، ثم `npm run check`.
- استخدام Edge المثبت في اختبارات Playwright المحلية، بدون تثبيت Browser جديد.
- يجب أن يظل `main` قابلًا للنشر، وأي Deploy يدوي يحتاج Health Check بعده.
- كل Task ينتهي بـCommit مستقل.

---

## Task 1: تأمين توليد أكواد الاشتراك

**Files:**
- Modify: `src/lib/utils.ts`
- Modify: `src/lib/utils.test.ts`
- Modify: `src/lib/remote/api.ts`
- Modify: `src/lib/demo/api.ts`

**Interfaces:**
- Produces: `secureActivationCode(): string` بصيغة `ENG-XXXX-XXXX`.
- Consumes: لا شيء من Tasks السابقة.

- [ ] **Step 1: اكتب اختبارًا فاشلًا لشكل الكود العشوائي**

```ts
import { describe, expect, it } from "vitest";
import { secureActivationCode } from "@/lib/utils";

describe("secureActivationCode", () => {
  it("generates a non-repeating activation code in the public format", () => {
    const codes = new Set(Array.from({ length: 200 }, () => secureActivationCode()));

    expect(codes.size).toBe(200);
    for (const code of codes) {
      expect(code).toMatch(/^ENG-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
    }
  });
});
```

- [ ] **Step 2: شغّل الاختبار وتأكد أنه فاشل**

Run: `npx vitest run src/lib/utils.test.ts -t "secureActivationCode"`

Expected: FAIL لأن `secureActivationCode` غير موجودة.

- [ ] **Step 3: نفّذ التوليد الآمن بـWeb Crypto**

```ts
const ACTIVATION_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function secureActivationCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  const chars = Array.from(
    bytes,
    (byte) => ACTIVATION_ALPHABET[byte % ACTIVATION_ALPHABET.length],
  );
  return `ENG-${chars.slice(0, 4).join("")}-${chars.slice(4).join("")}`;
}
```

- [ ] **Step 4: استبدل `randomCode()` في الإنتاج**

في `src/lib/remote/api.ts` احذف النسخة التي تستخدم `Math.random()` واستورد:

```ts
import { secureActivationCode, uid } from "@/lib/utils";
```

ثم استخدم `secureActivationCode()` داخل `adminGenerateCodes`.

وفي `src/lib/demo/api.ts` استبدل `randomCode()` بنفس الدالة لضمان تطابق السلوك.

- [ ] **Step 5: تحقق أن الإنتاج لا يحتوي `Math.random`**

Run:

```powershell
rg -n "Math\\.random\\(\\)" src/lib/remote/api.ts src/lib/utils.ts
```

Expected: لا توجد نتائج.

- [ ] **Step 6: شغّل الاختبارات والبناء**

Run: `npm run check`

Expected: PASS.

- [ ] **Step 7: Commit**

```powershell
git add src/lib/utils.ts src/lib/utils.test.ts src/lib/remote/api.ts src/lib/demo/api.ts
git commit -m "fix: generate activation codes with web crypto"
```

---

## Task 2: تقفيل دوال Supabase الداخلية وتنظيف Advisors

**Files:**
- Create: `supabase/migrations/20261209100000_security_advisors_cleanup.sql`
- Create: `scripts/check-supabase-advisors.ps1`
- Modify: `package.json`

**Interfaces:**
- Produces: `npm run check:db` يتحقق من Supabase Advisors ويفشل عند وجود Security Errors أو Warnings غير مسموحة.
- Consumes: لا شيء.

- [ ] **Step 1: افحص أسماء الـPolicies والدوال الحالية**

Run:

```powershell
npx supabase db query --remote --read-only "select schemaname, tablename, policyname, roles, cmd, qual, with_check from pg_policies where schemaname='public' order by tablename, policyname;" --workdir .
```

Expected: قائمة كاملة بالسياسات الحالية قبل تعديلها.

- [ ] **Step 2: أضف Migration لتقفيل الدوال الداخلية**

```sql
revoke execute on function public.has_lesson_access(uuid) from public, anon;
grant execute on function public.has_lesson_access(uuid) to authenticated;

revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

alter function public._answer_index(jsonb, uuid) set search_path = public;
```

اترك `get_course_outline` و`get_course_stats` و`has_course_access` متاحة للـanon لأنها مطلوبة للكتالوج العام، ووثّق ذلك داخل الملف.

- [ ] **Step 3: أضف سكربت فحص Advisors**

```powershell
$out = npx supabase db advisors --remote --type security --level warn --output-format json --log-level error 2>&1 | Out-String
$json = $out.Substring($out.IndexOf("{"), $out.LastIndexOf("}") - $out.IndexOf("{") + 1) | ConvertFrom-Json
$results = @($json.results)
$blocked = $results | Where-Object {
  $_.name -in @(
    "auth_leaked_password_protection",
    "function_search_path_mutable"
  )
}
if ($blocked.Count -gt 0) {
  $blocked | ConvertTo-Json -Depth 10
  throw "Supabase security advisors still contain blocking findings."
}
Write-Output "Supabase advisors passed."
```

- [ ] **Step 4: أضف الأمر إلى `package.json`**

```json
"check:db": "powershell -ExecutionPolicy Bypass -File scripts/check-supabase-advisors.ps1"
```

- [ ] **Step 5: طبّق Migration واختبر**

Run:

```powershell
npm run backup:data
npx supabase db push --remote --yes
npm run check:db
npx supabase db lint --remote --schema public --level warning --fail-on warning
```

Expected: Migration ناجحة، ولا توجد أخطاء lint.

- [ ] **Step 6: فعّل Leaked Password Protection يدويًا**

من Supabase Dashboard → Authentication → Attack Protection، فعّل “Leaked password protection”. هذا لا يتضمن Reset Password.

- [ ] **Step 7: Commit**

```powershell
git add supabase/migrations/20261209100000_security_advisors_cleanup.sql scripts/check-supabase-advisors.ps1 package.json
git commit -m "security: harden supabase function access and advisors"
```

---

## Task 3: إغلاق النشر التلقائي والنسخ الاحتياطي

**Files:**
- Modify: `.github/workflows/deploy.yml`
- Create: `.github/workflows/backup.yml`
- Modify: `docs/backup-rollback.md`

**Interfaces:**
- Consumes: `CLOUDFLARE_API_TOKEN` من GitHub Secrets.
- Produces: Workflow نشر تلقائي عند push إلى `main`، وWorkflow Backup مجدول.

- [ ] **Step 1: أضف `CLOUDFLARE_API_TOKEN` إلى GitHub Secrets**

Run بعد توفير Token من Cloudflare:

```powershell
gh secret set CLOUDFLARE_API_TOKEN --repo deutche042-ctrl/el-master-platform
gh secret set SUPABASE_ACCESS_TOKEN --repo deutche042-ctrl/el-master-platform
gh secret set SUPABASE_PROJECT_REF --repo deutche042-ctrl/el-master-platform
gh secret set SUPABASE_DB_PASSWORD --repo deutche042-ctrl/el-master-platform
```

- [ ] **Step 2: اجعل غياب التوكن خطأ واضحًا**

في `.github/workflows/deploy.yml` بعد خطوة فحص الاعتماد:

```yaml
      - name: Require Cloudflare token
        if: steps.cloudflare.outputs.configured != 'true'
        run: |
          echo "CLOUDFLARE_API_TOKEN is missing. Add it in repository secrets."
          exit 1
```

- [ ] **Step 3: أضف Backup Workflow**

```yaml
name: Backup Supabase

on:
  schedule:
    - cron: "0 2 * * *"
  workflow_dispatch:

jobs:
  backup:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: npm
      - run: npm ci
      - name: Link Supabase project
        env:
          SUPABASE_ACCESS_TOKEN: ${{ secrets.SUPABASE_ACCESS_TOKEN }}
          SUPABASE_DB_PASSWORD: ${{ secrets.SUPABASE_DB_PASSWORD }}
        run: |
          npx supabase link \
            --project-ref "${{ secrets.SUPABASE_PROJECT_REF }}" \
            --password "$SUPABASE_DB_PASSWORD"
      - name: Create backup
        env:
          SUPABASE_ACCESS_TOKEN: ${{ secrets.SUPABASE_ACCESS_TOKEN }}
          SUPABASE_DB_PASSWORD: ${{ secrets.SUPABASE_DB_PASSWORD }}
        run: npm run backup:data
      - uses: actions/upload-artifact@v4
        with:
          name: supabase-backup
          path: backups/*.json
          retention-days: 30
```

- [ ] **Step 4: حدّث دليل التراجع**

أضف في `docs/backup-rollback.md` أن Backup اليومي يعمل من GitHub Actions، وأن الاستعادة تحتاج:

خطوات الاستعادة تُعد يدويًا من ملف `backups/supabase-data-*.json`. لا تفترض وجود `backups/restore.sql`؛ جهّز ملف SQL من البيانات المحفوظة، راجعه، ثم نفّذه على Staging أولًا.

- [ ] **Step 5: اختبر Workflows**

Run:

```powershell
gh workflow run backup.yml --repo deutche042-ctrl/el-master-platform
gh run watch --repo deutche042-ctrl/el-master-platform
```

Expected: Backup artifact ينشأ، وDeploy workflow لا يتخطى النشر بعد إضافة Secret.

- [ ] **Step 6: Commit**

```powershell
git add .github/workflows/deploy.yml .github/workflows/backup.yml docs/backup-rollback.md
git commit -m "ops: require cloudflare token and schedule backups"
```

---

## Task 4: تفعيل المراقبة والتنبيهات

**Files:**
- Modify: `.env.example`
- Modify: `wrangler.toml`
- Modify: `src/lib/monitoring.ts`
- Create: `src/lib/monitoring.test.ts`
- Create: `docs/monitoring.md`

**Interfaces:**
- Produces: Sentry DSN اختياري، وCloudflare observability واضح، وتنبيهات أخطاء.
- Consumes: مفتاح Sentry DSN من المشروع.

- [ ] **Step 1: أضف متغيرات Sentry المطلوبة**

في `.env.example`:

```dotenv
VITE_SENTRY_DSN=
VITE_SENTRY_ENVIRONMENT=production
VITE_SENTRY_TRACES_SAMPLE_RATE=0.05
```

- [ ] **Step 2: أضف Sampling للـWorker**

في `wrangler.toml`:

```toml
[observability]
enabled = true
head_sampling_rate = 1
```

- [ ] **Step 3: أضف اختبارًا لدالة المراقبة**

```ts
import { describe, expect, it } from "vitest";
import { sanitizeMonitoringContext } from "@/lib/monitoring";

describe("sanitizeMonitoringContext", () => {
  it("drops nested values and secrets", () => {
    expect(
      sanitizeMonitoringContext({
        queryKeyName: "courses",
        token: "secret",
        nested: { userId: "u1" },
      }),
    ).toEqual({ queryKeyName: "courses" });
  });
});
```

- [ ] **Step 4: أضف دالة التنقية**

```ts
export function sanitizeMonitoringContext(context?: Record<string, unknown>) {
  return Object.fromEntries(
    Object.entries(context ?? {}).filter(([key, value]) => {
      if (key.toLowerCase().includes("token")) return false;
      if (key.toLowerCase().includes("secret")) return false;
      return ["string", "number", "boolean"].includes(typeof value) || value === null;
    }),
  );
}
```

- [ ] **Step 5: أضف تنبيهًا في Sentry**

في `docs/monitoring.md` وثّق:

- Alert rule: أول Error في Production.
- Alert rule: أكثر من 3 أخطاء خلال 5 دقائق.
- Alert rule: فشل `/api/health`.
- قناة التنبيه: بريد المستر أو Slack/WhatsApp إن توفر.

- [ ] **Step 6: شغّل الاختبارات**

Run:

```powershell
npx vitest run src/lib/monitoring.test.ts
npm run check
```

Expected: PASS.

- [ ] **Step 7: Commit**

```powershell
git add .env.example wrangler.toml src/lib/monitoring.ts src/lib/monitoring.test.ts docs/monitoring.md
git commit -m "ops: add observability and alerting configuration"
```

---

## Task 5: إصلاح Accessibility والحركة على الموبايل

**Files:**
- Modify: `src/components/courses/CourseCard.tsx`
- Modify: `src/components/layout/Footer.tsx`
- Modify: `src/components/common/SectionHeading.tsx`
- Modify: `playwright.config.ts`
- Create: `tests/e2e/mobile-accessibility.spec.ts`

**Interfaces:**
- Consumes: `secureActivationCode` غير مطلوب هنا.
- Produces: جميع أزرار وروابط التنقل الأساسية ≥44px، والمحتوى لا يعتمد على opacity صفر قبل التمرير.

- [ ] **Step 1: اكتب اختبار Playwright فاشل للموبايل**

```ts
import { expect, test } from "@playwright/test";

test.use({ viewport: { width: 390, height: 844 } });

test("mobile primary controls meet the 44px target floor", async ({ page }) => {
  await page.goto("/courses");
  await page.getByRole("heading", { level: 1 }).waitFor();
  const undersized = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>("button, a[href]")]
      .filter((element) => {
        const rect = element.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0 && (rect.width < 44 || rect.height < 44);
      })
      .map((element) => ({
        label: element.getAttribute("aria-label") || element.textContent?.trim(),
        width: Math.round(element.getBoundingClientRect().width),
        height: Math.round(element.getBoundingClientRect().height),
      })),
  );

  expect(undersized).toEqual([]);
});
```

- [ ] **Step 2: اجعل `baseURL` قابلًا للتوجيه إلى Staging أو Production**

في `playwright.config.ts`:

```ts
use: {
  baseURL:
    process.env.PLAYWRIGHT_BASE_URL ||
    "http://127.0.0.1:4175",
  trace: "retain-on-failure",
  screenshot: "only-on-failure",
},
```

- [ ] **Step 3: شغّل الاختبار وتأكد أنه فاشل**

Run:

```powershell
$env:PLAYWRIGHT_CHANNEL="msedge"
$env:PLAYWRIGHT_BASE_URL="https://elmestar.deutche042.workers.dev"
npx playwright test tests/e2e/mobile-accessibility.spec.ts
```

Expected: FAIL بسبب أزرار 40px وروابط 16px.

- [ ] **Step 4: ارفع أزرار الكروت إلى 44px**

في `CourseCard.tsx`:

```tsx
<Button variant="navy" asChild className="h-11 w-full text-xs">
```

و:

```tsx
<Button variant="gold" className="h-11 w-full text-xs">
```

- [ ] **Step 5: امنع الاختفاء الكامل للمحتوى**

في `Reveal` استخدم حركة `y` فقط بدون تصفير opacity:

```tsx
initial={reduced ? false : { y }}
whileInView={reduced ? undefined : { y: 0 }}
```

بهذا يظل النص والكروت مرئيين حتى لو لم يعمل IntersectionObserver.

- [ ] **Step 6: شغّل اختبارات الموبايل والديسكتوب**

Run:

```powershell
$env:PLAYWRIGHT_CHANNEL="msedge"
npm run test:e2e
```

Expected: PASS.

- [ ] **Step 7: Commit**

```powershell
git add src/components/courses/CourseCard.tsx src/components/layout/Footer.tsx src/components/common/SectionHeading.tsx tests/e2e/mobile-accessibility.spec.ts
git commit -m "a11y: improve mobile touch targets and reveal motion"
```

---

## Task 6: Admin UAT وPagination للقوائم الإدارية

**Files:**
- Modify: `src/types/api.ts`
- Modify: `src/lib/remote/api.ts`
- Modify: `src/lib/demo/api.ts`
- Modify: `src/pages/admin/AdminCodes.tsx`
- Create: `src/lib/adminPagination.ts`
- Create: `src/lib/adminPagination.test.ts`
- Create: `supabase/migrations/20261209104500_admin_search_codes.sql`

**Interfaces:**
- Produces: `adminListCodes(query: { page?: number; pageSize?: number; search?: string })` و`adminListQuizzes(query: { page?: number; pageSize?: number })`.
- Consumes: `Paginated<T>` الموجود في `src/types/api.ts`.

- [ ] **Step 1: اكتب اختبارًا فاشلًا لعقد Pagination**

```ts
import { describe, expect, it } from "vitest";
import { paginateRows } from "@/lib/adminPagination";

describe("paginateRows", () => {
  it("returns the requested page and total", () => {
    expect(paginateRows([1, 2, 3, 4, 5], 2, 2)).toEqual({
      items: [3, 4],
      total: 5,
      page: 2,
      pageSize: 2,
    });
  });
});
```

- [ ] **Step 2: نفّذ `paginateRows` وأضف اختبارًا للحد الأقصى**

```ts
export function paginateRows<T>(rows: T[], page = 1, pageSize = 20) {
  const safePage = Math.max(1, Math.floor(page));
  const safeSize = Math.min(100, Math.max(1, Math.floor(pageSize)));
  const start = (safePage - 1) * safeSize;
  return {
    items: rows.slice(start, start + safeSize),
    total: rows.length,
    page: safePage,
    pageSize: safeSize,
  };
}
```

- [ ] **Step 3: أضف RPC بحث للأكواد والكويزات**

في Migration:

```sql
create or replace function public.admin_search_codes(
  p_search text default null,
  p_page int default 1,
  p_page_size int default 50
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_page int := greatest(1, coalesce(p_page, 1));
  v_size int := greatest(1, least(100, coalesce(p_page_size, 50)));
  v_total int;
begin
  if not public.is_admin() then
    raise exception 'not_authorized';
  end if;

  select count(*)::int into v_total
  from public.enrollment_codes c
  where p_search is null
    or c.code ilike '%' || trim(p_search) || '%'
    or c.batch_name ilike '%' || trim(p_search) || '%';

  return jsonb_build_object(
    'items', (
      select coalesce(jsonb_agg(to_jsonb(c) order by c.created_at desc), '[]'::jsonb)
      from (
        select *
        from public.enrollment_codes c
        where p_search is null
          or c.code ilike '%' || trim(p_search) || '%'
          or c.batch_name ilike '%' || trim(p_search) || '%'
        order by c.created_at desc
        limit v_size offset (v_page - 1) * v_size
      ) c
    ),
    'total', v_total,
    'page', v_page,
    'pageSize', v_size
  );
end;
$$;
```

- [ ] **Step 4: استخدم RPC في `remoteApi` وحدّث الواجهة**

استبدل `.limit(TABLE_LIMIT)` في `adminListCodes` باستدعاء `admin_search_codes`، وأضف أزرار السابق/التالي كما في `AdminStudents`.

- [ ] **Step 5: اختبر البحث والـPagination**

Run:

```powershell
npx vitest run src/lib/adminPagination.test.ts
npm run check
```

Expected: PASS.

- [ ] **Step 6: UAT يدوي كأدمن**

سجل الدخول بحساب أدمن على Staging وجرب:

1. إنشاء كورس.
2. إضافة وحدة ودرس.
3. إنشاء كويز وسؤال.
4. البحث عن طالب وتعليقه.
5. محاولة حذف كورس عليه بيانات والتأكد أن الحذف مرفوض.
6. توليد 120 كودًا والتنقل بين الصفحات.

- [ ] **Step 7: Commit**

```powershell
git add src/types/api.ts src/lib/remote/api.ts src/lib/demo/api.ts src/lib/adminPagination.ts src/lib/adminPagination.test.ts src/pages/admin/AdminCodes.tsx supabase/migrations/20261209104500_admin_search_codes.sql
git commit -m "feat: paginate admin code and quiz management"
```

---

## Task 7: Integration Tests ضد Supabase

**Files:**
- Create: `tests/integration/supabase.spec.ts`
- Create: `.env.test.example`
- Modify: `package.json`
- Create: `docs/testing.md`

**Interfaces:**
- Produces: `npm run test:integration`.
- Consumes: `VITE_SUPABASE_URL` و`VITE_SUPABASE_ANON_KEY` و`TEST_ADMIN_EMAIL` و`TEST_ADMIN_PASSWORD` و`TEST_STUDENT_EMAIL` و`TEST_STUDENT_PASSWORD`.

- [ ] **Step 1: أضف متغيرات Staging**

```dotenv
VITE_SUPABASE_URL=
VITE_SUPABASE_ANON_KEY=
TEST_ADMIN_EMAIL=
TEST_ADMIN_PASSWORD=
TEST_STUDENT_EMAIL=
TEST_STUDENT_PASSWORD=
TEST_QUIZ_ID=
```

- [ ] **Step 2: اكتب اختبار RLS للزائر**

```ts
import { createClient } from "@supabase/supabase-js";
import { expect, test } from "vitest";

test("anonymous user cannot query a private table", async () => {
  const client = createClient(
    process.env.VITE_SUPABASE_URL!,
    process.env.VITE_SUPABASE_ANON_KEY!,
  );
  const { data } = await client.from("enrollments").select("*").limit(1);
  expect(data ?? []).toEqual([]);
});
```

- [ ] **Step 3: اكتب اختبار حد المحاولات**

```ts
test("student cannot start a fourth quiz attempt", async () => {
  const client = createClient(
    process.env.VITE_SUPABASE_URL!,
    process.env.VITE_SUPABASE_ANON_KEY!,
  );
  const { error: loginError } = await client.auth.signInWithPassword({
    email: process.env.TEST_STUDENT_EMAIL!,
    password: process.env.TEST_STUDENT_PASSWORD!,
  });
  expect(loginError).toBeNull();

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const { data: session, error } = await client.rpc("start_quiz_session", {
      p_quiz_id: process.env.TEST_QUIZ_ID!,
    });
    expect(error).toBeNull();
    expect(session).toMatchObject({ id: expect.any(String) });
  }

  const { error: fourth } = await client.rpc("start_quiz_session", {
    p_quiz_id: process.env.TEST_QUIZ_ID!,
  });
  expect(fourth?.message).toContain("attempt_limit_reached");
});
```

- [ ] **Step 4: أضف اختبارات الأدمن**

```ts
test("non-admin cannot call admin RPC", async () => {
  const client = createClient(
    process.env.VITE_SUPABASE_URL!,
    process.env.VITE_SUPABASE_ANON_KEY!,
  );
  await client.auth.signInWithPassword({
    email: process.env.TEST_STUDENT_EMAIL!,
    password: process.env.TEST_STUDENT_PASSWORD!,
  });
  const { error } = await client.rpc("admin_overview");
  expect(error?.message).toContain("not_authorized");
});
```

- [ ] **Step 5: أضف Script**

```json
"test:integration": "vitest run tests/integration"
```

- [ ] **Step 6: شغّل الاختبارات على Staging فقط**

Run:

```powershell
$env:SUPABASE_STAGING="1"
npm run test:integration
```

Expected: PASS، وبدون أي كتابة على Production.

- [ ] **Step 7: Commit**

```powershell
git add tests/integration/supabase.spec.ts .env.test.example package.json docs/testing.md
git commit -m "test: add supabase integration security suite"
```

---

## Task 8: تنظيف RLS Performance Advisors

**Files:**
- Create: `supabase/migrations/20261209103000_rls_auth_initplan_cleanup.sql`
- Modify: `scripts/check-supabase-advisors.ps1`

**Interfaces:**
- Produces: RLS policies تستخدم `(select auth.uid())` وتقلل إعادة التقييم لكل صف.
- Consumes: نتائج `supabase db advisors --type performance`.

- [ ] **Step 1: احصل على قائمة الـPolicies**

Run:

```powershell
npx supabase db query --remote --read-only "select tablename, policyname, qual, with_check from pg_policies where schemaname='public' order by tablename, policyname;" --workdir . > backups/policies-before.json
```

- [ ] **Step 2: اكتب Migration لكل Policy تستخدم `auth.uid()`**

استخدم النمط التالي لكل Policy تحتاج `auth.uid()`:

```sql
alter policy "profiles_select_own_or_admin"
on public.profiles
using (
  id = (select auth.uid())
  or public.is_admin()
);
```

كرر ذلك على:

- `profiles`
- `enrollments`
- `quiz_attempts`
- `lesson_progress`
- `lesson_grants`
- `grade_grants`
- `course_blocks`

- [ ] **Step 3: أضف فحصًا للأداء**

في `scripts/check-supabase-advisors.ps1`:

```powershell
$perf = npx supabase db advisors --remote --type performance --level warn --output-format json --log-level error 2>&1 | Out-String
$perfJson = $perf.Substring($perf.IndexOf("{"), $perf.LastIndexOf("}") - $perf.IndexOf("{") + 1) | ConvertFrom-Json
$initPlans = @($perfJson.results | Where-Object { $_.name -eq "auth_rls_initplan" })
if ($initPlans.Count -gt 0) {
  $initPlans | ConvertTo-Json -Depth 10
  throw "RLS initplan warnings remain."
}
```

- [ ] **Step 4: طبّق واختبر**

Run:

```powershell
npm run backup:data
npx supabase db push --remote --yes
npm run check:db
npx supabase db lint --remote --schema public --level warning --fail-on warning
```

Expected: لا توجد `auth_rls_initplan` warnings.

- [ ] **Step 5: Commit**

```powershell
git add supabase/migrations/20261209103000_rls_auth_initplan_cleanup.sql scripts/check-supabase-advisors.ps1
git commit -m "perf: optimize rls policies for auth initialization"
```

---

## Task 9: Staging وRelease Checklist

**Files:**
- Create: `.env.staging.example`
- Create: `docs/release-checklist.md`
- Create: `docs/staging-setup.md`
- Modify: `README.md`

**Interfaces:**
- Produces: مسار واضح لتجربة كل تغيير قبل Production.
- Consumes: بيانات Supabase Staging وCloudflare Preview.

- [ ] **Step 1: أنشئ مشروع Supabase Staging منفصل**

افتح Supabase Dashboard وأنشئ مشروعًا باسم `elmestar-staging`. لا تعيد استخدام Production في الاختبارات.

- [ ] **Step 2: أضف ملف مثال**

```dotenv
VITE_SUPABASE_URL=
VITE_SUPABASE_ANON_KEY=
VITE_DATA_MODE=
VITE_SUPPORT_WHATSAPP=201022318656
```

- [ ] **Step 3: اكتب Release Checklist**

```markdown
# Release Checklist

- [ ] Backup Production تم إنشاؤه.
- [ ] Migrations تم تطبيقها على Staging.
- [ ] `npm run check` ناجح.
- [ ] `npm run test:integration` ناجح على Staging.
- [ ] `npm run test:e2e` ناجح على Staging.
- [ ] Admin UAT مكتمل.
- [ ] طالب تجريبي أكمل درسًا وكويزًا.
- [ ] `/api/health` يرجع 200.
- [ ] Sentry يستقبل خطأ تجريبيًا.
- [ ] Rollback version محفوظ.
```

- [ ] **Step 4: وثّق خطوات Staging**

في `docs/staging-setup.md` اكتب:

1. إنشاء مشروع Staging.
2. تطبيق migrations.
3. تشغيل seed خاص بالاختبار.
4. إضافة بيانات الأدمن والطالب.
5. تشغيل التطبيق محليًا بـ`.env.staging`.

- [ ] **Step 5: Commit**

```powershell
git add .env.staging.example docs/release-checklist.md docs/staging-setup.md README.md
git commit -m "docs: add staging and release checklist"
```

---

## Task 10: Content Readiness Warnings فقط

**Files:**
- Modify: `src/pages/admin/AdminCourses.tsx`
- Create: `src/lib/publishGuidance.ts`
- Create: `src/lib/publishGuidance.test.ts`

**Interfaces:**
- Produces: `publishWarnings(gaps: AdminContentGaps, courseId: string): string[]`.
- Consumes: `AdminContentGaps` الموجود.

- [ ] **Step 1: اكتب اختبارًا فاشلًا**

```ts
import { describe, expect, it } from "vitest";
import { publishWarnings } from "@/lib/publishGuidance";

describe("publishWarnings", () => {
  it("warns about sample videos without requiring a PDF or an exam", () => {
    const gaps = {
      courses: [
        {
          course_id: "c1",
          title: "Course",
          is_published: false,
          missing_video: 0,
          missing_pdf: 2,
          missing_quiz: true,
          sample_videos: 3,
          readiness_score: 70,
        },
      ],
    } as any;

    expect(publishWarnings(gaps, "c1")).toEqual([
      "الكورس فيه 3 فيديوهات تجريبية. استبدلها قبل النشر النهائي.",
    ]);
  });
});
```

- [ ] **Step 2: نفّذ دالة التحذير**

```ts
import type { AdminContentGaps } from "@/types/database";

export function publishWarnings(gaps: AdminContentGaps, courseId: string) {
  const row = gaps.courses.find((course) => course.course_id === courseId);
  if (!row) return ["مفيش بيانات جاهزية للكورس ده. راجعه يدويًا قبل النشر."];

  const warnings: string[] = [];
  if (row.sample_videos > 0) {
    warnings.push(
      `الكورس فيه ${row.sample_videos} فيديوهات تجريبية. استبدلها قبل النشر النهائي.`,
    );
  }
  if (row.missing_video > 0) {
    warnings.push(`فيه ${row.missing_video} دروس ميديا بدون مصدر. راجعها قبل النشر.`);
  }
  return warnings;
}
```

لا نضيف تحذيرًا عن PDF أو الكويز، لأن الصوت والفيديو بدون ملف عادي والامتحان غير مطلوبين للنشر.

- [ ] **Step 3: أظهر التحذير ولا تمنع النشر**

في `AdminCourses.tsx` أضف قراءة `adminContentGaps`:

```ts
const { data: gaps } = useQuery({
  queryKey: queryKeys.adminContentGaps,
  queryFn: () => data.adminContentGaps(),
});
```

ثم قبل `publishMutation.mutate`:

```ts
if (input.published && gaps) {
  const warnings = publishWarnings(gaps, input.id);
  if (warnings.length > 0) {
    toast.warning(warnings.join(" "), { duration: 8000 });
  }
}
publishMutation.mutate(input);
```

النشر يكمل عادي بعد التحذير.

- [ ] **Step 4: شغّل الاختبارات**

Run:

```powershell
npx vitest run src/lib/publishGuidance.test.ts
npm run check
```

Expected: PASS.

- [ ] **Step 5: Commit**

```powershell
git add src/pages/admin/AdminCourses.tsx src/lib/publishGuidance.ts src/lib/publishGuidance.test.ts
git commit -m "feat: warn about incomplete course content"
```

---

## Final Verification Gate

- [ ] `npm run check`
- [ ] `npm run test:integration`
- [ ] `npm run test:e2e`
- [ ] `npm run check:db`
- [ ] Backup جديد تم إنشاؤه
- [ ] Admin UAT مكتمل
- [ ] Student UAT مكتمل
- [ ] Sentry test event وصل
- [ ] Cloudflare deploy تلقائي يعمل
- [ ] Rollback deployment ID محفوظ

Expected final score after these tasks: **9/10 تقنيًا**، مع بقاء المحتوى الحقيقي خارج التقييم.
