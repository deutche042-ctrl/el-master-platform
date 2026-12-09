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

Copy `.env.test.example` to a local staging-only environment file and fill:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`
- `TEST_STUDENT_EMAIL`
- `TEST_STUDENT_PASSWORD`
- `TEST_QUIZ_ID`

Then run:

```powershell
npm run test:integration
```

Do not point `RUN_SUPABASE_INTEGRATION=1` at production. Use a separate Staging project.

## Database Health

```powershell
npm run check:db
npx supabase db lint --remote --schema public --level warning --fail-on warning
```
