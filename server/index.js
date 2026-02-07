const express = require('express');
const http = require('http');
const cors = require('cors');
const morgan = require('morgan');
const { Server } = require('socket.io');
const shortid = require('shortid');

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });

app.use(cors());
app.use(require('body-parser').json());
app.use(morgan('dev'));

const port = process.env.PORT || 3000;

// Add crash handlers and startup logs for debugging
process.on('uncaughtException', (err) => {
  console.error('UNCAUGHT EXCEPTION:', err && err.stack ? err.stack : err);
});
process.on('unhandledRejection', (err) => {
  console.error('UNHANDLED REJECTION:', err && err.stack ? err.stack : err);
});
console.log('Server script starting, will bind to port', port);

// Serve static frontend from parent folder (workspace root)
const path = require('path');
app.use(express.static(path.join(__dirname, '..')));

// In-memory stores (prototype)
const users = [];
const doctors = [
  { id: 'd1', name: 'Dr. Asha Kapoor', specialty: 'General Physician', fee: 500, available: true, bio: '10 yrs experience', phone: '+919900000001' },
  { id: 'd2', name: 'Dr. Rohit Verma', specialty: 'ENT', fee: 700, available: true, bio: 'ENT specialist', phone: '+919900000002' },
  { id: 'd3', name: 'Dr. Neha Singh', specialty: 'Pediatrics', fee: 400, available: false, bio: 'Pediatrician', phone: '+919900000003' }
];
const emergencies = {};
const appointments = [];
const payments = [];

// New in-memory stores for contact & call requests (prototype)
const contactRequests = [];
const callRequests = [];

// Sample vehicles pool
const vehicles = [
  { id: 'v1', driver: 'Ram', lat: 12.9716, lon: 77.5946 },
  { id: 'v2', driver: 'Sita', lat: 12.9750, lon: 77.5990 }
];

// Auth
app.post('/auth/register', (req, res) => {
  const { mobile, password, name, email } = req.body;
  if (!mobile || !password) return res.status(422).json({ message: 'mobile & password required' });
  if (users.find(u => u.mobile === mobile || (email && u.email === email))) return res.status(409).json({ message: 'User exists' });
  const id = shortid.generate();
  const user = { id, mobile, password, name, email };
  users.push(user);
  res.json({ user: { id, name, mobile, email } });
});

app.post('/auth/login', (req, res) => {
  const { mobileOrEmail, password } = req.body;
  const user = users.find(u => u.mobile === mobileOrEmail || u.email === mobileOrEmail);
  if (!user || user.password !== password) return res.status(401).json({ message: 'Invalid credentials' });
  const token = 'token-' + user.id;
  res.json({ accessToken: token, refreshToken: 'r-' + token, user: { id: user.id, name: user.name, mobile: user.mobile } });
});

// Emergencies
app.post('/emergencies', (req, res) => {
  const id = shortid.generate();
  const { userId, location } = req.body;
  const vehicle = vehicles[Math.floor(Math.random() * vehicles.length)];
  const emerg = { id, userId, location, status: 'dispatched', vehicle: { id: vehicle.id, driver: vehicle.driver, lat: vehicle.lat, lon: vehicle.lon, eta: 7 } };
  emergencies[id] = emerg;

  // start simulated location updates for this emergency
  let step = 0;
  const intv = setInterval(() => {
    step++;
    // small random walk toward user's location
    const dx = (location.lat - emerg.vehicle.lat) * 0.1;
    const dy = (location.lon - emerg.vehicle.lon) * 0.1;
    emerg.vehicle.lat += dx + (Math.random() - 0.5) * 0.001;
    emerg.vehicle.lon += dy + (Math.random() - 0.5) * 0.001;
    emerg.vehicle.eta = Math.max(0, emerg.vehicle.eta - 1);
    io.to(id).emit('vehicleLocation', { emergencyId: id, vehicleId: emerg.vehicle.id, driver: emerg.vehicle.driver, lat: emerg.vehicle.lat, lon: emerg.vehicle.lon, eta: emerg.vehicle.eta, status: emerg.status });
    if (step > 12) {
      emerg.status = 'arrived';
      io.to(id).emit('vehicleLocation', { emergencyId: id, vehicleId: emerg.vehicle.id, driver: emerg.vehicle.driver, lat: emerg.vehicle.lat, lon: emerg.vehicle.lon, eta: 0, status: 'arrived' });
      clearInterval(intv);
    }
  }, 3000);
  emerg._intv = intv;

  res.json({ emergencyId: id, status: emerg.status, vehicle: emerg.vehicle });
});

app.post('/emergencies/:id/close', (req, res) => {
  const id = req.params.id;
  const e = emergencies[id];
  if (!e) return res.status(404).json({ message: 'Not found' });
  e.status = 'closed';
  if (e._intv) clearInterval(e._intv);
  io.to(id).emit('vehicleLocation', { emergencyId: id, status: 'closed' });
  res.json({ ok: true });
});

app.get('/emergencies/:id/status', (req, res) => {
  const e = emergencies[req.params.id];
  if (!e) return res.status(404).json({ message: 'Not found' });
  res.json(e);
});

// Doctors
app.get('/doctors', (req, res) => {
  const q = (req.query.query || '').toLowerCase();
  if (!q) return res.json(doctors);
  const filtered = doctors.filter(d => d.name.toLowerCase().includes(q) || d.specialty.toLowerCase().includes(q) || q.includes('fever') && d.specialty.toLowerCase().includes('general'));
  res.json(filtered);
});

app.get('/doctors/:id', (req, res) => {
  const d = doctors.find(x => x.id === req.params.id);
  if (!d) return res.status(404).json({ message: 'Not found' });
  res.json(d);
});

// Contact requests (submitted by users when no matching symptoms / they want doctors to contact them)
app.post('/contact-requests', (req, res) => {
  const { issue, description, userId, contact } = req.body;
  const id = shortid.generate();
  const item = { id, issue, description, userId: userId || 'guest', contact: contact || null, at: new Date().toISOString() };
  contactRequests.push(item);
  res.json(item);
});
app.get('/contact-requests', (req, res) => res.json(contactRequests));

// Call requests - prototype: register that a user requested to call a doctor and return the doctor's phone number
app.post('/call-requests', (req, res) => {
  const { doctorId, userId } = req.body;
  const d = doctors.find(x => x.id === doctorId);
  if (!d) return res.status(404).json({ message: 'Doctor not found' });
  const id = shortid.generate();
  const call = { id, doctorId: d.id, doctorPhone: d.phone || null, userId: userId || 'guest', at: new Date().toISOString() };
  callRequests.push(call);
  res.json(call);
});

app.get('/call-requests', (req, res) => res.json(callRequests));

// Appointments
app.post('/appointments', (req, res) => {
  const { userId, doctorId, mode, scheduledAt, amount } = req.body;
  const id = shortid.generate();
  const ap = { id, userId, doctorId, mode, scheduledAt, amount, status: 'confirmed' };
  appointments.push(ap);
  res.json(ap);
});

// Payments
app.post('/payments', (req, res) => {
  const { userId, appointmentId, amount } = req.body;
  const id = shortid.generate();
  const p = { id, userId, appointmentId, amount, status: 'paid', receiptUrl: `/receipts/${id}.pdf` };
  payments.push(p);
  res.json(p);
});

// Feedback
app.post('/feedback', (req, res) => {
  // just accept for prototype
  res.json({ ok: true });
});

// Orders, reports and subscriptions (light)
app.post('/orders', (req, res) => { res.json({ ok: true, id: shortid.generate() }); });
app.post('/reports', (req, res) => { res.json({ ok: true, id: shortid.generate() }); });
app.get('/subscriptions/plans', (req, res) => { res.json([{ id: 'p1', name: 'Plan 1', features: ['Ads Free'] }, { id: 'p2', name: 'Plan 2', features: ['Ads Free', 'No GST'] }]); });

// Debug endpoints (development only)
app.get('/_debug/users', (req, res) => {
  res.json(users);
});
app.post('/_debug/reset', (req, res) => {
  users.length = 0;
  emergencies = {};
  appointments.length = 0;
  payments.length = 0;
  res.json({ ok: true });
});

// Socket.io: subscribe to emergency room
io.on('connection', (socket) => {
  socket.on('subscribeToEmergency', ({ emergencyId }) => {
    socket.join(emergencyId);
    // immediately emit current status if exists
    const e = emergencies[emergencyId];
    if (e) {
      socket.emit('vehicleLocation', { emergencyId, vehicleId: e.vehicle.id, driver: e.vehicle.driver, lat: e.vehicle.lat, lon: e.vehicle.lon, eta: e.vehicle.eta, status: e.status });
    }
  });
});

// Serve a download page and APK for Android sideloading (prototype)
app.get('/download', (req, res) => {
  res.sendFile(path.join(__dirname, 'download-page.html'));
});

app.get('/downloads/HealthCarePlus.apk', (req, res) => {
  const file = path.join(__dirname, 'downloads', 'HealthCarePlus.apk');
  res.setHeader('Content-Type', 'application/vnd.android.package-archive');
  res.setHeader('Content-Disposition', 'attachment; filename="HealthCarePlus.apk"');
  res.sendFile(file, (err) => {
    if (err) {
      console.error('Error sending APK:', err);
      res.status(404).send('APK not found');
    }
  });
});

server.listen(port, () => console.log(`Server running at http://localhost:${port}`));