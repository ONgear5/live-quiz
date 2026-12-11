// Every question-type rule lives here: editor validation, what phones may see, reading a submitted
// answer, scoring, and results. Pure (no imports) so it runs in Next and in `npm test`.

export const TYPES = {
  single: { label: 'Single choice', scored: true },
  multiple: { label: 'Multiple choice', scored: true },
  truefalse: { label: 'True / False', scored: true },
  picture: { label: 'Picture choice', scored: true },
  sequence: { label: 'Arrange in sequence', scored: true },
  text: { label: 'Type the answer', scored: true },
  number: { label: 'Number / estimate', scored: true },
  slider: { label: 'Slider', scored: true },
  match: { label: 'Match the pairs', scored: true },
  hotspot: { label: 'Hotspot on image', scored: true },
  poll: { label: 'Poll (no right answer)', scored: false },
  rating: { label: 'Rating scale', scored: false },
  wordcloud: { label: 'Word cloud', scored: false },
  open: { label: 'Open-ended', scored: false },
}
const CHOICE = new Set(['single', 'multiple', 'truefalse', 'picture', 'poll'])
const L = 'ABCD'

// Older questions have no type: work it out from their shape.
export function typeOf(q) {
  if (q.type) return q.type
  if ([].concat(q.correct ?? []).length > 1) return 'multiple'
  return q.optionImages ? 'picture' : 'single'
}
export const isScored = q => TYPES[typeOf(q)]?.scored ?? false
export const correctOf = q => [].concat(q.correct ?? []).map(Number).sort((a, b) => a - b)
export const pointsOf = q => (isScored(q) ? q.points ?? 100 : 0)

// Same shuffle for every phone in a game (seed = game id + question), never the solved order.
function hash(s) {
  let h = 2166136261
  for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619)
  return h >>> 0
}
export function shuffled(n, seed) {
  let a = hash(seed) || 1
  const rnd = () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const p = [...Array(n).keys()]
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1))
    ;[p[i], p[j]] = [p[j], p[i]]
  }
  if (n > 1 && p.every((v, i) => v === i)) p.push(p.shift())
  return p
}

// "  Pareto-Chart! " → "pareto chart" (case, accents, punctuation and extra spaces ignored)
export const cleanText = s =>
  String(s ?? '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

// ---------- editor validation ----------

const str = (v, max) => String(v ?? '').trim().slice(0, max)
const list = (v, max) =>
  (Array.isArray(v) ? v : typeof v === 'string' ? v.split('\n') : []).slice(0, max).map(x => String(x ?? '').trim())
const num = v => (v === '' || v === null || v === undefined ? NaN : Number(v))
const okUrl = s => !s || /^(https:\/\/|\/)\S+$/.test(s)
// Drop empty slots at the end; any empty slot left in the middle is reported by the caller.
const trimEnd = (...cols) => {
  let n = Math.max(...cols.map(c => c.length))
  while (n && cols.every(c => !c[n - 1])) n--
  return cols.map(c => Array.from({ length: n }, (_, k) => c[k] || ''))
}

// Returns { q } (cleaned, ready to store) or { error }.
export function validate(raw) {
  const type = typeOf(raw)
  const err = error => ({ error })
  if (!TYPES[type]) return err('unknown question type')
  const text = str(raw.text, 500)
  if (!text) return err('question text is required')
  const time = raw.time === undefined ? 30 : num(raw.time)
  if (!Number.isInteger(time) || time < 5 || time > 300) return err('time must be 5–300 seconds')
  const image = str(raw.image, 500)
  if (!okUrl(image)) return err('image must be an https:// link or /path')
  const q = { type, text, time, ...(image && { image }) }
  if (TYPES[type].scored) {
    const points = raw.points === undefined || raw.points === '' ? 100 : Number(raw.points)
    if (!Number.isInteger(points) || points < 1 || points > 10000) return err('points must be 1–10000')
    q.points = points
  }

  if (CHOICE.has(type)) {
    const [options, optionImages] =
      type === 'truefalse' ? [['True', 'False'], ['', '']] : trimEnd(list(raw.options, 4), list(raw.optionImages, 4))
    const n = options.length
    if (n < 2 || options.some((o, k) => !o && !optionImages[k])) return err('fill at least 2 options (text or image), top to bottom')
    if (type === 'picture' && optionImages.some(x => !x)) return err('every option needs an image')
    if (optionImages.some(x => !okUrl(x))) return err('images must be an https:// link or /path')
    const correct = [...new Set(correctOf(raw))]
    if (type !== 'poll') {
      if (correct.some(c => !Number.isInteger(c) || c < 0 || c >= n)) return err('tick the correct option')
      if (type === 'multiple' ? correct.length < 2 : correct.length !== 1)
        return err(type === 'multiple' ? 'tick at least 2 correct options (or use Single choice)' : 'tick exactly 1 correct option')
      if (correct.length === n) return err('at least one option must be wrong')
    }
    return { q: { ...q, options, ...(optionImages.some(Boolean) && { optionImages }), correct: type === 'poll' ? [] : correct } }
  }

  switch (type) {
    case 'sequence': {
      const [items] = trimEnd(list(raw.items, 6))
      if (items.length < 2 || items.some(x => !x)) return err('enter at least 2 items, in the right order, top to bottom')
      return { q: { ...q, items } }
    }
    case 'match': {
      const [left, right] = trimEnd(list(raw.left, 5), list(raw.right, 5))
      if (left.length < 2 || left.some((x, k) => !x || !right[k])) return err('enter at least 2 complete pairs, top to bottom')
      if (new Set(right.map(cleanText)).size !== right.length) return err('right-hand items must all be different')
      return { q: { ...q, left, right } }
    }
    case 'text': {
      const accepted = [...new Set(list(raw.accepted, 20).filter(Boolean).map(x => x.slice(0, 60)))]
      if (!accepted.length) return err('enter at least one accepted answer')
      return { q: { ...q, accepted } }
    }
    case 'number':
    case 'slider': {
      const answer = num(raw.answer)
      const tolerance = raw.tolerance === undefined || raw.tolerance === '' ? 0 : num(raw.tolerance)
      if (!Number.isFinite(answer)) return err('enter the correct number')
      if (!(tolerance >= 0)) return err('the ± range must be 0 or more')
      const unit = str(raw.unit, 20)
      const out = { ...q, answer, tolerance, ...(unit && { unit }) }
      if (type === 'number') return { q: out }
      const min = num(raw.min)
      const max = num(raw.max)
      const step = raw.step === undefined || raw.step === '' ? 1 : num(raw.step)
      if (!(Number.isFinite(min) && Number.isFinite(max) && min < max)) return err('slider needs a minimum below its maximum')
      if (!(step > 0) || (max - min) / step > 10000) return err('slider step is too small')
      if (answer < min || answer > max) return err('the correct value must be between min and max')
      return { q: { ...out, min, max, step } }
    }
    case 'hotspot': {
      if (!image) return err('upload the image to tap on')
      const t = raw.target || {}
      const target = { x: num(t.x), y: num(t.y), r: num(t.r), aspect: num(t.aspect) || 1 }
      if (!(target.x >= 0 && target.x <= 100 && target.y >= 0 && target.y <= 100)) return err('click the image to place the target')
      if (!(target.r >= 1 && target.r <= 50)) return err('target size must be 1–50%')
      return { q: { ...q, target } }
    }
    case 'rating': {
      const scale = Number(raw.scale) === 10 ? 10 : 5
      return { q: { ...q, scale, lowLabel: str(raw.lowLabel, 30), highLabel: str(raw.highLabel, 30) } }
    }
    case 'wordcloud': {
      const words = Math.min(3, Math.max(1, Number(raw.words) || 1))
      return { q: { ...q, words } }
    }
    case 'open':
      return { q }
  }
}

// ---------- what a phone (and the projector) may see: never the answer ----------

export function publicView(q, seed) {
  const type = typeOf(q)
  const v = { type, text: q.text, image: q.image, time: q.time, points: pointsOf(q), scored: isScored(q) }
  if (CHOICE.has(type)) {
    v.options = q.options
    v.optionImages = q.optionImages
    v.picks = type === 'multiple' ? correctOf(q).length : 1 // how many to select, not which
  } else if (type === 'sequence') v.items = shuffled(q.items.length, seed).map(i => q.items[i])
  else if (type === 'match') {
    v.left = q.left
    v.right = shuffled(q.right.length, seed).map(i => q.right[i])
  } else if (type === 'number') v.unit = q.unit
  else if (type === 'slider') Object.assign(v, { min: q.min, max: q.max, step: q.step, unit: q.unit })
  else if (type === 'rating') Object.assign(v, { scale: q.scale, lowLabel: q.lowLabel, highLabel: q.highLabel })
  else if (type === 'wordcloud') v.words = q.words
  return v
}

// ---------- a team's submission → what we store ({ choice?, value?, text? }) or { error } ----------

export function readAnswer(q, raw, seed) {
  const type = typeOf(q)
  const err = error => ({ error })
  const ints = v => [].concat(v ?? []).map(Number)
  if (CHOICE.has(type)) {
    const c = [...new Set(ints(raw))].sort((a, b) => a - b)
    const picks = type === 'multiple' ? correctOf(q).length : 1
    if (c.length !== picks || c.some(x => !Number.isInteger(x) || x < 0 || x >= q.options.length))
      return err(picks > 1 ? `Select ${picks} answers.` : 'Select one answer.')
    return { choice: c }
  }
  switch (type) {
    case 'sequence':
    case 'match': {
      // Positions in the shuffled list the phone showed → original indexes.
      const n = type === 'sequence' ? q.items.length : q.left.length
      const p = shuffled(n, seed)
      const pos = ints(raw)
      const bad = pos.length !== n || pos.some(x => !Number.isInteger(x) || x < 0 || x >= n)
      if (bad || (type === 'sequence' && new Set(pos).size !== n))
        return err(type === 'sequence' ? 'Put every item in order.' : 'Match every item.')
      return { choice: pos.map(i => p[i]) }
    }
    case 'number':
    case 'slider': {
      const x = num(raw)
      if (!Number.isFinite(x)) return err('Enter a number.')
      if (type === 'slider' && (x < q.min || x > q.max)) return err('Out of range.')
      return { value: x }
    }
    case 'hotspot': {
      const [x, y] = ints(raw)
      if (![x, y].every(v => v >= 0 && v <= 100)) return err('Tap the image.')
      return { choice: [Math.round(x * 10), Math.round(y * 10)] } // 0–1000, tenths of a percent
    }
    case 'rating': {
      const r = ints(raw)[0]
      if (!Number.isInteger(r) || r < 1 || r > q.scale) return err('Pick a rating.')
      return { choice: [r] }
    }
    case 'text':
    case 'open': {
      const t = str(raw, type === 'text' ? 60 : 200)
      return t ? { text: t } : err('Type an answer.')
    }
    case 'wordcloud': {
      const words = [].concat(raw ?? []).map(w => str(w, 25)).filter(Boolean).slice(0, q.words || 1)
      return words.length ? { text: words.join('\n') } : err('Type at least one word.')
    }
  }
  return err('Unknown question type.')
}

// ---------- scoring: share of the question's points (0–1) ----------

export function scoreFraction(q, a) {
  const type = typeOf(q)
  if (!isScored(q)) return 0
  if (CHOICE.has(type)) return String([].concat(a.choice ?? []).sort((x, y) => x - y)) === String(correctOf(q)) ? 1 : 0
  switch (type) {
    case 'sequence':
      return a.choice.every((v, i) => v === i) ? 1 : 0
    case 'match':
      return a.choice.filter((v, i) => v === i).length / q.left.length // partial: per correct pair
    case 'text':
      return q.accepted.some(x => cleanText(x) === cleanText(a.text)) ? 1 : 0
    case 'number':
    case 'slider':
      return Math.abs(Number(a.value) - q.answer) <= q.tolerance + 1e-9 ? 1 : 0
    case 'hotspot': {
      const t = q.target
      const dx = a.choice[0] / 10 - t.x
      const dy = (a.choice[1] / 10 - t.y) * t.aspect // y% of height → % of width
      return Math.hypot(dx, dy) <= t.r ? 1 : 0
    }
  }
  return 0
}
export const pointsFor = (q, a) => Math.round(pointsOf(q) * scoreFraction(q, a))

// ---------- answers as text (phone result, CSV) ----------

const withUnit = (v, q) => `${v}${q.unit ? ' ' + q.unit : ''}`
export function formatAnswer(q, a) {
  if (!a) return ''
  const type = typeOf(q)
  if (CHOICE.has(type)) return [].concat(a.choice ?? []).map(c => L[c]).join('+')
  switch (type) {
    case 'sequence':
      return a.choice.map(i => q.items[i]).join(' > ')
    case 'match':
      return q.left.map((l, i) => `${l} → ${q.right[a.choice[i]]}`).join('; ')
    case 'number':
    case 'slider':
      return withUnit(Number(a.value), q)
    case 'hotspot':
      return `tap at (${a.choice[0] / 10}%, ${a.choice[1] / 10}%)`
    case 'rating':
      return `${a.choice[0]} / ${q.scale}`
    case 'wordcloud':
      return a.text.split('\n').join(', ')
    default:
      return a.text ?? ''
  }
}

export function correctText(q) {
  const type = typeOf(q)
  if (!isScored(q)) return ''
  if (CHOICE.has(type)) return correctOf(q).map(c => L[c] + (q.options[c] ? `. ${q.options[c]}` : '')).join(' + ')
  switch (type) {
    case 'sequence':
      return q.items.join(' > ')
    case 'match':
      return q.left.map((l, i) => `${l} → ${q.right[i]}`).join('; ')
    case 'text':
      return q.accepted.join(' / ')
    case 'number':
    case 'slider':
      return withUnit(q.answer, q) + (q.tolerance ? ` (± ${q.tolerance})` : '')
    case 'hotspot':
      return 'the marked area'
  }
  return ''
}

// ---------- results for the projector (answers to one question) ----------

export function summarize(q, answers) {
  const type = typeOf(q)
  const full = answers.filter(a => scoreFraction(q, a) === 1).length
  const tally = keys => {
    const m = new Map()
    for (const k of keys) m.set(k, (m.get(k) || 0) + 1)
    return [...m].map(([key, n]) => ({ key, n })).sort((a, b) => b.n - a.n)
  }
  if (CHOICE.has(type)) return { counts: q.options.map((_, i) => answers.filter(a => a.choice?.includes(i)).length), full }
  switch (type) {
    case 'sequence':
      return { full }
    case 'match':
      return { full, perPair: q.left.map((_, i) => answers.filter(a => a.choice?.[i] === i).length) }
    case 'text': {
      const first = new Map()
      for (const a of answers) if (!first.has(cleanText(a.text))) first.set(cleanText(a.text), a.text)
      const accepted = new Set(q.accepted.map(cleanText))
      return {
        full,
        groups: tally(answers.map(a => cleanText(a.text))).slice(0, 15)
          .map(g => ({ text: first.get(g.key), n: g.n, correct: accepted.has(g.key) })),
      }
    }
    case 'number':
    case 'slider': {
      const vals = answers.map(a => Number(a.value))
      return {
        full,
        avg: vals.length ? vals.reduce((s, v) => s + v, 0) / vals.length : null,
        values: tally(vals).sort((a, b) => a.key - b.key)
          .map(g => ({ value: g.key, n: g.n, correct: Math.abs(g.key - q.answer) <= q.tolerance + 1e-9 })),
      }
    }
    case 'hotspot':
      return { full, taps: answers.map(a => ({ x: a.choice[0] / 10, y: a.choice[1] / 10, hit: scoreFraction(q, a) === 1 })) }
    case 'rating': {
      const counts = Array.from({ length: q.scale }, (_, i) => answers.filter(a => a.choice?.[0] === i + 1).length)
      const avg = answers.length ? answers.reduce((s, a) => s + a.choice[0], 0) / answers.length : null
      return { counts, avg }
    }
    case 'wordcloud':
      return { words: tally(answers.flatMap(a => a.text.split('\n').map(cleanText)).filter(Boolean)).slice(0, 60) }
    case 'open':
      return { texts: answers.map(a => ({ id: a.team_id, text: a.text })) }
  }
  return {}
}
