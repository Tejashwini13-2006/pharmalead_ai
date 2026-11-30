import crypto from 'node:crypto'
import { NextResponse } from 'next/server'
import { FOLLOW_UP_TYPES } from '@/lib/constants'
import { getEmployeeSession } from '@/lib/server/auth'
import { getDb, getLeadWithActivity, listOpportunitiesWithFollowUps } from '@/lib/server/db'
import type { FollowUpType } from '@/lib/types'

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const employee = await getEmployeeSession()
    if (!employee) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const { id } = await context.params
    const body = (await request.json()) as Record<string, unknown>
    const dateInput = String(body.date ?? '').trim()
    const type = String(body.type ?? '') as FollowUpType
    const notes = String(body.notes ?? '').trim()

    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateInput)) {
      return NextResponse.json({ error: 'Choose a valid follow-up date.' }, { status: 400 })
    }
    if (!FOLLOW_UP_TYPES.includes(type)) {
      return NextResponse.json({ error: 'Invalid follow-up type.' }, { status: 400 })
    }

    const db = getDb()
    const opp = db.prepare('SELECT * FROM opportunities WHERE id = ?').get(id) as Record<string, unknown> | undefined
    if (!opp) return NextResponse.json({ error: 'Opportunity not found' }, { status: 404 })
    if (employee.role === 'Sales Representative' && String(opp.rep_id) !== employee.repId) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const now = new Date().toISOString()
    const isoDate = new Date(`${dateInput}T10:00:00+05:30`).toISOString()
    const leadId = String(opp.lead_id)

    db.exec('BEGIN')
    try {
      db.prepare(
        `INSERT INTO follow_ups (id, opportunity_id, date, type, notes, completed, created_by)
         VALUES (?, ?, ?, ?, ?, 0, ?)`,
      ).run(`fu-${crypto.randomUUID().slice(0, 8)}`, id, isoDate, type, notes, employee.name)

      db.prepare(`UPDATE opportunities SET next_follow_up = ?, updated_at = ? WHERE id = ?`).run(isoDate, now, id)

      db.prepare(`INSERT INTO activity_logs (id, lead_id, at, actor, message) VALUES (?, ?, ?, ?, ?)`).run(
        `act-${crypto.randomUUID().slice(0, 8)}`,
        leadId,
        now,
        employee.name,
        `${type} follow-up scheduled for ${dateInput}`,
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
    console.error('Schedule follow-up failed:', err)
    return NextResponse.json({ error: 'Failed to schedule follow-up.' }, { status: 500 })
  }
}
