# Restaure une sauvegarde. L'ancienne base est gardee sous un autre nom.
# Usage : .\scripts\restauration.ps1 -Fichier C:\chemin\parc_2027-01-15_1800.dump
param([Parameter(Mandatory = $true)][string]$Fichier)
$ErrorActionPreference = 'Stop'
function Verifier { if ($LASTEXITCODE -ne 0) { throw "Echec de la restauration (code $LASTEXITCODE)." } }

$Fichier = (Resolve-Path $Fichier).ProviderPath
Set-Location (Join-Path $PSScriptRoot '..')

$reponse = Read-Host 'Les donnees actuelles seront remplacees. Tapez RESTAURER pour continuer'
if ($reponse -cne 'RESTAURER') { Write-Output 'Annule.'; exit 1 }

# 1. Restaurer dans une base neuve : si cela echoue, rien n'a change.
docker compose cp "$Fichier" db:/tmp/restauration.dump; Verifier
docker compose exec -T db dropdb -U parc --if-exists parc_restauration; Verifier
docker compose exec -T db createdb -U parc parc_restauration; Verifier
docker compose exec -T db pg_restore -U parc -d parc_restauration --exit-on-error /tmp/restauration.dump; Verifier

# 2. Echanger les deux bases pendant que l'application est arretee.
$ancienne = "parc_avant_{0}" -f (Get-Date -Format 'yyyyMMdd_HHmmss')
docker compose stop app; Verifier
docker compose exec -T db psql -U parc -d postgres -v ON_ERROR_STOP=1 -c "ALTER DATABASE parc RENAME TO $ancienne" -c "ALTER DATABASE parc_restauration RENAME TO parc"; Verifier
docker compose start app; Verifier
docker compose exec -T db rm /tmp/restauration.dump
Write-Output "Restauration terminee. Ancienne base conservee : $ancienne"
