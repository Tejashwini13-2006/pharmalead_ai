import fs from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import type {
  ActivityEntry,
  AppNotification,
  Availability,
  Employee,
  EmployeeRole,
  FollowUp,
  FollowUpType,
  Hospital,
  HospitalType,
  InquiryStatus,
  Lead,
  LeadSource,
  NotificationType,
  Opportunity,
  OpportunityStage,
  ProductInterest,
  SalesRep,
} from '@/lib/types'
import { seedDatabaseIfEmpty } from './seed'

const globalForDb = globalThis as unknown as {
  __pharmaleadDb?: DatabaseSync
}

export function resolveDatabasePath(): string {
  if (process.env.DATABASE_PATH) return process.env.DATABASE_PATH
  if (process.env.VERCEL) return path.join('/tmp', 'pharmalead.db')
  return path.join(process.cwd(), 'data', 'pharmalead.db')
}

export function initSchema(db: DatabaseSync) {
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

    CREATE INDEX IF NOT EXISTS idx_leads_hospital ON leads(hospital_id);
    CREATE INDEX IF NOT EXISTS idx_leads_rep ON leads(assigned_rep_id);
    CREATE INDEX IF NOT EXISTS idx_activity_lead ON activity_logs(lead_id);
    CREATE INDEX IF NOT EXISTS idx_followups_opp ON follow_ups(opportunity_id);
    CREATE INDEX IF NOT EXISTS idx_notifications_rep ON notifications(rep_id);
    CREATE INDEX IF NOT EXISTS idx_sessions_token ON sessions(token_hash);
  `)

  const activityCols = db.prepare('PRAGMA table_info(activity_logs)').all() as { name: string }[]
  if (!activityCols.some((c) => c.name === 'is_internal')) {
    db.exec('ALTER TABLE activity_logs ADD COLUMN is_internal INTEGER NOT NULL DEFAULT 0')
  }
}

export function getDb(): DatabaseSync {
  if (globalForDb.__pharmaleadDb) return globalForDb.__pharmaleadDb
  const dbPath = resolveDatabasePath()
  fs.mkdirSync(path.dirname(dbPath), { recursive: true })
  const db = new DatabaseSync(dbPath)
  initSchema(db)
  seedDatabaseIfEmpty(db)
  globalForDb.__pharmaleadDb = db
  return db
}

export function nextReferenceNumber(db: DatabaseSync): string {
  const row = db.prepare(`SELECT value FROM app_meta WHERE key = 'referenceCounter'`).get() as { value: string } | undefined
  const current = row ? Number(row.value) : 126
  const ref = `PLA-2026-${String(current).padStart(4, '0')}`
  db.prepare(
    `INSERT INTO app_meta (key, value) VALUES ('referenceCounter', ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
  ).run(String(current + 1))
  return ref
}

export function rowToHospital(r: Record<string, unknown>): Hospital {
  return {
    id: String(r.id),
    name: String(r.name),
    contactPerson: String(r.contact_person),
    email: String(r.email),
    phone: String(r.phone),
    city: String(r.city),
    state: String(r.state),
    type: String(r.type) as HospitalType,
    department: String(r.department),
    createdAt: String(r.created_at),
    isSample: Boolean(r.is_sample),
  }
}

export function rowToRep(r: Record<string, unknown>): SalesRep {
  return {
    id: String(r.id),
    name: String(r.name),
    email: String(r.email),
    phone: String(r.phone),
    city: String(r.city),
    state: String(r.state),
    territory: JSON.parse(String(r.territory_json)) as string[],
    products: JSON.parse(String(r.products_json)) as ProductInterest[],
    segments: JSON.parse(String(r.segments_json)) as HospitalType[],
    capacity: Number(r.capacity),
    availability: String(r.availability) as Availability,
  }
}

export function rowToEmployee(r: Record<string, unknown>): Employee {
  return {
    id: String(r.id),
    name: String(r.name),
    email: String(r.email),
    role: String(r.role) as EmployeeRole,
    repId: r.rep_id ? String(r.rep_id) : undefined,
    active: Boolean(r.active),
    createdAt: String(r.created_at),
  }
}

export function listLeadsWithActivity(db: DatabaseSync, hospitalId?: string): Lead[] {
  const leadRows = (
    hospitalId
      ? db.prepare('SELECT * FROM leads WHERE hospital_id = ? ORDER BY created_at DESC').all(hospitalId)
      : db.prepare('SELECT * FROM leads ORDER BY created_at DESC').all()
  ) as Record<string, unknown>[]

  if (!leadRows.length) return []

  const activityRows = (
    hospitalId
      ? db.prepare('SELECT * FROM activity_logs WHERE is_internal = 0 ORDER BY at DESC').all()
      : db.prepare('SELECT * FROM activity_logs ORDER BY at DESC').all()
  ) as Record<string, unknown>[]

  const byLead = new Map<string, ActivityEntry[]>()
  for (const a of activityRows) {
    const lid = String(a.lead_id)
    const list = byLead.get(lid) ?? []
    list.push({
      id: String(a.id),
      at: String(a.at),
      actor: String(a.actor),
      message: String(a.message),
      internal: Boolean(a.is_internal),
    })
    byLead.set(lid, list)
  }

  return leadRows.map((r) => ({
    id: String(r.id),
    reference: String(r.reference),
    hospitalId: r.hospital_id ? String(r.hospital_id) : null,
    hospitalName: String(r.hospital_name),
    contactPerson: String(r.contact_person),
    email: String(r.email),
    phone: String(r.phone),
    city: String(r.city),
    state: String(r.state),
    hospitalType: String(r.hospital_type) as HospitalType,
    department: String(r.department),
    productInterest: String(r.product_interest) as ProductInterest,
    requirements: String(r.requirements),
    expectedQuantity: r.expected_quantity == null ? undefined : Number(r.expected_quantity),
    additionalInfo: r.additional_info == null ? undefined : String(r.additional_info),
    source: String(r.source) as LeadSource,
    status: String(r.status) as InquiryStatus,
    qualified: Boolean(r.qualified),
    assignedRepId: r.assigned_rep_id ? String(r.assigned_rep_id) : null,
    engagement: Number(r.engagement),
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
    activity: byLead.get(String(r.id)) ?? [],
    isSample: Boolean(r.is_sample),
  }))
}

export function getLeadWithActivity(db: DatabaseSync, id: string): Lead | null {
  const row = db.prepare('SELECT * FROM leads WHERE id = ?').get(id) as Record<string, unknown> | undefined
  if (!row) return null
  const activity = (db.prepare('SELECT * FROM activity_logs WHERE lead_id = ? ORDER BY at DESC').all(id) as Record<string, unknown>[]).map(
    (a) => ({
      id: String(a.id),
      at: String(a.at),
      actor: String(a.actor),
      message: String(a.message),
      internal: Boolean(a.is_internal),
    }),
  )
  return {
    id: String(row.id),
    reference: String(row.reference),
    hospitalId: row.hospital_id ? String(row.hospital_id) : null,
    hospitalName: String(row.hospital_name),
    contactPerson: String(row.contact_person),
    email: String(row.email),
    phone: String(row.phone),
    city: String(row.city),
    state: String(row.state),
    hospitalType: String(row.hospital_type) as HospitalType,
    department: String(row.department),
    productInterest: String(row.product_interest) as ProductInterest,
    requirements: String(row.requirements),
    expectedQuantity: row.expected_quantity == null ? undefined : Number(row.expected_quantity),
    additionalInfo: row.additional_info == null ? undefined : String(row.additional_info),
    source: String(row.source) as LeadSource,
    status: String(row.status) as InquiryStatus,
    qualified: Boolean(row.qualified),
    assignedRepId: row.assigned_rep_id ? String(row.assigned_rep_id) : null,
    engagement: Number(row.engagement),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
    activity,
    isSample: Boolean(row.is_sample),
  }
}

export function listOpportunitiesWithFollowUps(db: DatabaseSync): Opportunity[] {
  const oppRows = db.prepare('SELECT * FROM opportunities ORDER BY created_at DESC').all() as Record<string, unknown>[]
  if (!oppRows.length) return []

  const fuRows = db.prepare('SELECT * FROM follow_ups ORDER BY date DESC').all() as Record<string, unknown>[]
  const byOpp = new Map<string, FollowUp[]>()
  for (const f of fuRows) {
    const oid = String(f.opportunity_id)
    const list = byOpp.get(oid) ?? []
    list.push({
      id: String(f.id),
      date: String(f.date),
      type: String(f.type) as FollowUpType,
      notes: String(f.notes),
      completed: Boolean(f.completed),
      createdBy: String(f.created_by),
    })
    byOpp.set(oid, list)
  }

  return oppRows.map((o) => ({
    id: String(o.id),
    leadId: String(o.lead_id),
    repId: String(o.rep_id),
    stage: String(o.stage) as OpportunityStage,
    estimatedValue: Number(o.estimated_value),
    lastContact: o.last_contact ? String(o.last_contact) : null,
    nextFollowUp: o.next_follow_up ? String(o.next_follow_up) : null,
    followUps: byOpp.get(String(o.id)) ?? [],
    createdAt: String(o.created_at),
    updatedAt: String(o.updated_at),
  }))
}

export function listNotifications(db: DatabaseSync): AppNotification[] {
  const rows = db.prepare('SELECT * FROM notifications ORDER BY created_at DESC').all() as Record<string, unknown>[]
  return rows.map((n) => ({
    id: String(n.id),
    type: String(n.type) as NotificationType,
    title: String(n.title),
    message: String(n.message),
    createdAt: String(n.created_at),
    read: Boolean(n.read),
    leadId: n.lead_id ? String(n.lead_id) : undefined,
    repId: n.rep_id ? String(n.rep_id) : undefined,
  }))
}
