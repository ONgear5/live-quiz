import { db, fail } from '@/lib/db'
import { isAdmin } from '@/lib/auth'
import { validate } from '@/lib/qtypes'

export async function GET(req) {
  if (!isAdmin(req)) return fail('unauthorized', 401)
  const { data, error } = await db()
    .from('quizzes')
    .select('id, title, questions, created_at')
    .order('created_at', { ascending: false })
  if (error) return fail(error.message, 500)
  return Response.json(data.map(q => ({ id: q.id, title: q.title, count: q.questions.length })))
}

// Create (no id) or replace (with id) a quiz.
export async function POST(req) {
  if (!isAdmin(req)) return fail('unauthorized', 401)
  const body = await req.json().catch(() => ({}))
  const { row, error: invalid } = parseQuiz(body)
  if (invalid) return fail(invalid)
  const q = body.id ? db().from('quizzes').update(row).eq('id', body.id) : db().from('quizzes').insert(row)
  const { data, error } = await q.select('id').single()
  if (error) return fail(error.message, 500)
  return Response.json(data)
}

function parseQuiz(b) {
  const title = String(b.title || '').trim()
  if (!title) return { error: 'Title is required' }
  if (!Array.isArray(b.questions) || !b.questions.length) return { error: 'Add at least one question' }
  const questions = []
  for (const [i, raw] of b.questions.entries()) {
    const { q, error } = validate(raw || {})
    if (error) return { error: `Question ${i + 1}: ${error}` }
    questions.push(q)
  }
  // One team per line; trimmed, de-duplicated (case-insensitive).
  const team_names = []
  for (const n of String(b.team_names || '').split('\n').map(s => s.trim()).filter(Boolean)) {
    if (n.length > 40) return { error: `Team name too long (max 40): ${n}` }
    if (!team_names.some(t => t.toLowerCase() === n.toLowerCase())) team_names.push(n)
  }
  const use_timer = b.use_timer !== false
  return { row: { title, instructions: String(b.instructions || '').trim(), questions, team_names, use_timer } }
}
