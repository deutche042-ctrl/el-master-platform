$ErrorActionPreference = "Stop"

$root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$backupDir = Join-Path $root "backups"
[System.IO.Directory]::CreateDirectory($backupDir) | Out-Null

$sql = @"
select jsonb_build_object(
  'profiles', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from public.profiles t),
  'courses', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from public.courses t),
  'modules', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from public.modules t),
  'lessons', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from public.lessons t),
  'enrollments', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from public.enrollments t),
  'enrollment_codes', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from public.enrollment_codes t),
  'quizzes', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from public.quizzes t),
  'questions', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from public.questions t),
  'quiz_sessions', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from public.quiz_sessions t),
  'quiz_attempts', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from public.quiz_attempts t),
  'lesson_progress', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from public.lesson_progress t),
  'lesson_grants', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from public.lesson_grants t),
  'course_blocks', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from public.course_blocks t),
  'grade_grants', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from public.grade_grants t),
  'user_notifications', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from public.user_notifications t),
  'admin_audit_log', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from public.admin_audit_log t)
) as backup;
"@

$sqlFile = [System.IO.Path]::GetTempFileName()
[System.IO.File]::WriteAllText($sqlFile, $sql, [System.Text.UTF8Encoding]::new($false))
$errFile = [System.IO.Path]::GetTempFileName()
$previousPreference = $ErrorActionPreference
$ErrorActionPreference = "Continue"
$raw = & npx --yes supabase@3.5.0 db query --remote --read-only --output-format json --log-level error --file $sqlFile --workdir $root 2> $errFile | Out-String
$exitCode = $LASTEXITCODE
$ErrorActionPreference = $previousPreference
$stderr = if (Test-Path $errFile) { Get-Content -Raw $errFile } else { "" }
Remove-Item -LiteralPath $errFile -Force -ErrorAction SilentlyContinue
Remove-Item -LiteralPath $sqlFile -Force -ErrorAction SilentlyContinue
if ($exitCode -ne 0) {
  throw "Supabase backup command failed with exit code $exitCode.`n$stderr"
}
try {
  $parsed = $raw | ConvertFrom-Json
} catch {
  throw "Supabase backup did not return valid JSON.`n$raw"
}
if (-not $parsed.rows -or -not $parsed.rows[0].backup) {
  throw "Supabase backup response did not contain rows[0].backup."
}

$backup = $parsed.rows[0].backup | ConvertTo-Json -Depth 100
$path = Join-Path $backupDir ("supabase-data-" + (Get-Date -Format "yyyyMMdd-HHmmss") + ".json")
[System.IO.File]::WriteAllText($path, $backup, [System.Text.UTF8Encoding]::new($false))
Write-Output $path
