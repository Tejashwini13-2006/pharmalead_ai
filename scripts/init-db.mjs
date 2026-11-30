import fs from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'

const dbPath = process.env.DATABASE_PATH || path.join(process.cwd(), 'data', 'pharmalead.db')
const reset = process.argv.includes('--reset')

fs.mkdirSync(path.dirname(dbPath), { recursive: true })
if (reset && fs.existsSync(dbPath)) {
  fs.unlinkSync(dbPath)
  console.log(`Removed existing database at ${dbPath}`)
}

const db = new DatabaseSync(dbPath)
db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS app_meta (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS hospitals (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    contact_person TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    phone TEXT NOT NULL,
    city TEXT NOT NULL,
    state TEXT NOT NULL,
    type TEXT NOT NULL,
    department TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL,
    is_sample INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE IF NOT EXISTS sales_reps (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    phone TEXT NOT NULL,
    city TEXT NOT NULL,
    state TEXT NOT NULL,
    territory_json TEXT NOT NULL,
    products_json TEXT NOT NULL,
    segments_json TEXT NOT NULL,
    capacity INTEGER NOT NULL,
    availability TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS employees (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL,
    rep_id TEXT REFERENCES sales_reps(id) ON DELETE SET NULL,
    active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS leads (
    id TEXT PRIMARY KEY,
    reference TEXT NOT NULL UNIQUE,
    hospital_id TEXT REFERENCES hospitals(id) ON DELETE SET NULL,
    hospital_name TEXT NOT NULL,
    contact_person TEXT NOT NULL,
    email TEXT NOT NULL,
    phone TEXT NOT NULL,
    city TEXT NOT NULL,
    state TEXT NOT NULL,
    hospital_type TEXT NOT NULL,
    department TEXT NOT NULL,
    product_interest TEXT NOT NULL,
    requirements TEXT NOT NULL,
    expected_quantity INTEGER,
    additional_info TEXT,
    source TEXT NOT NULL,
    status TEXT NOT NULL,
    qualified INTEGER NOT NULL DEFAULT 0,
    assigned_rep_id TEXT REFERENCES sales_reps(id) ON DELETE SET NULL,
    engagement INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    is_sample INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE IF NOT EXISTS activity_logs (
    id TEXT PRIMARY KEY,
    lead_id TEXT NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
    at TEXT NOT NULL,
    actor TEXT NOT NULL,
    message TEXT NOT NULL,
    is_internal INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE IF NOT EXISTS opportunities (
    id TEXT PRIMARY KEY,
    lead_id TEXT NOT NULL UNIQUE REFERENCES leads(id) ON DELETE CASCADE,
    rep_id TEXT NOT NULL REFERENCES sales_reps(id) ON DELETE RESTRICT,
    stage TEXT NOT NULL,
    estimated_value INTEGER NOT NULL,
    last_contact TEXT,
    next_follow_up TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS follow_ups (
    id TEXT PRIMARY KEY,
    opportunity_id TEXT NOT NULL REFERENCES opportunities(id) ON DELETE CASCADE,
    date TEXT NOT NULL,
    type TEXT NOT NULL,
    notes TEXT NOT NULL,
    completed INTEGER NOT NULL DEFAULT 0,
    created_by TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS notifications (
    id TEXT PRIMARY KEY,
    type TEXT NOT NULL,
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    created_at TEXT NOT NULL,
    read INTEGER NOT NULL DEFAULT 0,
    lead_id TEXT REFERENCES leads(id) ON DELETE SET NULL,
    rep_id TEXT REFERENCES sales_reps(id) ON DELETE SET NULL
  );
  CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY,
    token_hash TEXT NOT NULL UNIQUE,
    subject_type TEXT NOT NULL,
    subject_id TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
`)
db.close()

console.log(`SQLite schema initialized at ${dbPath}. Demo records are seeded automatically on first API request (or GET /api/health).`)
