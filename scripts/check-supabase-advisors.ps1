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
$errors = @($results | Where-Object { $_.level -eq "ERROR" })
$publicAnonFunctions = @(
  "get_course_outline",
  "get_course_stats",
  "has_course_access"
)
$anonDefinerFindings = @(
  $results | Where-Object {
    $_.name -eq "anon_security_definer_function_executable"
  }
)
$missingAnonMetadata = @(
  $anonDefinerFindings | Where-Object {
    -not $_.metadata -or -not $_.metadata.name
  }
)
$unexpectedAnonFunctions = @(
  $anonDefinerFindings | Where-Object {
    $_.metadata -and $_.metadata.name -and
    $_.metadata.name -notin $publicAnonFunctions
  }
)
$blocked = @(
  $results | Where-Object {
    $_.name -eq "function_search_path_mutable"
  }
)
$blocked += $missingAnonMetadata
$blocked += $unexpectedAnonFunctions

$manual = @($results | Where-Object { $_.name -eq "auth_leaked_password_protection" })
if ($manual.Count -gt 0) {
  Write-Warning "Leaked Password Protection must be enabled manually in Supabase Dashboard."
}

if ($errors.Count -gt 0) {
  $errors | ConvertTo-Json -Depth 10
  throw "Supabase security advisors contain ERROR-level findings."
}

if ($blocked.Count -gt 0) {
  $blocked | ConvertTo-Json -Depth 10
  throw "Supabase security advisors contain blocking findings."
}

$perfErrFile = [System.IO.Path]::GetTempFileName()
$ErrorActionPreference = "Continue"
$perfRaw = & npx supabase db advisors --remote --type performance --level warn --output-format json --log-level error 2> $perfErrFile | Out-String
$perfExitCode = $LASTEXITCODE
$ErrorActionPreference = $previousPreference
$perfStderr = if (Test-Path $perfErrFile) { Get-Content -Raw $perfErrFile } else { "" }
Remove-Item -LiteralPath $perfErrFile -Force -ErrorAction SilentlyContinue

if ($perfExitCode -ne 0) {
  throw "Supabase performance advisors command failed with exit code $perfExitCode.`n$perfStderr"
}

$perfStart = $perfRaw.IndexOf("{")
$perfEnd = $perfRaw.LastIndexOf("}")
if ($perfStart -lt 0 -or $perfEnd -lt $perfStart) {
  throw "Supabase performance advisors did not return JSON.`n$perfRaw"
}

$perfParsed = $perfRaw.Substring($perfStart, $perfEnd - $perfStart + 1) | ConvertFrom-Json
$perfResults = @($perfParsed.results)
$initPlans = @($perfResults | Where-Object { $_.name -eq "auth_rls_initplan" })
$multiplePolicies = @($perfResults | Where-Object { $_.name -eq "multiple_permissive_policies" })

if ($initPlans.Count -gt 0) {
  $initPlans | ConvertTo-Json -Depth 10
  throw "RLS initplan warnings remain."
}
if ($multiplePolicies.Count -gt 0) {
  Write-Warning "$($multiplePolicies.Count) multiple-permissive-policy warnings remain and should be consolidated separately."
}

Write-Output "Supabase advisors passed."
