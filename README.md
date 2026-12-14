# Ma wishlist de jeux

Grille de jaquettes (style Letterboxd) de tous les jeux IGDB, toutes plateformes : PC, PlayStation, Xbox, Nintendo, mobile et anciennes consoles.
Filtres : plateforme, genre, déjà sortis / prochaines sorties. Favoris, prix automatiques et total estimé.

## Mise en route
1. `npm install`
2. Copie `.env.example` en `.env` et renseigne ton Client ID / Client Secret Twitch (dev.twitch.tv/console).
3. `npm run fetch-games` : télécharge tout le catalogue IGDB (plusieurs minutes). Crée `public/games.json` et `data/steam-ids.json`.
   Test rapide : `IGDB_LIMIT=2000 npm run fetch-games` (sous PowerShell : `$env:IGDB_LIMIT=2000; npm run fetch-games`).
4. `npm run fetch-prices` : prix Nintendo eShop (France) et Steam (France). Prévoir 20 à 30 minutes à cause de la limite de requêtes de Steam. Un jeu sans prix trouvé n'affiche rien.
5. `npm run dev` pour voir le site en local.

## Notes et descriptions
`fetch-games` récupère aussi la note de chaque jeu (moyenne presse et joueurs d'IGDB) et sa description, rangée dans `public/details/`. Clique sur un jeu pour les voir, avec des liens vers Metacritic, Instant Gaming, Amazon et Dealabs.

## Un jeu manque ?
`npm run check-game -- "Fatal Frame"` interroge IGDB et indique si le jeu existe et pourquoi il est exclu du catalogue.

## Mise en ligne (GitHub Pages)
`git add .`, `git commit -m "..."`, `git push`. Le déploiement ne télécharge rien au moment d'un push : il publie les fichiers du dépôt.

## Mises à jour automatiques
- Chaque lundi : les prix sont mis à jour.
- Le 1er de chaque mois : le catalogue IGDB est mis à jour, à condition d'ajouter `IGDB_CLIENT_ID` et `IGDB_CLIENT_SECRET` dans Settings, Secrets and variables, Actions du dépôt.
- Les fichiers mis à jour sont enregistrés dans le dépôt par le workflow.

## Sources et limites
- Catalogue : IGDB (jaquettes, noms, genres, dates, plateformes).
- Prix : moteur de recherche public de la boutique Nintendo Europe et API publique de la boutique Steam, toutes deux non documentées officiellement et susceptibles de changer. Aucune source gratuite ne couvre PlayStation, Xbox ou les magasins de clés.
