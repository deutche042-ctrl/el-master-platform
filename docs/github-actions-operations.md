# GitHub Actions Operations

## Required Secrets

Set these repository secrets before enabling fully automatic production operations:

```powershell
gh secret set CLOUDFLARE_API_TOKEN --repo deutche042-ctrl/el-master-platform
gh secret set CLOUDFLARE_ACCOUNT_ID --repo deutche042-ctrl/el-master-platform
gh secret set SUPABASE_ACCESS_TOKEN --repo deutche042-ctrl/el-master-platform
gh secret set SUPABASE_DB_PASSWORD --repo deutche042-ctrl/el-master-platform
gh secret set SUPABASE_PROJECT_REF --repo deutche042-ctrl/el-master-platform
gh secret set BACKUP_ENCRYPTION_PASSPHRASE --repo deutche042-ctrl/el-master-platform
```

## Deploy Workflow

`.github/workflows/deploy.yml` builds every push to `main`. It deploys to Cloudflare when both `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` exist. If either secret is missing the credential check fails the job with an error, so a green run always means the deploy step actually ran.

## Backup Workflow

`.github/workflows/backup.yml` runs daily at 02:00 UTC and can also be dispatched manually. It:

1. Links the Supabase project.
2. Runs `./scripts/backup-supabase.ps1` with `pwsh`.
3. Encrypts the generated JSON with GPG AES-256.
4. Deletes the plaintext JSON and uploads only `backups/*.gpg` as an artifact retained for 30 days.

The repository is public, so raw backups must never be uploaded. The encrypted artifact can only be restored by someone holding `BACKUP_ENCRYPTION_PASSPHRASE`.

## Restore An Encrypted Backup

```powershell
gpg --output supabase-data.json --decrypt backups/supabase-data-*.json.gpg
```

## Manual Verification

```powershell
gh workflow run backup.yml --repo deutche042-ctrl/el-master-platform
gh run list --workflow backup.yml --repo deutche042-ctrl/el-master-platform
```
