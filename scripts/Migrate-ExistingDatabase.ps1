$ErrorActionPreference = "Stop"

$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$secretsDirectory = Join-Path $repoRoot "secrets"
$databasePasswordPath = Join-Path $secretsDirectory "db_password.txt"
$rootPasswordPath = Join-Path $secretsDirectory "mysql_root_password.txt"

foreach ($path in @($databasePasswordPath, $rootPasswordPath)) {
    if (-not (Test-Path $path)) {
        throw "Falta el secreto '$path'. Ejecuta scripts\Initialize-Secrets.ps1 primero."
    }
}

$currentRootSecure = Read-Host "Contraseña root actual de MySQL" -AsSecureString
$currentRootPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($currentRootSecure)

try {
    $currentRoot = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($currentRootPointer)
    $databasePassword = (Get-Content $databasePasswordPath -Raw).Trim()
    $rootPassword = (Get-Content $rootPasswordPath -Raw).Trim()

    $sql = @"
CREATE USER IF NOT EXISTS 'restaurante_app'@'%' IDENTIFIED BY '$databasePassword';
ALTER USER 'restaurante_app'@'%' IDENTIFIED BY '$databasePassword';
GRANT SELECT, INSERT, UPDATE, DELETE ON restaurante.* TO 'restaurante_app'@'%';
ALTER USER 'root'@'localhost' IDENTIFIED BY '$rootPassword';
ALTER USER 'root'@'%' IDENTIFIED BY '$rootPassword';
FLUSH PRIVILEGES;
"@

    $composeFile = Join-Path $repoRoot "compose\docker-compose.yml"
    $sql | docker compose -f $composeFile exec -T -e "MYSQL_PWD=$currentRoot" mysql mysql -uroot
    if ($LASTEXITCODE -ne 0) {
        throw "No se pudo actualizar el usuario de la aplicación ni las credenciales de MySQL."
    }

    Write-Output "Credenciales de MySQL actualizadas sin borrar los datos."
}
finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($currentRootPointer)
}
