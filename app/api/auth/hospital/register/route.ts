import crypto from 'node:crypto'
import { NextResponse } from 'next/server'
import { HOSPITAL_TYPES } from '@/lib/constants'
import { hashPassword } from '@/lib/server/auth'
import { getDb, rowToHospital } from '@/lib/server/db'
import type { HospitalType } from '@/lib/types'

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as Record<string, unknown>
    const name = String(body.name ?? '').trim()
    const contactPerson = String(body.contactPerson ?? '').trim()
    const email = String(body.email ?? '').trim().toLowerCase()
    const phone = String(body.phone ?? '').trim()
    const city = String(body.city ?? '').trim()
    const state = String(body.state ?? '').trim()
    const type = String(body.type ?? '') as HospitalType
    const department = String(body.department ?? '').trim()
    const password = String(body.password ?? '')

    if (name.length < 3) return NextResponse.json({ error: 'Hospital name must be at least 3 characters.' }, { status: 400 })
    if (contactPerson.length < 2) return NextResponse.json({ error: 'Contact person name is required.' }, { status: 400 })
    if (!/^\S+@\S+\.\S+$/.test(email)) return NextResponse.json({ error: 'Enter a valid official email.' }, { status: 400 })
    if (!phone) return NextResponse.json({ error: 'Phone number is required.' }, { status: 400 })
    if (!city || !state) return NextResponse.json({ error: 'City and state are required.' }, { status: 400 })
    if (!HOSPITAL_TYPES.includes(type)) return NextResponse.json({ error: 'Invalid hospital type.' }, { status: 400 })
    if (!department) return NextResponse.json({ error: 'Department is required.' }, { status: 400 })
    if (password.length < 8 || !/\d/.test(password) || !/[A-Za-z]/.test(password)) {
      return NextResponse.json({ error: 'Password must be at least 8 characters with letters and a number.' }, { status: 400 })
    }

    const db = getDb()
    const existing = db.prepare('SELECT id FROM hospitals WHERE LOWER(email) = ?').get(email)
    if (existing) {
      return NextResponse.json({ error: 'An account with this email already exists.' }, { status: 409 })
    }

    const id = `hosp-${crypto.randomUUID().slice(0, 8)}`
    const createdAt = new Date().toISOString()
    db.prepare(
      `INSERT INTO hospitals (id, name, contact_person, email, phone, city, state, type, department, password_hash, created_at, is_sample)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
    ).run(id, name, contactPerson, email, phone, city, state, type, department, hashPassword(password), createdAt)

    const row = db.prepare('SELECT * FROM hospitals WHERE id = ?').get(id) as Record<string, unknown>
    return NextResponse.json({ hospital: rowToHospital(row) }, { status: 201 })
  } catch (err) {
    console.error('Hospital registration failed:', err)
    return NextResponse.json({ error: 'Failed to register hospital.' }, { status: 500 })
  }
}
