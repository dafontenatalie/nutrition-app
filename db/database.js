const { DatabaseSync } = require('node:sqlite');
const path = require('path');
const fs = require('fs');

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '../data');
const DB_PATH = path.join(DATA_DIR, 'nutrition.db');

let db;

function getDb() {
  if (!db) {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    db = new DatabaseSync(DB_PATH);
    db.exec('PRAGMA journal_mode = WAL');
    db.exec('PRAGMA foreign_keys = ON');
  }
  return db;
}

function runTransaction(db, fn) {
  db.exec('BEGIN');
  try { fn(); db.exec('COMMIT'); }
  catch (e) { db.exec('ROLLBACK'); throw e; }
}

function initDb() {
  const db = getDb();
  db.exec(`
    CREATE TABLE IF NOT EXISTS recipes (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, type TEXT,
      calories REAL, protein REAL, carbs REAL, fat REAL,
      ingredients TEXT, tags TEXT, protein_type TEXT,
      nutritionist_approved INTEGER DEFAULT 0,
      notion_url TEXT,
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
  `);
  // add notion_url column if it doesn't exist yet (migration)
  try { db.exec('ALTER TABLE recipes ADD COLUMN notion_url TEXT'); } catch {}
  console.log('Database ready at', DB_PATH);
}

module.exports = { getDb, initDb, runTransaction };
