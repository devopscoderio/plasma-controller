<#
.SYNOPSIS
    Shows every light preset in turn for a fixed time.

.DESCRIPTION
    By default the list of presets comes from the board itself (GET /presets),
    so new effects are included automatically. Use -Presets to choose your own.

.EXAMPLE
    .\cycle-effects.ps1 -Address 192.168.1.152 -Token YOUR_TOKEN

.EXAMPLE
    $env:LED_TOKEN = 'YOUR_TOKEN'
    .\cycle-effects.ps1 -Address 192.168.1.152 -Loop -Presets fire,noise,fireworks
#>
param(
    # IP address or hostname of the board.
    [Parameter(Mandatory)] [string] $Address,
    # API token from config.py. Defaults to the LED_TOKEN environment variable.
    [string] $Token = $env:LED_TOKEN,
    # How long to show each effect.
    [ValidateRange(1, 86400)] [int] $Seconds = 15,
    # Presets to show, in order. Leave out to show all of them.
    [string[]] $Presets,
    # Keep cycling until Ctrl+C instead of stopping after one round.
    [switch] $Loop
)

if (-not $Token) { throw 'Give -Token or set the LED_TOKEN environment variable.' }

$base = "http://$Address"
$headers = @{ Authorization = "Bearer $Token" }

function Send-Led([string] $Path, [hashtable] $Body = @{}) {
    Invoke-RestMethod -Method Post -Uri "$base$Path" -Headers $headers `
        -ContentType 'application/json' -Body ($Body | ConvertTo-Json -Compress) -TimeoutSec 5
}

if (-not $Presets) {
    try {
        $Presets = (Invoke-RestMethod -Uri "$base/presets" -Headers $headers -TimeoutSec 5).presets
    }
    catch {
        # Older board code has no /presets endpoint; use the list as of this script.
        Write-Warning "Couldn't get the preset list from the board, using the built-in list. ($($_.Exception.Message))"
        $Presets = @(
            'christmas', 'halloween', 'rainbow', 'temperature', 'chaos',
            'cyberpunk', 'knight_rider', 'lightsaber', 'matrix', 'hyperspace', 'arc_reactor',
            'comet', 'bounce', 'ripple', 'sparkle', 'twinkle', 'gradient', 'fire', 'confetti',
            'heartbeat', 'fireworks', 'wipe', 'scanner', 'theatre', 'breathing', 'noise')
    }
}

$total = $Presets.Count
Write-Host ("{0} presets, {1} s each: about {2:N1} minutes per round." -f $total, $Seconds, ($total * $Seconds / 60))

try {
    do {
        $number = 0
        foreach ($name in $Presets) {
            $number++
            Write-Host ('{0}  [{1}/{2}] {3}' -f (Get-Date -Format 'HH:mm:ss'), $number, $total, $name)
            # A ttl a few seconds past the switch, so the light doesn't stay stuck
            # on an effect if this script is killed without cleaning up.
            try { Send-Led '/preset' @{ name = $name; ttl = $Seconds + 5 } | Out-Null }
            catch {
                $reply = $_.ErrorDetails.Message
                if (-not $reply) { $reply = $_.Exception.Message }
                $hint = ''
                if ($reply -match 'Invalid request|Unknown preset') {
                    $hint = " The board may be running older code: upload the latest main.py and effects.py, then reboot it."
                }
                throw "The board rejected preset '$name': $reply$hint"
            }
            Start-Sleep -Seconds $Seconds
        }
    } while ($Loop)
}
finally {
    # Runs on finish, error or Ctrl+C. Clearing lets a lightsaber retract.
    try { Send-Led '/pattern/clear' | Out-Null; Write-Host 'Pattern cleared.' }
    catch { Write-Warning "Could not clear the pattern: $_" }
}
