import { NextResponse } from 'next/server'
import { getEmployeeSession, getHospitalSession } from '@/lib/server/auth'
import {
  getDb,
  listLeadsWithActivity,
  listNotifications,
  listOpportunitiesWithFollowUps,
  rowToEmployee,
  rowToHospital,
  rowToRep,
} from '@/lib/server/db'

export async function GET() {
  try {
    const db = getDb()
    const [currentHospital, currentEmployee] = await Promise.all([getHospitalSession(), getEmployeeSession()])

    if (currentEmployee) {
      const hospitals = (db.prepare('SELECT * FROM hospitals ORDER BY created_at DESC').all() as Record<string, unknown>[]).map(rowToHospital)
      const reps = (db.prepare('SELECT * FROM sales_reps ORDER BY name ASC').all() as Record<string, unknown>[]).map(rowToRep)
      const employees = (db.prepare('SELECT * FROM employees ORDER BY created_at ASC').all() as Record<string, unknown>[]).map(rowToEmployee)
      const leads = listLeadsWithActivity(db)
      const opportunities = listOpportunitiesWithFollowUps(db)
      const notifications = listNotifications(db)
      return NextResponse.json({
        currentHospital,
        currentEmployee,
        hospitals,
        reps,
        employees,
        leads,
        opportunities,
        notifications,
      })
    }

    if (currentHospital) {
      const leads = listLeadsWithActivity(db, currentHospital.id)
      return NextResponse.json({
        currentHospital,
        currentEmployee: null,
        hospitals: [currentHospital],
        reps: [],
        employees: [],
        leads,
        opportunities: [],
        notifications: [],
      })
    }

    return NextResponse.json({
      currentHospital: null,
      currentEmployee: null,
      hospitals: [],
      reps: [],
      employees: [],
      leads: [],
      opportunities: [],
      notifications: [],
    })
  } catch (err) {
    console.error('Bootstrap failed:', err)
    return NextResponse.json({ error: 'Failed to load application data' }, { status: 500 })
  }
}
