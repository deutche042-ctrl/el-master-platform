# GitHub Actions Operations

## Required Secrets

Set these repository secrets before enabling fully automatic production operations:

```powershell
gh secret set CLOUDFLARE_API_TOKEN --repo deutche042-ctrl/el-master-platform
gh secret set SUPABASE_ACCESS_TOKEN --repo deutche042-ctrl/el-master-platform
gh secret set SUPABASE_DB_PASSWORD --repo deutche042-ctrl/el-master-platform
gh secret set SUPABASE_PROJECT_REF --repo deutche042-ctrl/el-master-platform
```

## Deploy Workflow

`.github/workflows/deploy.yml` builds every push to `main`. It deploys to Cloudflare only when `CLOUDFLARE_API_TOKEN` exists. Missing credentials produce a warning and skip deployment instead of failing the build.

## Backup Workflow

`.github/workflows/backup.yml` runs daily at 02:00 UTC and can also be dispatched manually. It:

1. Links the Supabase project.
2. Runs `npm run backup:data`.
3. Uploads `backups/*.json` as an artifact retained for 30 days.

## Manual Verification

```powershell
gh workflow run backup.yml --repo deutche042-ctrl/el-master-platform
gh run list --workflow backup.yml --repo deutche042-ctrl/el-master-platform
```
