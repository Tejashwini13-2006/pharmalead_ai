import crypto from 'node:crypto'
import { cookies } from 'next/headers'
import type { Employee, Hospital } from '@/lib/types'
import { getDb, rowToEmployee, rowToHospital } from './db'

export const HOSPITAL_COOKIE = 'pharmalead_hospital_session'
export const EMPLOYEE_COOKIE = 'pharmalead_employee_session'
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7 // 7 days

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex')
  const derived = crypto.scryptSync(password, salt, 64).toString('hex')
  return `scrypt$${salt}$${derived}`
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split('$')
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false
  const [, salt, hashHex] = parts
  const derived = crypto.scryptSync(password, salt, 64)
  const expected = Buffer.from(hashHex, 'hex')
  if (derived.length !== expected.length) return false
  return crypto.timingSafeEqual(derived, expected)
}

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex')
}

export function createSession(subjectType: 'hospital' | 'employee', subjectId: string) {
  const db = getDb()
  const token = crypto.randomBytes(32).toString('hex')
  const tokenHash = hashToken(token)
  const now = new Date()
  const expiresAt = new Date(now.getTime() + SESSION_TTL_MS).toISOString()

  db.prepare(
    `INSERT INTO sessions (id, token_hash, subject_type, subject_id, expires_at, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
  ).run(crypto.randomUUID(), tokenHash, subjectType, subjectId, expiresAt, now.toISOString())

  return { token, expiresAt }
}

export function deleteSessionByToken(token: string | undefined) {
  if (!token) return
  const db = getDb()
  db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hashToken(token))
}

export function cookieOptions(request?: Request) {
  const isHttps = request
    ? request.url.startsWith('https://') || request.headers.get('x-forwarded-proto') === 'https'
    : false
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    path: '/',
    secure: isHttps,
    maxAge: SESSION_TTL_MS / 1000,
  }
}

export async function getHospitalSession(): Promise<Hospital | null> {
  const cookieStore = await cookies()
  const token = cookieStore.get(HOSPITAL_COOKIE)?.value
  if (!token) return null

  const db = getDb()
  const session = db
    .prepare(
      `SELECT subject_id, expires_at FROM sessions
       WHERE token_hash = ? AND subject_type = 'hospital'`,
    )
    .get(hashToken(token)) as { subject_id: string; expires_at: string } | undefined

  if (!session) return null
  if (new Date(session.expires_at).getTime() <= Date.now()) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hashToken(token))
    return null
  }

  const row = db.prepare('SELECT * FROM hospitals WHERE id = ?').get(session.subject_id) as Record<string, unknown> | undefined
  return row ? rowToHospital(row) : null
}

export async function getEmployeeSession(): Promise<Employee | null> {
  const cookieStore = await cookies()
  const token = cookieStore.get(EMPLOYEE_COOKIE)?.value
  if (!token) return null

  const db = getDb()
  const session = db
    .prepare(
      `SELECT subject_id, expires_at FROM sessions
       WHERE token_hash = ? AND subject_type = 'employee'`,
    )
    .get(hashToken(token)) as { subject_id: string; expires_at: string } | undefined

  if (!session) return null
  if (new Date(session.expires_at).getTime() <= Date.now()) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hashToken(token))
    return null
  }

  const row = db.prepare('SELECT * FROM employees WHERE id = ?').get(session.subject_id) as Record<string, unknown> | undefined
  if (!row) return null
  const employee = rowToEmployee(row)
  return employee.active ? employee : null
}
