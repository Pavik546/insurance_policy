const mongoose = require('mongoose');

const messageSchema = new mongoose.Schema(
  {
    message: {
      type: String,
      required: true,
      trim: true,
    },
    scheduledDay: {
      type: String,
      trim: true,
    },
    scheduledTime: {
      type: String,
      trim: true,
    },
    scheduledFor: {
      type: Date,
    },
    insertedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Message', messageSchema);
