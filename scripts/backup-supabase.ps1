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
  'quiz_attempts', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from public.quiz_attempts t),
  'lesson_progress', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from public.lesson_progress t),
  'lesson_grants', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from public.lesson_grants t),
  'course_blocks', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from public.course_blocks t),
  'grade_grants', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from public.grade_grants t)
) as backup;
"@

$raw = & npx --yes supabase@latest db query --remote --read-only $sql --workdir $root 2>&1 | Out-String
$jsonStart = $raw.IndexOf("{")
if ($jsonStart -lt 0) {
  throw "Supabase backup did not return JSON."
}

$parsed = $raw.Substring($jsonStart) | ConvertFrom-Json
$backup = $parsed.rows[0].backup | ConvertTo-Json -Depth 100
$path = Join-Path $backupDir ("supabase-data-" + (Get-Date -Format "yyyyMMdd-HHmmss") + ".json")
[System.IO.File]::WriteAllText($path, $backup, [System.Text.UTF8Encoding]::new($false))
Write-Output $path
