const express = require('express');
const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = 8080;

const dataDir = path.join(__dirname, 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir);
}

const db = new Database(path.join(dataDir, 'carwash.db'));

db.exec(`
  CREATE TABLE IF NOT EXISTS services (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name_th TEXT NOT NULL,
    name_en TEXT NOT NULL,
    name_zh TEXT NOT NULL,
    price INTEGER NOT NULL,
    duration INTEGER DEFAULT 30,
    image_url TEXT NOT NULL,
    desc_th TEXT,
    desc_en TEXT,
    desc_zh TEXT
  );

  CREATE TABLE IF NOT EXISTS bookings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    queue_code TEXT UNIQUE NOT NULL,
    customer_name TEXT NOT NULL,
    phone TEXT NOT NULL,
    license_plate TEXT NOT NULL,
    car_model TEXT,
    service_id INTEGER NOT NULL,
    booking_date TEXT NOT NULL,
    booking_time TEXT NOT NULL,
    status TEXT DEFAULT 'waiting',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (service_id) REFERENCES services(id)
  );
`);

const countServices = db.prepare('SELECT COUNT(*) as count FROM services').get();
if (countServices.count === 0) {
  const ins = db.prepare(`
    INSERT INTO services (name_th, name_en, name_zh, price, duration, image_url, desc_th, desc_en, desc_zh)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  ins.run(
    'ล้างรถภายนอก', 'Exterior Wash', '外部清洗',
    80, 25,
    'https://images.unsplash.com/photo-1520340356584-f9917d1eea6f?auto=format&fit=crop&w=800&q=80',
    'ล้างสี ฉีดโฟม ล้างล้อและซุ้มล้อ เป่าแห้งสะอาดเงางาม',
    'Foam wash, wheel & fender cleaning, microfiber dry.',
    '泡沫洗车、轮毂与挡泥板清洁、超细纤维擦干。'
  );
  ins.run(
    'ล้างรถ + ดูดฝุ่น', 'Wash + Vacuum', '洗车 + 吸尘',
    150, 40,
    'https://images.unsplash.com/photo-1601362840469-51e4d8d58785?auto=format&fit=crop&w=800&q=80',
    'ล้างสีภายนอก ดูดฝุ่นภายในห้องโดยสาร เช็ดคอนโซลและเบาะ',
    'Exterior foam wash, full interior vacuum, dashboard wipe.',
    '外部泡沫清洗、全车内部吸尘、仪表盘擦拭。'
  );
  ins.run(
    'ล้างรถ Premium', 'Premium Wash', '尊享精洗',
    250, 60,
    'https://images.unsplash.com/photo-1607860108855-64acf2078ed9?auto=format&fit=crop&w=800&q=80',
    'ล้างสี ดูดฝุ่น เคลือบเงายาง ล้างห้องเครื่อง อบโอโซนฆ่าเชื้อ',
    'Full wash & vacuum, tire shine, engine bay clean, ozone sanitize.',
    '全车精洗吸尘、轮胎上光、发动机舱清洁、臭氧杀菌。'
  );
  ins.run(
    'เคลือบสีรถ', 'Paint Wax & Polish', '漆面打蜡抛光',
    500, 90,
    'https://images.unsplash.com/photo-1619642751034-765dfdf7c58e?auto=format&fit=crop&w=800&q=80',
    'ล้างครบวงจร พร้อมขัดเคลือบเงาสีรถสูตรพิเศษ ปกป้องแสงแดด',
    'Complete wash with premium protective wax & UV shine coating.',
    '全方位清洗并附带高级保护蜡与抗紫外线亮泽镀膜。'
  );
}

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// API Routes
app.get('/api/services', (req, res) => {
  res.json(db.prepare('SELECT * FROM services').all());
});

app.post('/api/bookings', (req, res) => {
  const { customer_name, phone, license_plate, car_model, service_id, booking_date, booking_time } = req.body;
  if (!customer_name || !phone || !license_plate || !service_id || !booking_date || !booking_time) {
    return res.status(400).json({ error: 'Missing required fields' });
  }
  const queue_code = 'SW-' + Math.floor(1000 + Math.random() * 9000);
  const info = db.prepare(`
    INSERT INTO bookings (queue_code, customer_name, phone, license_plate, car_model, service_id, booking_date, booking_time)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(queue_code, customer_name, phone, license_plate, car_model || '-', service_id, booking_date, booking_time);

  res.json({ success: true, queue_code, id: info.lastInsertRowid });
});

app.get('/api/bookings/check', (req, res) => {
  const q = (req.query.q || '').trim();
  if (!q) return res.json([]);
  const rows = db.prepare(`
    SELECT b.*, s.name_th, s.name_en, s.name_zh, s.price
    FROM bookings b
    LEFT JOIN services s ON b.service_id = s.id
    WHERE b.phone LIKE ? OR b.license_plate LIKE ? OR b.queue_code LIKE ?
    ORDER BY b.id DESC
  `).all(`%${q}%`, `%${q}%`, `%${q}%`);
  res.json(rows);
});

app.post('/api/admin/login', (req, res) => {
  const { username, password } = req.body;
  if (username === 'admin' && password === '1234') {
    res.json({ success: true, token: 'sawang-admin-token-2026' });
  } else {
    res.status(401).json({ error: 'Invalid credentials' });
  }
});

const checkAdmin = (req, res, next) => {
  if (req.headers['authorization'] === 'Bearer sawang-admin-token-2026') return next();
  res.status(403).json({ error: 'Unauthorized' });
};

app.get('/api/admin/bookings', checkAdmin, (req, res) => {
  const rows = db.prepare(`
    SELECT b.*, s.name_th, s.name_en, s.name_zh, s.price
    FROM bookings b
    LEFT JOIN services s ON b.service_id = s.id
    ORDER BY b.booking_date DESC, b.booking_time ASC, b.id DESC
  `).all();
  res.json(rows);
});

app.patch('/api/admin/bookings/:id', checkAdmin, (req, res) => {
  db.prepare('UPDATE bookings SET status = ? WHERE id = ?').run(req.body.status, req.params.id);
  res.json({ success: true });
});

app.delete('/api/admin/bookings/:id', checkAdmin, (req, res) => {
  db.prepare('DELETE FROM bookings WHERE id = ?').run(req.params.id);
  res.json({ success: true });
});

app.post('/api/admin/services', checkAdmin, (req, res) => {
  const { name_th, name_en, name_zh, price, duration, image_url, desc_th, desc_en, desc_zh } = req.body;
  db.prepare(`
    INSERT INTO services (name_th, name_en, name_zh, price, duration, image_url, desc_th, desc_en, desc_zh)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    name_th,
    name_en || name_th,
    name_zh || name_th,
    Number(price),
    Number(duration) || 30,
    image_url || 'https://images.unsplash.com/photo-1520340356584-f9917d1eea6f?auto=format&fit=crop&w=800&q=80',
    desc_th || '',
    desc_en || '',
    desc_zh || ''
  );
  res.json({ success: true });
});

app.delete('/api/admin/services/:id', checkAdmin, (req, res) => {
  db.prepare('DELETE FROM services WHERE id = ?').run(req.params.id);
  res.json({ success: true });
});

// Fallback สำหรับ Multi-page Routing (กดปุ่มไปทีละหน้าจริง)
app.get(['/', '/home', '/services', '/promotions', '/booking', '/check-queue', '/contact', '/login', '/admin'], (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`Sawang Tech Car Wash running at http://localhost:${PORT}`);
});
