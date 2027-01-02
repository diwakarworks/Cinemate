import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";

import AcademyAwardsLogo from "../image/Academy.jpeg"
import ProducersGuildLogo from "../image/Producers.webp"
import GenieAwardsLogo from "../image/Genie.jpeg"
import CanadianScreenAwardsLogo from "../image/CanadianScreen.jpeg"
import BaeksangArtsAwardsLogo from "../image/Baeksang.webp"
import PalmeDor from "../image/PalmeD'or.png"
import GrandPrix from "../image/Grand_prix.webp"
import JuryPrize from "../image/Jury_prize.png"

const API =  "https://cinemate-6k9l.onrender.com";
const TMDB_KEY = process.env.REACT_APP_TMDB_API_KEY;
const ROUTES = {
  movie: (id) => `/movie/${id}`,
  tv: (id) => `/show/${id}`,
  person: (id) => `/person/${id}`,
};

const LOGOS = {
  "Academy Awards": AcademyAwardsLogo,
  "Producers Guild of America Awards": ProducersGuildLogo,
  "Genie Awards": GenieAwardsLogo,
  "Canadian Screen Awards": CanadianScreenAwardsLogo,
  "Baeksang Arts Awards": BaeksangArtsAwardsLogo,
  "Palme d'Or": PalmeDor,
  "Grand Prix": GrandPrix,
  "Jury Prize": JuryPrize
};

async function fetchJson(url, options) {
  const res = await fetch(url, options);
  if (!res.ok) throw Object.assign(new Error(`Request failed: ${res.status}`), { status: res.status });
  return res.json();
}

const fetchApi = (path, signal) =>
  fetchJson(`${API}${path}`, {
    headers: { Authorization: `Bearer ${localStorage.getItem("token")}` },
    signal,
  });

function useApi(path) {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState({});
  const key = `${path}#${attempt}`;

  useEffect(() => {
    const controller = new AbortController();
    fetchApi(path, controller.signal)
      .then((data) => setState({ key, data }))
      .catch((err) => {
        if (controller.signal.aborted) return;
        const error = err.status === 401 ? "Please log in to see awards." : "We couldn't load the awards.";
        setState({ key, error });
      });
    return () => controller.abort();
  }, [path, key]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  const current = state.key === key ? state : {};
  return { data: current.data, error: current.error, retry };
}

function useTitle(title) {
  useEffect(() => {
    document.title = `${title} | Cinemate`;
  }, [title]);
}

const CHECKED_KEY = "awards_with_data";
const DAY = 24 * 60 * 60 * 1000;
const WORKERS = 3;

function readChecked() {
  try {
    const saved = JSON.parse(localStorage.getItem(CHECKED_KEY));
    if (saved?.known && Date.now() - saved.time < DAY) return saved;
  } catch {
    return { time: Date.now(), known: {} };
  }
  return { time: Date.now(), known: {} };
}

function saveChecked(cache) {
  try {
    localStorage.setItem(CHECKED_KEY, JSON.stringify(cache));
    return true;
  } catch {
    return false;
  }
}

function useAwardsWithData(awards) {
  const [known, setKnown] = useState(() => readChecked().known);

  useEffect(() => {
    if (!awards) return;
    const controller = new AbortController();
    const cache = readChecked();
    const queue = awards.filter((a) => cache.known[a.id] === undefined);

    const worker = async () => {
      while (queue.length && !controller.signal.aborted) {
        const { id } = queue.shift();
        let hasData = true;
        try {
          const { categories } = await fetchApi(`/api/awards/${id}`, controller.signal);
          hasData = categories.some((c) => c.nominees.some((n) => n.movie || n.series));
          cache.known[id] = hasData;
          saveChecked(cache);
        } catch {
          if (controller.signal.aborted) return;
        }
        setKnown((k) => ({ ...k, [id]: hasData }));
      }
    };

    Array.from({ length: WORKERS }, worker);
    return () => controller.abort();
  }, [awards]);

  return known;
}

function useAwardLogos(awards) {
  const [logos, setLogos] = useState({});
  const titles = awards?.slice(0, 50).map((a) => a.name).join("|") ?? "";

  useEffect(() => {
    if (!titles) return;
    const controller = new AbortController();
    const params = new URLSearchParams({
      action: "query", format: "json", origin: "*", redirects: "1",
      prop: "pageimages", piprop: "thumbnail", pithumbsize: "500",
      pilicense: "any", pilimit: "50", titles,
    });

    fetchJson(`https://en.wikipedia.org/w/api.php?${params}`, { signal: controller.signal })
      .then(({ query }) => {
        const toMap = (list = []) => new Map(list.map((r) => [r.from, r.to]));
        const normalized = toMap(query.normalized);
        const redirects = toMap(query.redirects);
        const images = new Map(Object.values(query.pages).map((p) => [p.title, p.thumbnail?.source]));
        setLogos(Object.fromEntries(titles.split("|").map((name) => {
          const title = normalized.get(name) ?? name;
          return [name, images.get(redirects.get(title) ?? title)];
        })));
      })
      .catch(() => setLogos({}));

    return () => controller.abort();
  }, [titles]);

  return logos;
}

const tmdb = (path, params) =>
  fetchJson(`https://api.themoviedb.org/3${path}?${new URLSearchParams({ ...params, api_key: TMDB_KEY })}`);

async function findTmdbId(type, { id, name, year }) {
  if (type === "tv") {
    const found = await tmdb(`/find/${id}`, { external_source: "tvdb_id" });
    if (found.tv_results[0]) return found.tv_results[0].id;
  }
  const yearFilter = type === "movie" && year ? { year } : {};
  let { results } = await tmdb(`/search/${type}`, { query: name, ...yearFilter });
  if (!results.length && yearFilter.year) ({ results } = await tmdb(`/search/${type}`, { query: name }));
  return results[0]?.id;
}

function useOpenTitle() {
  const navigate = useNavigate();
  const [notice, setNotice] = useState("");
  const latest = useRef(0);

  useEffect(() => () => { latest.current += 1; }, []);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(""), 4000);
    return () => clearTimeout(timer);
  }, [notice]);

  const open = async (type, item) => {
    const click = ++latest.current;
    setNotice("");
    try {
      const id = await findTmdbId(type, item);
      if (click !== latest.current) return;
      if (!id) return setNotice(`${item.name} isn't on TMDB.`);
      navigate(ROUTES[type](id));
    } catch {
      if (click === latest.current) setNotice(`Couldn't open ${item.name}. Try again.`);
    }
  };
  return { open, notice };
}

const focus =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white";
const control = `rounded-full border border-gray-700 bg-black [color-scheme:dark] px-5 py-2.5 text-sm text-white ${focus}`;
const posterGrid = "grid grid-cols-2 gap-x-5 gap-y-8 sm:grid-cols-3 lg:grid-cols-5";
const awardGrid = "grid grid-cols-2 gap-5 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5";

function Page({ children }) {
  return (
    <main className="min-h-screen bg-black text-white antialiased">
      <div className="mx-auto max-w-7xl px-5 py-10 sm:px-8 sm:py-14">{children}</div>
    </main>
  );
}

function Skeleton({ className, shape }) {
  return (
    <div role="status" className={className}>
      <span className="sr-only">Loading</span>
      {Array.from({ length: 10 }, (_, i) => (
        <div key={i} className={`${shape} rounded-lg bg-gray-800 motion-safe:animate-pulse`} />
      ))}
    </div>
  );
}

function ErrorBox({ message, onRetry }) {
  return (
    <div role="alert" className="rounded-lg border border-gray-700 p-8 text-center">
      <p>{message}</p>
      <button
        type="button"
        onClick={onRetry}
        className={`mt-5 rounded-full bg-white px-6 py-2.5 text-sm font-semibold text-black ${focus}`}
      >
        Try again
      </button>
    </div>
  );
}

function Picture({ src, name = "", className }) {
  const [failed, setFailed] = useState("");
  const url = src?.startsWith("/") ? `https://artworks.thetvdb.com${src}` : src;

  if (!url || failed === url) {
    return (
      <div aria-hidden="true" className={`flex items-center justify-center bg-gray-900 font-serif text-gray-400 ${className}`}>
        {name.charAt(0)}
      </div>
    );
  }
  return <img src={url} alt="" loading="lazy" onError={() => setFailed(url)} className={`object-cover ${className}`} />;
}

function AwardCard({ award, logo }) {
  const [failed, setFailed] = useState("");
  const src = LOGOS[award.name] ?? logo;

  return (
    <Link
      to={`/awards/${award.id}`}
      className={`flex h-full flex-col overflow-hidden rounded-lg border border-gray-800 transition-colors hover:border-white ${focus}`}
    >
      <div className="flex h-64 flex-shrink-0 items-center justify-center bg-white p-6">
        {src && failed !== src ? (
          <img src={src} alt="" loading="lazy" onError={() => setFailed(src)} className="max-h-full max-w-full object-contain" />
        ) : (
          <span className="text-center font-serif text-xl text-black">{award.name}</span>
        )}
      </div>
      <h2 className="p-4 text-sm font-semibold leading-snug">{award.name}</h2>
    </Link>
  );
}

const CANNES_IDS = ["cannes-palme-d-or", "cannes-grand-prix", "cannes-jury-prize"];

export function AwardsPage() {
  const { data, error, retry } = useApi("/api/awards");
  const logos = useAwardLogos(data);
  const hasData = useAwardsWithData(data);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState("featured");
  useTitle("Awards");
  const { data: cannes, error: cannesError, retry: retryCannes } = useApi("/api/awards/cannes");
  const search = query.trim().toLowerCase();

  const cannesAwards = useMemo(
    () =>
      CANNES_IDS.map((id) => cannes?.data?.find((a) => a.id === id)).filter(
        (a) => a && `cannes ${a.display_name}`.toLowerCase().includes(search)
      ),
    [cannes, search]
  );

  const awards = useMemo(() => {
    const list = data?.filter((a) => hasData[a.id] && a.name.toLowerCase().includes(search));
    return sort === "name" ? list?.sort((a, b) => a.name.localeCompare(b.name)) : list;
  }, [data, hasData, search, sort]);

  const checking = data?.some((a) => hasData[a.id] === undefined);

  return (
    <Page>
      <header className="mb-10 flex flex-col gap-6 border-b border-gray-800 pb-8 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="text-4xl font-bold tracking-tight">Awards</h1>
          <p className="mt-2 text-gray-400">Winners and nominees from film and television.</p>
        </div>
        <div className="flex flex-col gap-3 sm:flex-row">
          <input
            type="search"
            aria-label="Search awards"
            placeholder="Search awards"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className={`sm:w-72 ${control}`}
          />
          <select aria-label="Sort awards" value={sort} onChange={(e) => setSort(e.target.value)} className={control}>
            <option value="featured">Featured</option>
            <option value="name">Name A–Z</option>
          </select>
        </div>
      </header>

      {error && <ErrorBox message={error} onRetry={retry} />}
      {!error && cannesError && <ErrorBox message={cannesError} onRetry={retryCannes} />}
      {!error && (!data || (checking && !awards.length)) && <Skeleton className={awardGrid} shape="h-80" />}
      {checking && <p role="status" className="mb-5 text-sm text-gray-400">Checking which awards have data…</p>}
      {!checking && awards?.length === 0 && cannesAwards.length === 0 && (
        <p className="py-16 text-center text-gray-400">No awards match “{query}”.</p>
      )}
      <ul className={awardGrid}>
        {awards?.map((award) => (
          <li key={award.id}>
            <AwardCard award={award} logo={logos[award.name]} />
          </li>
        ))}
        {cannesAwards.map((award) => (
          <li key={award.id}>
            <AwardCard award={{ id: award.id, name: award.display_name }} />
          </li>
        ))}
      </ul>
    </Page>
  );
}

const movieOf = (n) =>
  n.movie && { id: n.movie.id, name: n.movie.name, image: n.movie.image, year: n.movie.year };
const seriesOf = (n) =>
  n.series && { id: n.series.id, name: n.series.name, image: n.series.image };

function topFive(nominees, pick, by) {
  const totals = new Map();
  for (const n of nominees) {
    const item = pick(n);
    if (!item?.id) continue;
    const t = totals.get(item.id) ?? { ...item, nominations: 0, wins: 0 };
    t.nominations += 1;
    if (n.isWinner) t.wins += 1;
    totals.set(item.id, t);
  }
  return [...totals.values()]
    .filter((t) => t[by] > 0)
    .sort((a, b) => b[by] - a[by] || b.wins - a.wins || b.nominations - a.nominations)
    .slice(0, 5);
}

const plural = (count, word) => `${count} ${word}${count === 1 ? "" : "s"}`;

function Leaders({ title, type, items, onOpen }) {
  if (!items.length) return null;
  return (
    <section className="border-b border-gray-800 py-10">
      <h2 className="mb-6 text-2xl font-semibold tracking-tight">{title}</h2>
      <ul className={posterGrid}>
        {items.map((item) => (
          <li key={item.id}>
            <button type="button" onClick={() => onOpen(type, item)} className={`group block w-full rounded-lg text-left ${focus}`}>
              <div className="overflow-hidden rounded-lg ring-1 ring-gray-700 group-hover:ring-2 group-hover:ring-white">
                <Picture src={item.image} name={item.name} className="h-64 w-full text-5xl sm:h-80" />
              </div>
              <h3 className="mt-3 font-semibold leading-snug">{item.name}</h3>
              <p className="mt-1 text-sm text-gray-400">
                {plural(item.wins, "win")}, {plural(item.nominations, "nomination")}
              </p>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function People({ people, onOpen }) {
  if (!people?.length) return null;
  return (
    <section className="border-b border-gray-800 py-10">
      <h2 className="mb-6 text-2xl font-semibold tracking-tight">Most awarded people</h2>
      <ul className={posterGrid}>
        {people.map((person) => (
          <li key={person.id} className="text-center">
            <button type="button" onClick={() => onOpen("person", person)} className={`group block w-full rounded-lg ${focus}`}>
              <Picture
                src={person.image}
                name={person.name}
                className="mx-auto h-36 w-36 rounded-full text-4xl ring-1 ring-gray-700 group-hover:ring-2 group-hover:ring-white"
              />
              <h3 className="mt-3 font-semibold leading-snug">{person.name}</h3>
              <p className="mt-1 text-sm text-gray-400">{plural(person.wins, "win")}</p>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function AwardDetailsPage() {
  const { awardId } = useParams();
  const { data, error, retry } = useApi(`/api/awards/${awardId}`);
  const { open, notice } = useOpenTitle();
  useTitle(data?.name ?? "Award");

  const all = useMemo(() => data?.categories?.flatMap((c) => c.nominees) ?? [], [data]);

  const leaders = useMemo(
    () =>
      [
        ["Most awarded movies", "movie", movieOf, "wins"],
        ["Most nominated movies", "movie", movieOf, "nominations"],
        ["Most awarded TV shows", "tv", seriesOf, "wins"],
        ["Most nominated TV shows", "tv", seriesOf, "nominations"],
      ].map(([title, type, pick, by]) => ({ title, type, items: topFive(all, pick, by) })),
    [all]
  );

  return (
    <Page>
      <Link to="/awards" aria-label="All awards" className={`text-sm text-gray-400 hover:text-white ${focus}`}>
        ←
      </Link>
      <header className="mt-6 border-b border-gray-800 pb-8">
        <h1 className="min-h-10 text-4xl font-bold tracking-tight sm:text-5xl">{data?.name ?? "Award"}</h1>
        <p className="mt-3 text-gray-400">Most awarded and most nominated across all years.</p>
      </header>

      {error && <div className="pt-10"><ErrorBox message={error} onRetry={retry} /></div>}
      {!data && !error && <Skeleton className={`${posterGrid} pt-10`} shape="h-80" />}
      {data && !all.length && (
        <p className="py-16 text-center text-gray-400">No nominations are available for this award yet.</p>
      )}

      {leaders.map((section) => (
        <Leaders key={section.title} {...section} onOpen={open} />
      ))}
      <People people={data?.people} onOpen={open} />

      {notice && (
        <p role="status" className="fixed inset-x-4 bottom-6 mx-auto max-w-sm rounded-full bg-white px-5 py-3 text-center text-sm text-black">
          {notice}
        </p>
      )}
    </Page>
  );
}