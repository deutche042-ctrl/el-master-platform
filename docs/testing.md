# Testing

## Local Fast Checks

```powershell
npm run check
```

Runs TypeScript, unit tests, and the production build.

## Browser Smoke

```powershell
$env:PLAYWRIGHT_CHANNEL="msedge"
npm run test:e2e
```

Uses the installed Edge browser. It covers public pages, sign-in, touch targets, and mobile layout.

## Supabase Integration

Copy `.env.test.example` to `.env.test.local` and fill:

- `RUN_SUPABASE_INTEGRATION=1`
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`
- `TEST_ADMIN_EMAIL`
- `TEST_ADMIN_PASSWORD`
- `TEST_STUDENT_EMAIL`
- `TEST_STUDENT_PASSWORD`
- `TEST_QUIZ_ID`

Then run:

```powershell
npm run test:integration
```

If you prefer `.env.staging`, run:

```powershell
npm run test:integration -- --mode staging
```

Do not point `RUN_SUPABASE_INTEGRATION=1` at production. Use a separate Staging project.
The quiz-limit test expects a disposable staging quiz and a test student with access. Reset that staging data before repeating the suite.

## Database Health

```powershell
npm run check:db
npx supabase db lint --remote --schema public --level warning --fail-on warning
```
