import { NextResponse } from 'next/server'
import { getEmployeeSession } from '@/lib/server/auth'
import { getDb } from '@/lib/server/db'

export async function PATCH(_request: Request, context: { params: Promise<{ id: string }> }) {
  const employee = await getEmployeeSession()
  if (!employee) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id } = await context.params
  const db = getDb()
  const row = db.prepare('SELECT id, rep_id FROM notifications WHERE id = ?').get(id) as
    | { id: string; rep_id: string | null }
    | undefined
  if (!row) return NextResponse.json({ error: 'Notification not found' }, { status: 404 })
  if (employee.role === 'Sales Representative' && row.rep_id !== employee.repId) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  db.prepare('UPDATE notifications SET read = 1 WHERE id = ?').run(id)
  return NextResponse.json({ ok: true })
}
