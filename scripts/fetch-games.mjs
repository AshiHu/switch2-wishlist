// Récupère tous les jeux Switch 2 depuis IGDB et écrit public/games.json
// Usage : npm run fetch-games   (Node 20.6+ requis)
import { writeFile } from "node:fs/promises";

const { IGDB_CLIENT_ID: id, IGDB_CLIENT_SECRET: secret } = process.env;
if (!id || !secret) {
  console.error("Renseigne IGDB_CLIENT_ID et IGDB_CLIENT_SECRET dans le fichier .env");
  process.exit(1);
}

const tokRes = await fetch(
  `https://id.twitch.tv/oauth2/token?client_id=${id}&client_secret=${secret}&grant_type=client_credentials`,
  { method: "POST" }
);
if (!tokRes.ok) throw new Error(`Connexion Twitch refusée (${tokRes.status}). Vérifie tes clés.`);
const { access_token } = await tokRes.json();

const headers = { "Client-ID": id, Authorization: `Bearer ${access_token}` };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function igdb(endpoint, body) {
  const r = await fetch(`https://api.igdb.com/v4/${endpoint}`, { method: "POST", headers, body });
  if (!r.ok) throw new Error(`IGDB ${endpoint} : ${r.status} ${await r.text()}`);
  return r.json();
}

// On cherche l'identifiant de la plateforme par son slug plutôt que de le deviner
const found = await igdb("platforms", 'fields id,name,slug; where name ~ *"Switch 2"*; limit 20;');
console.log("Plateformes trouvées :", found.map((p) => `${p.name} [${p.slug}] id=${p.id}`).join(" | ") || "aucune");
const platform = found.find((p) => /^nintendo switch 2$/i.test(p.name)) ?? found[0];
if (!platform) throw new Error("Plateforme Switch 2 introuvable dans IGDB.");
console.log(`Plateforme : ${platform.name} (id ${platform.id})`);

const games = [];
const PAGE = 500;
for (let offset = 0; ; offset += PAGE) {
  const rows = await igdb(
    "games",
    `fields name,genres.name,cover.image_id,first_release_date;
     where platforms = (${platform.id}) & cover != null & parent_game = null & version_parent = null;
     sort first_release_date desc; limit ${PAGE}; offset ${offset};`
  );
  for (const g of rows) {
    games.push({
      id: g.id,
      n: g.name,
      g: g.genres?.[0]?.name ?? "Autre",
      c: g.cover.image_id,
      y: g.first_release_date ? new Date(g.first_release_date * 1000).getFullYear() : null,
    });
  }
  console.log(`${games.length} jeux récupérés…`);
  if (rows.length < PAGE) break;
  await wait(300); // IGDB limite à 4 requêtes par seconde
}

await writeFile("public/games.json", JSON.stringify(games));
console.log(`Terminé : ${games.length} jeux dans public/games.json`);
