// Récupère des prix (France) et les associe aux jeux de public/games.json :
//   - Nintendo eShop (jeux Switch / Switch 2)
//   - Steam (jeux PC ayant une page Steam)
// Un jeu sans prix trouvé n'affiche rien. Usage : npm run fetch-prices (aucune clé nécessaire)
// Sources publiques non documentées officiellement : elles peuvent évoluer sans préavis.
import { readFile, writeFile } from "node:fs/promises";

const NINTENDO_URL = process.env.PRICES_URL ?? "https://searching.nintendo-europe.com/fr/select";
const STEAM_URL = process.env.STEAM_URL ?? "https://store.steampowered.com/api/appdetails";
const STEAM_BATCH = Number(process.env.STEAM_BATCH) || 100;
const STEAM_DELAY = Number(process.env.STEAM_DELAY_MS) || 1600; // Steam limite le nombre de requêtes
const ROWS = 500;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const data = JSON.parse(await readFile("public/games.json", "utf8"));
if (data.v !== 2) {
  console.error("games.json est dans l'ancien format. Lance d'abord : npm run fetch-games");
  process.exit(1);
}
const games = data.games.map((r) => ({ id: r[0], n: r[1], p: r[5] }));

let previous = {};
try {
  previous = JSON.parse(await readFile("public/prices.json", "utf8")).items ?? {};
} catch {}
const prevStore = (k) => new Map(Object.entries(previous).filter(([, v]) => v && v[k]).map(([id, v]) => [Number(id), v[k]]));

// ---------------------------------------------------------------- Nintendo eShop
const norm = (value = "") =>
  value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[™®©]/g, "")
    .replace(/\b(nintendo )?switch 2 (edition|version)\b/g, "")
    .replace(/\bedition (nintendo )?switch 2\b/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/^the /, "")
    .trim();

async function nintendoPrices() {
  const fields = "title,price_regular_f,price_discounted_f,price_has_discount_b,system_type,system_names_txt";
  const docs = [];
  for (let start = 0; ; start += ROWS) {
    const url =
      `${NINTENDO_URL}?q=*&fq=${encodeURIComponent("type:GAME")}` +
      `&sort=${encodeURIComponent("sorting_title asc")}&start=${start}&rows=${ROWS}&wt=json&fl=${encodeURIComponent(fields)}`;
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Boutique Nintendo : erreur ${response.status}`);
    const json = await response.json();
    if (!json.response?.docs) throw new Error("Réponse inattendue de la boutique Nintendo.");
    docs.push(...json.response.docs);
    console.log(`${docs.length} / ${json.response.numFound} fiches eShop lues…`);
    if (!json.response.docs.length || start + ROWS >= json.response.numFound) break;
    await wait(300);
  }

  const platformOf = (doc) => {
    const text = JSON.stringify([doc.system_type, doc.system_names_txt]).toLowerCase().replace(/[_-]/g, " ");
    if (/switch\s*2|switch2/.test(text)) return "Switch 2";
    if (/switch/.test(text)) return "Switch";
    return null;
  };
  const index = new Map();
  for (const doc of docs) {
    if (typeof doc.price_regular_f !== "number") continue;
    const platform = platformOf(doc);
    if (!platform) continue;
    const key = `${norm(doc.title)}|${platform}`;
    const old = index.get(key);
    if (!old || (doc.price_has_discount_b && !old.price_has_discount_b)) index.set(key, doc);
  }

  // Identifiants IGDB des deux plateformes Nintendo concernées
  const idOf = (name) => Object.entries(data.platforms).find(([, v]) => v[0].toLowerCase() === name)?.[0];
  const sw1 = Number(idOf("nintendo switch"));
  const sw2 = Number(idOf("nintendo switch 2"));
  const out = new Map();
  for (const game of games) {
    const preferred = [];
    if (sw2 && game.p.includes(sw2)) preferred.push("Switch 2");
    if (sw1 && game.p.includes(sw1)) preferred.push("Switch");
    for (const platform of preferred) {
      const doc = index.get(`${norm(game.n)}|${platform}`);
      if (!doc) continue;
      const reg = doc.price_regular_f;
      const disc = doc.price_has_discount_b && typeof doc.price_discounted_f === "number" && doc.price_discounted_f < reg;
      out.set(game.id, disc ? { p: reg, d: doc.price_discounted_f } : { p: reg });
      break;
    }
  }
  return out;
}

// ---------------------------------------------------------------- Steam
async function steamBatch(apps) {
  const url = `${STEAM_URL}?appids=${apps.join(",")}&filters=price_overview&cc=fr&l=french`;
  for (let essai = 1; essai <= 4; essai++) {
    const r = await fetch(url);
    if (r.ok) return r.json();
    if (r.status === 429 || r.status >= 500) {
      console.log(`Steam demande de ralentir (${r.status}), pause…`);
      await wait(30000 * essai);
      continue;
    }
    throw new Error(`Steam : erreur ${r.status}`);
  }
  throw new Error("Steam refuse trop de requêtes : arrêt (les prix déjà lus sont conservés).");
}

async function steamPrices() {
  let ids = {};
  try {
    ids = JSON.parse(await readFile("data/steam-ids.json", "utf8"));
  } catch {
    console.log("Pas de data/steam-ids.json : prix Steam ignorés (lance npm run fetch-games).");
    return null;
  }
  const byApp = new Map();
  for (const [gid, app] of Object.entries(ids)) {
    if (!byApp.has(app)) byApp.set(app, []);
    byApp.get(app).push(Number(gid));
  }
  const apps = [...byApp.keys()];
  const out = prevStore("s");
  console.log(`Steam : ${apps.length} jeux à interroger (environ ${Math.ceil((apps.length / STEAM_BATCH) * STEAM_DELAY / 60000)} min).`);
  try {
    for (let i = 0; i < apps.length; i += STEAM_BATCH) {
      const batch = apps.slice(i, i + STEAM_BATCH);
      const json = await steamBatch(batch);
      for (const app of batch) {
        const entry = json?.[app];
        if (!entry) continue;
        const po = entry.success && entry.data && entry.data.price_overview;
        for (const gid of byApp.get(app)) {
          if (po && typeof po.initial === "number") {
            out.set(gid, po.final < po.initial ? { p: po.initial / 100, d: po.final / 100 } : { p: po.initial / 100 });
          } else {
            out.delete(gid);
          }
        }
      }
      if ((i / STEAM_BATCH) % 20 === 0) console.log(`Steam : ${Math.min(i + STEAM_BATCH, apps.length)} / ${apps.length}`);
      await wait(STEAM_DELAY);
    }
  } catch (e) {
    console.error(e.message);
  }
  return out;
}

// ---------------------------------------------------------------- Fusion
let nin = null;
try {
  nin = await nintendoPrices();
} catch (e) {
  console.error(`Nintendo : ${e.message} (anciens prix conservés)`);
}
const ste = await steamPrices();

const nMap = nin ?? prevStore("n");
const sMap = ste ?? prevStore("s");
const items = {};
for (const [gid, v] of nMap) (items[gid] ??= {}).n = v;
for (const [gid, v] of sMap) (items[gid] ??= {}).s = v;

const count = Object.keys(items).length;
console.log(`Prix eShop : ${nMap.size} · prix Steam : ${sMap.size} · jeux avec au moins un prix : ${count} sur ${games.length}`);
if (count === 0) {
  console.error("Aucun prix trouvé : public/prices.json n'a pas été modifié.");
  process.exit(1);
}
await writeFile(
  "public/prices.json",
  JSON.stringify({ updated: new Date().toISOString().slice(0, 10), sources: { n: "Nintendo eShop France", s: "Steam France" }, items })
);
console.log("Écrit dans public/prices.json");
