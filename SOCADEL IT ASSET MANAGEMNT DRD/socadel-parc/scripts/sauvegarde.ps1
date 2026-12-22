# Sauvegarde de la base. A lancer chaque jour par le Planificateur de taches.
# Usage : .\scripts\sauvegarde.ps1 -Destination \\AUTRE-PC\sauvegardes
param(
  [Parameter(Mandatory = $true)][string]$Destination,
  [int]$Conserver = 30
)
$ErrorActionPreference = 'Stop'
function Verifier { if ($LASTEXITCODE -ne 0) { throw "Echec de la sauvegarde (code $LASTEXITCODE)." } }

if (-not (Test-Path $Destination)) { throw "Dossier introuvable : $Destination" }
$Destination = (Resolve-Path $Destination).ProviderPath
Set-Location (Join-Path $PSScriptRoot '..')
$fichier = Join-Path $Destination ("parc_{0}.dump" -f (Get-Date -Format 'yyyy-MM-dd_HHmm'))

docker compose exec -T db pg_dump -U parc -d parc -Fc -f /tmp/parc.dump; Verifier
docker compose cp db:/tmp/parc.dump "$fichier"; Verifier
docker compose exec -T db rm /tmp/parc.dump; Verifier

Get-ChildItem $Destination -Filter 'parc_*.dump' |
  Sort-Object Name -Descending |
  Select-Object -Skip $Conserver |
  Remove-Item
Write-Output "Sauvegarde : $fichier"
