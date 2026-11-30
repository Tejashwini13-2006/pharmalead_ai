import { NextResponse } from 'next/server'
import { getEmployeeSession } from '@/lib/server/auth'
import { getDb, listOpportunitiesWithFollowUps } from '@/lib/server/db'

export async function GET() {
  const employee = await getEmployeeSession()
  if (!employee) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const db = getDb()
  const opps = listOpportunitiesWithFollowUps(db)
  const scoped = employee.role === 'Sales Representative' ? opps.filter((o) => o.repId === employee.repId) : opps
  return NextResponse.json({ opportunities: scoped })
}
