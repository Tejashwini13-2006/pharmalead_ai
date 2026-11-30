import crypto from 'node:crypto'
import { NextResponse } from 'next/server'
import { canManageLeads } from '@/lib/lead-utils'
import { scoreLead } from '@/lib/scoring'
import { getEmployeeSession } from '@/lib/server/auth'
import { getDb, getLeadWithActivity, listOpportunitiesWithFollowUps } from '@/lib/server/db'

export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const employee = await getEmployeeSession()
    if (!employee) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    if (!canManageLeads(employee.role)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

    const { id } = await context.params
    const db = getDb()
    const lead = getLeadWithActivity(db, id)
    if (!lead) return NextResponse.json({ error: 'Lead not found' }, { status: 404 })

    const score = scoreLead(lead)
    const now = new Date().toISOString()
    const nextStatus = lead.status === 'Submitted' ? 'Under Review' : lead.status

    db.exec('BEGIN')
    try {
      db.prepare(`UPDATE leads SET qualified = 1, status = ?, updated_at = ? WHERE id = ?`).run(nextStatus, now, id)
      db.prepare(`INSERT INTO activity_logs (id, lead_id, at, actor, message) VALUES (?, ?, ?, ?, ?)`).run(
        `act-${crypto.randomUUID().slice(0, 8)}`,
        id,
        now,
        employee.name,
        `Qualified with prototype score ${score.total}/100 (${score.priority} priority)`,
      )
      db.prepare(`UPDATE opportunities SET stage = 'Qualified', updated_at = ? WHERE lead_id = ? AND stage = 'New'`).run(now, id)
      db.exec('COMMIT')
    } catch (err) {
      db.exec('ROLLBACK')
      throw err
    }

    return NextResponse.json({
      lead: getLeadWithActivity(db, id),
      opportunities: listOpportunitiesWithFollowUps(db),
    })
  } catch (err) {
    console.error('Qualify lead failed:', err)
    return NextResponse.json({ error: 'Failed to qualify lead.' }, { status: 500 })
  }
}
