import crypto from 'node:crypto'
import { NextResponse } from 'next/server'
import { HOSPITAL_TYPES, INQUIRY_STATUSES, PRODUCTS } from '@/lib/constants'
import { canManageLeads } from '@/lib/lead-utils'
import { getEmployeeSession } from '@/lib/server/auth'
import { getDb, getLeadWithActivity, listOpportunitiesWithFollowUps } from '@/lib/server/db'
import type { HospitalType, InquiryStatus, ProductInterest } from '@/lib/types'

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const employee = await getEmployeeSession()
  if (!employee) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id } = await context.params
  const db = getDb()
  const lead = getLeadWithActivity(db, id)
  if (!lead) return NextResponse.json({ error: 'Lead not found' }, { status: 404 })
  if (employee.role === 'Sales Representative' && lead.assignedRepId !== employee.repId) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }
  return NextResponse.json({ lead })
}

function syncOpportunityOnStatus(db: ReturnType<typeof getDb>, leadId: string, status: InquiryStatus, qualified: boolean, now: string) {
  const opp = db.prepare('SELECT id, stage FROM opportunities WHERE lead_id = ?').get(leadId) as
    | { id: string; stage: string }
    | undefined
  if (!opp) return

  if (status === 'Closed' && opp.stage !== 'Converted' && opp.stage !== 'Lost') {
    db.prepare(`UPDATE opportunities SET stage = 'Lost', next_follow_up = NULL, updated_at = ? WHERE id = ?`).run(now, opp.id)
  } else if (status === 'Contacted' && ['New', 'Qualified', 'Converted', 'Lost'].includes(opp.stage)) {
    db.prepare(`UPDATE opportunities SET stage = 'Contacted', last_contact = ?, updated_at = ? WHERE id = ?`).run(now, now, opp.id)
  } else if (status === 'In Progress' && ['New', 'Qualified', 'Contacted', 'Converted', 'Lost'].includes(opp.stage)) {
    db.prepare(`UPDATE opportunities SET stage = 'Demo Scheduled', last_contact = ?, updated_at = ? WHERE id = ?`).run(now, now, opp.id)
  } else if ((status === 'Submitted' || status === 'Under Review') && (opp.stage === 'Converted' || opp.stage === 'Lost')) {
    const nextStage = qualified ? 'Qualified' : 'New'
    db.prepare(`UPDATE opportunities SET stage = ?, updated_at = ? WHERE id = ?`).run(nextStage, now, opp.id)
  }
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const employee = await getEmployeeSession()
    if (!employee) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const { id } = await context.params
    const db = getDb()
    const existing = getLeadWithActivity(db, id)
    if (!existing) return NextResponse.json({ error: 'Lead not found' }, { status: 404 })

    if (employee.role === 'Sales Representative' && existing.assignedRepId !== employee.repId) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const body = (await request.json()) as Record<string, unknown>
    const now = new Date().toISOString()

    db.exec('BEGIN')
    try {
      // 1. Update inquiry status
      if (typeof body.status === 'string') {
        const status = body.status as InquiryStatus
        if (!INQUIRY_STATUSES.includes(status)) {
          db.exec('ROLLBACK')
          return NextResponse.json({ error: 'Invalid inquiry status.' }, { status: 400 })
        }

        const touchesContact = status === 'Contacted' || status === 'In Progress'
        db.prepare(`UPDATE leads SET status = ?, engagement = engagement + ?, updated_at = ? WHERE id = ?`).run(
          status,
          touchesContact ? 1 : 0,
          now,
          id,
        )
        db.prepare(`INSERT INTO activity_logs (id, lead_id, at, actor, message, is_internal) VALUES (?, ?, ?, ?, ?, 0)`).run(
          `act-${crypto.randomUUID().slice(0, 8)}`,
          id,
          now,
          employee.name,
          `Status updated to ${status}`,
        )
        syncOpportunityOnStatus(db, id, status, existing.qualified, now)
      }

      // 2. Edit lead details
      if (body.fields && typeof body.fields === 'object') {
        const f = body.fields as Record<string, unknown>
        const hospitalName = f.hospitalName !== undefined ? String(f.hospitalName).trim() : existing.hospitalName
        const contactPerson = f.contactPerson !== undefined ? String(f.contactPerson).trim() : existing.contactPerson
        const email = f.email !== undefined ? String(f.email).trim().toLowerCase() : existing.email
        const phone = f.phone !== undefined ? String(f.phone).trim() : existing.phone
        const city = f.city !== undefined ? String(f.city).trim() : existing.city
        const state = f.state !== undefined ? String(f.state).trim() : existing.state
        const hospitalType = (f.hospitalType !== undefined ? String(f.hospitalType) : existing.hospitalType) as HospitalType
        const department = f.department !== undefined ? String(f.department).trim() : existing.department
        const productInterest = (f.productInterest !== undefined ? String(f.productInterest) : existing.productInterest) as ProductInterest
        const requirements = f.requirements !== undefined ? String(f.requirements).trim() : existing.requirements
        const expectedQuantity =
          f.expectedQuantity === null || f.expectedQuantity === ''
            ? undefined
            : f.expectedQuantity !== undefined
              ? Number(f.expectedQuantity)
              : existing.expectedQuantity
        const additionalInfo =
          f.additionalInfo === null
            ? undefined
            : f.additionalInfo !== undefined
              ? String(f.additionalInfo).trim() || undefined
              : existing.additionalInfo

        if (hospitalName.length < 3) {
          db.exec('ROLLBACK')
          return NextResponse.json({ error: 'Hospital name must be at least 3 characters.' }, { status: 400 })
        }
        if (contactPerson.length < 2) {
          db.exec('ROLLBACK')
          return NextResponse.json({ error: 'Contact person is required.' }, { status: 400 })
        }
        if (!/^\S+@\S+\.\S+$/.test(email)) {
          db.exec('ROLLBACK')
          return NextResponse.json({ error: 'Enter a valid email address.' }, { status: 400 })
        }
        if (!phone || !city || !state || !department) {
          db.exec('ROLLBACK')
          return NextResponse.json({ error: 'Phone, city, state, and department are required.' }, { status: 400 })
        }
        if (!HOSPITAL_TYPES.includes(hospitalType) || !PRODUCTS.includes(productInterest)) {
          db.exec('ROLLBACK')
          return NextResponse.json({ error: 'Invalid hospital type or product interest.' }, { status: 400 })
        }
        if (requirements.length < 10) {
          db.exec('ROLLBACK')
          return NextResponse.json({ error: 'Requirements must be at least 10 characters.' }, { status: 400 })
        }
        if (expectedQuantity !== undefined && (!Number.isFinite(expectedQuantity) || expectedQuantity <= 0)) {
          db.exec('ROLLBACK')
          return NextResponse.json({ error: 'Expected quantity must be a positive number.' }, { status: 400 })
        }

        db.prepare(
          `UPDATE leads
           SET hospital_name = ?, contact_person = ?, email = ?, phone = ?, city = ?, state = ?,
               hospital_type = ?, department = ?, product_interest = ?, requirements = ?,
               expected_quantity = ?, additional_info = ?, updated_at = ?
           WHERE id = ?`,
        ).run(
          hospitalName,
          contactPerson,
          email,
          phone,
          city,
          state,
          hospitalType,
          department,
          productInterest,
          requirements,
          expectedQuantity ?? null,
          additionalInfo ?? null,
          now,
          id,
        )

        db.prepare(`INSERT INTO activity_logs (id, lead_id, at, actor, message, is_internal) VALUES (?, ?, ?, ?, ?, 1)`).run(
          `act-${crypto.randomUUID().slice(0, 8)}`,
          id,
          now,
          employee.name,
          'Updated lead details',
        )
      }

      // 3. Add internal note
      if (typeof body.note === 'string' && body.note.trim()) {
        const note = body.note.trim()
        db.prepare(`UPDATE leads SET updated_at = ? WHERE id = ?`).run(now, id)
        db.prepare(`INSERT INTO activity_logs (id, lead_id, at, actor, message, is_internal) VALUES (?, ?, ?, ?, ?, 1)`).run(
          `act-${crypto.randomUUID().slice(0, 8)}`,
          id,
          now,
          employee.name,
          `Internal note: ${note}`,
        )
      }

      // 4. Record outreach (Call / Email)
      if (body.outreach && typeof body.outreach === 'object') {
        const o = body.outreach as Record<string, unknown>
        const channel = o.channel === 'Email' ? 'Email' : 'Call'
        const summary = String(o.summary ?? '').trim()
        const markContacted = Boolean(o.markContacted)
        const nextStatus: InquiryStatus =
          markContacted && (existing.status === 'Submitted' || existing.status === 'Under Review')
            ? 'Contacted'
            : existing.status

        db.prepare(`UPDATE leads SET status = ?, engagement = engagement + 1, updated_at = ? WHERE id = ?`).run(
          nextStatus,
          now,
          id,
        )
        db.prepare(`INSERT INTO activity_logs (id, lead_id, at, actor, message, is_internal) VALUES (?, ?, ?, ?, ?, 0)`).run(
          `act-${crypto.randomUUID().slice(0, 8)}`,
          id,
          now,
          employee.name,
          summary ? `${channel} logged: ${summary}` : `${channel} outreach logged`,
        )

        const opp = db.prepare('SELECT id, stage FROM opportunities WHERE lead_id = ?').get(id) as
          | { id: string; stage: string }
          | undefined
        if (opp) {
          if (markContacted && (opp.stage === 'New' || opp.stage === 'Qualified')) {
            db.prepare(`UPDATE opportunities SET stage = 'Contacted', last_contact = ?, updated_at = ? WHERE id = ?`).run(now, now, opp.id)
          } else {
            db.prepare(`UPDATE opportunities SET last_contact = ?, updated_at = ? WHERE id = ?`).run(now, now, opp.id)
          }
        }
      }

      db.exec('COMMIT')
    } catch (err) {
      db.exec('ROLLBACK')
      throw err
    }

    const lead = getLeadWithActivity(db, id)
    const opportunities = listOpportunitiesWithFollowUps(db)
    return NextResponse.json({ lead, opportunities })
  } catch (err) {
    console.error('Update lead failed:', err)
    return NextResponse.json({ error: 'Failed to update lead.' }, { status: 500 })
  }
}

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  const employee = await getEmployeeSession()
  if (!employee) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!canManageLeads(employee.role)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const { id } = await context.params
  const db = getDb()
  const result = db.prepare('DELETE FROM leads WHERE id = ?').run(id)
  if (result.changes === 0) return NextResponse.json({ error: 'Lead not found' }, { status: 404 })
  return NextResponse.json({ ok: true })
}
