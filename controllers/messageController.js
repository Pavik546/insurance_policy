const ScheduledMessage = require('../models/ScheduledMessage');
const Message = require('../models/Message');

const WEEKDAYS = {
  sunday: 0,
  sun: 0,
  monday: 1,
  mon: 1,
  tuesday: 2,
  tue: 2,
  wednesday: 3,
  wed: 3,
  thursday: 4,
  thu: 4,
  friday: 5,
  fri: 5,
  saturday: 6,
  sat: 6,
};

const parseTimeString = (timeStr) => {
  const match = String(timeStr)
    .trim()
    .match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?$/i);
  if (!match) return null;

  let hours = Number(match[1]);
  const minutes = Number(match[2]);
  const seconds = match[3] ? Number(match[3]) : 0;
  const meridiem = match[4] ? match[4].toUpperCase() : null;

  if (minutes < 0 || minutes > 59 || seconds < 0 || seconds > 59) return null;

  if (meridiem) {
    if (hours < 1 || hours > 12) return null;
    if (meridiem === 'PM' && hours !== 12) hours += 12;
    if (meridiem === 'AM' && hours === 12) hours = 0;
  } else if (hours < 0 || hours > 23) {
    return null;
  }

  return { hours, minutes, seconds };
};

const computeScheduledDate = (dayStr, timeStr) => {
  const parsedTime = parseTimeString(timeStr);
  if (!parsedTime) {
    throw new Error('Invalid time format. Use "HH:mm", "HH:mm:ss", or "hh:mm AM/PM".');
  }

  const normalizedDay = String(dayStr).trim().toLowerCase();
  const { hours, minutes, seconds } = parsedTime;

  if (Object.prototype.hasOwnProperty.call(WEEKDAYS, normalizedDay)) {
    const targetDay = WEEKDAYS[normalizedDay];
    const now = new Date();
    const candidate = new Date(now);
    const diff = (targetDay - now.getDay() + 7) % 7;
    candidate.setDate(now.getDate() + diff);
    candidate.setHours(hours, minutes, seconds, 0);

    if (candidate <= now) {
      candidate.setDate(candidate.getDate() + 7);
    }
    return candidate;
  }

  const ymdMatch = String(dayStr).trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  let targetDate;
  if (ymdMatch) {
    targetDate = new Date(
      Number(ymdMatch[1]),
      Number(ymdMatch[2]) - 1,
      Number(ymdMatch[3]),
      hours,
      minutes,
      seconds,
      0
    );
  } else {
    targetDate = new Date(dayStr);
    if (Number.isNaN(targetDate.getTime())) {
      throw new Error('Invalid day format. Use "YYYY-MM-DD" or a weekday name (e.g., "Monday").');
    }
    targetDate.setHours(hours, minutes, seconds, 0);
  }

  if (targetDate <= new Date()) {
    throw new Error('Scheduled day and time must be in the future.');
  }

  return targetDate;
};

const scheduleMessage = async (req, res) => {
  try {
    const { message, day, time } = req.body;

    if (!message || !day || !time) {
      return res.status(400).json({
        success: false,
        message: 'Please provide "message", "day", and "time" in the request body.',
      });
    }

    const scheduledAt = computeScheduledDate(day, time);

    const scheduledJob = await ScheduledMessage.create({
      message: String(message).trim(),
      day: String(day).trim(),
      time: String(time).trim(),
      scheduledAt,
    });

    return res.status(201).json({
      success: true,
      message: 'Message scheduled successfully.',
      data: scheduledJob,
    });
  } catch (error) {
    return res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

const getMessages = async (req, res) => {
  try {
    const messages = await Message.find().sort({ insertedAt: -1 });
    return res.status(200).json({
      success: true,
      count: messages.length,
      data: messages,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Failed to fetch messages.',
      error: error.message,
    });
  }
};

module.exports = { scheduleMessage, getMessages };
