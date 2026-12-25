# Builds build/python: the portable Python that the installer ships, with the backend dependencies.
$ErrorActionPreference = "Stop"

$version = "3.14.7"
$sha256 = "d297e5ff019966817ad8502465176139f2d3d840fa4ed84b13bed399a6ab1f15"
$root = Split-Path -Parent $PSScriptRoot
$target = Join-Path $root "build\python"
$archive = Join-Path $root "build\python-$version-embed-amd64.zip"

# pip runs on the machine that builds, so it has to be the same Python minor version.
$builder = Join-Path $root ".venv\Scripts\python.exe"
if (-not (Test-Path $builder)) { $builder = (Get-Command python).Source }
$minor = $version -replace '\.\d+$', ''
$found = & $builder -c "import sys; print('%d.%d' % sys.version_info[:2])"
if ($found -ne $minor) { throw "O Python $minor é necessário para gerar o instalador (encontrado: $found)." }

New-Item -ItemType Directory -Force (Split-Path $target) | Out-Null
if (-not (Test-Path $archive)) {
    Invoke-WebRequest "https://www.python.org/ftp/python/$version/python-$version-embed-amd64.zip" -OutFile $archive
}
# Get-FileHash is missing when Windows PowerShell is started from PowerShell 7 through npm, as on GitHub Actions.
$bytes = [System.IO.File]::ReadAllBytes($archive)
$hash = [System.BitConverter]::ToString([System.Security.Cryptography.SHA256]::Create().ComputeHash($bytes)) -replace '-'
if ($hash -ne $sha256) {
    Remove-Item $archive
    throw "O arquivo do Python baixado não confere com o esperado."
}

if (Test-Path $target) { Remove-Item $target -Recurse -Force }
Expand-Archive $archive -DestinationPath $target

$packages = Join-Path $target "Lib\site-packages"
& $builder -m pip install --quiet --disable-pip-version-check --no-compile --only-binary=:all: --target $packages -r (Join-Path $root "requirements.txt")
if ($LASTEXITCODE -ne 0) { throw "Falha ao instalar as dependências do backend." }

# The embeddable Python only looks where this file says.
$pathFile = Get-ChildItem $target -Filter "python*._pth" | Select-Object -First 1
Add-Content $pathFile.FullName "Lib\site-packages"
