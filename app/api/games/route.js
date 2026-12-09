import { randomBytes } from 'crypto'
import { db, fail } from '@/lib/db'
import { isAdmin } from '@/lib/auth'

const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789' // 32 chars, no 0/O/1/I
const makeCode = () => Array.from(randomBytes(5), b => ABC[b % 32]).join('')

// Start a new game (one class session) for a quiz → returns its join code.
export async function POST(req) {
  if (!isAdmin(req)) return fail('unauthorized', 401)
  const { quiz_id } = await req.json().catch(() => ({}))
  for (let i = 0; i < 5; i++) {
    const { data, error } = await db().from('games').insert({ quiz_id, code: makeCode() }).select('code').single()
    if (!error) return Response.json(data)
    if (error.code !== '23505') return fail(error.message, 500) // 23505 = code collision, retry
  }
  return fail('Could not create game, try again', 500)
}
