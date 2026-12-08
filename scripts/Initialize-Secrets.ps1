$ErrorActionPreference = "Stop"

$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$secretsDirectory = Join-Path $repoRoot "secrets"
New-Item -ItemType Directory -Path $secretsDirectory -Force | Out-Null

$random = [System.Security.Cryptography.RandomNumberGenerator]::Create()
try {
    foreach ($name in @("db_password", "mysql_root_password", "jwt_secret")) {
        $path = Join-Path $secretsDirectory "$name.txt"
        if (Test-Path $path) {
            if ((Get-Item $path).Length -eq 0) {
                throw "El archivo de secreto '$path' existe, pero está vacío."
            }
            continue
        }

        $bytes = New-Object byte[] 32
        $random.GetBytes($bytes)
        $secret = -join ($bytes | ForEach-Object { $_.ToString("x2") })
        Set-Content -Path $path -Value $secret -NoNewline -Encoding ASCII
    }
}
finally {
    $random.Dispose()
}

Write-Output "Secretos locales listos en la carpeta ignorada secrets\."
