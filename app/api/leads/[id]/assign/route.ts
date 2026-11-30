import crypto from 'node:crypto'
import { NextResponse } from 'next/server'
import { canManageLeads } from '@/lib/lead-utils'
import { estimateValue } from '@/lib/mock-data'
import { getEmployeeSession } from '@/lib/server/auth'
import { getDb, getLeadWithActivity, listNotifications, listOpportunitiesWithFollowUps, rowToRep } from '@/lib/server/db'

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const employee = await getEmployeeSession()
    if (!employee) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    if (!canManageLeads(employee.role)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

    const { id } = await context.params
    const body = (await request.json()) as Record<string, unknown>
    const repId = String(body.repId ?? '').trim()
    if (!repId) return NextResponse.json({ error: 'Representative ID is required.' }, { status: 400 })

    const db = getDb()
    const lead = getLeadWithActivity(db, id)
    if (!lead) return NextResponse.json({ error: 'Lead not found' }, { status: 404 })

    const repRow = db.prepare('SELECT * FROM sales_reps WHERE id = ?').get(repId) as Record<string, unknown> | undefined
    if (!repRow) return NextResponse.json({ error: 'Sales representative not found' }, { status: 404 })
    const rep = rowToRep(repRow)

    const now = new Date().toISOString()
    const nextStatus = lead.status === 'Submitted' ? 'Under Review' : lead.status
    const reassigned = Boolean(lead.assignedRepId && lead.assignedRepId !== repId)
    const existingOpp = db.prepare('SELECT id FROM opportunities WHERE lead_id = ?').get(id) as { id: string } | undefined

    db.exec('BEGIN')
    try {
      db.prepare(`UPDATE leads SET assigned_rep_id = ?, status = ?, updated_at = ? WHERE id = ?`).run(repId, nextStatus, now, id)
      db.prepare(`INSERT INTO activity_logs (id, lead_id, at, actor, message) VALUES (?, ?, ?, ?, ?)`).run(
        `act-${crypto.randomUUID().slice(0, 8)}`,
        id,
        now,
        employee.name,
        reassigned ? `Reassigned to ${rep.name}` : `Assigned to ${rep.name}`,
      )

      if (existingOpp) {
        db.prepare(`UPDATE opportunities SET rep_id = ?, updated_at = ? WHERE lead_id = ?`).run(repId, now, id)
      } else {
        db.prepare(
          `INSERT INTO opportunities (id, lead_id, rep_id, stage, estimated_value, last_contact, next_follow_up, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, NULL, NULL, ?, ?)`,
        ).run(
          `opp-${crypto.randomUUID().slice(0, 8)}`,
          id,
          repId,
          lead.qualified ? 'Qualified' : 'New',
          estimateValue(lead.productInterest, lead.expectedQuantity),
          now,
          now,
        )
      }

      db.prepare(
        `INSERT INTO notifications (id, type, title, message, created_at, read, lead_id, rep_id)
         VALUES (?, 'Lead Assignment', ?, ?, ?, 0, ?, ?)`,
      ).run(
        `n-${crypto.randomUUID().slice(0, 8)}`,
        `Lead assigned to ${rep.name}`,
        `${lead.hospitalName} · ${lead.productInterest}`,
        now,
        id,
        repId,
      )

      db.exec('COMMIT')
    } catch (err) {
      db.exec('ROLLBACK')
      throw err
    }

    return NextResponse.json({
      lead: getLeadWithActivity(db, id),
      opportunities: listOpportunitiesWithFollowUps(db),
      notifications: listNotifications(db),
    })
  } catch (err) {
    console.error('Assign lead failed:', err)
    return NextResponse.json({ error: 'Failed to assign lead.' }, { status: 500 })
  }
}
