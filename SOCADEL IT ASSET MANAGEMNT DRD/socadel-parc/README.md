# Parc informatique SOCADEL

Application web de suivi du matériel du magasin informatique.

## Où en est le projet

| Lot | Contenu | État |
|-----|---------|------|
| 0 | Essai de lecture sur vraies étiquettes | **À faire** : il faut des photos d'étiquettes |
| 1 | Base, connexion, import des personnes | **Fait** |
| 2 | Scan et stock | À venir |
| 3 | Attribution et PDF | À venir |
| 4 | Restitution et déclassement | À venir |
| 5 | Lots, exports, tableau de bord | À venir |

## Installer sur le PC Windows

Prérequis : [Docker Desktop](https://www.docker.com/products/docker-desktop/) (réglé pour démarrer
à l'ouverture de session), un PC qui ne se met pas en veille et une adresse IP fixe
(réservation à demander au réseau).

Dans PowerShell, depuis le dossier du projet :

```powershell
Copy-Item .env.example .env
# Lancer DEUX fois : un résultat pour DB_PASSWORD, un autre pour SESSION_SECRET
docker run --rm node:22-bookworm-slim node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
notepad .env        # remplir APP_HOST (adresse IP du PC) et les deux secrets

docker compose up -d --build
docker compose exec app node dist/cli/create-admin.js admin
```

La dernière commande affiche un mot de passe provisoire. Ouvrez ensuite `https://ADRESSE-DU-PC`.

Pour que les téléphones puissent se connecter, ouvrez le port dans le pare-feu
(PowerShell en administrateur) :

```powershell
New-NetFirewallRule -DisplayName "Parc informatique" -Direction Inbound -Protocol TCP -LocalPort 443 -Action Allow -Profile Domain,Private
```

En cas de problème : `docker compose ps`, puis `docker compose logs app` ou `docker compose logs web`.

## Certificat sur les téléphones

La caméra (lot 2) n'est disponible qu'en HTTPS avec un certificat approuvé.

```powershell
docker compose cp web:/data/caddy/pki/authorities/local/root.crt .\parc-racine.crt
```

Envoyez `parc-racine.crt` sur chaque appareil (ce fichier n'est pas secret).

- **Android** : Paramètres, chercher « certificat », puis Installer un certificat CA.
- **iPhone** : ouvrir le fichier, installer le profil, puis Réglages > Général > Informations >
  Réglages de confiance des certificats, et activer le certificat.
- **PC** : double-cliquer, installer dans « Autorités de certification racines de confiance ».

## Comptes et liste du personnel

- L'administrateur crée les comptes dans **Comptes**. Un mot de passe oublié se remplace au même endroit.
- Administrateur bloqué : `docker compose exec app node dist/cli/create-admin.js admin`.
- **Personnes > Importer la liste Excel** : télécharger le modèle, le remplir, vérifier, importer.

## Sauvegardes

À tester une première fois à la main, avec un dossier partagé **sur une autre machine** :

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\sauvegarde.ps1 -Destination \\AUTRE-PC\sauvegardes
```

Puis planifier chaque jour (adapter le chemin du projet) :

```powershell
schtasks /Create /TN "Sauvegarde parc" /SC DAILY /ST 17:00 /TR "powershell -ExecutionPolicy Bypass -File C:\socadel-parc\scripts\sauvegarde.ps1 -Destination \\AUTRE-PC\sauvegardes"
```

Restaurer (à essayer avant la mise en service, puis de temps en temps) :

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\restauration.ps1 -Fichier \\AUTRE-PC\sauvegardes\NOM.dump
```

## Mettre à jour

Faire une sauvegarde, remplacer les fichiers en gardant `.env`, puis `docker compose up -d --build`.

**Ne jamais lancer `docker compose down -v`** : cela efface la base et le certificat.

## Environnement d'essai

Copiez `.env` en `.env.essai`, mettez `HTTPS_PORT=8443` et d'autres secrets, puis :

```powershell
docker compose -p parc-essai --env-file .env.essai up -d --build
```

Il a sa propre base et son propre certificat.

## Développer et tester

Il faut Node.js 22 ou plus récent.

```powershell
docker compose -f docker-compose.dev.yml up -d
docker compose -f docker-compose.dev.yml exec db createdb -U parc parc_test

cd server
npm ci
Copy-Item .env.example .env
npx prisma migrate deploy
npm test          # efface puis recrée la base parc_test
npm run dev       # API sur http://localhost:3000
```

Dans un deuxième terminal :

```powershell
cd web
npm ci
npm run dev       # ouvrir http://localhost:5173
```

Premier compte en développement, depuis `server` :
`node --env-file=.env dist/cli/create-admin.js admin`.

Versionner le code :

```powershell
git init
git add .
git commit -m "Lot 1 : base, connexion, import des personnes"
```

## Organisation du code

```
server/prisma/            modèle de données et règles garanties par la base
server/src/auth/          connexion, sessions, droits d'accès
server/src/accounts/      comptes (administrateur)
server/src/people/        recherche et import Excel
server/test/              tests automatiques
web/src/                  écrans (React)
Caddyfile, Dockerfile, docker-compose.yml   déploiement
```

## Choix qui complètent le cahier des charges

- `stock_item` garde les quantités reçues, disponibles et déclassées (la quantité attribuée se
  calcule). Le document technique ne prévoyait que la quantité disponible, alors que l'écran de
  stock doit toutes les afficher.
- Les tables des lots suivants sont déjà créées, pour poser les règles dès maintenant. Les champs
  de la fiche de déclassement seront précisés au lot 4.
- L'import montre un aperçu avant d'écrire, et ignore (en les signalant) les lignes en erreur.

## Sécurité : à faire relire par une autre personne

- `server/src/auth/access.guard.ts` (tous les droits d'accès)
- `server/src/auth/auth.controller.ts` et `auth-provider.ts` (connexion)

Ne mettez jamais la vraie liste du personnel ni de mots de passe dans Git ou dans un outil d'IA.

## Ce qui a été vérifié, et ce qui ne l'a pas été

Vérifié (Linux, Node 22, PostgreSQL 16) : tests automatiques, parcours complet dans un navigateur
de la taille d'un téléphone, à travers Caddy en HTTPS, et sauvegarde puis restauration avec les
commandes PostgreSQL.

**Pas encore exécuté** : la construction des images Docker (dont `prisma migrate deploy`), les deux
scripts PowerShell, et l'essai sur un vrai téléphone.

Limite connue : le compteur des tentatives de connexion est en mémoire ; il repart à zéro au
redémarrage du serveur.
