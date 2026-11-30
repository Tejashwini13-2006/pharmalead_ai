import { NextResponse } from 'next/server'
import { getDb } from '@/lib/server/db'

export async function GET() {
  try {
    const db = getDb()
    const hospitals = (db.prepare('SELECT COUNT(*) AS count FROM hospitals').get() as { count: number }).count
    const employees = (db.prepare('SELECT COUNT(*) AS count FROM employees').get() as { count: number }).count
    const leads = (db.prepare('SELECT COUNT(*) AS count FROM leads').get() as { count: number }).count
    const opportunities = (db.prepare('SELECT COUNT(*) AS count FROM opportunities').get() as { count: number }).count
    return NextResponse.json({ ok: true, counts: { hospitals, employees, leads, opportunities } })
  } catch (err) {
    console.error('Health check failed:', err)
    return NextResponse.json({ ok: false, error: 'Database unavailable' }, { status: 500 })
  }
}
