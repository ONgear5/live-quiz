import { db, loadGame, fail } from '@/lib/db'
import { isAdmin } from '@/lib/auth'
import { leaderboard, closedCount } from '@/lib/board'
import { formatAnswer, isScored } from '@/lib/qtypes'

export const dynamic = 'force-dynamic'

// One CSV cell. Quotes when needed; a leading = + - @ gets a ' so Excel won't run it as a formula.
const cell = v => {
  let s = String(v ?? '')
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}
const sec = ms => (ms / 1000).toFixed(1)

// Final (or current) results: one row per team, ranked, with each question's answer.
export async function GET(req, { params }) {
  if (!isAdmin(req)) return fail('unauthorized', 401)
  const g = await loadGame((await params).code)
  if (!g) return fail('Game not found', 404)
  const [{ data: teams }, { data: answers }] = await Promise.all([
    db().from('teams').select('id, name, email').eq('game_id', g.id),
    db().from('answers').select('team_id, q_idx, choice, value, text, points, ms').eq('game_id', g.id),
  ])
  const closed = closedCount(g)
  const board = leaderboard(g.quiz.questions, teams, answers, closed)
  const quiz = g.quiz.questions
  const qs = [...Array(Math.max(closed, 0)).keys()]
  // Scored questions: answer, points, time. Unscored (poll, rating, word cloud, open): answer only.
  const cols = i => (isScored(quiz[i]) ? [`Q${i + 1} answer`, `Q${i + 1} points`, `Q${i + 1} time (s)`] : [`Q${i + 1} answer (no score)`])

  const head = ['Rank', 'Team', 'Email', 'Score', 'Total time (s)', ...qs.flatMap(cols)]
  const rows = board.map(r => [
    r.rank, r.name, teams.find(t => t.id === r.id).email, r.score, sec(r.ms),
    ...qs.flatMap(i => {
      const a = answers.find(x => x.team_id === r.id && x.q_idx === i)
      const row = a ? [formatAnswer(quiz[i], a), a.points, sec(a.ms)] : ['none', 0, '']
      return isScored(quiz[i]) ? row : [row[0]]
    }),
  ])

  const csv = [head, ...rows].map(r => r.map(cell).join(',')).join('\r\n')
  const file = `${g.quiz.title}-${g.code}`.replace(/[^\w-]+/g, '_')
  return new Response('﻿' + csv, { // BOM so Excel reads UTF-8 names correctly
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${file}.csv"`,
    },
  })
}
