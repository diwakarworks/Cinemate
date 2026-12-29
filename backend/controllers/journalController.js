const axios = require('axios');
const asyncHandler = require('express-async-handler');
const API_KEY = process.env.GUARDIAN_API_KEY;
const BASE = 'https://content.guardianapis.com';

const getArticles = asyncHandler(async (req, res) => {
  try {
    const section = req.query.section === 'tv-and-radio' ? 'tv-and-radio' : 'film';

    const { data } = await axios.get(`${BASE}/search`, {
      params: {
        section,
        tag: section === 'film' ? '-film/bollywood' : 'culture/television',
        'show-fields': 'thumbnail,trailText,byline',
        'page-size': 13,
        'api-key': API_KEY,
      },
      timeout: 10000,
    });

    return res.status(200).json(data.response.results);
  } catch (error) {
    console.error('getArticles:', error.response?.status, error.message);
    return res.status(error.response?.status || 500).json({ message: 'Could not load articles' });
  }
});

const getArticle = asyncHandler(async (req, res) => {
  try {
    const id = String(req.query.id || '');

    if (!/^(film|tv-and-radio)\/[a-z0-9\/-]+$/i.test(id)) {
      return res.status(400).json({ message: 'Invalid article id' });
    }

    const { data } = await axios.get(`${BASE}/${id}`, {
      params: {
        'show-tags': 'keyword',
        'show-fields': 'body,thumbnail,byline',
        'show-blocks': 'body',
        'api-key': API_KEY,
      },
      timeout: 10000,
    });

    return res.status(200).json(data.response.content);
  } catch (error) {
    console.error('getArticle:', error.response?.status, error.message);
    return res.status(error.response?.status || 500).json({ message: 'Could not load article' });
  }
});

const getBackdrop = asyncHandler(async (req, res) => {
  try {
    const title = String(req.query.title || '').trim();
    const year = Number(req.query.year);
    if (!title) return res.json({ url: null });

    const { data } = await axios.get('https://api.themoviedb.org/3/search/movie', {
      params: { api_key: process.env.TMDB_API_KEY, query: title },
    });

    
    const movie = data.results.find((m) => {
      const released = Number(m.release_date?.slice(0, 4));
      return (
        m.backdrop_path &&
        m.title.toLowerCase() === title.toLowerCase() &&
        released >= year - 1 &&
        released <= year
      );
    });

    return res.status(200).json({ url: movie ? `https://image.tmdb.org/t/p/w1280${movie.backdrop_path}` : null });
  } catch (error) {
    return res.status(500).json({ url: null });
  }
});

const TMDB = 'https://api.themoviedb.org/3';

const getGallery = asyncHandler(async (req, res) => {
  try {
    const titles = String(req.query.titles || '').split('|').filter(Boolean).slice(0, 5);
    const api_key = process.env.TMDB_API_KEY;

    for (const title of titles) {
      const { data } = await axios.get(`${TMDB}/search/multi`, {
        params: { api_key, query: title },
      });

      const match = data.results.find(
        (r) =>
          (r.media_type === 'tv' || r.media_type === 'movie') &&
          (r.name || r.title).toLowerCase() === title.toLowerCase()
      );
      if (!match) continue;

      const { data: media } = await axios.get(`${TMDB}/${match.media_type}/${match.id}/images`, {
        params: { api_key, include_image_language: 'en,null' },
      });

      const images = media.backdrops
        .slice(0, 4)
        .map((i) => `https://image.tmdb.org/t/p/w780${i.file_path}`);
      if (images.length) return res.json({ images });
    }

    return res.status(200).json({ images: [] });
  } catch (error) {
    return res.status(500).json({ images: [] });
  }
});




module.exports = { getArticles, getArticle, getBackdrop, getGallery };