import { NextResponse } from 'next/server'
import { getEmployeeSession } from '@/lib/server/auth'
import { getDb } from '@/lib/server/db'

export async function POST() {
  const employee = await getEmployeeSession()
  if (!employee) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const db = getDb()
  if (employee.role === 'Sales Representative') {
    db.prepare('UPDATE notifications SET read = 1 WHERE rep_id = ?').run(employee.repId ?? '')
  } else {
    db.prepare('UPDATE notifications SET read = 1').run()
  }
  return NextResponse.json({ ok: true })
}
