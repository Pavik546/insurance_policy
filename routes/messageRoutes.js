const express = require('express');
const { scheduleMessage, getMessages } = require('../controllers/messageController');

const router = express.Router();

router.post('/schedule', scheduleMessage);
router.post('/', scheduleMessage);
router.get('/', getMessages);

module.exports = router;
