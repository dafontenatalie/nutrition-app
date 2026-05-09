const { createClient } = require('@libsql/client');

let client;

function getDb() {
  if (!client) {
    client = createClient({
      url: process.env.TURSO_DATABASE_URL || 'file:./data/nutrition.db',
      authToken: process.env.TURSO_AUTH_TOKEN || undefined,
    });
  }
  return client;
}

async function initDb() {
  const db = getDb();
  await db.executeMultiple(`
    CREATE TABLE IF NOT EXISTS recipes (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, type TEXT,
      calories REAL, protein REAL, carbs REAL, fat REAL,
      ingredients TEXT, tags TEXT, protein_type TEXT,
      nutritionist_approved INTEGER DEFAULT 0,
      notion_url TEXT, description TEXT,
      notion_last_edited TEXT, synced_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS meal_plans (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      week_start TEXT NOT NULL, day_index INTEGER NOT NULL,
      meal_slot TEXT NOT NULL, recipe_id TEXT,
      UNIQUE(week_start, day_index, meal_slot),
      FOREIGN KEY (recipe_id) REFERENCES recipes(id)
    );
    CREATE TABLE IF NOT EXISTS grocery_checks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      week_start TEXT NOT NULL, item_key TEXT NOT NULL,
      checked INTEGER DEFAULT 0, UNIQUE(week_start, item_key)
    );
    CREATE TABLE IF NOT EXISTS unplanned_meals (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      week_start TEXT NOT NULL, day_index INTEGER NOT NULL,
      name TEXT NOT NULL, calories REAL NOT NULL,
      protein REAL DEFAULT 0, carbs REAL DEFAULT 0, fat REAL DEFAULT 0,
      notes TEXT, created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS meal_confirmations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      week_start TEXT NOT NULL, day_index INTEGER NOT NULL,
      meal_slot TEXT NOT NULL, confirmed INTEGER DEFAULT 1,
      confirmed_at TEXT,
      UNIQUE(week_start, day_index, meal_slot)
    );
  `);
  try { await db.execute('ALTER TABLE recipes ADD COLUMN notion_url TEXT'); } catch {}
  try { await db.execute('ALTER TABLE recipes ADD COLUMN description TEXT'); } catch {}
  console.log('Database ready');
}

module.exports = { getDb, initDb };
