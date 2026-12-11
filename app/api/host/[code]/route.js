import { db, loadGame, fail } from '@/lib/db'
import { isAdmin } from '@/lib/auth'
import { leaderboard, closedCount } from '@/lib/board'
import { publicView, summarize } from '@/lib/qtypes'

export const dynamic = 'force-dynamic'

// Everything the projector screen needs.
export async function GET(req, { params }) {
  if (!isAdmin(req)) return fail('unauthorized', 401)
  const g = await loadGame((await params).code)
  if (!g) return fail('Game not found', 404)
  const [{ data: teams }, { data: answers }] = await Promise.all([
    db().from('teams').select('id, name').eq('game_id', g.id).order('created_at'),
    db().from('answers').select('team_id, q_idx, choice, value, text, points, ms').eq('game_id', g.id),
  ])
  const current = answers.filter(a => a.q_idx === g.q_idx)
  const q = g.quiz.questions[g.q_idx]
  return Response.json({
    game: { code: g.code, phase: g.phase, q_idx: g.q_idx, q_started_at: g.q_started_at },
    quiz: g.quiz,
    teams,
    answered: current.length,
    view: q && publicView(q, `${g.id}:${g.q_idx}`), // shuffled like the phones, so the screen never gives the order away
    summary: q && summarize(q, current),
    board: leaderboard(g.quiz.questions, teams, answers, closedCount(g)),
    serverNow: Date.now(),
  })
}

// Host buttons: next (start / next question / finish), reveal (close question), end (stop quiz).
export async function POST(req, { params }) {
  if (!isAdmin(req)) return fail('unauthorized', 401)
  const g = await loadGame((await params).code)
  if (!g) return fail('Game not found', 404)
  const { action } = await req.json().catch(() => ({}))
  const total = g.quiz.questions.length

  let patch
  if (action === 'next' && (g.phase === 'lobby' || g.phase === 'reveal'))
    patch =
      g.q_idx + 1 >= total
        ? { phase: 'ended' }
        : { phase: 'question', q_idx: g.q_idx + 1, q_started_at: new Date().toISOString() }
  else if (action === 'reveal' && g.phase === 'question') patch = { phase: 'reveal' }
  else if (action === 'end' && g.phase !== 'ended')
    // Stopping mid-question discards that question.
    patch = { phase: 'ended', q_idx: g.phase === 'question' ? g.q_idx - 1 : g.q_idx }
  else return Response.json({ ok: true }) // stale click (double-click, timer race): nothing to do

  // Only applies if nobody changed the game since we read it.
  await db().from('games').update(patch).eq('id', g.id).eq('phase', g.phase).eq('q_idx', g.q_idx)
  return Response.json({ ok: true })
}
