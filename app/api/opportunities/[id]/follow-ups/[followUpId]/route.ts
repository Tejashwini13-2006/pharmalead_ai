import crypto from 'node:crypto'
import { NextResponse } from 'next/server'
import { getEmployeeSession } from '@/lib/server/auth'
import { getDb, getLeadWithActivity, listOpportunitiesWithFollowUps } from '@/lib/server/db'

export async function PATCH(_request: Request, context: { params: Promise<{ id: string; followUpId: string }> }) {
  try {
    const employee = await getEmployeeSession()
    if (!employee) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const { id, followUpId } = await context.params
    const db = getDb()
    const opp = db.prepare('SELECT * FROM opportunities WHERE id = ?').get(id) as Record<string, unknown> | undefined
    if (!opp) return NextResponse.json({ error: 'Opportunity not found' }, { status: 404 })
    if (employee.role === 'Sales Representative' && String(opp.rep_id) !== employee.repId) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const fu = db
      .prepare('SELECT * FROM follow_ups WHERE id = ? AND opportunity_id = ?')
      .get(followUpId, id) as Record<string, unknown> | undefined
    if (!fu) return NextResponse.json({ error: 'Follow-up not found' }, { status: 404 })

    const now = new Date().toISOString()
    const leadId = String(opp.lead_id)

    db.exec('BEGIN')
    try {
      db.prepare('UPDATE follow_ups SET completed = 1 WHERE id = ?').run(followUpId)
      const nextPending = db
        .prepare('SELECT date FROM follow_ups WHERE opportunity_id = ? AND completed = 0 ORDER BY date ASC LIMIT 1')
        .get(id) as { date: string } | undefined

      db.prepare('UPDATE opportunities SET last_contact = ?, next_follow_up = ?, updated_at = ? WHERE id = ?').run(
        now,
        nextPending?.date ?? null,
        now,
        id,
      )

      db.prepare('UPDATE leads SET engagement = engagement + 1, updated_at = ? WHERE id = ?').run(now, leadId)
      db.prepare(`INSERT INTO activity_logs (id, lead_id, at, actor, message) VALUES (?, ?, ?, ?, ?)`).run(
        `act-${crypto.randomUUID().slice(0, 8)}`,
        leadId,
        now,
        employee.name,
        `${String(fu.type)} completed`,
      )

      db.exec('COMMIT')
    } catch (err) {
      db.exec('ROLLBACK')
      throw err
    }

    return NextResponse.json({
      lead: getLeadWithActivity(db, leadId),
      opportunities: listOpportunitiesWithFollowUps(db),
    })
  } catch (err) {
    console.error('Complete follow-up failed:', err)
    return NextResponse.json({ error: 'Failed to complete follow-up.' }, { status: 500 })
  }
}
