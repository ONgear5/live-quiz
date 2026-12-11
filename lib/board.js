// Pure leaderboard logic so it runs in Next and in `npm test`.
import { isScored } from './qtypes.js'

// How many questions are finished (their answers count toward the board).
export const closedCount = g => (g.phase === 'question' ? g.q_idx : g.q_idx + 1)

// Score = sum of points. Time = sum of answer times. A missed question (incl. late join) costs its
// time limit, or the slowest answer to it if someone took longer (untimed quizzes), so skipping never pays.
// Unscored questions (poll, rating, word cloud, open-ended) add neither points nor time.
// Rank: higher score first, then lower total time.
export function leaderboard(questions, teams, answers, closed) {
  const missedMs = questions.map((q, i) =>
    Math.max(q.time * 1000, ...answers.filter(a => a.q_idx === i).map(a => a.ms)))
  const rows = teams.map(t => {
    let score = 0
    let ms = 0
    for (let i = 0; i < closed; i++) {
      if (!isScored(questions[i])) continue
      const a = answers.find(x => x.team_id === t.id && x.q_idx === i)
      score += a ? a.points : 0
      ms += a ? a.ms : missedMs[i]
    }
    return { id: t.id, name: t.name, score, ms }
  })
  rows.sort((a, b) => b.score - a.score || a.ms - b.ms)
  rows.forEach((r, i) => (r.rank = i + 1))
  return rows
}
