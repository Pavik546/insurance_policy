const express = require('express');
const upload = require('../middleware/upload');
const { uploadFile } = require('../controllers/uploadController');

const router = express.Router();

router.post('/', (req, res, next) => {
  upload.single('file')(req, res, (err) => {
    if (err) {
      return res.status(400).json({
        success: false,
        message: err.message,
      });
    }
    return uploadFile(req, res, next);
  });
});

module.exports = router;
