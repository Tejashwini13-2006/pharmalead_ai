import { cookies } from 'next/headers'
import { NextResponse } from 'next/server'
import { deleteSessionByToken, EMPLOYEE_COOKIE } from '@/lib/server/auth'

export async function POST() {
  const cookieStore = await cookies()
  deleteSessionByToken(cookieStore.get(EMPLOYEE_COOKIE)?.value)
  const response = NextResponse.json({ ok: true })
  response.cookies.delete(EMPLOYEE_COOKIE)
  return response
}
