$ErrorActionPreference = 'Stop'

$required = @(
  'ADMOB_ANDROID_APP_ID',
  'SUPABASE_ANON_KEY',
  'SUPABASE_URL',
  'SUPPORT_PHONE'
)

$values = @{}
Get-Content -LiteralPath '.env' | ForEach-Object {
  if ($_ -match '^\s*([^#][^=]*)=(.*)$') {
    $name = $matches[1].Trim()
    if ($required -contains $name) {
      $value = $matches[2].Trim()
      if (($value.StartsWith('"') -and $value.EndsWith('"')) -or
          ($value.StartsWith("'") -and $value.EndsWith("'"))) {
        $value = $value.Substring(1, $value.Length - 2)
      }
      $values[$name] = $value
    }
  }
}

foreach ($name in $required) {
  if (-not $values.ContainsKey($name) -or [string]::IsNullOrWhiteSpace($values[$name])) {
    throw "Missing required local value: $name"
  }

  $visibility = if ($name -in @('SUPABASE_ANON_KEY', 'SUPPORT_PHONE')) {
    'sensitive'
  } else {
    'plaintext'
  }

  & npx eas-cli@latest env:create preview `
    --name $name `
    --value $values[$name] `
    --visibility $visibility `
    --scope project `
    --force `
    --non-interactive

  if ($LASTEXITCODE -ne 0) {
    throw "Failed to configure $name in the EAS preview environment."
  }
}

Write-Output 'Configured the four approved client-side values in the EAS preview environment.'
