import crypto from 'node:crypto'
import { NextResponse } from 'next/server'
import { HOSPITAL_TYPES, LEAD_SOURCES, PRODUCTS } from '@/lib/constants'
import { canManageLeads } from '@/lib/lead-utils'
import { scoreLead } from '@/lib/scoring'
import { getEmployeeSession, getHospitalSession } from '@/lib/server/auth'
import { getDb, getLeadWithActivity, listLeadsWithActivity, listNotifications, nextReferenceNumber } from '@/lib/server/db'
import type { HospitalType, LeadSource, ProductInterest } from '@/lib/types'

export async function GET() {
  const employee = await getEmployeeSession()
  if (employee) {
    const db = getDb()
    const leads = listLeadsWithActivity(db)
    const scoped =
      employee.role === 'Sales Representative'
        ? leads.filter((l) => l.assignedRepId === employee.repId)
        : leads
    return NextResponse.json({ leads: scoped })
  }

  const hospital = await getHospitalSession()
  if (hospital) {
    const db = getDb()
    return NextResponse.json({ leads: listLeadsWithActivity(db, hospital.id) })
  }

  return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as Record<string, unknown>
    const mode = String(body.mode ?? '')

    const db = getDb()
    const now = new Date().toISOString()

    if (mode === 'hospital-inquiry') {
      const hospital = await getHospitalSession()
      if (!hospital) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

      const productInterest = String(body.productInterest ?? '') as ProductInterest
      const department = String(body.department ?? '').trim()
      const requirements = String(body.requirements ?? '').trim()
      const expectedQuantity = body.expectedQuantity == null || body.expectedQuantity === '' ? undefined : Number(body.expectedQuantity)
      const additionalInfo = body.additionalInfo ? String(body.additionalInfo).trim() : undefined

      if (!PRODUCTS.includes(productInterest)) return NextResponse.json({ error: 'Select a valid product interest.' }, { status: 400 })
      if (!department) return NextResponse.json({ error: 'Department is required.' }, { status: 400 })
      if (requirements.length < 20) return NextResponse.json({ error: 'Describe requirements in at least 20 characters.' }, { status: 400 })
      if (expectedQuantity !== undefined && (!Number.isFinite(expectedQuantity) || expectedQuantity <= 0)) {
        return NextResponse.json({ error: 'Expected quantity must be a positive number.' }, { status: 400 })
      }

      const id = `lead-${crypto.randomUUID().slice(0, 8)}`
      const reference = nextReferenceNumber(db)

      db.exec('BEGIN')
      try {
        db.prepare(
          `INSERT INTO leads (
            id, reference, hospital_id, hospital_name, contact_person, email, phone, city, state,
            hospital_type, department, product_interest, requirements, expected_quantity, additional_info,
            source, status, qualified, assigned_rep_id, engagement, created_at, updated_at, is_sample
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Hospital Portal', 'Submitted', 0, NULL, 1, ?, ?, 0)`,
        ).run(
          id,
          reference,
          hospital.id,
          hospital.name,
          hospital.contactPerson,
          hospital.email,
          hospital.phone,
          hospital.city,
          hospital.state,
          hospital.type,
          department,
          productInterest,
          requirements,
          expectedQuantity ?? null,
          additionalInfo ?? null,
          now,
          now,
        )

        db.prepare(`INSERT INTO activity_logs (id, lead_id, at, actor, message) VALUES (?, ?, ?, ?, ?)`).run(
          `act-${crypto.randomUUID().slice(0, 8)}`,
          id,
          now,
          hospital.contactPerson,
          'Inquiry submitted via Hospital Portal',
        )

        const created = getLeadWithActivity(db, id)!
        const score = scoreLead(created)

        db.prepare(
          `INSERT INTO notifications (id, type, title, message, created_at, read, lead_id, rep_id)
           VALUES (?, 'New Inquiry', ?, ?, ?, 0, ?, NULL)`,
        ).run(
          `n-${crypto.randomUUID().slice(0, 8)}`,
          `New inquiry from ${hospital.name}`,
          `${productInterest} · ${hospital.city} · ${reference}`,
          now,
          id,
        )

        if (score.priority === 'High') {
          db.prepare(
            `INSERT INTO notifications (id, type, title, message, created_at, read, lead_id, rep_id)
             VALUES (?, 'High Priority', ?, ?, ?, 0, ?, NULL)`,
          ).run(
            `n-${crypto.randomUUID().slice(0, 8)}`,
            'High-priority lead awaiting assignment',
            `${hospital.name} scored ${score.total}/100 with prototype scoring.`,
            now,
            id,
          )
        }

        db.exec('COMMIT')
        return NextResponse.json({ lead: created }, { status: 201 })
      } catch (err) {
        db.exec('ROLLBACK')
        throw err
      }
    }

    // Manual lead creation by company staff (Administrator or Sales Manager)
    const employee = await getEmployeeSession()
    if (!employee) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    if (!canManageLeads(employee.role)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

    const hospitalName = String(body.hospitalName ?? '').trim()
    const contactPerson = String(body.contactPerson ?? '').trim()
    const email = String(body.email ?? '').trim().toLowerCase()
    const phone = String(body.phone ?? '').trim()
    const city = String(body.city ?? '').trim()
    const state = String(body.state ?? '').trim()
    const hospitalType = String(body.hospitalType ?? '') as HospitalType
    const department = String(body.department ?? '').trim()
    const productInterest = String(body.productInterest ?? '') as ProductInterest
    const requirements = String(body.requirements ?? '').trim()
    const expectedQuantity = body.expectedQuantity == null || body.expectedQuantity === '' ? undefined : Number(body.expectedQuantity)
    const additionalInfo = body.additionalInfo ? String(body.additionalInfo).trim() : undefined
    const source = String(body.source ?? 'Manual Entry') as LeadSource

    if (hospitalName.length < 3) return NextResponse.json({ error: 'Hospital name is required.' }, { status: 400 })
    if (contactPerson.length < 2) return NextResponse.json({ error: 'Contact person is required.' }, { status: 400 })
    if (!/^\S+@\S+\.\S+$/.test(email)) return NextResponse.json({ error: 'Enter a valid email.' }, { status: 400 })
    if (!phone || !city || !state) return NextResponse.json({ error: 'Phone, city, and state are required.' }, { status: 400 })
    if (!HOSPITAL_TYPES.includes(hospitalType)) return NextResponse.json({ error: 'Invalid hospital type.' }, { status: 400 })
    if (!department) return NextResponse.json({ error: 'Department is required.' }, { status: 400 })
    if (!PRODUCTS.includes(productInterest)) return NextResponse.json({ error: 'Invalid product interest.' }, { status: 400 })
    if (!LEAD_SOURCES.includes(source)) return NextResponse.json({ error: 'Invalid lead source.' }, { status: 400 })
    if (requirements.length < 10) return NextResponse.json({ error: 'Requirements must be at least 10 characters.' }, { status: 400 })
    if (expectedQuantity !== undefined && (!Number.isFinite(expectedQuantity) || expectedQuantity <= 0)) {
      return NextResponse.json({ error: 'Expected quantity must be a positive number.' }, { status: 400 })
    }

    const id = `lead-${crypto.randomUUID().slice(0, 8)}`
    const reference = nextReferenceNumber(db)

    db.exec('BEGIN')
    try {
      db.prepare(
        `INSERT INTO leads (
          id, reference, hospital_id, hospital_name, contact_person, email, phone, city, state,
          hospital_type, department, product_interest, requirements, expected_quantity, additional_info,
          source, status, qualified, assigned_rep_id, engagement, created_at, updated_at, is_sample
        ) VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Submitted', 0, NULL, 1, ?, ?, 0)`,
      ).run(
        id,
        reference,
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
        source,
        now,
        now,
      )

      db.prepare(`INSERT INTO activity_logs (id, lead_id, at, actor, message) VALUES (?, ?, ?, ?, ?)`).run(
        `act-${crypto.randomUUID().slice(0, 8)}`,
        id,
        now,
        employee.name,
        `Lead created manually (${source})`,
      )

      const created = getLeadWithActivity(db, id)!
      const score = scoreLead(created)

      db.prepare(
        `INSERT INTO notifications (id, type, title, message, created_at, read, lead_id, rep_id)
         VALUES (?, 'New Inquiry', ?, ?, ?, 0, ?, NULL)`,
      ).run(
        `n-${crypto.randomUUID().slice(0, 8)}`,
        `New lead: ${hospitalName}`,
        `${productInterest} · ${city} · ${reference}`,
        now,
        id,
      )

      if (score.priority === 'High') {
        db.prepare(
          `INSERT INTO notifications (id, type, title, message, created_at, read, lead_id, rep_id)
           VALUES (?, 'High Priority', ?, ?, ?, 0, ?, NULL)`,
        ).run(
          `n-${crypto.randomUUID().slice(0, 8)}`,
          'High-priority lead awaiting assignment',
          `${hospitalName} scored ${score.total}/100 with prototype scoring.`,
          now,
          id,
        )
      }

      const notifications = listNotifications(db)
      db.exec('COMMIT')
      return NextResponse.json({ lead: created, notifications }, { status: 201 })
    } catch (err) {
      db.exec('ROLLBACK')
      throw err
    }
  } catch (err) {
    console.error('Create lead failed:', err)
    return NextResponse.json({ error: 'Failed to create lead.' }, { status: 500 })
  }
}
