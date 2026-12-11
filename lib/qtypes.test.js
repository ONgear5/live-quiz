import assert from 'assert'
import {
  validate, publicView, readAnswer, scoreFraction, pointsFor, formatAnswer, correctText, summarize,
  typeOf, shuffled, cleanText,
} from './qtypes.js'

const ok = raw => {
  const r = validate(raw)
  assert.ok(r.q, `expected valid: ${r.error}`)
  return r.q
}
const bad = (raw, part) => {
  const r = validate(raw)
  assert.ok(r.error && r.error.includes(part), `expected error with "${part}", got ${JSON.stringify(r)}`)
}
// Simulate a phone: read → score, like the server does.
const play = (q, raw, seed = 'g:0') => {
  const a = readAnswer(q, raw, seed)
  assert.ok(!a.error, a.error)
  return { a, frac: scoreFraction(q, a), pts: pointsFor(q, a) }
}

// ---- legacy questions (no type) keep working ----
assert.strictEqual(typeOf({ correct: 1 }), 'single')
assert.strictEqual(typeOf({ correct: [1, 2] }), 'multiple')
assert.strictEqual(typeOf({ correct: [0], optionImages: ['x'] }), 'picture')
const legacy = { text: 'old', options: ['a', 'b', 'c'], correct: 2, time: 30 }
assert.strictEqual(play(legacy, [2]).pts, 100)

// ---- shuffle: stable per seed, never the solved order ----
assert.deepStrictEqual(shuffled(4, 'x'), shuffled(4, 'x'))
for (const s of ['a', 'b', 'c', 'd', 'e']) assert.notDeepStrictEqual(shuffled(3, s), [0, 1, 2])
assert.deepStrictEqual([...shuffled(5, 'z')].sort(), [0, 1, 2, 3, 4])

// ---- single / multiple / true-false / picture ----
const single = ok({ type: 'single', text: 'q', options: ['a', 'b', 'c', ''], correct: [1], points: 50 })
assert.deepStrictEqual(single.options, ['a', 'b', 'c'])
assert.strictEqual(play(single, [1]).pts, 50)
assert.strictEqual(play(single, [0]).pts, 0)
assert.ok(readAnswer(single, [0, 1]).error)
bad({ type: 'single', text: 'q', options: ['a', 'b'], correct: [0, 1] }, 'exactly 1')
bad({ type: 'multiple', text: 'q', options: ['a', 'b', 'c'], correct: [0] }, 'at least 2')
bad({ type: 'single', text: 'q', options: ['a', '', 'c'], correct: [0] }, 'top to bottom')

const multi = ok({ type: 'multiple', text: 'q', options: ['a', 'b', 'c', 'd'], correct: [3, 1] })
assert.strictEqual(publicView(multi).picks, 2)
assert.strictEqual(play(multi, [1, 3]).pts, 100)
assert.strictEqual(play(multi, [1, 2]).pts, 0)
assert.strictEqual(correctText(multi), 'B. b + D. d')

const tf = ok({ type: 'truefalse', text: 'Rework is internal failure', correct: [0] })
assert.deepStrictEqual(tf.options, ['True', 'False'])
assert.strictEqual(play(tf, [0]).pts, 100)

bad({ type: 'picture', text: 'q', options: ['a', 'b'], optionImages: ['/x.png', ''], correct: [0] }, 'needs an image')

// ---- poll (unscored) ----
const poll = ok({ type: 'poll', text: 'fav?', options: ['x', 'y'], correct: [1] })
assert.deepStrictEqual(poll.correct, [])
assert.strictEqual(poll.points, undefined)
assert.strictEqual(play(poll, [1]).pts, 0)
assert.deepStrictEqual(summarize(poll, [{ choice: [1] }, { choice: [1] }, { choice: [0] }]).counts, [1, 2])

// ---- sequence ----
const seq = ok({ type: 'sequence', text: 'order', items: ['Plan', 'Do', 'Check', 'Act'] })
const view = publicView(seq, 'g:1')
assert.notDeepStrictEqual(view.items, seq.items) // phones never see the answer order
assert.ok(!('correct' in view) && !('items' in seq && view.items === seq.items))
// The phone submits positions in its shuffled list, in the order the team arranged them.
const solved = seq.items.map(it => view.items.indexOf(it))
assert.strictEqual(play(seq, solved, 'g:1').pts, 100)
assert.strictEqual(play(seq, [...solved].reverse(), 'g:1').pts, 0)
assert.strictEqual(formatAnswer(seq, readAnswer(seq, solved, 'g:1')), 'Plan > Do > Check > Act')
assert.ok(readAnswer(seq, [0, 0, 1, 2], 'g:1').error) // duplicates

// ---- match (partial points) ----
const match = ok({ type: 'match', text: 'pair', left: ['Pareto', 'Fishbone', 'Histogram'], right: ['80/20', 'Causes', 'Spread'], points: 90 })
const mv = publicView(match, 'g:2')
const perfect = match.right.map(r => mv.right.indexOf(r))
assert.strictEqual(play(match, perfect, 'g:2').pts, 90)
const oneRight = [perfect[0], perfect[2], perfect[1]]
assert.strictEqual(play(match, oneRight, 'g:2').pts, 30)
bad({ type: 'match', text: 'q', left: ['a', 'b'], right: ['x', 'X'] }, 'different')

// ---- type the answer ----
const txt = ok({ type: 'text', text: 'tool?', accepted: 'Check sheet\nTally sheet' })
assert.deepStrictEqual(txt.accepted, ['Check sheet', 'Tally sheet'])
assert.strictEqual(play(txt, '  check-SHEET! ').pts, 100)
assert.strictEqual(play(txt, 'pareto').pts, 0)
assert.strictEqual(cleanText('Café  Crème!'), 'cafe creme')
assert.ok(readAnswer(txt, '   ').error)

// ---- number / slider ----
const numq = ok({ type: 'number', text: 'defects?', answer: 18, tolerance: 2, unit: 'parts' })
assert.strictEqual(play(numq, '20').pts, 100)
assert.strictEqual(play(numq, 21).pts, 0)
assert.ok(readAnswer(numq, 'abc').error)
assert.strictEqual(correctText(numq), '18 parts (± 2)')
const sl = ok({ type: 'slider', text: '%', min: 0, max: 100, step: 5, answer: 80, tolerance: 5 })
assert.strictEqual(play(sl, 75).pts, 100)
assert.ok(readAnswer(sl, 120).error)
bad({ type: 'slider', text: 's', min: 10, max: 5, answer: 7 }, 'minimum')
const ns = summarize(numq, [{ value: 18 }, { value: 18 }, { value: 30 }])
assert.deepStrictEqual(ns.values, [{ value: 18, n: 2, correct: true }, { value: 30, n: 1, correct: false }])

// ---- hotspot (circle, corrected for image aspect) ----
const hs = ok({ type: 'hotspot', text: 'tap', image: '/charts/q6.svg', target: { x: 70, y: 20, r: 5, aspect: 0.5 } })
assert.strictEqual(play(hs, [72, 24]).pts, 100) // dy 4% of height = 2% of width → inside
assert.strictEqual(play(hs, [70, 32]).pts, 0) // dy 12% of height = 6% of width → outside
bad({ type: 'hotspot', text: 'tap', target: { x: 1, y: 1, r: 5 } }, 'upload')
assert.ok(!('target' in publicView(hs)))

// ---- rating / word cloud / open (unscored) ----
const rate = ok({ type: 'rating', text: 'how clear?', scale: 5, lowLabel: 'Not', highLabel: 'Very' })
assert.ok(readAnswer(rate, [6]).error)
const rs = summarize(rate, [{ choice: [5] }, { choice: [4] }, { choice: [5] }])
assert.deepStrictEqual(rs.counts, [0, 0, 0, 1, 2])
assert.ok(Math.abs(rs.avg - 14 / 3) < 1e-9)
const wc = ok({ type: 'wordcloud', text: 'one word', words: 2 })
assert.strictEqual(readAnswer(wc, ['Quality', 'Team', 'extra']).text, 'Quality\nTeam')
assert.deepStrictEqual(summarize(wc, [{ text: 'Quality\nTeam' }, { text: 'quality' }]).words[0], { key: 'quality', n: 2 })
const open = ok({ type: 'open', text: 'feedback' })
assert.strictEqual(play(open, 'Great session').pts, 0)
assert.strictEqual(correctText(open), '')

// ---- shared rules ----
bad({ type: 'single', text: '', options: ['a', 'b'], correct: [0] }, 'text is required')
bad({ type: 'single', text: 'q', options: ['a', 'b'], correct: [0], points: 0 }, 'points')
bad({ type: 'nope', text: 'q' }, 'unknown')

console.log('qtypes ok')
