import { cookies } from 'next/headers'
import { NextResponse } from 'next/server'
import { deleteSessionByToken, HOSPITAL_COOKIE } from '@/lib/server/auth'

export async function POST() {
  const cookieStore = await cookies()
  deleteSessionByToken(cookieStore.get(HOSPITAL_COOKIE)?.value)
  const response = NextResponse.json({ ok: true })
  response.cookies.delete(HOSPITAL_COOKIE)
  return response
}
