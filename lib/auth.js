import { createHash } from 'crypto'

export const COOKIE = 'quiz_admin'

// Cookie holds a hash of the password: changing ADMIN_PASSWORD in Vercel logs everyone out.
export const adminToken = () =>
  createHash('sha256').update('live-quiz:' + process.env.ADMIN_PASSWORD).digest('hex')

export const isAdmin = req => !!process.env.ADMIN_PASSWORD && req.cookies.get(COOKIE)?.value === adminToken()
