import { NextResponse } from 'next/server'
import { getEmployeeSession } from '@/lib/server/auth'
import { getDb, rowToEmployee } from '@/lib/server/db'

export async function PATCH(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const current = await getEmployeeSession()
    if (!current) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    if (current.role !== 'Administrator') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

    const { id } = await context.params
    if (id === current.id) {
      return NextResponse.json({ error: 'You cannot deactivate your own account.' }, { status: 400 })
    }

    const db = getDb()
    const row = db.prepare('SELECT * FROM employees WHERE id = ?').get(id) as Record<string, unknown> | undefined
    if (!row) return NextResponse.json({ error: 'Employee not found' }, { status: 404 })

    const nextActive = row.active ? 0 : 1
    db.prepare('UPDATE employees SET active = ? WHERE id = ?').run(nextActive, id)
    if (nextActive === 0) {
      db.prepare(`DELETE FROM sessions WHERE subject_type = 'employee' AND subject_id = ?`).run(id)
    }

    const updated = db.prepare('SELECT * FROM employees WHERE id = ?').get(id) as Record<string, unknown>
    return NextResponse.json({ employee: rowToEmployee(updated) })
  } catch (err) {
    console.error('Toggle employee failed:', err)
    return NextResponse.json({ error: 'Failed to update employee.' }, { status: 500 })
  }
}
