param([Parameter(Mandatory)][string]$Biblioteca)
$ErrorActionPreference = 'Stop'
if (!(Test-Path -LiteralPath (Join-Path $Biblioteca '_Kindle\bookcompanion.json'))) {
    throw 'Catalogo Kindle non trovato'
}
$dir = Join-Path $env:LOCALAPPDATA 'BookCompanion\locale'
$python = py -3 -c "import sys,pathlib; assert sys.version_info >= (3,10);print(pathlib.Path(sys.executable).with_name('pythonw.exe'))"
if (!$python -or !(Test-Path -LiteralPath $python)) {throw 'Serve Python 3.10+ per Windows'}
New-Item -ItemType Directory -Force -Path $dir | Out-Null
py -3 -m pip install --only-binary=:all: Pillow pymupdf
if ($LASTEXITCODE) {throw 'Installazione lettore tavole non riuscita'}
foreach ($file in 'locale_bc.py','riassunti_ia.py','opus_bc.py','tavole_bc.py','oracolo_bc.py','profili_bc.py','enciclopedia_bc.py','wiki_bc.py') {
    Copy-Item -LiteralPath (Join-Path $PSScriptRoot $file) -Destination $dir
}
$nome = Join-Path ([Environment]::GetFolderPath('Startup')) 'Book Companion IA locale.lnk'
$collegamento = (New-Object -ComObject WScript.Shell).CreateShortcut($nome)
$collegamento.TargetPath = $python
$collegamento.Arguments = '-B "' + (Join-Path $dir 'locale_bc.py') + '" "' + $Biblioteca.TrimEnd('\') + '"'
$collegamento.WorkingDirectory = $dir
$collegamento.Save()
Start-Process -FilePath $python -ArgumentList $collegamento.Arguments -WorkingDirectory $dir -WindowStyle Hidden
