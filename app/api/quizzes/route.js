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
    // Up to 4 options; each has text, an image, or both. Trailing empty slots are dropped.
    const slot = arr => (Array.isArray(arr) ? arr : []).slice(0, 4).map(o => String(o || '').trim())
    const texts = slot(q.options)
    const imgs = slot(q.optionImages)
    let count = Math.max(texts.length, imgs.length)
    while (count && !texts[count - 1] && !imgs[count - 1]) count--
    const options = Array.from({ length: count }, (_, k) => texts[k] || '')
    const optionImages = Array.from({ length: count }, (_, k) => imgs[k] || '')
    const correct = normChoice(q.correct ?? [])
    const time = Number(q.time) || 30
    const points = q.points === undefined || q.points === '' ? 100 : Number(q.points)
    const image = String(q.image || '').trim()
    if (!text) return { error: `${n}: question text is required` }
    if (count < 2 || options.some((o, k) => !o && !optionImages[k]))
      return { error: `${n}: fill at least 2 options (text or image), top to bottom` }
    if (!correct.length || correct.some(c => !Number.isInteger(c) || c < 0 || c >= count))
      return { error: `${n}: tick the correct option(s)` }
    if (correct.length === count) return { error: `${n}: at least one option must be wrong` }
    if (!Number.isInteger(time) || time < 5 || time > 300) return { error: `${n}: time must be 5–300 seconds` }
    if (!Number.isInteger(points) || points < 1 || points > 10000) return { error: `${n}: points must be 1–10000` }
    if ([image, ...optionImages].some(u => u && !/^(https:\/\/|\/)\S+$/.test(u)))
      return { error: `${n}: images must be an https:// link or /path` }
    questions.push({
      text, options, correct, time, points,
      ...(image && { image }),
      ...(optionImages.some(Boolean) && { optionImages }),
    })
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
