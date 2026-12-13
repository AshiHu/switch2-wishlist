import { useEffect, useMemo, useState } from "react";

const COVER = (id) => `https://images.igdb.com/igdb/image/upload/t_cover_big/${id}.jpg`;
const STEP = 120;
const eur = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });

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
      <path
        d="M24 31c-5-3.6-8-6.2-8-9.4 0-2.2 1.7-3.8 3.7-3.8 1.9 0 3.3 1.1 4.3 2.7 1-1.6 2.4-2.7 4.3-2.7 2 0 3.7 1.6 3.7 3.8 0 3.2-3 5.8-8 9.4z"
        fill="#fff"
      />
    </svg>
  );
}

export default function App() {
  const [games, setGames] = useState([]);
  const [error, setError] = useState("");
  const [auto, setAuto] = useState({ updated: null, items: {} });
  const [favs, setFavs] = useStored("sw2-favs", {});
  const [custom, setCustom] = useStored("sw2-prices", {});
  const [tab, setTab] = useState("library");
  const [query, setQuery] = useState("");
  const [genre, setGenre] = useState("");
  const [sort, setSort] = useState("recent");
  const [shown, setShown] = useState(STEP);

  useEffect(() => {
    fetch("./games.json")
      .then((r) => r.json())
      .then(setGames)
      .catch(() => setError("Impossible de charger games.json. Lance d’abord « npm run fetch-games »."));
    fetch("./prices.json")
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => j && j.items && setAuto(j))
      .catch(() => {});
  }, []);

  // prix du jeu : saisie manuelle si elle existe, sinon prix eShop (promo comprise)
  const info = (g) => {
    const a = auto.items[g.id];
    const base = a ? (a.d ?? a.p) : null;
    const manual = custom[g.id];
    const hasManual = manual !== undefined && manual !== "";
    return { base, promo: !!a?.d && !hasManual, price: hasManual ? Number(manual) : base };
  };

  const genres = useMemo(
    () => [...new Set(games.map((g) => g.g))].sort((a, b) => a.localeCompare(b, "fr")),
    [games]
  );

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    const out = games.filter(
      (g) => (tab === "library" || favs[g.id]) && (!genre || g.g === genre) && g.n.toLowerCase().includes(q)
    );
    if (sort === "name") out.sort((a, b) => a.n.localeCompare(b.n, "fr"));
    if (sort === "price") out.sort((a, b) => (info(b).price || 0) - (info(a).price || 0));
    return out;
  }, [games, favs, custom, auto, tab, query, genre, sort]);

  const wished = games.filter((g) => favs[g.id]);
  const total = wished.reduce((s, g) => s + (info(g).price || 0), 0);
  const missing = wished.filter((g) => info(g).price == null).length;

  useEffect(() => setShown(STEP), [tab, query, genre, sort]);

  return (
    <>
      <header className="top">
        <div className="brand">
          <Logo />
          <div>
            <h1>Ma wishlist Switch 2</h1>
            <p className="sub">
              {games.length.toLocaleString("fr-FR")} jeux
              {auto.updated ? ` · prix eShop France du ${auto.updated.split("-").reverse().join("/")}` : ""}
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
        <select value={genre} onChange={(e) => setGenre(e.target.value)} aria-label="Genre">
          <option value="">Tous les genres</option>
          {genres.map((g) => (
            <option key={g}>{g}</option>
          ))}
        </select>
        <select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Tri">
          <option value="recent">Plus récents</option>
          <option value="name">Nom A à Z</option>
          <option value="price">Prix décroissant</option>
        </select>
      </div>

      <main>
        {tab === "wish" && wished.length > 0 && (
          <div className="total">
            <div>
              <span className="lbl">Budget estimé</span>
              <strong>{eur.format(total)}</strong>
            </div>
            <p>
              {wished.length} jeu{wished.length > 1 ? "x" : ""}
              {missing > 0 ? ` dont ${missing} sans prix` : ""}
            </p>
          </div>
        )}

        {error && <p className="empty">{error}</p>}
        {!error && list.length === 0 && (
          <p className="empty">
            {tab === "wish" ? "Aucun souhait pour l’instant. Clique sur le cœur d’un jeu dans la bibliothèque." : "Aucun jeu trouvé."}
          </p>
        )}

        <section className="grid">
          {list.slice(0, shown).map((g) => {
            const { base, promo, price } = info(g);
            return (
              <article key={g.id} className="card">
                <div className="cover">
                  {g.c ? <img src={COVER(g.c)} alt={g.n} loading="lazy" /> : <div className="noimg">{g.n}</div>}
                  {price != null && <span className={"badge" + (promo ? " promo" : "")}>{promo ? "Promo " : ""}{eur.format(price)}</span>}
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
                  {g.g}
                  {g.y ? `, ${g.y}` : ""}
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
            Afficher plus ({list.length - shown} restants)
          </button>
        )}
      </main>
    </>
  );
}
