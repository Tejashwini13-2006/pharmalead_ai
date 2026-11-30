import { NextResponse } from 'next/server'
import { cookieOptions, createSession, EMPLOYEE_COOKIE, verifyPassword } from '@/lib/server/auth'
import { getDb, rowToEmployee } from '@/lib/server/db'

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as Record<string, unknown>
    const email = String(body.email ?? '').trim().toLowerCase()
    const password = String(body.password ?? '')

    if (!/^\S+@\S+\.\S+$/.test(email) || !password) {
      return NextResponse.json({ error: 'Enter a valid work email and password.' }, { status: 400 })
    }

    const db = getDb()
    const row = db.prepare('SELECT * FROM employees WHERE LOWER(email) = ?').get(email) as Record<string, unknown> | undefined
    if (!row || !verifyPassword(password, String(row.password_hash))) {
      return NextResponse.json({ error: 'Invalid email or password.' }, { status: 401 })
    }

    const employee = rowToEmployee(row)
    if (!employee.active) {
      return NextResponse.json({ error: 'This account has been deactivated. Contact your administrator.' }, { status: 403 })
    }

    const { token } = createSession('employee', employee.id)
    const response = NextResponse.json({ employee })
    response.cookies.set(EMPLOYEE_COOKIE, token, cookieOptions(request))
    return response
  } catch (err) {
    console.error('Employee login failed:', err)
    return NextResponse.json({ error: 'Login failed.' }, { status: 500 })
  }
}
