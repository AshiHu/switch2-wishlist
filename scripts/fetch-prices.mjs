// Récupère les prix de l'eShop Nintendo (France) et les associe à public/games.json
// Usage : npm run fetch-prices   (aucune clé nécessaire)
// Source : le moteur de recherche public de la boutique Nintendo Europe (non documenté officiellement)
import { readFile, writeFile } from "node:fs/promises";

const BASE = process.env.PRICES_URL ?? "https://searching.nintendo-europe.com/fr/select";
const ROWS = 500;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const norm = (s = "") =>
  s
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

const fl = "title,price_regular_f,price_discounted_f,price_has_discount_b,system_type,system_names_txt";
const docs = [];
for (let start = 0; ; start += ROWS) {
  const url =
    `${BASE}?q=*&fq=${encodeURIComponent("type:GAME")}` +
    `&sort=${encodeURIComponent("sorting_title asc")}&start=${start}&rows=${ROWS}&wt=json&fl=${encodeURIComponent(fl)}`;
  const r = await fetch(url);
  if (!r.ok) throw new Error(`Boutique Nintendo : erreur ${r.status}`);
  const j = await r.json();
  if (!j.response?.docs) {
    console.error("Réponse inattendue :", JSON.stringify(j).slice(0, 500));
    throw new Error("Format de réponse inconnu : l'adresse de la boutique a peut-être changé.");
  }
  docs.push(...j.response.docs);
  console.log(`${docs.length} / ${j.response.numFound} fiches lues…`);
  if (!j.response.docs.length || start + ROWS >= j.response.numFound) break;
  await wait(300);
}

// On garde, pour chaque titre, la fiche Switch 2 si elle existe, sinon la première trouvée
const isS2 = (d) => JSON.stringify([d.system_type, d.system_names_txt]).toLowerCase().replace(/\s/g, "").includes("switch2");
const index = new Map();
for (const d of docs) {
  if (typeof d.price_regular_f !== "number") continue;
  const k = norm(d.title);
  const old = index.get(k);
  if (!old || (isS2(d) && !isS2(old))) index.set(k, d);
}

const games = JSON.parse(await readFile("public/games.json", "utf8"));
const items = {};
for (const g of games) {
  const d = index.get(norm(g.n));
  if (!d) continue;
  const p = d.price_regular_f;
  const disc = d.price_has_discount_b && typeof d.price_discounted_f === "number" && d.price_discounted_f < p;
  items[g.id] = disc ? { p, d: d.price_discounted_f } : { p };
}

const n = Object.keys(items).length;
console.log(`${n} jeux sur ${games.length} ont un prix.`);
if (n === 0) {
  console.error("Aucun prix trouvé : public/prices.json n'a pas été modifié.");
  process.exit(1);
}
await writeFile("public/prices.json", JSON.stringify({ updated: new Date().toISOString().slice(0, 10), items }));
console.log("Écrit dans public/prices.json");
