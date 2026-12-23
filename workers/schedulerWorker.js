const cron = require('node-cron');
const ScheduledMessage = require('../models/ScheduledMessage');
const Message = require('../models/Message');

const processDueMessages = async () => {
  const now = new Date();

  try {
    const dueJobs = await ScheduledMessage.find({
      status: 'pending',
      scheduledAt: { $lte: now },
    });

    for (const job of dueJobs) {
      const claimed = await ScheduledMessage.findOneAndUpdate(
        { _id: job._id, status: 'pending' },
        { $set: { status: 'completed', executedAt: new Date() } },
        { new: true }
      );

      if (!claimed) continue;

      try {
        await Message.create({
          message: claimed.message,
          scheduledDay: claimed.day,
          scheduledTime: claimed.time,
          scheduledFor: claimed.scheduledAt,
          insertedAt: new Date(),
        });
        console.log(`Inserted scheduled message (${claimed._id}): "${claimed.message}"`);
      } catch (insertError) {
        await ScheduledMessage.findByIdAndUpdate(claimed._id, {
          $set: { status: 'failed' },
        });
        console.error(`Failed to insert scheduled message (${claimed._id}):`, insertError.message);
      }
    }
  } catch (error) {
    console.error('Scheduler worker error:', error.message);
  }
};

const startScheduler = () => {
  const task = cron.schedule('*/10 * * * * *', processDueMessages);
  console.log('Message scheduler worker started (checking every 10 seconds).');
  return task;
};

module.exports = { startScheduler, processDueMessages };
