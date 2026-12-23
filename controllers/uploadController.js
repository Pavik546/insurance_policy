const path = require('path');
const { Worker } = require('worker_threads');

const uploadFile = (req, res) => {
  if (!req.file) {
    return res.status(400).json({
      success: false,
      message: 'Please upload an XLSX or CSV file using the "file" field.',
    });
  }

  const workerPath = path.join(__dirname, '../workers/importWorker.js');
  const worker = new Worker(workerPath, {
    workerData: {
      filePath: req.file.path,
      mongoUri: process.env.MONGO_URI,
    },
  });

  let responded = false;

  worker.on('message', (result) => {
    if (responded) return;
    responded = true;

    if (result.success) {
      return res.status(200).json({
        success: true,
        message: 'File processed and data uploaded to MongoDB successfully.',
        summary: result.summary,
      });
    }

    return res.status(500).json({
      success: false,
      message: 'Failed to process uploaded file.',
      error: result.error,
    });
  });

  worker.on('error', (error) => {
    if (responded) return;
    responded = true;
    return res.status(500).json({
      success: false,
      message: 'Worker thread encountered an error.',
      error: error.message,
    });
  });

  worker.on('exit', (code) => {
    if (!responded && code !== 0) {
      responded = true;
      res.status(500).json({
        success: false,
        message: `Worker stopped with exit code ${code}`,
      });
    }
  });
};

module.exports = { uploadFile };
