require('dotenv').config();
const express = require('express');
const session = require('express-session');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const bcrypt = require('bcryptjs');
const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = path.join(__dirname, 'data');
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
const db = new Database(path.join(DATA_DIR, 'salon.db'));
db.pragma('journal_mode = WAL'); db.pragma('foreign_keys = ON');
db.exec(`
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS employees (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, role TEXT DEFAULT 'Stylist', active INTEGER DEFAULT 1, schedule_json TEXT NOT NULL DEFAULT '{}');
CREATE TABLE IF NOT EXISTS employee_leaves (id INTEGER PRIMARY KEY AUTOINCREMENT, employee_id INTEGER NOT NULL, leave_date TEXT NOT NULL, note TEXT DEFAULT '', FOREIGN KEY(employee_id) REFERENCES employees(id) ON DELETE CASCADE, UNIQUE(employee_id,leave_date));
CREATE TABLE IF NOT EXISTS appointments (id INTEGER PRIMARY KEY AUTOINCREMENT, customer_name TEXT NOT NULL, phone TEXT NOT NULL, email TEXT, service TEXT NOT NULL, employee_id INTEGER, appointment_date TEXT NOT NULL, start_time TEXT NOT NULL, end_time TEXT NOT NULL, notes TEXT, status TEXT NOT NULL DEFAULT 'Booked', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY(employee_id) REFERENCES employees(id) ON DELETE SET NULL);
CREATE INDEX IF NOT EXISTS idx_appointments_slot ON appointments(appointment_date,start_time,status);
`);
// Safe migrations for an earlier starter database.
const employeeColumns = db.prepare('PRAGMA table_info(employees)').all().map(c => c.name);
if (!employeeColumns.includes('schedule_json')) db.exec("ALTER TABLE employees ADD COLUMN schedule_json TEXT NOT NULL DEFAULT '{}'");
const dayDefaults = {
    0: { enabled: false, openTime: '09:00', closeTime: '18:00', maxPerSlot: 7 },
    1: { enabled: true, openTime: '09:00', closeTime: '18:00', maxPerSlot: 7 },
    2: { enabled: true, openTime: '09:00', closeTime: '18:00', maxPerSlot: 7 },
    3: { enabled: true, openTime: '09:00', closeTime: '18:00', maxPerSlot: 7 },
    4: { enabled: true, openTime: '09:00', closeTime: '18:00', maxPerSlot: 7 },
    5: { enabled: true, openTime: '09:00', closeTime: '18:00', maxPerSlot: 7 },
    6: { enabled: true, openTime: '09:00', closeTime: '18:00', maxPerSlot: 7 }
};
const defaults = {
    salonName: process.env.SALON_NAME || 'C & C Unisex Hair Design', openTime: '09:00', closeTime: '18:00', slotMinutes: '45', maxPerSlot: '7', employeesCount: '3', workingDays: '1,2,3,4,5,6', services: JSON.stringify(['Haircut', 'Hair Wash', 'Hair Styling', 'Hair Colour', 'Beard Trim']), daySchedule: JSON.stringify(dayDefaults)
};

const insertSetting = db.prepare('INSERT OR IGNORE INTO settings(key,value) VALUES(?,?)');
for (const [k, v] of Object.entries(defaults)) insertSetting.run(k, v);

const getSettings = () => Object.fromEntries(db.prepare('SELECT key,value FROM settings').all().map(x => [x.key, x.value]));

const setSetting = db.prepare('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value');

const defaultEmployeeSchedule = () => Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map(d => [d, { enabled: d !== 0, openTime: '09:00', closeTime: '18:00' }]));

if (db.prepare('SELECT COUNT(*) n FROM employees').get().n === 0) {
    const add = db.prepare('INSERT INTO employees(name,role,schedule_json) VALUES(?,?,?)');['Stylist 1', 'Stylist 2', 'Stylist 3'].forEach(n => add.run(n, 'Hair Stylist', JSON.stringify(defaultEmployeeSchedule())));
}

// Upgrade legacy employees with a sensible Mon-Sat schedule.

for (const e of db.prepare("SELECT id,schedule_json FROM employees WHERE schedule_json='{}'").all()) db.prepare('UPDATE employees SET schedule_json=? WHERE id=?').run(JSON.stringify(defaultEmployeeSchedule()), e.id);

const adminUser = process.env.ADMIN_USERNAME;
const adminPassword = process.env.ADMIN_PASSWORD;
if (!adminUser || !adminPassword) {
    throw new Error('ADMIN_USERNAME and ADMIN_PASSWORD must be configured in .env');
}
const adminHash = bcrypt.hashSync(process.env.ADMIN_PASSWORD, 10);

app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: '100kb' }));
app.use(express.urlencoded({ extended: false }));
app.use(session({ secret: process.env.SESSION_SECRET || 'development-secret-change-me', resave: false, saveUninitialized: false, cookie: { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', maxAge: 8 * 60 * 60 * 1000 } }));
app.use(express.static(path.join(__dirname, 'public')));
app.use('/js', express.static(path.join(__dirname, 'Js')));
app.use('/img', express.static(path.join(__dirname, 'src', 'img')));

const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: true, legacyHeaders: false });

const requireAdmin = (req, res, next) => req.session.isAdmin ? next() : res.status(401).json({ error: 'Please sign in as admin.' });

const dateValid = s => /^\d{4}-\d{2}-\d{2}$/.test(s || '') && !Number.isNaN(Date.parse(s + 'T00:00:00'));

const timeValid = s => /^([01]\d|2[0-3]):[0-5]\d$/.test(s || '');

const timeToMins = t => {
    const [h, m] = t.split(':').map(Number); return h * 60 + m
};
const minsToTime = n => `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`;

const salonDay = (date, s) => {
    const day = new Date(date + 'T12:00:00').getDay();
    const sch = JSON.parse(s.daySchedule || '{}'); return sch[day] || { enabled: false, openTime: s.openTime, closeTime: s.closeTime, maxPerSlot: Number(s.maxPerSlot) || 7 };
};
const employeeSchedule = e => {
    try {
        return JSON.parse(e.schedule_json || '{}')
    } catch {
        return {}
    }
};

const employeeWorks = (e, date, start, end) => {
    const d = new Date(date + 'T12:00:00').getDay(), x = employeeSchedule(e)[d]; if (!x?.enabled) return false; return timeToMins(start) >= timeToMins(x.openTime) && timeToMins(end) <= timeToMins(x.closeTime);
};

const getEmployees = db.prepare('SELECT * FROM employees WHERE active=1 ORDER BY name');

const getBusyIds = (date, start) => new Set(db.prepare("SELECT employee_id FROM appointments WHERE appointment_date=? AND start_time=? AND status!='Cancelled' AND employee_id IS NOT NULL").all(date, start).map(x => x.employee_id));

const isOnLeave = db.prepare('SELECT 1 FROM employee_leaves WHERE employee_id=? AND leave_date=?');

const freeEmployees = (date, start, end) => {
    const busy = getBusyIds(date, start);
    return getEmployees.all().filter(e => !busy.has(e.id) && !isOnLeave.get(e.id, date) && employeeWorks(e, date, start, end));
};


app.get('/api/public-config', (req, res) => {
    const s = getSettings(); res.json({
        salonName: s.salonName, services: JSON.parse(s.services), slotMinutes: 45, employees: getEmployees.all().map(e => ({ id: e.id, name: e.name, role: e.role }))
    });
});

app.get('/api/availability', (req, res) => {
    const { date, employeeId } = req.query;
    if (!dateValid(date)) return res.status(400).json({ error: 'Choose a valid date.' });
    const s = getSettings(), d = salonDay(date, s); if (!d.enabled) return res.json({ date, slots: [], closed: true });
    const duration = 45, open = timeToMins(d.openTime), close = timeToMins(d.closeTime), cap = Math.max(1, Number(d.maxPerSlot) || 7), slots = [];
    for (let t = open; t + duration <= close; t += duration) {
        const start = minsToTime(t), end = minsToTime(t + duration), free = freeEmployees(date, start, end), eligible = employeeId && employeeId !== 'any' ? free.filter(e => e.id === Number(employeeId)) : free;
        const capacity = Math.min(cap, eligible.length); slots.push({ time: start, booked: Math.max(0, Math.min(cap, getBusyIds(date, start).size)), capacity, remaining: capacity, available: capacity > 0 });
    } res.json({ date, slots, closed: false });
});

const insertAppointment = db.prepare(`INSERT INTO appointments(customer_name,phone,email,service,employee_id,appointment_date,start_time,end_time,notes) VALUES(@customer_name,@phone,@email,@service,@employee_id,@appointment_date,@start_time,@end_time,@notes)`);

const createBooking = db.transaction(data => {
    const free = freeEmployees(data.appointment_date, data.start_time, data.end_time);
    const employee = data.preferred_employee_id ? free.find(e => e.id === data.preferred_employee_id) : free[0];
    if (!employee) return { full: true };
    const id = insertAppointment.run({ ...data, employee_id: employee.id }).lastInsertRowid;
    return { id, employeeName: employee.name };
});

app.post('/api/appointments', (req, res) => {
    const b = req.body || {}, customerName = String(b.customerName || '').trim(),
        phone = String(b.phone || '').trim(),
        email = String(b.email || '').trim(),
        service = String(b.service || '').trim(),
        date = b.date, time = b.time,
        preferred = b.employeeId && b.employeeId !== 'any' ? Number(b.employeeId) : null;
    if (!customerName || !phone || !service || !dateValid(date) || !timeValid(time)) return res.status(400).json({ error: 'Please complete all required booking details.' });
    const s = getSettings(), day = salonDay(date, s);
    if (!day.enabled) return res.status(400).json({ error: 'The salon is closed on this date.' });
    if (!JSON.parse(s.services).includes(service)) return res.status(400).json({ error: 'Please select a valid service.' });
    const start = timeToMins(time),
        open = timeToMins(day.openTime),
        close = timeToMins(day.closeTime);
    if (start < open || start + 45 > close || (start - open) % 45 !== 0) return res.status(400).json({ error: 'That appointment time is not available.' });
    if (preferred && !db.prepare('SELECT id FROM employees WHERE id=? AND active=1').get(preferred)) return res.status(400).json({ error: 'Please select an active stylist.' });

    const result = createBooking({ customer_name: customerName, phone, email, service, preferred_employee_id: preferred, appointment_date: date, start_time: time, end_time: minsToTime(start + 45), notes: String(b.notes || '').trim().slice(0, 1000) });

    if (result.full) return res.status(409).json({ error: 'Sorry, no stylist is available for this time. Please choose another time.' });
    res.status(201).json({ message: `Appointment booked successfully! Your stylist is ${result.employeeName}.`, bookingId: result.id, employeeName: result.employeeName });
});


app.post('/api/admin/login', loginLimiter, (req, res) => {
    const { username, password } = req.body || {};
    if (username !== adminUser || !bcrypt.compareSync(password || '', adminHash)) return res.status(401).json({ error: 'Incorrect username or password.' });
    req.session.isAdmin = true; res.json({ message: 'Signed in.' });
});

app.post('/api/admin/logout', requireAdmin, (req, res) => req.session.destroy(() => res.json({ message: 'Signed out.' })));
app.get('/api/admin/me', (req, res) => res.json({ authenticated: !!req.session.isAdmin }));

app.get('/api/admin/overview', requireAdmin, (req, res) => {
    const today = new Date().toLocaleDateString('en-CA');
    const total = db.prepare("SELECT COUNT(*) n FROM appointments WHERE appointment_date=? AND status!='Cancelled'").get(today).n;
    const upcoming = db.prepare('SELECT a.*,e.name employee_name FROM appointments a LEFT JOIN employees e ON e.id=a.employee_id WHERE a.appointment_date>=? ORDER BY a.appointment_date,a.start_time LIMIT 200').all(today);
    res.json({ today, total, appointments: upcoming, employees: db.prepare('SELECT * FROM employees ORDER BY active DESC,name').all(), settings: getSettings(), leaves: db.prepare('SELECT l.*,e.name employee_name FROM employee_leaves l JOIN employees e ON e.id=l.employee_id WHERE l.leave_date>=? ORDER BY l.leave_date LIMIT 100').all(today) });
});

app.put('/api/admin/settings', requireAdmin, (req, res) => {
    const b = req.body || {}, open = b.openTime, close = b.closeTime, cap = Number(b.maxPerSlot), days = b.workingDays;
    if (!timeValid(open) || !timeValid(close) || timeToMins(open) >= timeToMins(close) || !Number.isInteger(cap) || cap < 1 || cap > 100 || !Array.isArray(days) || days.some(d => !Number.isInteger(d) || d < 0 || d > 6) || !b.daySchedule || Object.keys(b.daySchedule).length !== 7) return res.status(400).json({ error: 'Please check the working hours, capacity and daily schedule.' });
    for (let d = 0; d < 7; d++) {
        const x = b.daySchedule[d];
        if (!x || typeof x.enabled !== 'boolean' || !timeValid(x.openTime) || !timeValid(x.closeTime) || timeToMins(x.openTime) >= timeToMins(x.closeTime) || !Number.isInteger(Number(x.maxPerSlot)) || Number(x.maxPerSlot) < 1 || Number(x.maxPerSlot) > 100) return res.status(400).json({ error: 'Check each day schedule and capacity.' });
    } setSetting.run('salonName', String(b.salonName || 'Style Studio').trim().slice(0, 80)); setSetting.run('openTime', open); setSetting.run('closeTime', close); setSetting.run('maxPerSlot', String(cap)); setSetting.run('employeesCount', String(getEmployees.all().length));
    setSetting.run('workingDays', [...new Set(days)].sort().join(',')); setSetting.run('daySchedule', JSON.stringify(b.daySchedule));
    res.json({ message: 'Settings saved.', settings: getSettings() });
});

app.post('/api/admin/employees', requireAdmin, (req, res) => {
    const name = String(req.body.name || '').trim(), role = String(req.body.role || 'Stylist').trim(), workdays = Array.isArray(req.body.workdays) ? req.body.workdays.map(Number) : [1, 2, 3, 4, 5, 6], openTime = req.body.openTime || '09:00', closeTime = req.body.closeTime || '18:00';
    if (!name || !timeValid(openTime) || !timeValid(closeTime) || timeToMins(openTime) >= timeToMins(closeTime) || workdays.some(d => !Number.isInteger(d) || d < 0 || d > 6)) return res.status(400).json({ error: 'Enter a name, valid working hours and working days.' });
    const schedule = Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map(d => [d, { enabled: workdays.includes(d), openTime, closeTime }]));
    const r = db.prepare('INSERT INTO employees(name,role,schedule_json) VALUES(?,?,?)').run(name.slice(0, 80), role.slice(0, 80), JSON.stringify(schedule));

    setSetting.run('employeesCount', String(db.prepare('SELECT COUNT(*) n FROM employees WHERE active=1').get().n));
    res.status(201).json({ id: r.lastInsertRowid, name, role, active: 1, schedule_json: JSON.stringify(schedule) });
});

app.patch('/api/admin/employees/:id', requireAdmin, (req, res) => {
    const id = Number(req.params.id), active = req.body.active ? 1 : 0;
    const r = db.prepare('UPDATE employees SET active=? WHERE id=?').run(active, id); if (!r.changes) return res.status(404).json({ error: 'Employee not found.' }); setSetting.run('employeesCount', String(db.prepare('SELECT COUNT(*) n FROM employees WHERE active=1').get().n));
    res.json({ message: 'Employee updated.' });
});

app.post('/api/admin/leaves', requireAdmin, (req, res) => {
    const employeeId = Number(req.body.employeeId), date = req.body.date, note = String(req.body.note || '').slice(0, 200);
    if (!Number.isInteger(employeeId) || !dateValid(date) || !db.prepare('SELECT id FROM employees WHERE id=?').get(employeeId)) return res.status(400).json({ error: 'Select an employee and a valid leave date.' });
    try {
        db.prepare('INSERT INTO employee_leaves(employee_id,leave_date,note) VALUES(?,?,?)').run(employeeId, date, note);
        res.status(201).json({ message: 'Employee leave added.' });
    } catch { res.status(409).json({ error: 'Leave is already recorded for this employee and date.' }); }
});

app.delete('/api/admin/leaves/:id', requireAdmin, (req, res) => {
    db.prepare('DELETE FROM employee_leaves WHERE id=?').run(Number(req.params.id));
    res.json({ message: 'Leave removed.' });
});

app.patch('/api/admin/appointments/:id', requireAdmin, (req, res) => {
    const allowed = ['Booked', 'Confirmed', 'Completed', 'Cancelled'], status = req.body.status;
    if (!allowed.includes(status)) return res.status(400).json({ error: 'Invalid appointment status.' });
    const r = db.prepare('UPDATE appointments SET status=? WHERE id=?').run(status, Number(req.params.id));
    if (!r.changes) return res.status(404).json({ error: 'Appointment not found.' });
    res.json({ message: 'Appointment updated.' });
});

app.get('/api/admin/appointments', requireAdmin, (req, res) => {
    const { date } = req.query;
    res.json(date && dateValid(date) ? db.prepare('SELECT a.*,e.name employee_name FROM appointments a LEFT JOIN employees e ON e.id=a.employee_id WHERE a.appointment_date=? ORDER BY a.start_time').all(date) : db.prepare('SELECT a.*,e.name employee_name FROM appointments a LEFT JOIN employees e ON e.id=a.employee_id ORDER BY a.appointment_date DESC,a.start_time DESC LIMIT 300').all());
});

app.get('/admin', (req, res) => res.sendFile(path.join(__dirname, 'public', 'Admin/admin.html')));

app.listen(PORT, () => console.log(`Salon website running at http://localhost:${PORT}`));
