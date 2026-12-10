import { db, fail } from '@/lib/db'
import { isAdmin } from '@/lib/auth'
import { normChoice } from '@/lib/board'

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
  for (const [i, q] of b.questions.entries()) {
    const n = `Question ${i + 1}`
    const text = String(q.text || '').trim()
    const options = (Array.isArray(q.options) ? q.options : []).slice(0, 4).map(o => String(o || '').trim())
    while (options.length && !options[options.length - 1]) options.pop()
    const correct = normChoice(q.correct ?? [])
    const time = Number(q.time) || 30
    const image = String(q.image || '').trim()
    if (!text) return { error: `${n}: question text is required` }
    if (options.length < 2 || options.some(o => !o)) return { error: `${n}: fill at least 2 options, top to bottom` }
    if (!correct.length || correct.some(c => !Number.isInteger(c) || c < 0 || c >= options.length))
      return { error: `${n}: tick the correct option(s)` }
    if (correct.length === options.length) return { error: `${n}: at least one option must be wrong` }
    if (!Number.isInteger(time) || time < 5 || time > 300) return { error: `${n}: time must be 5–300 seconds` }
    if (image && !/^(https:\/\/|\/)\S+$/.test(image)) return { error: `${n}: image must be an https:// link or /path` }
    questions.push({ text, options, correct, time, ...(image && { image }) })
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
