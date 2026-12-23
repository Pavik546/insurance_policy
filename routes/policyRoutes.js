const express = require('express');
const {
  searchPoliciesByUsername,
  getAggregatedPoliciesByUser,
} = require('../controllers/policyController');

const router = express.Router();

router.get('/search', searchPoliciesByUsername);
router.get('/search/:username', searchPoliciesByUsername);
router.get('/aggregated-by-user', getAggregatedPoliciesByUser);
router.get('/aggregate', getAggregatedPoliciesByUser);

module.exports = router;
