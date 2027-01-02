const express = require('express');
const {protect} = require('../middleware/authMiddleware');
const {getAwards, getAwardDetails, getCannes} = require('../controllers/awardController');

const router = express.Router();

router.get("/", protect,getAwards);
router.get('/cannes',protect, getCannes);
router.get("/:awardId", protect, getAwardDetails);

module.exports = router;
