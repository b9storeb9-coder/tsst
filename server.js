// =============================================================
// TS Store - سيرفر API مع PostgreSQL
// متوافق تماماً مع بيئة Railway
// =============================================================

require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

// ===== اتصال قاعدة البيانات =====
const { Pool } = require('pg');
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_URL && process.env.DATABASE_URL.includes('localhost') ? false : { rejectUnauthorized: false }
});

// ===== Middleware =====
app.use(cors());
app.use(express.json({ limit: '50mb' }));

// ===== التأكد من اتصال قاعدة البيانات =====
async function testConnection() {
  try {
    const client = await pool.connect();
    const result = await client.query('SELECT NOW()');
    console.log('✅ اتصال قاعدة البيانات ناجح:', result.rows[0].now);
    client.release();
    return true;
  } catch (err) {
    console.error('❌ فشل الاتصال بقاعدة البيانات:', err.message);
    return false;
  }
}

// =============================================================
// ===== إنشاء الجداول (كل جدول منفصل لضمان الاستقرار) =====
// =============================================================
async function initDB() {
  const connected = await testConnection();
  if (!connected) {
    console.log('⏳ سأحاول الاتصال لاحقاً...');
    return false;
  }

  const client = await pool.connect();
  try {
    // 1- جدول الإعدادات
    await client.query(`
      CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL DEFAULT ''
      )
    `);
    console.log('  ✅ جدول settings');

    // 2- جدول المنتجات
    await client.query(`
      CREATE TABLE IF NOT EXISTS products (
        id SERIAL PRIMARY KEY,
        name TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        category TEXT NOT NULL DEFAULT 'maps',
        price NUMERIC(10,2) NOT NULL DEFAULT 0,
        images TEXT[] NOT NULL DEFAULT '{}',
        features TEXT[] NOT NULL DEFAULT '{}',
        discount INTEGER NOT NULL DEFAULT 0,
        discount_duration TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMP DEFAULT NOW()
      )
    `);
    console.log('  ✅ جدول products');

    // 3- جدول الأعضاء
    await client.query(`
      CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY,
        name TEXT NOT NULL,
        email TEXT UNIQUE NOT NULL,
        password TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'user',
        joined_at TEXT NOT NULL DEFAULT ''
      )
    `);
    console.log('  ✅ جدول users');

    // 4- جدول الموظفين
    await client.query(`
      CREATE TABLE IF NOT EXISTS staff (
        id SERIAL PRIMARY KEY,
        email TEXT NOT NULL,
        password TEXT NOT NULL,
        permissions BOOLEAN[] NOT NULL DEFAULT '{}',
        created_at TIMESTAMP DEFAULT NOW()
      )
    `);
    console.log('  ✅ جدول staff');

    // 5- جدول الطلبات
    await client.query(`
      CREATE TABLE IF NOT EXISTS orders (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL DEFAULT '',
        user_name TEXT NOT NULL DEFAULT '',
        discord TEXT NOT NULL DEFAULT '',
        phone TEXT NOT NULL DEFAULT '',
        items JSONB NOT NULL DEFAULT '[]',
        total NUMERIC(10,2) NOT NULL DEFAULT 0,
        discount INTEGER NOT NULL DEFAULT 0,
        purchase_code TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'قيد المراجعة',
        rating INTEGER NOT NULL DEFAULT 0,
        review_text TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMP DEFAULT NOW()
      )
    `);
    console.log('  ✅ جدول orders');

    // 6- جدول أكواد الخصم
    await client.query(`
      CREATE TABLE IF NOT EXISTS discount_codes (
        id SERIAL PRIMARY KEY,
        code TEXT NOT NULL,
        percent INTEGER NOT NULL DEFAULT 0
      )
    `);
    console.log('  ✅ جدول discount_codes');

    // 7- جدول طرق الدفع
    await client.query(`
      CREATE TABLE IF NOT EXISTS payment_methods (
        id SERIAL PRIMARY KEY,
        name TEXT NOT NULL,
        price NUMERIC(10,2) NOT NULL DEFAULT 0,
        link TEXT NOT NULL DEFAULT ''
      )
    `);
    console.log('  ✅ جدول payment_methods');

    // 8- جدول التقييمات
    await client.query(`
      CREATE TABLE IF NOT EXISTS reviews (
        id SERIAL PRIMARY KEY,
        name TEXT NOT NULL,
        rating INTEGER NOT NULL DEFAULT 0,
        text TEXT NOT NULL DEFAULT '',
        date TEXT NOT NULL DEFAULT ''
      )
    `);
    console.log('  ✅ جدول reviews');

    // 9- جدول التواصل
    await client.query(`
      CREATE TABLE IF NOT EXISTS contacts (
        id SERIAL PRIMARY KEY,
        name TEXT NOT NULL,
        email TEXT NOT NULL,
        message TEXT NOT NULL,
        date TEXT NOT NULL DEFAULT ''
      )
    `);
    console.log('  ✅ جدول contacts');

    // ===== بيانات افتراضية (كل واحدة منفصلة) =====
    
    // إعدادات
    await client.query(`INSERT INTO settings (key, value) VALUES ('siteName', 'TS Store') ON CONFLICT (key) DO NOTHING`);
    await client.query(`INSERT INTO settings (key, value) VALUES ('logoUrl', 'https://i.ibb.co/5gPNDSwG/TS-copy.png') ON CONFLICT (key) DO NOTHING`);
    console.log('  ✅ إعدادات افتراضية');

    // منتجات - كل منتج منفصل
    const defaultProducts = [
      ['خريطة المدينة الكبرى', 'خريطة ضخمة تحتوي على مباني حديثة وشوارع واسعة ومناطق تجارية متعددة مع إضاءة ليلية مذهلة', 'maps', 25, 'https://picsum.photos/seed/map1a/400/300,https://picsum.photos/seed/map1b/400/300', 'مساحة شاسعة,مبانٍ حديثة,مناطق تجارية,إضاءة ليلية'],
      ['خريطة الصحراء', 'خريطة صحراوية واقعية مع واحات وممرات جبلية وأجواء مميزة', 'maps', 15, 'https://picsum.photos/seed/map2a/400/300', 'بيئة صحراوية,واحات طبيعية,ممرات جبلية'],
      ['خريطة المطار', 'خريطة مطار كاملة مع مدرجات ومحطات ومبانٍ إدارية مفصلة', 'maps', 30, 'https://picsum.photos/seed/map3a/400/300', 'مدرجات طيران,محطات ركاب,مبانٍ إدارية'],
      ['خريطة السجن', 'خريطة سجن مفصلة مع زنزانات ومنشآت أمنية ونظام مراقبة', 'maps', 20, 'https://picsum.photos/seed/map4a/400/300', 'زنزانات متعددة,منشآت أمنية,نظام مراقبة'],
      ['سيارة مرسيدس AMG', 'سيارة مرسيدس AMG GT بتفاصيل داخلية وخارجية عالية الدقة', 'cars', 35, 'https://picsum.photos/seed/car1a/400/300,https://picsum.photos/seed/car1b/400/300', 'دقة عالية,تفاصيل داخلية,أصوات واقعية'],
      ['سيارة BMW M4', 'سيارة BMW M4 بشعار أصلي وتفاصيل احترافية وأداء ممتاز', 'cars', 30, 'https://picsum.photos/seed/car2a/400/300', 'شعار أصلي,تفاصيل دقيقة,أداء ممتاز'],
      ['سيارة لامبورجيني', 'سيارة لامبورجيني أورس بتصميم جريء وأداء خارق', 'cars', 45, 'https://picsum.photos/seed/car3a/400/300,https://picsum.photos/seed/car3b/400/300', 'تصميم جريء,أداء خارق,إضاءة LED'],
      ['سيارة بورشه 911', 'سيارة بورشه 911 كلاسيكية بلمسة عصرية وأداء أسطوري', 'cars', 40, 'https://picsum.photos/seed/car4a/400/300', 'كلاسيكية عصرية,أداء أسطوري,قيادة سلس']
    ];

    for (const p of defaultProducts) {
      const imgs = p[4].split(',').map(s => s.trim());
      const feats = p[5].split(',').map(s => s.trim());
      await client.query(
        `INSERT INTO products (name, description, category, price, images, features) SELECT $1,$2,$3,$4,$5,$6 WHERE NOT EXISTS (SELECT 1 FROM products WHERE name = $1)`,
        [p[0], p[1], p[2], p[3], imgs, feats]
      );
    }
    console.log('  ✅ منتجات افتراضية');

    // تقييمات - كل واحدة منفصلة
    const defaultReviews = [
      ['أحمد', 5, 'منتجات رائعة وجودة عالية جداً!', '2025-01-15'],
      ['محمد', 5, 'أفضل متجر لـ FiveM تعاملت معه.', '2025-01-10'],
      ['خالد', 4, 'سيارات ممتازة وتفاصيل رائعة.', '2025-01-05'],
      ['عمر', 5, 'دعم فني ممتاز وسريع الرد.', '2024-12-28'],
      ['يوسف', 4, 'تجربة شراء ممتازة.', '2024-12-20'],
      ['فهد', 5, 'أسعار منافسة وجودة لا تُضاهى.', '2024-12-15']
    ];

    for (const r of defaultReviews) {
      await client.query(
        `INSERT INTO reviews (name, rating, text, date) SELECT $1,$2,$3,$4 WHERE NOT EXISTS (SELECT 1 FROM reviews WHERE name = $1 AND date = $4)`,
        [r[0], r[1], r[2], r[3]]
      );
    }
    console.log('  ✅ تقييمات افتراضية');

    console.log('\n🎉 تم تجهيز قاعدة البيانات بالكامل!\n');
    return true;

  } catch (err) {
    console.error('❌ خطأ في إنشاء الجداول:', err.message);
    return false;
  } finally {
    client.release();
  }
}

// =============================================================
// ===== دوال مساعدة =====
// =============================================================
function rowToProduct(r) {
  return {
    id: r.id,
    name: r.name,
    desc: r.description,
    category: r.category,
    price: parseFloat(r.price),
    images: r.images || [],
    features: r.features || [],
    discount: r.discount || 0,
    discountDuration: r.discount_duration || ''
  };
}

// ===== معالج أخطاء موحد =====
function safeHandler(fn) {
  return async (req, res) => {
    try {
      await fn(req, res);
    } catch (err) {
      console.error('❌ خطأ:', req.method, req.path, err.message);
      res.status(500).json({ error: 'خطأ داخلي في السيرفر' });
    }
  };
}

// =============================================================
// ===== API ROUTES =====
// =============================================================

// صحة السيرفر
app.get('/api/health', safeHandler(async (req, res) => {
  const result = await pool.query('SELECT NOW()');
  res.json({ status: 'ok', db: true, time: result.rows[0].now });
}));

// ===== الإعدادات =====
app.get('/api/settings', safeHandler(async (req, res) => {
  const r = await pool.query('SELECT key, value FROM settings');
  const obj = {};
  r.rows.forEach(row => obj[row.key] = row.value);
  res.json(obj);
}));

app.put('/api/settings', safeHandler(async (req, res) => {
  for (const [key, value] of Object.entries(req.body)) {
    await pool.query(
      'INSERT INTO settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value',
      [key, String(value)]
    );
  }
  res.json({ success: true });
}));

// ===== المنتجات =====
app.get('/api/products', safeHandler(async (req, res) => {
  const r = await pool.query('SELECT * FROM products ORDER BY id DESC');
  res.json(r.rows.map(rowToProduct));
}));

app.post('/api/products', safeHandler(async (req, res) => {
  const { name, description, category, price, images, features, discount, discountDuration } = req.body;
  const r = await pool.query(
    'INSERT INTO products (name, description, category, price, images, features, discount, discount_duration) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *',
    [name, description, category, price, images || [], features || [], discount || 0, discountDuration || '']
  );
  res.json({ success: true, product: rowToProduct(r.rows[0]) });
}));

app.put('/api/products/:id', safeHandler(async (req, res) => {
  const { name, description, category, price, images, features, discount, discountDuration } = req.body;
  const r = await pool.query(
    'UPDATE products SET name=$1,description=$2,category=$3,price=$4,images=$5,features=$6,discount=$7,discount_duration=$8 WHERE id=$9 RETURNING *',
    [name, description, category, price, images || [], features || [], discount || 0, discountDuration || '', req.params.id]
  );
  if (!r.rows.length) return res.status(404).json({ error: 'المنتج غير موجود' });
  res.json({ success: true, product: rowToProduct(r.rows[0]) });
}));

app.delete('/api/products/:id', safeHandler(async (req, res) => {
  await pool.query('DELETE FROM products WHERE id = $1', [req.params.id]);
  res.json({ success: true });
}));

// ===== تسجيل الدخول =====
app.post('/api/login', safeHandler(async (req, res) => {
  const { email, password } = req.body;

  if (email === process.env.ADMIN_EMAIL && password === process.env.ADMIN_PASSWORD) {
    return res.json({ success: true, user: { email, name: 'مدير TS Store', role: 'admin' } });
  }

  const sr = await pool.query('SELECT * FROM staff WHERE email = $1 AND password = $2', [email, password]);
  if (sr.rows.length > 0) {
    const s = sr.rows[0];
    return res.json({ success: true, user: { email: s.email, name: s.email.split('@')[0], role: 'staff', permissions: s.permissions } });
  }

  const ur = await pool.query('SELECT * FROM users WHERE email = $1 AND password = $2', [email, password]);
  if (ur.rows.length > 0) {
    const u = ur.rows[0];
    return res.json({ success: true, user: { email: u.email, name: u.name, role: 'user' } });
  }

  res.status(401).json({ error: 'بيانات الدخول غير صحيحة' });
}));

// ===== تسجيل حساب =====
app.post('/api/register', safeHandler(async (req, res) => {
  const { name, email, password } = req.body;
  const check = await pool.query('SELECT id FROM users WHERE email = $1', [email]);
  if (check.rows.length > 0) return res.status(400).json({ error: 'البريد مسجل مسبقاً' });

  await pool.query(
    'INSERT INTO users (name, email, password, joined_at) VALUES ($1,$2,$3,$4)',
    [name, email, password, new Date().toLocaleString('ar-EG')]
  );
  res.json({ success: true });
}));

// ===== الأعضاء =====
app.get('/api/users', safeHandler(async (req, res) => {
  const r = await pool.query('SELECT id,name,email,role,joined_at FROM users ORDER BY id DESC');
  res.json(r.rows);
}));

// ===== الموظفين =====
app.get('/api/staff', safeHandler(async (req, res) => {
  const r = await pool.query('SELECT * FROM staff ORDER BY id DESC');
  res.json(r.rows);
}));

app.post('/api/staff', safeHandler(async (req, res) => {
  const { email, password, permissions } = req.body;
  await pool.query('INSERT INTO staff (email, password, permissions) VALUES ($1,$2,$3)', [email, password, permissions || []]);
  res.json({ success: true });
}));

app.delete('/api/staff/:id', safeHandler(async (req, res) => {
  await pool.query('DELETE FROM staff WHERE id = $1', [req.params.id]);
  res.json({ success: true });
}));

// ===== الطلبات =====
app.get('/api/orders', safeHandler(async (req, res) => {
  const r = await pool.query('SELECT * FROM orders ORDER BY created_at DESC');
  res.json(r.rows);
}));

app.post('/api/orders', safeHandler(async (req, res) => {
  const orderId = 'TS-' + Date.now().toString(36).toUpperCase();
  await pool.query(
    'INSERT INTO orders (id,user_id,user_name,discord,phone,items,total,discount,purchase_code,status) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)',
    [orderId, req.body.userId || '', req.body.userName || '', req.body.discord || '', req.body.phone || '', JSON.stringify(req.body.items || []), req.body.total || 0, req.body.discount || 0, req.body.purchaseCode || '', 'قيد المراجعة']
  );
  res.json({ success: true, orderId });
}));

app.put('/api/orders/:id/status', safeHandler(async (req, res) => {
  await pool.query('UPDATE orders SET status = $1 WHERE id = $2', [req.body.status, req.params.id]);
  res.json({ success: true });
}));

app.put('/api/orders/:id/review', safeHandler(async (req, res) => {
  await pool.query('UPDATE orders SET rating = $1, review_text = $2 WHERE id = $3', [req.body.rating, req.body.text || '', req.params.id]);
  res.json({ success: true });
}));

// ===== أكواد الخصم =====
app.get('/api/discounts', safeHandler(async (req, res) => {
  const r = await pool.query('SELECT * FROM discount_codes ORDER BY id DESC');
  res.json(r.rows);
}));

app.post('/api/discounts', safeHandler(async (req, res) => {
  await pool.query('INSERT INTO discount_codes (code, percent) VALUES ($1,$2)', [req.body.code, req.body.percent]);
  res.json({ success: true });
}));

app.put('/api/discounts/:id', safeHandler(async (req, res) => {
  await pool.query('UPDATE discount_codes SET code=$1, percent=$2 WHERE id=$3', [req.body.code, req.body.percent, req.params.id]);
  res.json({ success: true });
}));

app.delete('/api/discounts/:id', safeHandler(async (req, res) => {
  await pool.query('DELETE FROM discount_codes WHERE id = $1', [req.params.id]);
  res.json({ success: true });
}));

// ===== طرق الدفع =====
app.get('/api/payments', safeHandler(async (req, res) => {
  const r = await pool.query('SELECT * FROM payment_methods ORDER BY id DESC');
  res.json(r.rows);
}));

app.post('/api/payments', safeHandler(async (req, res) => {
  await pool.query('INSERT INTO payment_methods (name, price, link) VALUES ($1,$2,$3)', [req.body.name, req.body.price, req.body.link]);
  res.json({ success: true });
}));

app.put('/api/payments/:id', safeHandler(async (req, res) => {
  await pool.query('UPDATE payment_methods SET name=$1, price=$2, link=$3 WHERE id=$4', [req.body.name, req.body.price, req.body.link, req.params.id]);
  res.json({ success: true });
}));

app.delete('/api/payments/:id', safeHandler(async (req, res) => {
  await pool.query('DELETE FROM payment_methods WHERE id = $1', [req.params.id]);
  res.json({ success: true });
}));

// ===== التقييمات =====
app.get('/api/reviews', safeHandler(async (req, res) => {
  const r = await pool.query('SELECT * FROM reviews ORDER BY id DESC');
  res.json(r.rows);
}));

app.post('/api/reviews', safeHandler(async (req, res) => {
  await pool.query('INSERT INTO reviews (name, rating, text, date) VALUES ($1,$2,$3,$4)', [req.body.name, req.body.rating, req.body.text, req.body.date || new Date().toLocaleDateString('ar-EG')]);
  res.json({ success: true });
}));

app.put('/api/reviews/:id', safeHandler(async (req, res) => {
  await pool.query('UPDATE reviews SET name=$1, rating=$2, text=$3 WHERE id=$4', [req.body.name, req.body.rating, req.body.text, req.params.id]);
  res.json({ success: true });
}));

app.delete('/api/reviews/:id', safeHandler(async (req, res) => {
  await pool.query('DELETE FROM reviews WHERE id = $1', [req.params.id]);
  res.json({ success: true });
}));

// ===== التواصل =====
app.post('/api/contacts', safeHandler(async (req, res) => {
  await pool.query('INSERT INTO contacts (name, email, message, date) VALUES ($1,$2,$3,$4)', [req.body.name, req.body.email, req.body.message, new Date().toLocaleString('ar-EG')]);
  res.json({ success: true });
}));

// ===== تقديم موقع HTML =====
app.get('/', safeHandler(async (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
}));

// ===== أي مسار آخر يعيد للرئيسية =====
app.get('*', safeHandler(async (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
}));

// =============================================================
// ===== تشغيل السيرفر =====
// =============================================================
async function start() {
  console.log('\n🚀 جاري تشغيل TS Store...\n');

  const ready = await initDB();
  if (!ready) {
    console.log('⏳ سأحاول إنشاء الجداول بعد 5 ثوانٍ...');
    setTimeout(async () => {
      await initDB();
      app.listen(PORT, () => {
        console.log(`✅ TS Store شغال على المنفذ ${PORT}`);
      });
    }, 5000);
  } else {
    app.listen(PORT, () => {
      console.log(`✅ TS Store شغال على المنفذ ${PORT}`);
    });
  }
}

start();
