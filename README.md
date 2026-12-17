# المستر (Elmestar) — English for Secondary School

A bilingual (Arabic RTL interface + English LTR study content) learning platform for
Grades 1–3 Secondary. Built for speed on **Cloudflare Workers static assets** and
**Supabase Free Tier**, with course access granted only through activation codes or
manual admin enrollment.

The public experience is positioned as a fully online platform with no checkout and no
payment gateway.

Production hardening documentation:

- [Production hardening plan](docs/superpowers/plans/2026-12-09-production-hardening.md)
- [Testing guide](docs/testing.md)
- [Staging setup](docs/staging-setup.md)
- [Release checklist](docs/release-checklist.md)

## Live deployment

- **URL:** https://elmestar.deutche042.workers.dev
- **Cloudflare Worker:** `elmestar`
- **GitHub:** https://github.com/deutche042-ctrl/el-master-platform (private)
- **Current mode:** live — Supabase credentials ship in `.env.production`, so accounts,
  enrollments, and progress are shared and persistent. The in-browser demo database is
  only used when those variables are missing.

## Design system

- **Type**: Cairo 500–900 for Arabic UI; Plus Jakarta Sans 500–800 for English passages,
  questions, options, and numbers.
- **Palette**: academic crimson `#BE123C` (hover `#9F1239`), warm amber `#F59E0B`
  (hover `#D97706`), deep navy `#0F172A` / `#0B1120`, with emerald for completion and
  amber-gold for rewards. No purple/violet gradients.
- **Assets**: `public/images/teacher_cutout.png`, `bento_quiz_illustration.jpg`,
  `bento_progress_illustration.jpg`, and `logo-brand.png` are applied in the hero, course
  banners, bento cards, the academic-years band, and the brand mark.

---

## Run it now (demo mode)

```bash
npm install
npm run dev
```

Open `http://localhost:5173`. With no Supabase credentials, the app runs on a seeded
local demo database (browser `localStorage`) so every screen is usable end-to-end.

| Role | Email | Password |
| --- | --- | --- |
| Student | `student@elmestar.app` | `elmestar123` |
| Admin | `admin@elmestar.app` | `elmestar123` |

Demo activation codes:

- `ENG-DEMO-2026` → Unit 1: A New Start (Grade 1)
- `ENG-PLUS-2026` → Unit 2: Choices & Consequences (Grade 2)
- `ENG-GOLD-2026` → Unit 1: Ambition & Achievement (Grade 3)

Clear site data (or the `elmestar.demo.db.*` keys) to reset the demo. The demo seeds
two sample accounts, 10 students, 12 courses, 62 lessons, 5 quizzes, codes, attempts,
progress, and a leaderboard.

---

## Production setup

### 1. Supabase

1. Create a project at [supabase.com](https://supabase.com).
2. Open **SQL Editor** and run the full contents of
   `supabase/migrations/001_initial_schema.sql`.
   The file creates every table, index, RLS policy, the `course_stats` view, and all RPCs:
   - `redeem_code(p_code)` — atomic, row-locked code redemption
   - `submit_quiz_attempt(p_quiz_id, p_answers)` — server-side grading + review
   - `get_lesson_details(p_lesson_id)` — access-checked playback payload (answers stripped)
   - `save_lesson_progress(...)` — monotonic progress (never loses completion)
   - `get_course_outline(...)`, `get_leaderboard(...)`
   - `update_my_profile(...)`, `set_active_session(...)`
3. **Authentication → Providers → Email**: enable Email. Keep “Confirm email” on if you
   want verification (the UI handles the confirmation screen); turn it off for fastest onboarding.
4. **Storage**: `course-media` (public) holds covers; `course-files` (private) holds PDF summaries and is read through signed URLs,
   and paste public URLs into a lesson’s `pdf_url`.
5. **Realtime**: the migration adds `public.profiles` to the `supabase_realtime` publication.
   This powers the single-device session guard.
6. Create `.env` from `.env.example`:

   ```env
   VITE_SUPABASE_URL=https://YOUR-PROJECT.supabase.co
   VITE_SUPABASE_ANON_KEY=YOUR-ANON-KEY
   VITE_SUPPORT_WHATSAPP=201022318656
   ```

   The anon key is safe to ship; RLS protects the data.

7. **Make yourself admin**: register through the UI, then run once in SQL Editor:

   ```sql
   update public.profiles set role = 'admin' where phone = '01XXXXXXXXX';
   ```

   Sign out and back in. `/admin` is now available.

### 2. Cloudflare Workers

```bash
npx wrangler login
npx wrangler secret put VIDEO_SIGNING_SECRET   # long random string
npm run build
npx wrangler deploy
```

`wrangler.toml` is already configured with:

- `main = "./worker/index.ts"` (Hono, only `/api/*`)
- `assets.not_found_handling = "single-page-application"` so React Router deep links work
- `assets.run_worker_first = ["/api/*"]` so every page/asset is served by static assets at
  0 ms Worker CPU. The Worker only signs video URLs and serves `/api/health`.

For local Worker secrets, copy `.dev.vars.example` to `.dev.vars`.

> Cloudflare’s Vite plugin writes the deploy config to
> `dist/elmestar/wrangler.json`; `wrangler deploy` picks it up automatically.

---

## Access model

- **No checkout.** Students unlock a course with `ENG-XXXX-XXXX` codes. Codes are locked
  with `SELECT … FOR UPDATE`, checked for use/expiry, and enrollment is inserted atomically.
- **Admin manual enrollment** uses the same `enrollments` table with `source = 'manual_admin'`.
- **RLS** prevents students from reading other students’ profiles, codes, attempts, or
  locked lessons. Quizzes/questions are admin-only; students receive a sanitized payload.
- **Grading is server-side.** `correct_index` and explanations are never sent before
  submission.
- **Single-device guard.** On sign-in a per-tab token is stored and written to
  `profiles.active_session_id`. A Realtime subscription signs the older device out locally
  when another device claims the session.
- **Free access** exists for free courses and `is_free_preview` lessons.

### Video providers

`VideoPlayer` supports `youtube_unlisted`, `r2`, and `bunny` through
`POST /api/video/sign`. YouTube IDs become privacy-enhanced embeds. Object-storage keys
receive an HMAC-signed, expiring URL (`expires`, `sig`, `uid`) using
`VIDEO_SIGNING_SECRET` + `VIDEO_CDN_BASE`. For private R2/Bunny media, validate those
parameters at your CDN/Worker (or use Cloudflare Stream/Bunny token URLs) and store the
resulting URL/key in `video_ref`. Absolute `https://` refs are passed through, which is
what the demo uses.

---

## What’s inside

- **Home** — hero, bento features, grade tabs, instructor spotlight, testimonials, FAQ.
- **Catalog & course detail** — filters, syllabus with locked/preview lessons, code CTA.
- **Auth** — email/password, Arabic validation, grade selection, demo quick login.
- **Dashboard** — continue learning, progress rings, per-course progress, attempts,
  grade leaderboard, recommendations.
- **Learn** — 70/30 focus layout, custom player with drifting student watermark, PDF
  summaries, notes, completion, prev/next navigation.
- **Quiz** — countdown, navigator, sticky split-view passage, instant grading, explanations,
  retry, confetti on pass.
- **Admin** — course/module/lesson CRUD with publish toggle, batch code generator + CSV,
  student search + manual enrollment switches, quiz/question bank builder.

### Stack

React 19 · Vite 8 · TypeScript · Tailwind CSS v4 · Radix/shadcn-style primitives ·
TanStack Query v5 · React Router v7 · motion/react · canvas-confetti · Hono ·
Supabase (Postgres/Auth/RLS/Realtime) · Cloudflare Workers static assets.

---

## Structure

```
worker/index.ts                     Hono edge API (/api/health, /api/video/sign)
supabase/migrations/001_...sql      schema, RLS, RPCs, realtime publication
src/lib/demo/                       seeded local engine used when Supabase is absent
src/lib/remote/api.ts               Supabase adapter (same PlatformApi as demo)
src/lib/data.ts                     selects demo or live adapter
src/hooks/useAuth.tsx               auth + single-session guard
src/hooks/useCourses.ts             TanStack Query hooks
src/components/                     player, quiz, courses, layout, ui, modals
src/pages/                          public, student, learn, admin
```

## Verification

```bash
npm run typecheck
npm run build
npx wrangler deploy --dry-run
```

The schema parses cleanly against the PostgreSQL grammar, the demo data engine passed
22 end-to-end checks (auth, preview access, locking, redemptive rules, grading review,
leaderboard, admin CRUD, progress monotonicity), and the main flows were exercised in a
real browser: student login, dashboard, video playback + watermark + auto-completion,
quiz submission/review, code redemption, admin login, code generation, and manual
enrollment.

## Before you launch

- Replace the seeded instructor name, testimonials, social-proof numbers, phone number,
  and WhatsApp number.
- Replace the demo video URLs and PDF with your own licensed content.
- Set `VITE_SUPABASE_*` and `VITE_SUPPORT_WHATSAPP`, then rebuild (Vite env is build-time).
- Set `VIDEO_SIGNING_SECRET` as a Worker secret; never commit it.
- Review Supabase Auth email templates and redirect URLs for your domain.
