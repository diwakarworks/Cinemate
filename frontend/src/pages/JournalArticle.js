import { Fragment, useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import axios from "axios";

const API_URL = "https://cinemate-6k9l.onrender.com";

const toBlocks = (html = "") => {
  const doc = new DOMParser().parseFromString(html, "text/html");
  return [...doc.body.querySelectorAll("p, h2, li, figure")]
    .filter((el) => !el.parentElement.closest("p, h2, li, figure"))
    .map((el) => {
      if (el.tagName === "FIGURE") {
        const img = el.querySelector("img");
        return {
          tag: "figure",
          src: img?.getAttribute("src"),
          alt: img?.getAttribute("alt") || "",
          text: el.querySelector("figcaption")?.textContent.trim() || "",
        };
      }
      return { tag: el.tagName.toLowerCase(), text: el.textContent.trim() };
    })
    .filter((block) => (block.tag === "figure" ? block.src?.startsWith("https://") : block.text));
};

const getBlocks = (article) => {
  const elements = article.blocks?.body?.flatMap((block) => block.elements || []) || [];
  if (!elements.length) return toBlocks(article.fields?.body);

  return elements.flatMap((el) => {
    if (el.type === "text") return toBlocks(el.textTypeData?.html);
    if (el.type !== "image") return [];

    // pick the smallest size that is at least 1000px wide, else the largest
    const width = (asset) => Number(asset.typeData?.width) || 0;
    const sizes = [...(el.assets || [])].sort((a, b) => width(a) - width(b));
    const asset = sizes.find((s) => width(s) >= 1000) || sizes[sizes.length - 1];
    if (!asset?.file?.startsWith("https://")) return [];

    const { caption, credit, alt } = el.imageTypeData || {};
    const captionText = toPlain(caption);
    return [{
      tag: "figure",
      src: asset.file,
      alt: alt || "",
      text: [captionText, credit].filter(Boolean).join(" "),
    }];
  });
};

const toPlain = (html = "") =>
  new DOMParser().parseFromString(html, "text/html").body.textContent.trim();

const blockStyles = {
  p: "mb-6",
  h2: "mb-4 mt-10 text-2xl font-bold text-zinc-100",
  li: "mb-2 ml-6 list-disc",
};


function Backdrop({ title, year }) {
  const [src, setSrc] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    setSrc(null);
    axios
      .get(`${API_URL}/api/journal/backdrop`, { params: { title, year }, signal: controller.signal })
      .then(({ data }) => setSrc(data.url))
      .catch(() => {});
    return () => controller.abort();
  }, [title, year]);

  if (!src) return null;
  return <img src={src} alt={`Scene from ${title}`} loading="lazy" className="mb-6 w-full rounded-lg" />;
}

const GENERIC = ["film", "television", "television & radio", "culture", "drama", "comedy", "radio"];

function Gallery({ tags }) {
  const [images, setImages] = useState([]);
  const titles = tags
    .map((t) => t.webTitle)
    .filter((t) => !GENERIC.includes(t.toLowerCase()))
    .slice(0, 5)
    .join("|");

  useEffect(() => {
    const controller = new AbortController();
    setImages([]);
    if (titles) {
      axios
        .get(`${API_URL}/api/journal/gallery`, { params: { titles }, signal: controller.signal })
        .then(({ data }) => setImages(data.images))
        .catch(() => {});
    }
    return () => controller.abort();
  }, [titles]);

  if (!images.length) return null;
  return (
    <div className="mt-8 grid gap-4 sm:grid-cols-2">
      {images.map((src) => (
        <img key={src} src={src} alt="" loading="lazy" className="w-full rounded-lg" />
      ))}
    </div>
  );
}

export default function JournalArticle() {
  const [params] = useSearchParams();
  const id = params.get("id");
  const navigate = useNavigate();
  const [article, setArticle] = useState(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setArticle(null);
    setError(false);
    window.scrollTo(0, 0);

    axios
      .get(`${API_URL}/api/journal/article`, { params: { id }, signal: controller.signal })
      .then(({ data }) => setArticle(data))
      .catch((err) => {
        if (!axios.isCancel(err)) setError(true);
      });

    return () => controller.abort();
  }, [id]);

  return (
    <main className="min-h-screen bg-stone-900 text-white">
      <div className="mx-auto max-w-2xl px-4 py-10">
        <button
          type="button"
          onClick={() => (window.history.state?.idx > 0 ? navigate(-1) : navigate("/journal"))}
          className="mb-8 text-sm text-zinc-400 hover:text-amber-300"
        >
          ← Back to Journal
        </button>

        {error && (
          <p role="alert" className="text-zinc-400">
            We couldn't load this article. <Link to="/journal" className="text-amber-300 underline">See all articles</Link>
          </p>
        )}

        {!error && !article && (
          <div className="animate-pulse space-y-4" aria-label="Loading article">
            <div className="h-10 rounded bg-zinc-900" />
            <div className="h-64 rounded bg-zinc-900" />
            <div className="h-40 rounded bg-zinc-900" />
          </div>
        )}

        {article && (
          <article>
            <h1 className="font-serif text-3xl font-bold leading-tight md:text-5xl">{article.webTitle}</h1>
            <p className="mb-8 mt-4 text-xs uppercase tracking-widest text-zinc-500">
              {new Date(article.webPublicationDate).toLocaleDateString("en-GB", {
                day: "numeric",
                month: "long",
                year: "numeric",
              })}
              {article.fields?.byline && ` · ${article.fields.byline}`}
            </p>

            {article.fields?.thumbnail && (
              <img src={article.fields.thumbnail} alt="" className="mb-8 w-full rounded-lg" />
            )}

            <div className="font-serif text-lg leading-8 text-zinc-300">
              {getBlocks(article).map(({ tag: Tag, text, src, alt }, i) =>
                Tag === "figure" ? (
                  <figure key={i} className="my-8">
                    <img src={src} alt={alt} loading="lazy" className="w-full rounded-lg" />
                    {text && <figcaption className="mt-2 font-sans text-xs text-zinc-500">{text}</figcaption>}
                  </figure>
                ) : (
                  <Fragment key={i}>
                    <Tag className={blockStyles[Tag]}>{text}</Tag>
                    {Tag === "h2" && (
                      <Backdrop title={text} year={new Date(article.webPublicationDate).getFullYear()} />
                    )}
                  </Fragment>
                )
              )}
            </div>

            {!article.fields?.body?.includes("<h2") && <Gallery tags={article.tags || []} />}

            <p className="mt-10 border-t border-zinc-800 pt-6 text-sm text-zinc-500">
              Originally published by the Guardian.{" "}
              <a href={article.webUrl} target="_blank" rel="noreferrer" className="text-amber-300 underline">
                Read the original
              </a>
            </p>
          </article>
        )}
      </div>
    </main>
  );
}