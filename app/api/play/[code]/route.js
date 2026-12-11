import { db, loadGame, fail } from '@/lib/db'
import { leaderboard, closedCount } from '@/lib/board'
import { publicView, readAnswer, pointsFor, correctOf, correctText, formatAnswer, typeOf } from '@/lib/qtypes'

export const dynamic = 'force-dynamic'

const UUID = /^[0-9a-f-]{36}$/i
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

// What a team's phone shows. Never includes the correct answer while a question is open.
export async function GET(req, { params }) {
  const g = await loadGame((await params).code)
  if (!g) return fail('Quiz not found. Check the code.', 404)
  const qs = g.quiz.questions
  const out = {
    phase: g.phase,
    q_idx: g.q_idx,
    total: qs.length,
    title: g.quiz.title,
    q_started_at: g.q_started_at,
    timed: g.quiz.use_timer !== false,
    serverNow: Date.now(),
  }
  const q = qs[g.q_idx]
  const seed = `${g.id}:${g.q_idx}` // same shuffle on every phone
  if (q && g.phase !== 'lobby') {
    out.question = publicView(q, seed)
    // After the question closes: the answer, for the result screen.
    if (g.phase !== 'question') {
      out.correct = correctOf(q)
      out.correctText = correctText(q)
      if (typeOf(q) === 'hotspot') out.target = q.target
    }
  }

  const { data: teams } = await db().from('teams').select('id, name').eq('game_id', g.id)
  const teamId = req.nextUrl.searchParams.get('team')
  const me = UUID.test(teamId || '') && teams.find(t => t.id === teamId)
  if (!me) {
    // Join form: pre-registered names nobody has taken yet.
    const taken = new Set(teams.map(t => t.name.toLowerCase()))
    out.teamNames = (g.quiz.team_names || []).filter(n => !taken.has(n.toLowerCase()))
  } else {
    const { data: answers } = await db().from('answers').select('team_id, q_idx, choice, value, text, points, ms').eq('game_id', g.id)
    const board = leaderboard(qs, teams, answers, closedCount(g))
    const row = board.find(r => r.id === teamId)
    out.team = me.name
    const mine = answers.find(a => a.team_id === teamId && a.q_idx === g.q_idx)
    out.myChoice = mine?.choice ?? null
    out.myMs = mine?.ms ?? null
    if (mine) out.mine = { text: formatAnswer(q, mine), points: mine.points }
    out.me = { rank: row.rank, score: row.score, ms: row.ms, of: board.length }
    if (g.phase === 'ended') out.winner = board[0]?.name
  }
  return Response.json(out)
}

// { type: 'join', name, email } | { type: 'answer', team, q_idx, answer } (answer shape depends on question type)
export async function POST(req, { params }) {
  const g = await loadGame((await params).code)
  if (!g) return fail('Quiz not found. Check the code.', 404)
  const b = await req.json().catch(() => ({}))

  if (b.type === 'join') {
    if (g.phase === 'ended') return fail('This quiz has ended.')
    const name = String(b.name || '').trim()
    const email = String(b.email || '').trim().toLowerCase()
    if (!name || name.length > 40) return fail('Team name is required (max 40 characters).')
    if (!EMAIL.test(email) || email.length > 120) return fail('Enter a valid email.')
    const { data, error } = await db().from('teams').insert({ game_id: g.id, name, email }).select('id').single()
    if (!error) return Response.json({ team: data.id })
    if (error.code !== '23505') return fail(error.message, 500)
    // Name taken. Same name + same email = the team rejoining from a new/refreshed phone.
    const { data: teams } = await db().from('teams').select('id, name, email').eq('game_id', g.id)
    const same = teams.find(t => t.name.toLowerCase() === name.toLowerCase() && t.email === email)
    return same ? Response.json({ team: same.id }) : fail('That team name is taken. Pick another.', 409)
  }

  if (b.type === 'answer') {
    if (g.phase !== 'question' || g.q_idx !== Number(b.q_idx)) return fail('This question is closed.')
    const q = g.quiz.questions[g.q_idx]
    const ms = Date.now() - Date.parse(g.q_started_at)
    const timed = g.quiz.use_timer !== false
    if (timed && ms > q.time * 1000 + 1500) return fail("Time's up!") // 1.5s grace for network lag
    const ans = readAnswer(q, b.answer ?? b.choice, `${g.id}:${g.q_idx}`)
    if (ans.error) return fail(ans.error)
    if (!UUID.test(String(b.team))) return fail('Join the quiz first.', 401)
    const { data: team } = await db().from('teams').select('id').eq('id', b.team).eq('game_id', g.id).maybeSingle()
    if (!team) return fail('Join the quiz first.', 401)

    const { error } = await db().from('answers').insert({
      team_id: team.id,
      game_id: g.id,
      q_idx: g.q_idx,
      ...ans,
      points: pointsFor(q, ans),
      ms: timed ? Math.min(Math.max(ms, 0), q.time * 1000) : Math.max(ms, 0),
    })
    if (error) return error.code === '23505' ? fail('Already answered.', 409) : fail(error.message, 500)

    // Every team answered → close the question early.
    const [{ count: nTeams }, { count: nAnswers }] = await Promise.all([
      db().from('teams').select('id', { count: 'exact', head: true }).eq('game_id', g.id),
      db().from('answers').select('team_id', { count: 'exact', head: true }).eq('game_id', g.id).eq('q_idx', g.q_idx),
    ])
    if (nAnswers >= nTeams)
      await db().from('games').update({ phase: 'reveal' }).eq('id', g.id).eq('phase', 'question').eq('q_idx', g.q_idx)
    return Response.json({ ok: true })
  }

  return fail('Bad request')
}
