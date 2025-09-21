const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const fs = require('fs');
const crypto = require('crypto');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

const PORT = process.env.PORT || 3000;

// Serve static files
app.use(express.static(path.join(__dirname, 'public')));

let history = []; // {timestamp_final: ISO, minuteKey: 'YYYY-MM-DDTHH:MM', intermediate, final}

function getSystemEntropyBytes(n) {
  // Best-effort: read from /dev/urandom (available on Linux). If not available, fallback to crypto.randomBytes.
  try {
    return fs.readFileSync('/dev/urandom', {encoding: null}).slice(0, n);
  } catch (e) {
    return crypto.randomBytes(n);
  }
}

function combinedRandomDigit() {
  // Combine crypto.randomInt (CSPRNG) with system entropy bytes to produce a 0-9 digit.
  const cs = crypto.randomInt(0, 10); // 0-9
  const sys = getSystemEntropyBytes(4);
  // XOR the 32-bit integer from sys with cs, then mod 10
  const sysInt = sys.readUInt32LE(0);
  const combined = (sysInt ^ cs) % 10;
  return Math.abs(combined);
}

function generateForMinute(minDate) {
  // Generate intermediate and final numbers for the given minute key
  const intermediate = combinedRandomDigit();
  const final = combinedRandomDigit();
  const record = {
    minute: minDate.toISOString().slice(0,16), // YYYY-MM-DDTHH:MM
    intermediate,
    final,
    generatedAt_intermediate: new Date().toISOString(),
    generatedAt_final: new Date().toISOString()
  };
  // Push to history and trim to last 100 entries
  history.unshift(record);
  if (history.length > 1000) history.pop();
  return record;
}

// Emit current state to clients
function emitState() {
  io.emit('state', {
    now: new Date().toISOString(),
    history
  });
}

io.on('connection', (socket) => {
  console.log('Client connected', socket.id);
  // Send initial state
  socket.emit('state', { now: new Date().toISOString(), history });
});

server.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});

// Scheduler: on launch, immediately prepare current minute and set timers so that:
// - At second 35 of each minute, emit intermediate result for that minute
// - At second 00 of each minute, emit final result for that minute
// Ensure the first run happens immediately (per user request) with current minute's intermediate if within time
function scheduleLoop() {
  setInterval(() => {
    const now = new Date();
    const sec = now.getUTCSeconds(); // Use UTC to avoid timezone surprises; client displays local time
    const minuteKey = new Date(now);
    minuteKey.setUTCSeconds(0,0);

    // If it's exactly second 35 -> intermediate
    if (sec === 35) {
      const rec = generateForMinute(minuteKey);
      io.emit('intermediate', { minute: rec.minute, value: rec.intermediate, when: new Date().toISOString() });
      emitState();
      console.log('Emitted intermediate', rec.minute, rec.intermediate);
    }

    // If it's exactly second 0 -> final
    if (sec === 0) {
      const rec = generateForMinute(minuteKey);
      io.emit('final', { minute: rec.minute, value: rec.final, when: new Date().toISOString() });
      emitState();
      console.log('Emitted final', rec.minute, rec.final);
    }
  }, 1000);
}

// To satisfy "first big run immediately", generate current minute's intermediate (if not yet present) and final if near 0.
// We'll generate an initial record immediately on startup and emit both intermediate and final for current minute,
// marking the timestamps appropriately; clients will display them as current history.
(function initialRun() {
  const now = new Date();
  const minuteKey = new Date(now);
  minuteKey.setUTCSeconds(0,0);
  const rec = generateForMinute(minuteKey);
  io.emit('intermediate', { minute: rec.minute, value: rec.intermediate, when: new Date().toISOString() });
  io.emit('final', { minute: rec.minute, value: rec.final, when: new Date().toISOString() });
  emitState();
  console.log('Initial run emitted for minute', rec.minute);
  // Start scheduler after initial run
  scheduleLoop();
})();
