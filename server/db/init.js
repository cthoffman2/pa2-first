import sqlite3 from 'sqlite3';
import { promisify } from 'util';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const dbPath = path.join(__dirname, 'database.sqlite');
const db = new sqlite3.Database(dbPath);

const dbRun = (sql, params) => {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function(err) {
      if (err) reject(err);
      else resolve({ lastID: this.lastID, changes: this.changes });
    });
  });
};
const dbGet = promisify(db.get.bind(db));
const dbAll = promisify(db.all.bind(db));

export { db, dbRun, dbGet, dbAll };

export async function initDatabase() {
  // Users table
  await dbRun(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('admin', 'trainer', 'pet_owner')),
      name TEXT NOT NULL,
      phone TEXT,
      address TEXT,
      bio TEXT,
      specialties TEXT,
      hourly_rate REAL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // Pets table
  await dbRun(`
    CREATE TABLE IF NOT EXISTS pets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      owner_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      species TEXT NOT NULL,
      breed TEXT NOT NULL,
      age INTEGER,
      notes TEXT,
      is_neutered INTEGER DEFAULT 0,
      is_spayed INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (owner_id) REFERENCES users(id)
    )
  `);

  // Training sessions table (pet_id/owner_id nullable for trainer-created slots)
  await dbRun(`
    CREATE TABLE IF NOT EXISTS training_sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      pet_id INTEGER,
      trainer_id INTEGER NOT NULL,
      owner_id INTEGER,
      session_date DATETIME NOT NULL,
      duration_minutes INTEGER DEFAULT 60,
      status TEXT DEFAULT 'scheduled' CHECK(status IN ('scheduled', 'completed', 'cancelled')),
      notes TEXT,
      min_participants INTEGER DEFAULT 1,
      current_participants INTEGER DEFAULT 0,
      is_cancelled INTEGER DEFAULT 0,
      session_type TEXT DEFAULT 'individual',
      capacity INTEGER DEFAULT 1,
      price REAL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (pet_id) REFERENCES pets(id),
      FOREIGN KEY (trainer_id) REFERENCES users(id),
      FOREIGN KEY (owner_id) REFERENCES users(id)
    )
  `);

  // Migration: add new columns if they don't exist (for existing DBs)
  const newColumns = [
    ['address', 'TEXT'],
    ['bio', 'TEXT'],
    ['specialties', 'TEXT'],
    ['hourly_rate', 'REAL']
  ];
  for (const [col, type] of newColumns) {
    try {
      await dbRun(`ALTER TABLE users ADD COLUMN ${col} ${type}`);
    } catch (e) {
      if (!e.message?.includes('duplicate column')) throw e;
    }
  }

  // Migration: pets table - add is_neutered, is_spayed
  const petColumns = [
    ['is_neutered', 'INTEGER DEFAULT 0'],
    ['is_spayed', 'INTEGER DEFAULT 0']
  ];
  for (const [col, def] of petColumns) {
    try {
      await dbRun(`ALTER TABLE pets ADD COLUMN ${col} ${def}`);
    } catch (e) {
      if (!e.message?.includes('duplicate column')) throw e;
    }
  }

  // Migration: training_sessions - add min_participants, current_participants, is_cancelled
  const sessionColumns = [
    ['min_participants', 'INTEGER DEFAULT 1'],
    ['current_participants', 'INTEGER DEFAULT 0'],
    ['is_cancelled', 'INTEGER DEFAULT 0']
  ];
  for (const [col, def] of sessionColumns) {
    try {
      await dbRun(`ALTER TABLE training_sessions ADD COLUMN ${col} ${def}`);
    } catch (e) {
      if (!e.message?.includes('duplicate column')) throw e;
    }
  }

  // Migration: training_sessions - add session_type, capacity, price
  const sessionCols2 = [
    ['session_type', "TEXT DEFAULT 'individual'"],
    ['capacity', 'INTEGER DEFAULT 1'],
    ['price', 'REAL']
  ];
  for (const [col, def] of sessionCols2) {
    try {
      await dbRun(`ALTER TABLE training_sessions ADD COLUMN ${col} ${def}`);
    } catch (e) {
      if (!e.message?.includes('duplicate column')) throw e;
    }
  }

  // Migration: pets - add animal_type (dog, cat, bird, reptile, small_mammal, other)
  const petCols2 = [['animal_type', 'TEXT']];
  for (const [col, type] of petCols2) {
    try {
      await dbRun(`ALTER TABLE pets ADD COLUMN ${col} ${type}`);
    } catch (e) {
      if (!e.message?.includes('duplicate column')) throw e;
    }
  }
  // Backfill animal_type from species where possible
  await dbRun(`
    UPDATE pets SET animal_type = LOWER(TRIM(species))
    WHERE animal_type IS NULL AND species IS NOT NULL
  `);
  await dbRun(`
    UPDATE pets SET animal_type = 'other'
    WHERE animal_type IS NULL
  `);

  // Migration: training_sessions - add allowed_animal_types, allowed_breeds, spay_neuter_required
  const sessionCols3 = [
    ['allowed_animal_types', 'TEXT'],
    ['allowed_breeds', "TEXT DEFAULT 'All'"],
    ['spay_neuter_required', 'INTEGER DEFAULT 0']
  ];
  for (const [col, def] of sessionCols3) {
    try {
      await dbRun(`ALTER TABLE training_sessions ADD COLUMN ${col} ${def}`);
    } catch (e) {
      if (!e.message?.includes('duplicate column')) throw e;
    }
  }

  // Migration: training_sessions - add platform_fee_percent
  try {
    await dbRun(`ALTER TABLE training_sessions ADD COLUMN platform_fee_percent REAL DEFAULT 3.0`);
  } catch (e) {
    if (!e.message?.includes('duplicate column')) throw e;
  }

  // Migration: training_sessions - add cancellation_reason
  try {
    await dbRun(`ALTER TABLE training_sessions ADD COLUMN cancellation_reason TEXT`);
  } catch (e) {
    if (!e.message?.includes('duplicate column')) throw e;
  }

  // Payments table
  await dbRun(`
    CREATE TABLE IF NOT EXISTS payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      booking_id INTEGER NOT NULL,
      trainer_id INTEGER NOT NULL,
      total_amount REAL NOT NULL,
      platform_fee REAL NOT NULL,
      trainer_earnings REAL NOT NULL,
      status TEXT DEFAULT 'pending' CHECK(status IN ('pending', 'paid', 'cancelled')),
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (booking_id) REFERENCES training_sessions(id),
      FOREIGN KEY (trainer_id) REFERENCES users(id)
    )
  `);

  // Reviews table
  await dbRun(`
    CREATE TABLE IF NOT EXISTS reviews (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      trainer_id INTEGER NOT NULL,
      pet_owner_id INTEGER NOT NULL,
      booking_id INTEGER NOT NULL,
      rating INTEGER NOT NULL CHECK(rating >= 1 AND rating <= 5),
      review_text TEXT,
      is_flagged INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (trainer_id) REFERENCES users(id),
      FOREIGN KEY (pet_owner_id) REFERENCES users(id),
      FOREIGN KEY (booking_id) REFERENCES training_sessions(id),
      UNIQUE(booking_id)
    )
  `);

  // Migration: make pet_id, owner_id nullable (for trainer-created slots)
  const tableInfo = await dbAll("PRAGMA table_info(training_sessions)");
  const petCol = tableInfo.find(c => c.name === 'pet_id');
  if (petCol && petCol.notnull === 1) {
    await dbRun(`
      CREATE TABLE training_sessions_new (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        pet_id INTEGER,
        trainer_id INTEGER NOT NULL,
        owner_id INTEGER,
        session_date DATETIME NOT NULL,
        duration_minutes INTEGER DEFAULT 60,
        status TEXT DEFAULT 'scheduled',
        notes TEXT,
        min_participants INTEGER DEFAULT 1,
        current_participants INTEGER DEFAULT 0,
        is_cancelled INTEGER DEFAULT 0,
        session_type TEXT DEFAULT 'individual',
        capacity INTEGER DEFAULT 1,
        price REAL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (pet_id) REFERENCES pets(id),
        FOREIGN KEY (trainer_id) REFERENCES users(id),
        FOREIGN KEY (owner_id) REFERENCES users(id)
      )
    `);
    await dbRun(`
      INSERT INTO training_sessions_new (id, pet_id, trainer_id, owner_id, session_date, duration_minutes, status, notes, min_participants, current_participants, is_cancelled, session_type, capacity, price, created_at)
      SELECT id, pet_id, trainer_id, owner_id, session_date, duration_minutes, status, notes, COALESCE(min_participants,1), COALESCE(current_participants,0), COALESCE(is_cancelled,0), COALESCE(session_type,'individual'), COALESCE(capacity,1), price, created_at FROM training_sessions
    `);
    await dbRun('DROP TABLE training_sessions');
    await dbRun('ALTER TABLE training_sessions_new RENAME TO training_sessions');
  }

  // Create default admin user (password: admin123)
  const adminExists = await dbGet("SELECT id FROM users WHERE email = ?", ['admin@petraining.com']);
  if (!adminExists) {
    const bcrypt = await import('bcryptjs');
    const hashedPassword = await bcrypt.default.hash('admin123', 10);
    await dbRun(
      "INSERT INTO users (email, password, role, name) VALUES (?, ?, ?, ?)",
      ['admin@petraining.com', hashedPassword, 'admin', 'Admin User']
    );
  }

  console.log('Database initialized successfully');
}
