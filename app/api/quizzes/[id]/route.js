import { db, fail } from '@/lib/db'
import { isAdmin } from '@/lib/auth'

export async function GET(req, { params }) {
  if (!isAdmin(req)) return fail('unauthorized', 401)
  const { id } = await params
  const { data } = await db().from('quizzes').select('*').eq('id', id).maybeSingle()
  return data ? Response.json(data) : fail('Quiz not found', 404)
}

export async function DELETE(req, { params }) {
  if (!isAdmin(req)) return fail('unauthorized', 401)
  const { id } = await params
  const { error } = await db().from('quizzes').delete().eq('id', id)
  return error ? fail(error.message, 500) : Response.json({ ok: true })
}
