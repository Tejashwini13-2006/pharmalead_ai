import crypto from 'node:crypto'
import { NextResponse } from 'next/server'
import { STAGE_TO_STATUS, STAGES } from '@/lib/constants'
import { getEmployeeSession } from '@/lib/server/auth'
import { getDb, getLeadWithActivity, listOpportunitiesWithFollowUps } from '@/lib/server/db'
import type { OpportunityStage } from '@/lib/types'

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const employee = await getEmployeeSession()
    if (!employee) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const { id } = await context.params
    const body = (await request.json()) as Record<string, unknown>
    const stage = String(body.stage ?? '') as OpportunityStage
    if (!STAGES.includes(stage)) return NextResponse.json({ error: 'Invalid opportunity stage.' }, { status: 400 })

    const db = getDb()
    const opp = db.prepare('SELECT * FROM opportunities WHERE id = ?').get(id) as Record<string, unknown> | undefined
    if (!opp) return NextResponse.json({ error: 'Opportunity not found' }, { status: 404 })
    if (employee.role === 'Sales Representative' && String(opp.rep_id) !== employee.repId) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const now = new Date().toISOString()
    const touchesContact = !['New', 'Qualified'].includes(stage)
    const leadId = String(opp.lead_id)
    const nextFollowUp = stage === 'Converted' || stage === 'Lost' ? null : (opp.next_follow_up as string | null)
    const lastContact = touchesContact ? now : (opp.last_contact as string | null)

    db.exec('BEGIN')
    try {
      db.prepare(`UPDATE opportunities SET stage = ?, last_contact = ?, next_follow_up = ?, updated_at = ? WHERE id = ?`).run(
        stage,
        lastContact,
        nextFollowUp,
        now,
        id,
      )

      db.prepare(
        `UPDATE leads
         SET status = ?,
             qualified = CASE WHEN ? = 'New' THEN qualified ELSE 1 END,
             engagement = engagement + ?,
             updated_at = ?
         WHERE id = ?`,
      ).run(STAGE_TO_STATUS[stage], stage, touchesContact ? 1 : 0, now, leadId)

      db.prepare(`INSERT INTO activity_logs (id, lead_id, at, actor, message) VALUES (?, ?, ?, ?, ?)`).run(
        `act-${crypto.randomUUID().slice(0, 8)}`,
        leadId,
        now,
        employee.name,
        `Opportunity stage updated to ${stage}`,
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
    console.error('Update opportunity stage failed:', err)
    return NextResponse.json({ error: 'Failed to update opportunity.' }, { status: 500 })
  }
}
