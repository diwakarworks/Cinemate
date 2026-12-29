const express = require('express');
const router = express.Router();
const { getArticles, getArticle, getBackdrop, getGallery} = require('../controllers/journalController');

router.get('/', getArticles);
router.get('/article', getArticle);
router.get('/backdrop', getBackdrop);
router.get('/gallery', getGallery);


module.exports = router;