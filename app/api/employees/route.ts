import crypto from 'node:crypto'
import { NextResponse } from 'next/server'
import { ROLES } from '@/lib/constants'
import { getEmployeeSession, hashPassword } from '@/lib/server/auth'
import { getDb, rowToEmployee } from '@/lib/server/db'
import type { EmployeeRole } from '@/lib/types'

export async function GET() {
  const employee = await getEmployeeSession()
  if (!employee) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (employee.role !== 'Administrator') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const db = getDb()
  const employees = (db.prepare('SELECT * FROM employees ORDER BY created_at ASC').all() as Record<string, unknown>[]).map(rowToEmployee)
  return NextResponse.json({ employees })
}

export async function POST(request: Request) {
  try {
    const current = await getEmployeeSession()
    if (!current) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    if (current.role !== 'Administrator') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

    const body = (await request.json()) as Record<string, unknown>
    const name = String(body.name ?? '').trim()
    const email = String(body.email ?? '').trim().toLowerCase()
    const password = String(body.password ?? '')
    const role = String(body.role ?? '') as EmployeeRole
    const repId = body.repId ? String(body.repId).trim() : undefined

    if (name.length < 2) return NextResponse.json({ error: 'Enter a full name.' }, { status: 400 })
    if (!/^\S+@\S+\.\S+$/.test(email)) return NextResponse.json({ error: 'Enter a valid email.' }, { status: 400 })
    if (password.length < 8) return NextResponse.json({ error: 'Password must be at least 8 characters.' }, { status: 400 })
    if (!ROLES.includes(role)) return NextResponse.json({ error: 'Invalid role.' }, { status: 400 })
    if (role === 'Sales Representative' && !repId) {
      return NextResponse.json({ error: 'Link a representative profile.' }, { status: 400 })
    }

    const db = getDb()
    if (db.prepare('SELECT id FROM employees WHERE LOWER(email) = ?').get(email)) {
      return NextResponse.json({ error: 'An employee with this email already exists.' }, { status: 409 })
    }

    if (repId && !db.prepare('SELECT id FROM sales_reps WHERE id = ?').get(repId)) {
      return NextResponse.json({ error: 'Selected representative profile does not exist.' }, { status: 400 })
    }

    const id = `emp-${crypto.randomUUID().slice(0, 8)}`
    const createdAt = new Date().toISOString()
    db.prepare(
      `INSERT INTO employees (id, name, email, password_hash, role, rep_id, active, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 1, ?)`,
    ).run(id, name, email, hashPassword(password), role, role === 'Sales Representative' ? repId! : null, createdAt)

    const row = db.prepare('SELECT * FROM employees WHERE id = ?').get(id) as Record<string, unknown>
    return NextResponse.json({ employee: rowToEmployee(row) }, { status: 201 })
  } catch (err) {
    console.error('Create employee failed:', err)
    return NextResponse.json({ error: 'Failed to create employee.' }, { status: 500 })
  }
}
