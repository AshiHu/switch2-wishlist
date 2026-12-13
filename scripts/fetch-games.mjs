// Catalogue IGDB complet, toutes plateformes (PC, PlayStation, Xbox, Nintendo, anciennes consoles…)
// Écrit public/games.json (affiché par le site) et data/steam-ids.json (sert à chercher les prix Steam).
// Usage : npm run fetch-games   (Node 20.6+)   |   test rapide : IGDB_LIMIT=2000 npm run fetch-games
import { mkdir, writeFile } from "node:fs/promises";

const { IGDB_CLIENT_ID: id, IGDB_CLIENT_SECRET: secret } = process.env;
const API = process.env.IGDB_API_URL ?? "https://api.igdb.com/v4";
const TOKEN_URL = process.env.TWITCH_TOKEN_URL ?? "https://id.twitch.tv/oauth2/token";
const LIMIT = Number(process.env.IGDB_LIMIT) || Infinity;
const PAGE = 500;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

if (!id || !secret) {
  console.error("Renseigne IGDB_CLIENT_ID et IGDB_CLIENT_SECRET dans le fichier .env");
  process.exit(1);
}

const tokenUrl = new URL(TOKEN_URL);
tokenUrl.searchParams.set("client_id", id);
tokenUrl.searchParams.set("client_secret", secret);
tokenUrl.searchParams.set("grant_type", "client_credentials");
const tokRes = await fetch(tokenUrl, { method: "POST" });
if (!tokRes.ok) throw new Error(`Connexion Twitch refusée (${tokRes.status}). Vérifie tes clés.`);
const { access_token } = await tokRes.json();
const headers = { "Client-ID": id, Authorization: `Bearer ${access_token}` };

async function igdb(endpoint, body) {
  for (let essai = 1; ; essai++) {
    const r = await fetch(`${API}/${endpoint}`, { method: "POST", headers, body });
    if (r.ok) return r.json();
    if ((r.status === 429 || r.status >= 500) && essai < 5) {
      await wait(2000 * essai);
      continue;
    }
    throw new Error(`IGDB ${endpoint} : ${r.status} ${await r.text()}`);
  }
}

// Famille de plateforme (sert au filtre du site)
function familyOf(name) {
  if (/nintendo|switch|\bwii|game ?cube|game ?boy|famicom|\bnes\b|\bsnes\b|virtual boy|\b3?ds\b/i.test(name)) return "Nintendo";
  if (/playstation|\bps ?\d|\bpsp\b|\bvita\b|\bpsx\b|psone/i.test(name)) return "PlayStation";
  if (/xbox/i.test(name)) return "Xbox";
  if (/android|\bios\b|iphone|ipad|windows phone|blackberry|symbian|mobile/i.test(name)) return "Mobile";
  if (/\bpc\b|windows|\bmac\b|macos|linux|\bdos\b|web browser/i.test(name)) return "PC";
  return "Rétro & autres";
}

const platformRows = await igdb("platforms", "fields id,name,abbreviation; limit 500;");
const genreRows = await igdb("genres", "fields id,name; limit 500;");
console.log(`${platformRows.length} plateformes, ${genreRows.length} genres`);

const ymd = (t) => {
  const d = new Date(t * 1000);
  return d.getUTCFullYear() * 10000 + (d.getUTCMonth() + 1) * 100 + d.getUTCDate();
};

const rows = [];
const steam = {};
const usedPlatforms = new Set();
const usedGenres = new Set();
let last = 0;
while (rows.length < LIMIT) {
  // Pagination par identifiant : plus fiable et rapide que « offset » sur des centaines de milliers de jeux
  const batch = await igdb(
    "games",
    `fields name,genres,cover.image_id,first_release_date,platforms,websites.url;
     where id > ${last} & cover != null & parent_game = null & version_parent = null;
     sort id asc; limit ${PAGE};`
  );
  if (!batch.length) break;
  for (const g of batch) {
    last = g.id;
     if (!g.cover?.image_id) continue;
    const genres = g.genres ?? [];
    const platforms = g.platforms ?? [];
    genres.forEach((x) => usedGenres.add(x));
    platforms.forEach((x) => usedPlatforms.add(x));
    for (const w of g.websites ?? []) {
      const m = /store\.steampowered\.com\/app\/(\d+)/.exec(w.url ?? "");
      if (m) {
        steam[g.id] = Number(m[1]);
        break;
      }
    }
    rows.push([g.id, g.name, genres, g.cover.image_id, g.first_release_date ? ymd(g.first_release_date) : 0, platforms]);
  }
  console.log(`${rows.length} jeux récupérés…`);
  if (batch.length < PAGE) break;
  await wait(260); // IGDB limite à 4 requêtes par seconde
}

// Tri : sorties les plus récentes d'abord, dates inconnues à la fin
rows.sort((a, b) => (b[4] || -1) - (a[4] || -1));

const platforms = {};
for (const p of platformRows) if (usedPlatforms.has(p.id)) platforms[p.id] = [p.name, p.abbreviation || p.name, familyOf(p.name)];
const genres = {};
for (const g of genreRows) if (usedGenres.has(g.id)) genres[g.id] = g.name;

await mkdir("data", { recursive: true });
await writeFile("public/games.json", JSON.stringify({ v: 2, generated: new Date().toISOString().slice(0, 10), genres, platforms, games: rows }));
await writeFile("data/steam-ids.json", JSON.stringify(steam));
console.log(`Terminé : ${rows.length} jeux, ${Object.keys(steam).length} avec une page Steam.`);
