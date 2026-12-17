# Staging Setup

## 1. Create A Separate Supabase Project

Create `elmestar-staging` in Supabase. Never run write tests against Production.

## 2. Apply Schema

Link the staging project and apply migrations:

```powershell
$stagingRef = "<STAGING_PROJECT_REF>"
npx supabase link --project-ref $stagingRef
if ($LASTEXITCODE -ne 0) {
  throw "Supabase link failed."
}
$linked = (Get-Content supabase/.temp/project-ref).Trim()
if ($linked -ne $stagingRef) {
  throw "Refusing to push: linked project is not Staging."
}
npx supabase db push --remote
```

## 3. Add Test Accounts

Create:

- One active admin.
- One active student.
- One pending student.
- One suspended student.

Add their credentials only to the local staging environment file.

Make sure `TEST_STUDENT_EMAIL` has an active enrollment in the test course, or make the test course free. Without lesson access, `start_quiz_session` fails with `no_access` before testing the attempt limit.

## 4. Add A Test Quiz

Create one published course, one module, one lesson, and one quiz with at least four questions. Save the quiz UUID as `TEST_QUIZ_ID`.

## 5. Run The App

```powershell
Copy-Item .env.staging.example .env.staging
npm run dev -- --mode staging
```

Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` from the staging project.

## 6. Verify

```powershell
npm run check
$env:PLAYWRIGHT_CHANNEL="msedge"
npm run test:e2e
```
