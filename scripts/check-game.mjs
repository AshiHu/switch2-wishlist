// Diagnostic : pourquoi un jeu manque-t-il dans le catalogue ?
// Usage : npm run check-game -- "Fatal Frame"
import process from "node:process";

const name = process.argv.slice(2).join(" ").trim();
const { IGDB_CLIENT_ID: id, IGDB_CLIENT_SECRET: secret } = process.env;
if (!name) { console.error('Donne un nom : npm run check-game -- "Fatal Frame"'); process.exit(1); }
if (!id || !secret) { console.error("Renseigne IGDB_CLIENT_ID et IGDB_CLIENT_SECRET dans .env"); process.exit(1); }

const API = process.env.IGDB_API_URL ?? "https://api.igdb.com/v4";
const tokenUrl = new URL(process.env.TWITCH_TOKEN_URL ?? "https://id.twitch.tv/oauth2/token");
tokenUrl.searchParams.set("client_id", id);
tokenUrl.searchParams.set("client_secret", secret);
tokenUrl.searchParams.set("grant_type", "client_credentials");
const tok = await fetch(tokenUrl, { method: "POST" });
if (!tok.ok) throw new Error(`Connexion Twitch refusée (${tok.status})`);
const headers = { "Client-ID": id, Authorization: `Bearer ${(await tok.json()).access_token}` };

async function query(fields) {
  const r = await fetch(`${API}/games`, {
    method: "POST", headers,
    body: `search "${name.replace(/"/g, " ")}"; fields ${fields}; limit 20;`,
  });
  if (!r.ok) throw new Error(`${r.status} ${await r.text()}`);
  return r.json();
}
const base = "name,first_release_date,cover.image_id,parent_game,version_parent,platforms.name";
let rows;
try { rows = await query(base + ",game_type"); } catch { rows = await query(base); }

const RECENT = 1704067200;
if (!rows.length) console.log(`IGDB ne connaît aucun jeu qui ressemble à « ${name} » : il manque dans IGDB lui-même.`);
for (const g of rows) {
  const reasons = [];
  if (!g.cover && !(g.first_release_date >= RECENT)) reasons.push("pas de jaquette (et sortie avant 2024)");
  if (g.parent_game) reasons.push(`parent_game renseigné (${g.parent_game}) : traité comme extension ou contenu lié`);
  if (g.version_parent) reasons.push(`version_parent renseigné (${g.version_parent}) : traité comme édition d'un autre jeu`);
  const date = g.first_release_date ? new Date(g.first_release_date * 1000).toISOString().slice(0, 10) : "date inconnue";
  console.log(`\n#${g.id}  ${g.name}  |  ${date}  |  type ${g.game_type ?? "?"}  |  ${(g.platforms ?? []).map((p) => p.name).join(", ") || "aucune plateforme"}`);
  console.log(reasons.length ? `  → EXCLU : ${reasons.join(" ; ")}` : "  → devrait être dans le catalogue (relance fetch-games si tu l'as récupéré avant sa création).");
}
