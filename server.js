require('dotenv').config();
const express = require('express');
const cors = require('cors');
const connectDB = require('./config/db');
const uploadRoutes = require('./routes/uploadRoutes');
const policyRoutes = require('./routes/policyRoutes');
const messageRoutes = require('./routes/messageRoutes');
const { startCpuMonitor } = require('./services/cpuMonitor');
const { startScheduler } = require('./workers/schedulerWorker');

const Agent = require('./models/Agent');
const User = require('./models/User');
const UserAccount = require('./models/UserAccount');
const LOB = require('./models/LOB');
const Carrier = require('./models/Carrier');
const Policy = require('./models/Policy');
const ScheduledMessage = require('./models/ScheduledMessage');
const Message = require('./models/Message');

const app = express();

app.use(cors());
app.use(express.json());

app.get('/', (req, res) => {
  res.json({ message: 'Insurance Policy API is running' });
});

app.use('/api/upload', uploadRoutes);
app.use('/api/policies', policyRoutes);
app.use('/api/messages', messageRoutes);

const initCollections = async () => {
  const models = [Agent, User, UserAccount, LOB, Carrier, Policy, ScheduledMessage, Message];
  await Promise.all(models.map((Model) => Model.createCollection()));
  console.log('All 6 MongoDB collections are ready.');
};

const PORT = process.env.PORT || 5000;

connectDB()
  .then(initCollections)
  .then(() => {
    const server = app.listen(PORT, () => {
      console.log(`Server running on port ${PORT}`);
    });
    startCpuMonitor(server, { threshold: 70, intervalMs: 5000 });
    startScheduler();
  });
