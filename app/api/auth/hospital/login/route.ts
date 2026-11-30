import { NextResponse } from 'next/server'
import { cookieOptions, createSession, HOSPITAL_COOKIE, verifyPassword } from '@/lib/server/auth'
import { getDb, rowToHospital } from '@/lib/server/db'

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as Record<string, unknown>
    const email = String(body.email ?? '').trim().toLowerCase()
    const password = String(body.password ?? '')

    if (!/^\S+@\S+\.\S+$/.test(email) || !password) {
      return NextResponse.json({ error: 'Enter a valid email and password.' }, { status: 400 })
    }

    const db = getDb()
    const row = db.prepare('SELECT * FROM hospitals WHERE LOWER(email) = ?').get(email) as Record<string, unknown> | undefined
    if (!row || !verifyPassword(password, String(row.password_hash))) {
      return NextResponse.json({ error: 'Invalid email or password.' }, { status: 401 })
    }

    const { token } = createSession('hospital', String(row.id))
    const response = NextResponse.json({ hospital: rowToHospital(row) })
    response.cookies.set(HOSPITAL_COOKIE, token, cookieOptions(request))
    return response
  } catch (err) {
    console.error('Hospital login failed:', err)
    return NextResponse.json({ error: 'Login failed.' }, { status: 500 })
  }
}
