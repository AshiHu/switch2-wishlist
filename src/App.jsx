import { useDeferredValue, useEffect, useMemo, useState } from "react";

const COVER = (id) => `https://images.igdb.com/igdb/image/upload/t_cover_big/${id}.jpg`;
const STEP = 120;
const eur = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
const collator = new Intl.Collator("fr", { sensitivity: "base" });
const FAMILIES = ["PC", "PlayStation", "Xbox", "Nintendo", "Mobile", "Rétro & autres"];
const STORE = { n: "eShop", s: "Steam" };

const now = new Date();
const TODAY = now.getFullYear() * 10000 + (now.getMonth() + 1) * 100 + now.getDate();
const fmtDate = (d) => `${String(d % 100).padStart(2, "0")}/${String(Math.floor(d / 100) % 100).padStart(2, "0")}/${Math.floor(d / 10000)}`;
const money = (v) => (v === 0 ? "Gratuit" : eur.format(v));
const isUpcoming = (g) => g.d > TODAY;

function useStored(key, initial) {
  const [value, setValue] = useState(() => {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : initial;
    } catch {
      return initial;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {}
  }, [key, value]);
  return [value, setValue];
}

function Logo() {
  return (
    <svg className="logo" viewBox="0 0 48 48" aria-hidden="true">
      <rect width="48" height="48" rx="12" fill="#1b1c20" />
      <rect x="9" y="9" width="13" height="30" rx="6.5" fill="#00b4e6" />
      <rect x="26" y="9" width="13" height="30" rx="6.5" fill="#ff3b4e" />
      <path d="M24 31c-5-3.6-8-6.2-8-9.4 0-2.2 1.7-3.8 3.7-3.8 1.9 0 3.3 1.1 4.3 2.7 1-1.6 2.4-2.7 4.3-2.7 2 0 3.7 1.6 3.7 3.8 0 3.2-3 5.8-8 9.4z" fill="#fff" />
    </svg>
  );
}

export default function App() {
  const [games, setGames] = useState([]);
  const [meta, setMeta] = useState({ genres: {}, platforms: {} });
  const [error, setError] = useState("");
  const [auto, setAuto] = useState({ updated: null, items: {} });
  const [favs, setFavs] = useStored("sw2-favs", {});
  const [custom, setCustom] = useStored("sw2-prices", {});
  const [tab, setTab] = useState("library");
  const [query, setQuery] = useState("");
  const [genre, setGenre] = useState("");
  const [platform, setPlatform] = useState("");
  const [release, setRelease] = useState("all");
  const [sort, setSort] = useState("recent");
  const [shown, setShown] = useState(STEP);
  const dq = useDeferredValue(query);

  useEffect(() => {
    fetch("./games.json")
      .then((r) => {
        if (!r.ok) throw new Error("introuvable");
        return r.json();
      })
      .then((j) => {
        if (!j || j.v !== 2) throw new Error("ancien format");
        setMeta({ genres: j.genres, platforms: j.platforms });
        setGames(j.games.map((r) => ({ id: r[0], n: r[1], nl: r[1].toLowerCase(), g: r[2], c: r[3], d: r[4], p: r[5] })));
      })
      .catch(() => setError("Impossible de charger games.json. Lance « npm run fetch-games » (nouveau format)."));
    fetch("./prices.json")
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => j && j.items && setAuto(j))
      .catch(() => {});
  }, []);

  // Prix d'un jeu : ta saisie si elle existe, sinon le moins cher des prix trouvés (eShop, Steam)
  // Boutiques pertinentes selon la plateforme filtrée : eShop pour Nintendo, Steam pour PC, rien pour les autres
  const allowed = useMemo(() => {
    if (!platform) return ["n", "s"];
    const fam = platform.startsWith("f:") ? platform.slice(2) : meta.platforms[platform.slice(2)]?.[2];
    return fam === "Nintendo" ? ["n"] : fam === "PC" ? ["s"] : [];
  }, [platform, meta]);

  const info = (g) => {
    const raw = auto.items[g.id];
    const e = raw ? (raw.n || raw.s ? raw : { n: raw }) : {};
    const stores = ["n", "s"].filter((k) => allowed.includes(k) && e[k]).map((k) => ({ k, p: e[k].p, d: e[k].d ?? null }));
    const cheapest = stores.map((s) => s.d ?? s.p);
    const base = cheapest.length ? Math.min(...cheapest) : null;
    const m = custom[g.id];
    const manual = m !== undefined && m !== "";
    return { stores, base, manual, promo: !manual && stores.some((s) => s.d != null), price: manual ? Number(m) : base };
  };

  const familyIds = useMemo(() => {
    const out = {};
    for (const [pid, [, , fam]] of Object.entries(meta.platforms)) (out[fam] ??= new Set()).add(Number(pid));
    return out;
  }, [meta]);

  const platformOptions = useMemo(() => {
    const count = {};
    for (const g of games) for (const p of g.p) count[p] = (count[p] || 0) + 1;
    const out = {};
    for (const [pid, [name, , fam]] of Object.entries(meta.platforms)) {
      if (count[pid]) (out[fam] ??= []).push({ id: pid, name, count: count[pid] });
    }
    for (const fam in out) out[fam].sort((a, b) => b.count - a.count);
    return out;
  }, [games, meta]);

  const genreOptions = useMemo(
    () => Object.entries(meta.genres).sort((a, b) => collator.compare(a[1], b[1])),
    [meta]
  );

  const byName = sort === "name";
  const source = useMemo(() => (byName ? [...games].sort((a, b) => collator.compare(a.n, b.n)) : games), [games, byName]);

  const list = useMemo(() => {
    const q = dq.trim().toLowerCase();
    const famSet = platform.startsWith("f:") ? familyIds[platform.slice(2)] : null;
    const pid = platform.startsWith("p:") ? Number(platform.slice(2)) : null;
    const gid = genre ? Number(genre) : null;
    const out = source.filter((g) => {
      if (tab === "wish" && !favs[g.id]) return false;
      if (gid && !g.g.includes(gid)) return false;
      if (famSet && !g.p.some((x) => famSet.has(x))) return false;
      if (pid && !g.p.includes(pid)) return false;
      if (release === "released" && !(g.d && g.d <= TODAY)) return false;
      if (release === "upcoming" && !(g.d > TODAY)) return false;
      if (release === "unknown" && g.d) return false;
      return !q || g.nl.includes(q);
    });
    if (sort === "price") out.sort((a, b) => (info(b).price ?? -1) - (info(a).price ?? -1));
    if (sort === "upcoming") {
      const key = (g) => (!g.d ? 9e9 : g.d > TODAY ? g.d : 4e7 - g.d);
      out.sort((a, b) => key(a) - key(b));
    }
    return out;
  }, [source, favs, custom, auto, allowed, tab, dq, genre, platform, release, sort, familyIds]);

  const wished = useMemo(() => games.filter((g) => favs[g.id]), [games, favs]);
  const total = wished.reduce((s, g) => s + (info(g).price || 0), 0);
  const missing = wished.filter((g) => info(g).price == null).length;
  const upcomingCount = useMemo(() => games.filter(isUpcoming).length, [games]);

  useEffect(() => setShown(STEP), [tab, dq, genre, platform, release, sort]);

  const label = (g) => {
    const names = g.p.slice(0, 3).map((id) => meta.platforms[id]?.[1]).filter(Boolean);
    return names.join(" / ") + (g.p.length > 3 ? ` +${g.p.length - 3}` : "");
  };

  return (
    <>
      <header className="top">
        <div className="brand">
          <Logo />
          <div>
            <h1>Ma wishlist de jeux</h1>
            <p className="sub">
              {games.length.toLocaleString("fr-FR")} jeux · {upcomingCount.toLocaleString("fr-FR")} à venir
              {auto.updated ? ` · prix du ${auto.updated.split("-").reverse().join("/")}` : ""}
            </p>
          </div>
        </div>
        <div className="tabs" role="tablist">
          <button role="tab" aria-selected={tab === "library"} className={tab === "library" ? "on" : ""} onClick={() => setTab("library")}>
            Bibliothèque
          </button>
          <button role="tab" aria-selected={tab === "wish"} className={tab === "wish" ? "on" : ""} onClick={() => setTab("wish")}>
            ♥ Mes souhaits <span className="pill">{wished.length}</span>
          </button>
        </div>
      </header>

      <div className="toolbar">
        <input type="search" placeholder="Rechercher un jeu" value={query} onChange={(e) => setQuery(e.target.value)} />
        <select value={platform} onChange={(e) => setPlatform(e.target.value)} aria-label="Plateforme">
          <option value="">Toutes les plateformes</option>
          <optgroup label="Familles">
            {FAMILIES.filter((f) => platformOptions[f]).map((f) => (
              <option key={f} value={`f:${f}`}>Tout {f}</option>
            ))}
          </optgroup>
          {FAMILIES.filter((f) => platformOptions[f]).map((f) => (
            <optgroup key={f} label={f}>
              {platformOptions[f].map((p) => (
                <option key={p.id} value={`p:${p.id}`}>
                  {p.name} ({p.count.toLocaleString("fr-FR")})
                </option>
              ))}
            </optgroup>
          ))}
        </select>
        <select value={release} onChange={(e) => setRelease(e.target.value)} aria-label="Date de sortie">
          <option value="all">Tous les jeux</option>
          <option value="released">Déjà sortis</option>
          <option value="upcoming">Prochaines sorties</option>
          <option value="unknown">Date inconnue</option>
        </select>
        <select value={genre} onChange={(e) => setGenre(e.target.value)} aria-label="Genre">
          <option value="">Tous les genres</option>
          {genreOptions.map(([id, name]) => (
            <option key={id} value={id}>{name}</option>
          ))}
        </select>
        <select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Tri">
          <option value="recent">Sorties les plus récentes</option>
          <option value="upcoming">Prochaines sorties d’abord</option>
          <option value="name">Nom A à Z</option>
          <option value="price">Prix décroissant</option>
        </select>
      </div>

      <main>
        {tab === "wish" && wished.length > 0 && (
          <div className="total">
            <div>
              <span className="lbl">Budget estimé (prix le plus bas trouvé)</span>
              <strong>{eur.format(total)}</strong>
            </div>
            <p>
              {wished.length} jeu{wished.length > 1 ? "x" : ""}
              {missing > 0 ? ` dont ${missing} sans prix` : ""}
            </p>
          </div>
        )}

        {error && <p className="empty">{error}</p>}
        {!error && games.length === 0 && <p className="empty">Chargement du catalogue…</p>}
        {!error && games.length > 0 && list.length === 0 && (
          <p className="empty">{tab === "wish" ? "Aucun souhait pour l’instant. Clique sur le cœur d’un jeu dans la bibliothèque." : "Aucun jeu trouvé."}</p>
        )}

        <section className="grid">
          {list.slice(0, shown).map((g) => {
            const { stores, base, manual, promo, price } = info(g);
            const genreName = g.g.length ? meta.genres[g.g[0]] : "";
            return (
              <article key={g.id} className="card">
                <div className="cover">
                  {g.c ? <img src={COVER(g.c)} alt={g.n} loading="lazy" /> : <div className="noimg">{g.n}</div>}
                  {isUpcoming(g) && <span className="release-badge">À venir</span>}
                  <div className="badges">
                    {manual && price != null && <span className="badge">Mon prix {money(price)}</span>}
                    {!manual &&
                      stores.map((s) => (
                        <span key={s.k} className={"badge" + (s.d != null ? " promo" : "")}>
                          {STORE[s.k]} {money(s.d ?? s.p)}
                        </span>
                      ))}
                  </div>
                  <button
                    className={"heart" + (favs[g.id] ? " on" : "")}
                    aria-label={favs[g.id] ? "Retirer des souhaits" : "Ajouter aux souhaits"}
                    onClick={() => setFavs({ ...favs, [g.id]: !favs[g.id] })}
                  >
                    {favs[g.id] ? "♥" : "♡"}
                  </button>
                </div>
                <h2>{g.n}</h2>
                <p className="meta">
                  {label(g) || "Plateforme inconnue"}
                  {genreName ? ` · ${genreName}` : ""}
                  {g.d ? ` · ${isUpcoming(g) ? "Sortie le " : "Sorti le "}${fmtDate(g.d)}` : " · Date inconnue"}
                </p>
                {favs[g.id] && (
                  <label className="price">
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      placeholder={base != null ? String(base) : "Prix"}
                      value={custom[g.id] ?? ""}
                      onChange={(e) => setCustom({ ...custom, [g.id]: e.target.value })}
                      aria-label={`Prix de ${g.n}`}
                    />
                    €
                  </label>
                )}
              </article>
            );
          })}
        </section>

        {shown < list.length && (
          <button className="more" onClick={() => setShown(shown + STEP)}>
            Afficher plus ({(list.length - shown).toLocaleString("fr-FR")} restants)
          </button>
        )}
      </main>
    </>
  );
}
