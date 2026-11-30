import { NextResponse } from 'next/server'
import { HOSPITAL_TYPES } from '@/lib/constants'
import { getHospitalSession } from '@/lib/server/auth'
import { getDb, rowToHospital } from '@/lib/server/db'
import type { HospitalType } from '@/lib/types'

export async function PATCH(request: Request) {
  try {
    const hospital = await getHospitalSession()
    if (!hospital) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const body = (await request.json()) as Record<string, unknown>
    const name = String(body.name ?? hospital.name).trim()
    const contactPerson = String(body.contactPerson ?? hospital.contactPerson).trim()
    const phone = String(body.phone ?? hospital.phone).trim()
    const city = String(body.city ?? hospital.city).trim()
    const state = String(body.state ?? hospital.state).trim()
    const type = String(body.type ?? hospital.type) as HospitalType
    const department = String(body.department ?? hospital.department).trim()

    if (name.length < 3) return NextResponse.json({ error: 'Hospital name must be at least 3 characters.' }, { status: 400 })
    if (contactPerson.length < 2) return NextResponse.json({ error: 'Contact person name is required.' }, { status: 400 })
    if (!phone) return NextResponse.json({ error: 'Phone number is required.' }, { status: 400 })
    if (!city || !state) return NextResponse.json({ error: 'City and state are required.' }, { status: 400 })
    if (!HOSPITAL_TYPES.includes(type)) return NextResponse.json({ error: 'Invalid hospital type.' }, { status: 400 })
    if (!department) return NextResponse.json({ error: 'Department is required.' }, { status: 400 })

    const db = getDb()
    db.prepare(
      `UPDATE hospitals
       SET name = ?, contact_person = ?, phone = ?, city = ?, state = ?, type = ?, department = ?
       WHERE id = ?`,
    ).run(name, contactPerson, phone, city, state, type, department, hospital.id)

    const row = db.prepare('SELECT * FROM hospitals WHERE id = ?').get(hospital.id) as Record<string, unknown>
    return NextResponse.json({ hospital: rowToHospital(row) })
  } catch (err) {
    console.error('Update hospital profile failed:', err)
    return NextResponse.json({ error: 'Failed to update hospital profile.' }, { status: 500 })
  }
}
