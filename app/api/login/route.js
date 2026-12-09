import { createHash, timingSafeEqual } from 'crypto'
import { NextResponse } from 'next/server'
import { COOKIE, adminToken } from '@/lib/auth'

const h = s => createHash('sha256').update(String(s)).digest()

export async function POST(req) {
  const { password = '' } = await req.json().catch(() => ({}))
  if (!process.env.ADMIN_PASSWORD || !timingSafeEqual(h(password), h(process.env.ADMIN_PASSWORD)))
    return NextResponse.json({ error: 'Wrong password' }, { status: 401 })
  const res = NextResponse.json({ ok: true })
  res.cookies.set(COOKIE, adminToken(), {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 60 * 60 * 24 * 30,
    path: '/',
  })
  return res
}
