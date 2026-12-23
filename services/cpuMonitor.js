const { spawn } = require('child_process');
const mongoose = require('mongoose');
const si = require('systeminformation');

const restartServer = (server) => {
  console.warn('CPU threshold exceeded. Closing server and restarting...');

  server.close(async () => {
    try {
      await mongoose.disconnect();
    } catch (err) {
      console.error('Error disconnecting MongoDB during restart:', err.message);
    }

    const child = spawn(process.execPath, process.argv.slice(1), {
      cwd: process.cwd(),
      env: process.env,
      detached: true,
      stdio: 'inherit',
    });

    child.unref();
    process.exit(0);
  });

  // Fallback exit if keep-alive connections delay server.close()
  setTimeout(() => {
    process.exit(1);
  }, 5000).unref();
};

const startCpuMonitor = (server, options = {}) => {
  const threshold = Number(options.threshold ?? process.env.CPU_THRESHOLD ?? 70);
  const intervalMs = Number(options.intervalMs ?? process.env.CPU_CHECK_INTERVAL_MS ?? 5000);
  let isRestarting = false;

  const timer = setInterval(async () => {
    if (isRestarting) return;

    try {
      const load = await si.currentLoad();
      const cpuUsage = Number(load.currentLoad.toFixed(2));
      console.log(`Real-time CPU Usage: ${cpuUsage}%`);

      if (cpuUsage >= threshold) {
        isRestarting = true;
        clearInterval(timer);
        console.warn(`CPU usage (${cpuUsage}%) reached >= ${threshold}%. Triggering restart...`);
        restartServer(server);
      }
    } catch (error) {
      console.error('CPU monitor error:', error.message);
    }
  }, intervalMs);

  timer.unref();
  return timer;
};

module.exports = { startCpuMonitor };
