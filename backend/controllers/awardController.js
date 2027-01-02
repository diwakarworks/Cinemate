const https = require("https");
const axios = require("axios");

const DAY = 24 * 60 * 60 * 1000;
const TIMEOUT = 10000;
const TOP_LIMIT = 5;
const CONCURRENCY = 8;

const CANNES_AWARDS = {
  "cannes-palme-d-or": { slug: "palme-d-or", name: "Palme d'Or" },
  "cannes-grand-prix": { slug: "grand-prix", name: "Grand Prix" },
  "cannes-jury-prize": { slug: "jury-prize", name: "Jury Prize" },
};

const tvdbClient = axios.create({ baseURL: "https://api4.thetvdb.com/v4", timeout: TIMEOUT });
const awardDbClient = axios.create({ baseURL: "https://awarddb.com/api/v1", timeout: TIMEOUT });
const tmdbClient = axios.create({
  baseURL: "https://api.themoviedb.org/3",
  timeout: TIMEOUT,
  httpsAgent: new https.Agent({ family: 4 }),
});

const cache = new Map();
let tvdbToken;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const isTransient = ({ response }) => !response || response.status === 429 || response.status >= 500;

const withRetry = async (request, attempts = 3) => {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await request();
    } catch (error) {
      if (attempt >= attempts || !isTransient(error)) throw error;
      await sleep(attempt * 500);
    }
  }
};

const remember = (key, load, isComplete = () => true) => {
  const hit = cache.get(key);
  if (hit && hit.expires > Date.now()) return hit.value;

  const value = load();
  cache.set(key, { value, expires: Date.now() + DAY });
  value.then(
    (result) => isComplete(result) || cache.delete(key),
    () => cache.delete(key)
  );
  return value;
};

const mapWithLimit = async (items, limit, task) => {
  const results = new Array(items.length);
  let next = 0;

  const worker = async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await task(items[index]);
    }
  };

  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
};

const getTvdbToken = () => {
  tvdbToken ??= withRetry(() => tvdbClient.post("/login", { apikey: process.env.TVDB_API_KEY }))
    .then(({ data }) => data.data.token)
    .catch((error) => {
      tvdbToken = undefined;
      throw error;
    });
  return tvdbToken;
};

const tvdbGet = async (path, canRenew = true) => {
  const pending = getTvdbToken();
  const token = await pending;

  try {
    const { data } = await withRetry(() =>
      tvdbClient.get(path, { headers: { Authorization: `Bearer ${token}` } })
    );
    return data.data;
  } catch (error) {
    if (error.response?.status !== 401 || !canRenew) throw error;
    if (tvdbToken === pending) tvdbToken = undefined;
    return tvdbGet(path, false);
  }
};

const awardDbGet = async (path) => {
  const { data } = await withRetry(() =>
    awardDbClient.get(path, {
      headers: { Authorization: `Bearer ${process.env.AWARDDB_API_KEY}` },
    })
  );
  return data;
};

const tmdbSearch = async (type, query) => {
  const { data } = await withRetry(() =>
    tmdbClient.get(`/search/${type}`, {
      params: { api_key: process.env.TMDB_API_KEY, query },
    })
  );
  return data.results ?? [];
};

const toImage = (path) => (path ? `https://image.tmdb.org/t/p/w500${path}` : null);

const findPoster = async ({ name, year }) => {
  try {
    const results = (await tmdbSearch("movie", name)).filter((movie) => movie.poster_path);
    const nearYear = (movie) => Math.abs(parseInt(movie.release_date, 10) - year) <= 1;
    const sameTitle = (movie) => movie.title.toLowerCase() === name.toLowerCase();
    const match =
      results.find((movie) => sameTitle(movie) && nearYear(movie)) ??
      results.find(nearYear) ??
      results.find(sameTitle);
    return toImage(match?.poster_path);
  } catch {
    return undefined;
  }
};

const findPhoto = async ({ name }) => {
  try {
    const results = await tmdbSearch("person", name);
    return toImage(results.find((person) => person.profile_path)?.profile_path);
  } catch {
    return undefined;
  }
};

const latestFilms = (units) => {
  const films = new Map();

  for (const { event, works = [] } of units) {
    for (const { work_id: id, display_title: name } of works) {
      if (!films.has(id)) films.set(id, { id, name, year: event.event_year });
    }
  }

  return [...films.values()].slice(0, TOP_LIMIT);
};

const topPeople = (units) => {
  const totals = new Map();

  for (const { recipients = [] } of units) {
    const unique = new Map(
      recipients.filter(({ kind }) => kind === "person").map((person) => [person.person_id, person])
    );

    for (const [id, { display_name: name }] of unique) {
      const person = totals.get(id) ?? { id, name, wins: 0 };
      person.wins += 1;
      totals.set(id, person);
    }
  }

  return [...totals.values()].sort((a, b) => b.wins - a.wins).slice(0, TOP_LIMIT);
};

const loadCannesDetails = async (id) => {
  const { slug, name } = CANNES_AWARDS[id];
  const { occurrences = [] } = await awardDbGet(`/lineages/cannes/${slug}`);

  const units = occurrences
    .flatMap((occurrence) => occurrence.units ?? [])
    .filter((unit) => unit.is_winner)
    .sort((a, b) => b.event.event_year - a.event.event_year);

  const [nominees, people] = await Promise.all([
    Promise.all(
      latestFilms(units).map(async (film) => ({
        isWinner: true,
        movie: { ...film, image: await findPoster(film) },
      }))
    ),
    Promise.all(
      topPeople(units).map(async (person) => ({ ...person, image: await findPhoto(person) }))
    ),
  ]);

  return { name, categories: [{ id, name, nominees }], people };
};

const hasEveryImage = ({ categories, people }) => {
  const [{ nominees }] = categories;
  return (
    nominees.length > 0 &&
    nominees.every(({ movie }) => movie.image !== undefined) &&
    people.every(({ image }) => image !== undefined)
  );
};

const topMovies = (categories) => {
  const totals = new Map();

  for (const { movie, isWinner } of categories.flatMap((category) => category.nominees)) {
    if (!movie) continue;
    const { id, name, image } = movie;
    const total = totals.get(id) ?? { id, name, image, nominations: 0, wins: 0 };
    total.nominations += 1;
    if (isWinner) total.wins += 1;
    totals.set(id, total);
  }

  return [...totals.values()].sort((a, b) => b.wins - a.wins).slice(0, TOP_LIMIT);
};

const loadTvdbDetails = async (id) => {
  const award = await tvdbGet(`/awards/${id}/extended`);

  const categories = await mapWithLimit(
    award.categories ?? [],
    CONCURRENCY,
    async ({ id: categoryId, name }) => {
      const { nominees } = await tvdbGet(`/awards/categories/${categoryId}/extended`);
      return { id: categoryId, name, nominees: nominees ?? [] };
    }
  );

  return { name: award.name, categories, mostAwarded: topMovies(categories) };
};

const respond = (message, load) => async (req, res) => {
  try {
    res.status(200).json(await load(req));
  } catch (error) {
    const status = error.status ?? error.response?.status;
    res.status(status === 404 ? 404 : 502).json({ error: message });
  }
};

const getAwards = respond("Failed to fetch awards", () =>
  remember("awards", () => tvdbGet("/awards"))
);

const getCannes = respond("Failed to fetch Cannes awards", () =>
  remember("cannes", () => awardDbGet("/organizations/cannes/lineages"))
);

const getAwardDetails = respond("Failed to fetch award details", ({ params: { awardId } }) => {
  if (Object.hasOwn(CANNES_AWARDS, awardId)) {
    return remember(awardId, () => loadCannesDetails(awardId), hasEveryImage);
  }

  if (!/^\d+$/.test(awardId)) {
    throw Object.assign(new Error("Award not found"), { status: 404 });
  }

  return remember(`award:${awardId}`, () => loadTvdbDetails(awardId));
});

module.exports = { getAwards, getAwardDetails, getCannes };