import { NextResponse } from 'next/server'
import { HOSPITAL_TYPES, PRODUCTS } from '@/lib/constants'
import { getEmployeeSession } from '@/lib/server/auth'
import { getDb, rowToRep } from '@/lib/server/db'
import type { Availability, HospitalType, ProductInterest } from '@/lib/types'

const AVAILABILITIES: Availability[] = ['Available', 'Busy', 'On Leave']

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const employee = await getEmployeeSession()
    if (!employee) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const { id } = await context.params
    const isAdmin = employee.role === 'Administrator'
    const isSelfRep = employee.role === 'Sales Representative' && employee.repId === id
    if (!isAdmin && !isSelfRep) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const db = getDb()
    const row = db.prepare('SELECT * FROM sales_reps WHERE id = ?').get(id) as Record<string, unknown> | undefined
    if (!row) return NextResponse.json({ error: 'Representative not found.' }, { status: 404 })
    const existing = rowToRep(row)

    const body = (await request.json()) as Record<string, unknown>

    // Non-admin reps can only update their own availability
    if (!isAdmin) {
      const availability = String(body.availability ?? '') as Availability
      if (!AVAILABILITIES.includes(availability)) {
        return NextResponse.json({ error: 'Invalid availability status.' }, { status: 400 })
      }
      db.prepare('UPDATE sales_reps SET availability = ? WHERE id = ?').run(availability, id)
      const updated = db.prepare('SELECT * FROM sales_reps WHERE id = ?').get(id) as Record<string, unknown>
      return NextResponse.json({ rep: rowToRep(updated) })
    }

    const name = body.name !== undefined ? String(body.name).trim() : existing.name
    const email = body.email !== undefined ? String(body.email).trim().toLowerCase() : existing.email
    const phone = body.phone !== undefined ? String(body.phone).trim() : existing.phone
    const city = body.city !== undefined ? String(body.city).trim() : existing.city
    const state = body.state !== undefined ? String(body.state).trim() : existing.state
    const territory =
      body.territory !== undefined
        ? (Array.isArray(body.territory) ? body.territory.map((x) => String(x).trim()).filter(Boolean) : [])
        : existing.territory
    const products =
      body.products !== undefined
        ? (Array.isArray(body.products) ? body.products.map(String) : []).filter((p): p is ProductInterest =>
            PRODUCTS.includes(p as ProductInterest),
          )
        : existing.products
    const segments =
      body.segments !== undefined
        ? (Array.isArray(body.segments) ? body.segments.map(String) : []).filter((s): s is HospitalType =>
            HOSPITAL_TYPES.includes(s as HospitalType),
          )
        : existing.segments
    const capacity = body.capacity !== undefined ? Number(body.capacity) : existing.capacity
    const availability = (body.availability !== undefined ? String(body.availability) : existing.availability) as Availability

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

    const dup = db.prepare('SELECT id FROM sales_reps WHERE LOWER(email) = ? AND id != ?').get(email, id)
    if (dup) return NextResponse.json({ error: 'Another representative already uses this email.' }, { status: 409 })

    db.prepare(
      `UPDATE sales_reps
       SET name = ?, email = ?, phone = ?, city = ?, state = ?, territory_json = ?, products_json = ?, segments_json = ?, capacity = ?, availability = ?
       WHERE id = ?`,
    ).run(
      name,
      email,
      phone,
      city,
      state,
      JSON.stringify(territory.length ? territory : [city]),
      JSON.stringify(products),
      JSON.stringify(segments),
      capacity,
      availability,
      id,
    )

    const updated = db.prepare('SELECT * FROM sales_reps WHERE id = ?').get(id) as Record<string, unknown>
    return NextResponse.json({ rep: rowToRep(updated) })
  } catch (err) {
    console.error('Update rep failed:', err)
    return NextResponse.json({ error: 'Failed to update representative.' }, { status: 500 })
  }
}
