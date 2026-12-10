import assert from 'assert'
import { leaderboard, closedCount, correctOf, normChoice, sameSet } from './board.js'

const qs = [{ time: 30 }, { time: 30 }, { time: 20 }]
const teams = [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }, { id: 'c', name: 'C' }]
const ans = [
  { team_id: 'a', q_idx: 0, points: 100, ms: 5000 },
  { team_id: 'b', q_idx: 0, points: 100, ms: 4000 },
  { team_id: 'a', q_idx: 1, points: 100, ms: 10000 },
  { team_id: 'b', q_idx: 1, points: 100, ms: 12000 },
  { team_id: 'c', q_idx: 1, points: 0, ms: 1000 }, // c joined late: missed q0
  { team_id: 'a', q_idx: 2, points: 100, ms: 1000 },
]

assert.strictEqual(closedCount({ phase: 'lobby', q_idx: -1 }), 0)
assert.strictEqual(closedCount({ phase: 'question', q_idx: 2 }), 2)
assert.strictEqual(closedCount({ phase: 'reveal', q_idx: 2 }), 3)

// While q2 is open its answers don't count; A beats B on time tie-break.
let b = leaderboard(qs, teams, ans, 2)
assert.deepStrictEqual(b.map(r => [r.name, r.score, r.ms, r.rank]), [
  ['A', 200, 15000, 1],
  ['B', 200, 16000, 2],
  ['C', 0, 31000, 3],
])

// After q2 closes: B and C missed it → +20s each.
b = leaderboard(qs, teams, ans, 3)
assert.deepStrictEqual(b.map(r => [r.name, r.score, r.ms]), [
  ['A', 300, 16000],
  ['B', 200, 36000],
  ['C', 0, 51000],
])

// Untimed: q0 answered after 50s by A; B missed it → B charged 50s, not 30s.
b = leaderboard([{ time: 30 }], teams.slice(0, 2), [{ team_id: 'a', q_idx: 0, points: 0, ms: 50000 }], 1)
assert.deepStrictEqual(b.map(r => [r.name, r.ms]), [['A', 50000], ['B', 50000]])

assert.deepStrictEqual(correctOf({ correct: 2 }), [2])
assert.deepStrictEqual(correctOf({ correct: [3, 2] }), [2, 3])
assert.ok(sameSet([3, 2], [2, 3]))
assert.ok(!sameSet([2], [2, 3]))
assert.deepStrictEqual(normChoice(['1', 1, 0]), [0, 1])

console.log('board ok')
