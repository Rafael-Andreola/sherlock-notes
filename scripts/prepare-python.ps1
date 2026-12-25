# Builds build/python: the portable Python that the installer ships, with the backend dependencies.
$ErrorActionPreference = "Stop"

# Started from PowerShell 7 (as on GitHub Actions), Windows PowerShell inherits its module path and loads
# modules that do not work here, which breaks Expand-Archive. Only its own modules are needed.
$env:PSModulePath = "$PSHOME\Modules"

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
if ((Get-FileHash $archive -Algorithm SHA256).Hash -ne $sha256) {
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
