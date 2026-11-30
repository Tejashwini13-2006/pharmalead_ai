import { NextResponse } from 'next/server'
import { getEmployeeSession } from '@/lib/server/auth'
import { getDb, listNotifications } from '@/lib/server/db'

export async function GET() {
  const employee = await getEmployeeSession()
  if (!employee) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const db = getDb()
  const all = listNotifications(db)
  const visible = employee.role === 'Sales Representative' ? all.filter((n) => n.repId === employee.repId) : all
  return NextResponse.json({ notifications: visible })
}
