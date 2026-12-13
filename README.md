# Ma wishlist Switch 2

Grille de jaquettes (style Letterboxd) de tous les jeux Switch 2, avec favoris et total estimé.

## 1. Installer
```
npm install
```

## 2. Récupérer les jeux (une fois, puis quand tu veux mettre à jour)
1. Va sur https://dev.twitch.tv/console, crée une application (catégorie « Application Integration »), puis génère un « Client Secret ».
2. Copie `.env.example` en `.env` et colle ton Client ID et ton Client Secret.
3. Lance :
```
npm run fetch-games
```
Cela crée `public/games.json` (noms, genres, identifiants de jaquettes).

## 3. Tester en local
```
npm run dev
```

## 4. Mettre en ligne sur GitHub Pages
1. Crée un dépôt GitHub et envoie le projet (`games.json` doit être inclus, `.env` ne l’est pas).
2. Dans le dépôt : Settings, Pages, Source : « GitHub Actions ».
3. À chaque `git push` sur `main`, le site se met à jour tout seul.

## Prix
IGDB ne fournit pas de prix. Tu les saisis toi-même sur chaque jeu en souhait (sauvegardés dans ton navigateur).
