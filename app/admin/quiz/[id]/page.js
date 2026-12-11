'use client'
import { useEffect, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { LETTERS } from '@/lib/live'
import { TYPES, typeOf } from '@/lib/qtypes'

const pad = (a, n) => [...(a || []), ...Array(n).fill('')].slice(0, n)
// Editor keeps every field of every type, so switching type never loses what was typed.
const formQ = (q = {}) => ({
  type: typeOf(q), text: q.text || '', image: q.image || '', time: q.time ?? 30, points: q.points ?? 100,
  options: pad(q.options, 4), optionImages: pad(q.optionImages, 4), correct: [].concat(q.correct ?? [0]),
  items: pad(q.items, 6), left: pad(q.left, 5), right: pad(q.right, 5),
  accepted: (q.accepted || []).join('\n'), answer: q.answer ?? '', tolerance: q.tolerance ?? 0, unit: q.unit || '',
  min: q.min ?? 0, max: q.max ?? 100, step: q.step ?? 1,
  target: q.target || null, scale: q.scale || 5, lowLabel: q.lowLabel || '', highLabel: q.highLabel || '', words: q.words || 1,
})
const blankQ = () => formQ({ type: 'single' })
const DEFAULT_INSTRUCTIONS =
  '1. One phone per team.\n2. Scan the QR code (or open the link) and enter your team name and email.\n3. Select your answer and tap Submit. You cannot change it after submitting.\n4. Each question shows its points. Ties are broken by total time taken.'

export default function EditQuiz() {
  const { id } = useParams()
  const isNew = id === 'new'
  const router = useRouter()
  const [quiz, setQuiz] = useState(isNew ? { title: '', instructions: DEFAULT_INSTRUCTIONS, team_names: '', use_timer: true, questions: [blankQ()] } : null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (isNew) return
    fetch(`/api/quizzes/${id}`, { cache: 'no-store' }).then(async r => {
      if (r.status === 401) return router.replace('/admin/login')
      const j = await r.json()
      if (!r.ok) return setError(j.error)
      j.team_names = (j.team_names || []).join('\n')
      j.use_timer = j.use_timer !== false
      j.questions = j.questions.map(formQ)
      setQuiz(j)
    })
  }, [id])

  if (!quiz) return <main className="page">{error ? <p className="error">{error}</p> : <p className="muted">Loading…</p>}</main>

  const set = patch => setQuiz(q => ({ ...q, ...patch }))
  const setQ = (i, patch) => setQuiz(qz => ({ ...qz, questions: qz.questions.map((q, j) => (j === i ? { ...q, ...patch } : q)) }))
  const move = (i, d) => {
    const qs = [...quiz.questions]
    ;[qs[i], qs[i + d]] = [qs[i + d], qs[i]]
    set({ questions: qs })
  }

  async function save() {
    setSaving(true)
    setError('')
    const r = await fetch('/api/quizzes', { method: 'POST', body: JSON.stringify({ ...quiz, id: isNew ? undefined : id }) })
    setSaving(false)
    if (r.ok) router.push('/admin')
    else setError((await r.json()).error)
  }

  return (
    <main className="page">
      <div className="row spread">
        <h1>{isNew ? 'New quiz' : 'Edit quiz'}</h1>
        <a href="/admin">← Back</a>
      </div>

      <div className="card">
        <label htmlFor="title">Title</label>
        <input id="title" value={quiz.title} onChange={e => set({ title: e.target.value })} />
        <label htmlFor="ins">Instructions (shown on the join screen)</label>
        <textarea id="ins" rows={5} value={quiz.instructions} onChange={e => set({ instructions: e.target.value })} />
        <label htmlFor="teams">Team names (optional, one per line). Teams pick from this list or create a new one.</label>
        <textarea id="teams" rows={5} value={quiz.team_names} onChange={e => set({ team_names: e.target.value })}
          placeholder={'Red Dragons\nBlue Whales\nGreen Giants'} />
        <label className="row" style={{ flexWrap: 'nowrap', color: 'var(--text)', fontSize: 16 }}>
          <input type="checkbox" checked={quiz.use_timer} onChange={e => set({ use_timer: e.target.checked })} style={{ width: 22 }} />
          Use timer: a question closes on its own when its time limit runs out. Untick to keep each question open until you click End question.
        </label>
      </div>

      {quiz.questions.map((q, i) => (
        <div key={i} className="card">
          <div className="row spread">
            <strong>Question {i + 1}</strong>
            <div className="row">
              <button className="ghost" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Move up">↑</button>
              <button className="ghost" disabled={i === quiz.questions.length - 1} onClick={() => move(i, 1)} aria-label="Move down">↓</button>
              <button className="ghost" disabled={quiz.questions.length === 1}
                onClick={() => set({ questions: quiz.questions.filter((_, j) => j !== i) })}>Remove</button>
            </div>
          </div>
          <label htmlFor={`ty${i}`}>Question type</label>
          <select id={`ty${i}`} value={q.type} onChange={e => setQ(i, { type: e.target.value })}>
            {Object.entries(TYPES).map(([k, t]) => <option key={k} value={k}>{t.label}</option>)}
          </select>
          <label htmlFor={`q${i}`}>Question</label>
          <textarea id={`q${i}`} rows={2} value={q.text} onChange={e => setQ(i, { text: e.target.value })} />
          <label>{q.type === 'hotspot' ? 'Image to tap on (required)' : 'Question image (optional)'}</label>
          <ImagePicker value={q.image} onChange={v => setQ(i, { image: v })} onError={setError} />

          <TypeFields q={q} set={patch => setQ(i, patch)} onError={setError} />

          <div className="row">
            <div>
              <label htmlFor={`t${i}`}>Time limit (seconds)</label>
              <input id={`t${i}`} type="number" min={5} max={300} value={q.time} style={{ width: 120 }}
                onChange={e => setQ(i, { time: Number(e.target.value) })} />
            </div>
            {TYPES[q.type].scored ? (
              <div>
                <label htmlFor={`p${i}`}>Points for a correct answer</label>
                <input id={`p${i}`} type="number" min={1} max={10000} value={q.points} style={{ width: 120 }}
                  onChange={e => setQ(i, { points: e.target.value === '' ? '' : Number(e.target.value) })} />
              </div>
            ) : <p className="muted" style={{ alignSelf: 'end' }}>No points: this question does not count toward the scoreboard.</p>}
          </div>
        </div>
      ))}

      <div className="row spread">
        <button className="ghost" onClick={() => set({ questions: [...quiz.questions, blankQ()] })}>+ Add question</button>
        <button onClick={save} disabled={saving}>{saving ? 'Saving…' : 'Save quiz'}</button>
      </div>
      {error && <p className="error">{error}</p>}
    </main>
  )
}

const setAt = (arr, k, v) => arr.map((x, j) => (j === k ? v : x))

// The answer fields for one question type.
function TypeFields({ q, set, onError }) {
  const t = q.type
  const num = (key, label, w = 110, extra = {}) => (
    <div>
      <label>{label}</label>
      <input type="number" value={q[key]} style={{ width: w }} {...extra}
        onChange={e => set({ [key]: e.target.value === '' ? '' : Number(e.target.value) })} />
    </div>
  )
  const textList = (key, n, label, ph) => (
    <>
      <label>{label}</label>
      {q[key].slice(0, n).map((v, k) => (
        <div key={k} className="row" style={{ marginBottom: 8, flexWrap: 'nowrap' }}>
          <b style={{ width: 20, flex: 'none' }}>{k + 1}</b>
          <input value={v} placeholder={ph(k)} aria-label={`${label} ${k + 1}`} onChange={e => set({ [key]: setAt(q[key], k, e.target.value) })} />
        </div>
      ))}
    </>
  )

  if (['single', 'multiple', 'picture', 'poll'].includes(t)) {
    const multi = t === 'multiple'
    const pick = k => set({ correct: !multi ? [k] : q.correct.includes(k) ? q.correct.filter(x => x !== k) : [...q.correct, k] })
    return (
      <>
        <label>
          {t === 'poll' ? 'Options (no right answer).' : multi ? 'Options: tick ALL correct ones (2 or more).' : 'Options: mark the ONE correct option.'}
          {t === 'picture' ? ' Every option needs an image (a text label is optional).' : ' Each option can be text, an image, or both.'}
          {' '}Leave the last ones empty for fewer than 4.
        </label>
        {q.options.map((o, k) => (
          <div key={k} className="row" style={{ marginBottom: 8, flexWrap: 'nowrap' }}>
            {t !== 'poll' && (
              <input type={multi ? 'checkbox' : 'radio'} checked={q.correct.includes(k)} onChange={() => pick(k)}
                style={{ width: 22, flex: 'none' }} aria-label={`Option ${LETTERS[k]} is correct`} />
            )}
            <b style={{ width: 20, flex: 'none' }}>{LETTERS[k]}</b>
            <input value={o} aria-label={`Option ${LETTERS[k]} text`} placeholder={t === 'picture' ? 'Label (optional)' : ''}
              onChange={e => set({ options: setAt(q.options, k, e.target.value) })} />
            <ImagePicker compact value={q.optionImages[k]} label={`Option ${LETTERS[k]} image`}
              onChange={v => set({ optionImages: setAt(q.optionImages, k, v) })} onError={onError} />
          </div>
        ))}
      </>
    )
  }
  switch (t) {
    case 'truefalse':
      return (
        <>
          <label>Correct answer</label>
          <div className="row">
            {['True', 'False'].map((v, k) => (
              <label key={v} className="row" style={{ color: 'var(--text)', fontSize: 16, margin: 0 }}>
                <input type="radio" checked={q.correct[0] === k} onChange={() => set({ correct: [k] })} style={{ width: 22 }} /> {v}
              </label>
            ))}
          </div>
        </>
      )
    case 'sequence':
      return textList('items', 6, 'Items in the RIGHT order, top to bottom (2–6). Phones show them shuffled.', k => `Step ${k + 1}`)
    case 'match':
      return (
        <>
          <label>Pairs (2–5). Phones see the right-hand side shuffled. Points are shared per correct pair.</label>
          {q.left.map((l, k) => (
            <div key={k} className="row" style={{ marginBottom: 8, flexWrap: 'nowrap' }}>
              <input value={l} placeholder={`Item ${k + 1}`} aria-label={`Left ${k + 1}`} onChange={e => set({ left: setAt(q.left, k, e.target.value) })} />
              <span>↔</span>
              <input value={q.right[k]} placeholder="Matches with" aria-label={`Right ${k + 1}`} onChange={e => set({ right: setAt(q.right, k, e.target.value) })} />
            </div>
          ))}
        </>
      )
    case 'text':
      return (
        <>
          <label>Accepted answers, one per line. Capitals, spaces and punctuation are ignored.</label>
          <textarea rows={3} value={q.accepted} placeholder={'Check sheet\nTally sheet'} onChange={e => set({ accepted: e.target.value })} />
        </>
      )
    case 'number':
      return <div className="row">{num('answer', 'Correct number', 140, { step: 'any' })}{num('tolerance', '± allowed', 110, { min: 0, step: 'any' })}
        <div><label>Unit (optional)</label><input value={q.unit} style={{ width: 110 }} onChange={e => set({ unit: e.target.value })} /></div></div>
    case 'slider':
      return <div className="row">{num('min', 'Min', 90, { step: 'any' })}{num('max', 'Max', 90, { step: 'any' })}{num('step', 'Step', 90, { min: 0, step: 'any' })}
        {num('answer', 'Correct value', 120, { step: 'any' })}{num('tolerance', '± allowed', 100, { min: 0, step: 'any' })}
        <div><label>Unit (optional)</label><input value={q.unit} style={{ width: 90 }} onChange={e => set({ unit: e.target.value })} /></div></div>
    case 'hotspot':
      return <HotspotPicker q={q} set={set} />
    case 'rating':
      return (
        <div className="row">
          <div><label>Scale</label>
            <select value={q.scale} onChange={e => set({ scale: Number(e.target.value) })}><option value={5}>1–5</option><option value={10}>1–10</option></select></div>
          <div><label>Low label</label><input value={q.lowLabel} placeholder="Not at all" onChange={e => set({ lowLabel: e.target.value })} /></div>
          <div><label>High label</label><input value={q.highLabel} placeholder="Very much" onChange={e => set({ highLabel: e.target.value })} /></div>
        </div>
      )
    case 'wordcloud':
      return (
        <div><label>Words per team</label>
          <select value={q.words} onChange={e => set({ words: Number(e.target.value) })}>{[1, 2, 3].map(n => <option key={n}>{n}</option>)}</select></div>
      )
    default:
      return <p className="muted">Teams type a free-text answer (max 200 characters).</p>
  }
}

// Click the image to place the target circle; the slider sets its size.
function HotspotPicker({ q, set }) {
  if (!q.image) return <p className="muted">Upload the image first, then click it to mark the correct spot.</p>
  const t = q.target || { x: 50, y: 50, r: 8, aspect: 1 }
  const place = e => {
    const b = e.currentTarget.getBoundingClientRect()
    const r1 = v => Math.round(v * 10) / 10
    set({ target: { ...t, x: r1(((e.clientX - b.left) / b.width) * 100), y: r1(((e.clientY - b.top) / b.height) * 100), aspect: b.height / b.width } })
  }
  return (
    <>
      <label>Click the image to mark the correct spot. A tap inside the circle scores.</label>
      <div className="hotspot" onClick={place} style={{ cursor: 'crosshair', maxWidth: 520 }}>
        <img src={q.image} alt="" onLoad={e => q.target && set({ target: { ...t, aspect: e.target.naturalHeight / e.target.naturalWidth } })} />
        {q.target && <span className="ring" style={{ left: `${t.x}%`, top: `${t.y}%`, width: `${t.r * 2}%` }} />}
      </div>
      <label htmlFor="hr">Target size: {t.r}% of the image width</label>
      <input id="hr" type="range" min={2} max={30} value={t.r} disabled={!q.target} onChange={e => set({ target: { ...t, r: Number(e.target.value) } })} />
    </>
  )
}

// Shrink in the browser (max 1000px, WebP ~80 KB) before upload, so phones download little.
async function shrink(file) {
  const img = await createImageBitmap(file)
  const scale = Math.min(1, 1000 / Math.max(img.width, img.height))
  const c = document.createElement('canvas')
  c.width = Math.round(img.width * scale)
  c.height = Math.round(img.height * scale)
  const ctx = c.getContext('2d')
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, c.width, c.height)
  ctx.drawImage(img, 0, 0, c.width, c.height)
  const toBlob = type => new Promise(res => c.toBlob(res, type, 0.82))
  const webp = await toBlob('image/webp')
  return webp?.type === 'image/webp' ? webp : toBlob('image/jpeg') // older Safari can't make WebP
}

function ImagePicker({ value, onChange, onError, compact, label = 'Image' }) {
  const [busy, setBusy] = useState(false)

  async function pick(e) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setBusy(true)
    try {
      const body = new FormData()
      body.append('file', await shrink(file))
      const r = await fetch('/api/upload', { method: 'POST', body })
      const j = await r.json()
      if (!r.ok) throw new Error(j.error)
      onChange(j.url)
    } catch (err) {
      onError(`Image upload failed: ${err.message || 'could not read that file'}`)
    }
    setBusy(false)
  }

  return (
    <div className="row" style={{ flexWrap: 'nowrap', flex: 'none' }}>
      {value && <img src={value} alt="" className="thumb" />}
      <label className="ghost-btn" title={label}>
        {busy ? '…' : value ? '🔄' : compact ? '🖼 +' : '🖼 Upload image'}
        <input type="file" accept="image/*" hidden onChange={pick} disabled={busy} aria-label={label} />
      </label>
      {value && <button className="ghost" onClick={() => onChange('')} aria-label={`Remove ${label}`}>✕</button>}
    </div>
  )
}
