import crypto from 'node:crypto'
import { NextResponse } from 'next/server'
import { HOSPITAL_TYPES, PRODUCTS } from '@/lib/constants'
import { getEmployeeSession } from '@/lib/server/auth'
import { getDb, rowToRep } from '@/lib/server/db'
import type { Availability, HospitalType, ProductInterest } from '@/lib/types'

const AVAILABILITIES: Availability[] = ['Available', 'Busy', 'On Leave']

export async function GET() {
  const employee = await getEmployeeSession()
  if (!employee) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const db = getDb()
  const reps = (db.prepare('SELECT * FROM sales_reps ORDER BY name ASC').all() as Record<string, unknown>[]).map(rowToRep)
  return NextResponse.json({ reps })
}

export async function POST(request: Request) {
  try {
    const employee = await getEmployeeSession()
    if (!employee) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    if (employee.role !== 'Administrator') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

    const body = (await request.json()) as Record<string, unknown>
    const name = String(body.name ?? '').trim()
    const email = String(body.email ?? '').trim().toLowerCase()
    const phone = String(body.phone ?? '').trim()
    const city = String(body.city ?? '').trim()
    const state = String(body.state ?? '').trim()
    const territory = Array.isArray(body.territory)
      ? body.territory.map((x) => String(x).trim()).filter(Boolean)
      : []
    const products = (Array.isArray(body.products) ? body.products.map(String) : []).filter((p): p is ProductInterest =>
      PRODUCTS.includes(p as ProductInterest),
    )
    const segments = (Array.isArray(body.segments) ? body.segments.map(String) : []).filter((s): s is HospitalType =>
      HOSPITAL_TYPES.includes(s as HospitalType),
    )
    const capacity = Number(body.capacity ?? 8)
    const availability = (body.availability ? String(body.availability) : 'Available') as Availability

    if (name.length < 2) return NextResponse.json({ error: 'Representative name is required.' }, { status: 400 })
    if (!/^\S+@\S+\.\S+$/.test(email)) return NextResponse.json({ error: 'Enter a valid email address.' }, { status: 400 })
    if (!phone || !city || !state) return NextResponse.json({ error: 'Phone, city, and state are required.' }, { status: 400 })
    if (products.length === 0) return NextResponse.json({ error: 'Select at least one product specialization.' }, { status: 400 })
    if (segments.length === 0) return NextResponse.json({ error: 'Select at least one hospital segment.' }, { status: 400 })
    if (!Number.isInteger(capacity) || capacity < 1 || capacity > 50) {
      return NextResponse.json({ error: 'Capacity must be between 1 and 50.' }, { status: 400 })
    }
    if (!AVAILABILITIES.includes(availability)) {
      return NextResponse.json({ error: 'Invalid availability status.' }, { status: 400 })
    }

    const db = getDb()
    if (db.prepare('SELECT id FROM sales_reps WHERE LOWER(email) = ?').get(email)) {
      return NextResponse.json({ error: 'A representative with this email already exists.' }, { status: 409 })
    }

    const id = `rep-${crypto.randomUUID().slice(0, 8)}`
    const finalTerritory = territory.length > 0 ? territory : [city]

    db.prepare(
      `INSERT INTO sales_reps (id, name, email, phone, city, state, territory_json, products_json, segments_json, capacity, availability)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      id,
      name,
      email,
      phone,
      city,
      state,
      JSON.stringify(finalTerritory),
      JSON.stringify(products),
      JSON.stringify(segments),
      capacity,
      availability,
    )

    const row = db.prepare('SELECT * FROM sales_reps WHERE id = ?').get(id) as Record<string, unknown>
    return NextResponse.json({ rep: rowToRep(row) }, { status: 201 })
  } catch (err) {
    console.error('Create rep failed:', err)
    return NextResponse.json({ error: 'Failed to create representative.' }, { status: 500 })
  }
}
