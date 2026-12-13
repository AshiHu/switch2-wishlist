import { useEffect, useMemo, useState } from "react";

const COVER = (id) => `https://images.igdb.com/igdb/image/upload/t_cover_big/${id}.jpg`;
const STEP = 120; // nombre de jaquettes affichées à la fois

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

export default function App() {
  const [games, setGames] = useState([]);
  const [error, setError] = useState("");
  const [favs, setFavs] = useStored("sw2-favs", {});
  const [prices, setPrices] = useStored("sw2-prices", {});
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
  }, []);

  const genres = useMemo(() => [...new Set(games.map((g) => g.g))].sort((a, b) => a.localeCompare(b, "fr")), [games]);

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    const out = games.filter(
      (g) => (tab === "library" || favs[g.id]) && (!genre || g.g === genre) && g.n.toLowerCase().includes(q)
    );
    if (sort === "name") out.sort((a, b) => a.n.localeCompare(b.n, "fr"));
    if (sort === "price") out.sort((a, b) => (prices[b.id] || 0) - (prices[a.id] || 0));
    return out;
  }, [games, favs, prices, tab, query, genre, sort]);

  const favCount = games.filter((g) => favs[g.id]).length;
  const total = games.reduce((sum, g) => sum + (favs[g.id] ? Number(prices[g.id]) || 0 : 0), 0);

  useEffect(() => setShown(STEP), [tab, query, genre, sort]);

  return (
    <main>
      <header>
        <h1>Ma wishlist Switch 2</h1>
        <p className="count">{games.length} jeux dans la bibliothèque</p>
      </header>

      <nav className="tabs">
        <button className={tab === "library" ? "on" : ""} onClick={() => setTab("library")}>
          Bibliothèque
        </button>
        <button className={tab === "wish" ? "on" : ""} onClick={() => setTab("wish")}>
          Mes souhaits ({favCount})
        </button>
      </nav>

      {tab === "wish" && (
        <div className="total">
          <span>Total estimé</span>
          <strong>{total.toFixed(2).replace(".", ",")} €</strong>
        </div>
      )}

      <div className="filters">
        <input type="search" placeholder="Rechercher un jeu" value={query} onChange={(e) => setQuery(e.target.value)} />
        <select value={genre} onChange={(e) => setGenre(e.target.value)}>
          <option value="">Tous les genres</option>
          {genres.map((g) => (
            <option key={g}>{g}</option>
          ))}
        </select>
        <select value={sort} onChange={(e) => setSort(e.target.value)}>
          <option value="recent">Plus récents</option>
          <option value="name">Nom A à Z</option>
          <option value="price">Prix décroissant</option>
        </select>
      </div>

      {error && <p className="empty">{error}</p>}
      {!error && list.length === 0 && (
        <p className="empty">{tab === "wish" ? "Aucun souhait. Clique sur le cœur d’un jeu dans la bibliothèque." : "Aucun jeu trouvé."}</p>
      )}

      <section className="grid">
        {list.slice(0, shown).map((g) => (
          <article key={g.id} className="card">
            <div className="cover">
              {g.c ? <img src={COVER(g.c)} alt={g.n} loading="lazy" /> : <div className="noimg">{g.n}</div>}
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
                  placeholder="Prix"
                  value={prices[g.id] ?? ""}
                  onChange={(e) => setPrices({ ...prices, [g.id]: e.target.value })}
                />
                €
              </label>
            )}
          </article>
        ))}
      </section>

      {shown < list.length && (
        <button className="more" onClick={() => setShown(shown + STEP)}>
          Afficher plus ({list.length - shown} restants)
        </button>
      )}
    </main>
  );
}
