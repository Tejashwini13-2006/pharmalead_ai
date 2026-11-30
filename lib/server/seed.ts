import type { DatabaseSync } from 'node:sqlite'
import { buildSampleData } from '@/lib/mock-data'
import { hashPassword } from './auth'

export function seedDatabase(db: DatabaseSync, options?: { reset?: boolean }) {
  if (options?.reset) {
    db.exec(`
      DELETE FROM sessions;
      DELETE FROM notifications;
      DELETE FROM follow_ups;
      DELETE FROM opportunities;
      DELETE FROM activity_logs;
      DELETE FROM leads;
      DELETE FROM employees;
      DELETE FROM sales_reps;
      DELETE FROM hospitals;
      DELETE FROM app_meta;
    `)
  }

  const data = buildSampleData()

  const insertHospital = db.prepare(`
    INSERT INTO hospitals (id, name, contact_person, email, phone, city, state, type, department, password_hash, created_at, is_sample)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)
  const insertRep = db.prepare(`
    INSERT INTO sales_reps (id, name, email, phone, city, state, territory_json, products_json, segments_json, capacity, availability)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)
  const insertEmployee = db.prepare(`
    INSERT INTO employees (id, name, email, password_hash, role, rep_id, active, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `)
  const insertLead = db.prepare(`
    INSERT INTO leads (
      id, reference, hospital_id, hospital_name, contact_person, email, phone, city, state,
      hospital_type, department, product_interest, requirements, expected_quantity, additional_info,
      source, status, qualified, assigned_rep_id, engagement, created_at, updated_at, is_sample
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)
  const insertActivity = db.prepare(`
    INSERT INTO activity_logs (id, lead_id, at, actor, message)
    VALUES (?, ?, ?, ?, ?)
  `)
  const insertOpp = db.prepare(`
    INSERT INTO opportunities (id, lead_id, rep_id, stage, estimated_value, last_contact, next_follow_up, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)
  const insertFollowUp = db.prepare(`
    INSERT INTO follow_ups (id, opportunity_id, date, type, notes, completed, created_by)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `)
  const insertNotification = db.prepare(`
    INSERT INTO notifications (id, type, title, message, created_at, read, lead_id, rep_id)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `)

  db.exec('BEGIN')
  try {
    for (const h of data.hospitals) {
      insertHospital.run(
        h.id,
        h.name,
        h.contactPerson,
        h.email.toLowerCase(),
        h.phone,
        h.city,
        h.state,
        h.type,
        h.department,
        hashPassword(h.password ?? 'Hospital@123'),
        h.createdAt,
        h.isSample ? 1 : 0,
      )
    }

    for (const r of data.reps) {
      insertRep.run(
        r.id,
        r.name,
        r.email.toLowerCase(),
        r.phone,
        r.city,
        r.state,
        JSON.stringify(r.territory),
        JSON.stringify(r.products),
        JSON.stringify(r.segments),
        r.capacity,
        r.availability,
      )
    }

    for (const e of data.employees) {
      insertEmployee.run(
        e.id,
        e.name,
        e.email.toLowerCase(),
        hashPassword(e.password ?? 'Rep@123'),
        e.role,
        e.repId ?? null,
        e.active ? 1 : 0,
        e.createdAt,
      )
    }

    for (const l of data.leads) {
      insertLead.run(
        l.id,
        l.reference,
        l.hospitalId ?? null,
        l.hospitalName,
        l.contactPerson,
        l.email.toLowerCase(),
        l.phone,
        l.city,
        l.state,
        l.hospitalType,
        l.department,
        l.productInterest,
        l.requirements,
        l.expectedQuantity ?? null,
        l.additionalInfo ?? null,
        l.source,
        l.status,
        l.qualified ? 1 : 0,
        l.assignedRepId ?? null,
        l.engagement,
        l.createdAt,
        l.updatedAt,
        l.isSample ? 1 : 0,
      )
      for (const a of l.activity) {
        insertActivity.run(a.id, l.id, a.at, a.actor, a.message)
      }
    }

    for (const o of data.opportunities) {
      insertOpp.run(o.id, o.leadId, o.repId, o.stage, o.estimatedValue, o.lastContact, o.nextFollowUp, o.createdAt, o.updatedAt)
      for (const f of o.followUps) {
        insertFollowUp.run(f.id, o.id, f.date, f.type, f.notes, f.completed ? 1 : 0, f.createdBy)
      }
    }

    for (const n of data.notifications) {
      insertNotification.run(n.id, n.type, n.title, n.message, n.createdAt, n.read ? 1 : 0, n.leadId ?? null, n.repId ?? null)
    }

    db.prepare(`INSERT OR REPLACE INTO app_meta (key, value) VALUES ('referenceCounter', '126')`).run()
    db.exec('COMMIT')
  } catch (err) {
    db.exec('ROLLBACK')
    throw err
  }
}

export function seedDatabaseIfEmpty(db: DatabaseSync) {
  const row = db.prepare('SELECT COUNT(*) as count FROM employees').get() as { count: number }
  if (row.count === 0) {
    seedDatabase(db)
  }
}
