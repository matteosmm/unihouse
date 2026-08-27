# Registers the UniHouse webhook with Bila and prints the signing secret.
#
# Run it with no arguments:
#     .\setup-bila-webhook.ps1
#
# It asks for your Bila secret key rather than storing it, so nothing
# sensitive is written to disk or committed.
#
# The signing secret is shown ONCE by Bila. Copy it straight into
# Supabase -> Edge Functions -> Secrets as BILA_WEBHOOK_SECRET.

param(
    [string]$ApiKey,
    [ValidateSet('sandbox', 'live')]
    [string]$Env = 'sandbox'
)

$ErrorActionPreference = 'Stop'

if (-not $ApiKey) {
    $ApiKey = Read-Host "Paste your Bila secret key (sk_test_... or sk_live_...)"
}
$ApiKey = $ApiKey.Trim()

if (-not $ApiKey.StartsWith('sk_')) {
    Write-Host "That does not look like a secret key. It must start with sk_ -" -ForegroundColor Red
    Write-Host "the publishable pk_ key cannot manage webhooks." -ForegroundColor Red
    exit 1
}

$base = if ($Env -eq 'live') { 'https://api.usebila.com/api/v1' } else { 'https://sandbox.usebila.com/api/v1' }
$webhookUrl = 'https://zyfingxkfudtltmdljgb.supabase.co/functions/v1/bila-payments'

$headers = @{ 'x-api-key' = $ApiKey; 'Content-Type' = 'application/json' }

# collection.* settles reservations; transfer.* settles agent payouts.
# Both are handled by the same function, which routes on the reference prefix.
$events = @(
    'collection.completed',
    'collection.failed',
    'collection.pending',
    'transfer.completed',
    'transfer.failed',
    'transfer.pending'
)

Write-Host ""
Write-Host "Environment : $Env" -ForegroundColor Cyan
Write-Host "Webhook URL : $webhookUrl" -ForegroundColor Cyan
Write-Host ""

# Don't create a duplicate if one already points at this URL.
try {
    $existing = Invoke-RestMethod -Uri "$base/bila/webhooks" -Headers $headers -Method GET
    $match = $existing.data | Where-Object { $_.url -eq $webhookUrl }
    if ($match) {
        Write-Host "A webhook for this URL already exists (id $($match.id))." -ForegroundColor Yellow
        Write-Host "Its secret is masked and cannot be read back." -ForegroundColor Yellow
        Write-Host ""
        Write-Host "To get a fresh secret, rotate it:" -ForegroundColor Yellow
        Write-Host "  .\setup-bila-webhook.ps1 -Rotate" -ForegroundColor White
        Write-Host ""
        $answer = Read-Host "Rotate the secret now? (y/N)"
        if ($answer -eq 'y') {
            $rot = Invoke-RestMethod -Uri "$base/bila/webhooks/$($match.id)/rotate-secret" -Headers $headers -Method POST
            $secret = $rot.data.secret
        } else {
            exit 0
        }
    }
} catch {
    Write-Host "Could not list existing webhooks: $($_.Exception.Message)" -ForegroundColor Yellow
}

if (-not $secret) {
    $body = @{ url = $webhookUrl; events = $events } | ConvertTo-Json
    try {
        $created = Invoke-RestMethod -Uri "$base/bila/webhooks" -Headers $headers -Method POST -Body $body
        $secret = $created.data.secret
        Write-Host "Webhook created (id $($created.data.id))." -ForegroundColor Green
    } catch {
        $code = $_.Exception.Response.StatusCode.value__
        $text = ''
        try {
            $reader = New-Object System.IO.StreamReader($_.Exception.Response.GetResponseStream())
            $text = $reader.ReadToEnd()
        } catch {}
        Write-Host "FAILED (HTTP $code): $text" -ForegroundColor Red
        exit 1
    }
}

Write-Host ""
Write-Host "=======================================================" -ForegroundColor Green
Write-Host " BILA_WEBHOOK_SECRET" -ForegroundColor Green
Write-Host ""
Write-Host "   $secret" -ForegroundColor White
Write-Host ""
Write-Host " Shown once. Copy it now." -ForegroundColor Green
Write-Host "=======================================================" -ForegroundColor Green
Write-Host ""
Write-Host "Next:" -ForegroundColor Cyan
Write-Host "  1. Supabase -> Edge Functions -> Secrets -> add"
Write-Host "     BILA_WEBHOOK_SECRET = the value above"
Write-Host "  2. THEN Edge Functions -> bila-payments -> Settings ->"
Write-Host "     turn OFF 'Verify JWT' (Bila cannot send a Supabase token)"
Write-Host ""
Write-Host "  Do them in that order. With Verify JWT off and no secret set,"
Write-Host "  anyone who knows the URL could mark reservations paid."
Write-Host ""
