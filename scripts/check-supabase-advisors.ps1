$ErrorActionPreference = "Stop"

$errFile = [System.IO.Path]::GetTempFileName()
$previousPreference = $ErrorActionPreference
$ErrorActionPreference = "Continue"
$raw = & npx supabase db advisors --remote --type security --level warn --output-format json --log-level error 2> $errFile | Out-String
$exitCode = $LASTEXITCODE
$ErrorActionPreference = $previousPreference
$stderr = if (Test-Path $errFile) { Get-Content -Raw $errFile } else { "" }
Remove-Item -LiteralPath $errFile -Force -ErrorAction SilentlyContinue

if ($exitCode -ne 0) {
  throw "Supabase advisors command failed with exit code $exitCode.`n$stderr"
}

$jsonStart = $raw.IndexOf("{")
$jsonEnd = $raw.LastIndexOf("}")
if ($jsonStart -lt 0 -or $jsonEnd -lt $jsonStart) {
  throw "Supabase advisors did not return JSON.`n$raw"
}

$parsed = $raw.Substring($jsonStart, $jsonEnd - $jsonStart + 1) | ConvertFrom-Json
$results = @($parsed.results)
$blocked = @(
  $results | Where-Object {
    $_.name -eq "function_search_path_mutable" -or
    (
      $_.name -eq "anon_security_definer_function_executable" -and
      $_.metadata.name -in @("has_lesson_access", "is_admin")
    )
  }
)

$manual = @($results | Where-Object { $_.name -eq "auth_leaked_password_protection" })
if ($manual.Count -gt 0) {
  Write-Warning "Leaked Password Protection must be enabled manually in Supabase Dashboard."
}

if ($blocked.Count -gt 0) {
  $blocked | ConvertTo-Json -Depth 10
  throw "Supabase security advisors contain blocking findings."
}

Write-Output "Supabase advisors passed."
