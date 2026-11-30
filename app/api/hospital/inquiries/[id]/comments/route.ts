import crypto from 'node:crypto'
import { NextResponse } from 'next/server'
import { getHospitalSession } from '@/lib/server/auth'
import { getDb, getLeadWithActivity } from '@/lib/server/db'

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const hospital = await getHospitalSession()
    if (!hospital) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const { id } = await context.params
    const body = (await request.json()) as Record<string, unknown>
    const comment = String(body.comment ?? '').trim()
    if (comment.length < 3) {
      return NextResponse.json({ error: 'Enter a comment of at least 3 characters.' }, { status: 400 })
    }

    const db = getDb()
    const row = db.prepare('SELECT id, hospital_id, reference, assigned_rep_id, product_interest FROM leads WHERE id = ?').get(id) as
      | { id: string; hospital_id: string | null; reference: string; assigned_rep_id: string | null; product_interest: string }
      | undefined

    if (!row || row.hospital_id !== hospital.id) {
      return NextResponse.json({ error: 'Inquiry not found.' }, { status: 404 })
    }

    const now = new Date().toISOString()
    db.exec('BEGIN')
    try {
      db.prepare(`UPDATE leads SET engagement = engagement + 1, updated_at = ? WHERE id = ?`).run(now, id)
      db.prepare(`INSERT INTO activity_logs (id, lead_id, at, actor, message, is_internal) VALUES (?, ?, ?, ?, ?, 0)`).run(
        `act-${crypto.randomUUID().slice(0, 8)}`,
        id,
        now,
        hospital.contactPerson,
        `Hospital comment: ${comment}`,
      )
      db.prepare(
        `INSERT INTO notifications (id, type, title, message, created_at, read, lead_id, rep_id)
         VALUES (?, 'Follow-up Reminder', ?, ?, ?, 0, ?, ?)`,
      ).run(
        `n-${crypto.randomUUID().slice(0, 8)}`,
        `Hospital update on ${row.reference}`,
        `${hospital.name}: ${comment.slice(0, 120)}`,
        now,
        id,
        row.assigned_rep_id ?? null,
      )
      db.exec('COMMIT')
    } catch (err) {
      db.exec('ROLLBACK')
      throw err
    }

    const updated = getLeadWithActivity(db, id)!
    return NextResponse.json({
      lead: {
        ...updated,
        activity: updated.activity.filter((a) => !a.internal),
      },
    })
  } catch (err) {
    console.error('Hospital comment failed:', err)
    return NextResponse.json({ error: 'Failed to add comment.' }, { status: 500 })
  }
}
