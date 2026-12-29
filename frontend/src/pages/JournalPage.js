import { useCallback, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import axios from "axios";


const API_URL = "https://cinemate-6k9l.onrender.com";

const TABS = [
  { label: "Film", value: "film" },
  { label: "Series", value: "tv-and-radio" },
];

const plain = (html = "") =>
  new DOMParser().parseFromString(html, "text/html").body.textContent;

const formatDate = (date) =>
  new Date(date).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

const toArticle = (id) => `/journal/article?id=${encodeURIComponent(id)}`;

const focusRing =
  "focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 focus-visible:ring-offset-4 focus-visible:ring-offset-zinc-950";

function Text({ html, className }) {
  return <p className={className}>{plain(html)}</p>;
}

function Picture({ src, className }) {
  return (
    <div className={`overflow-hidden bg-zinc-800 ${className}`}>
      {src && (
        <img
          src={src}
          alt=""
          loading="lazy"
          className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
        />
      )}
    </div>
  );
}

function Meta({ article }) {
  return (
    <p className="text-xs uppercase tracking-widest text-zinc-500">
      {formatDate(article.webPublicationDate)}
      {article.fields?.byline && ` · ${article.fields.byline}`}
    </p>
  );
}

function Featured({ article }) {
  return (
    <Link
      to={toArticle(article.id)}
      className={`group grid overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900 md:grid-cols-5 ${focusRing}`}
    >
      <Picture src={article.fields?.thumbnail} className="aspect-video md:col-span-3 md:aspect-auto md:min-h-[22rem]" />
      <div className="flex flex-col justify-center gap-4 p-6 md:col-span-2 md:p-10">
        <span className="text-xs font-semibold uppercase tracking-widest text-amber-400">Featured</span>
        <h2 className="font-serif text-2xl font-bold leading-tight group-hover:text-amber-300 md:text-4xl">
          {article.webTitle}
        </h2>
        <Text html={article.fields?.trailText} className="leading-relaxed text-zinc-400" />
        <Meta article={article} />
      </div>
    </Link>
  );
}

function Card({ article }) {
  return (
    <Link to={toArticle(article.id)} className={`group flex flex-col gap-3 rounded-xl ${focusRing}`}>
      <Picture src={article.fields?.thumbnail} className="aspect-[5/3] rounded-xl" />
      <Meta article={article} />
      <h3 className="font-serif text-xl font-bold leading-snug group-hover:text-amber-300">
        {article.webTitle}
      </h3>
      <Text html={article.fields?.trailText} className="line-clamp-3 text-sm leading-relaxed text-zinc-400" />
    </Link>
  );
}

function Skeleton() {
  return (
    <div className="animate-pulse space-y-10" aria-label="Loading articles">
      <div className="h-80 rounded-2xl bg-zinc-900" />
      <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="h-72 rounded-xl bg-zinc-900" />
        ))}
      </div>
    </div>
  );
}

export default function Journal() {
  const [params, setParams] = useSearchParams();
  const section = params.get("section") === "tv-and-radio" ? "tv-and-radio" : "film";
  const [state, setState] = useState({ articles: [], loading: true, error: false });

  const load = useCallback(
    async (signal) => {
      setState({ articles: [], loading: true, error: false });
      try {
        const { data } = await axios.get(`${API_URL}/api/journal`, { params: { section }, signal });
        setState({ articles: data, loading: false, error: false });
      } catch (error) {
        if (!axios.isCancel(error)) setState({ articles: [], loading: false, error: true });
      }
    },
    [section]
  );

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load]);

  const { articles, loading, error } = state;
  const [first, ...rest] = articles;

  return (
    <main className="min-h-screen bg-white text-black">
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <header className="mb-10 flex flex-col gap-6 border-b border-zinc-800 pb-6 md:flex-row md:items-end md:justify-between">
          <div>
            <h1 className="font-serif text-4xl font-bold md:text-5xl">Journal</h1>
          </div>
          <nav className="flex gap-2" aria-label="Journal sections">
            {TABS.map((tab) => (
              <button
                key={tab.value}
                type="button"
                onClick={() => setParams({ section: tab.value })}
                aria-pressed={section === tab.value}
                className={`rounded-full px-5 py-2 text-sm font-medium transition ${focusRing} ${
                  section === tab.value
                    ? "bg-amber-400 text-zinc-950"
                    : "bg-zinc-900 text-zinc-300 hover:bg-zinc-800"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </nav>
        </header>

        {loading && <Skeleton />}

        {error && (
          <div className="py-24 text-center" role="alert">
            <p className="mb-4 text-zinc-400">We couldn't load the journal.</p>
            <button
              type="button"
              onClick={() => load()}
              className={`rounded-full bg-amber-400 px-5 py-2 text-sm font-medium text-zinc-950 ${focusRing}`}
            >
              Try again
            </button>
          </div>
        )}

        {!loading && !error && !first && (
          <p className="py-24 text-center text-zinc-400">No articles yet.</p>
        )}

        {first && (
          <div className="space-y-12">
            <Featured article={first} />
            <div className="grid gap-x-8 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
              {rest.map((article) => (
                <Card key={article.id} article={article} />
              ))}
            </div>
          </div>
        )}

        <footer className="mt-16 border-t border-zinc-800 pt-6 text-sm text-zinc-500">
          Articles provided by{" "}
          <a href="https://www.theguardian.com" target="_blank" rel="noreferrer" className="underline hover:text-amber-300">
            the Guardian
          </a>
        </footer>
      </div>
    </main>
  );
}