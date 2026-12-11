'use client'
import { useEffect, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { LETTERS } from '@/lib/live'

const blankQ = () => ({ text: '', options: ['', '', '', ''], optionImages: ['', '', '', ''], correct: [0], time: 30, points: 100, image: '' })
const pad4 = a => [...(a || []), '', '', '', ''].slice(0, 4)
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
      j.questions = j.questions.map(q => ({
        ...q,
        correct: [].concat(q.correct),
        image: q.image || '',
        points: q.points ?? 100,
        options: pad4(q.options),
        optionImages: pad4(q.optionImages),
      }))
      setQuiz(j)
    })
  }, [id])

  if (!quiz) return <main className="page">{error ? <p className="error">{error}</p> : <p className="muted">Loading…</p>}</main>

  const set = patch => setQuiz(q => ({ ...q, ...patch }))
  const setQ = (i, patch) => setQuiz(qz => ({ ...qz, questions: qz.questions.map((q, j) => (j === i ? { ...q, ...patch } : q)) }))
  const setAt = (arr, k, v) => arr.map((x, j) => (j === k ? v : x))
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
          <label htmlFor={`q${i}`}>Question</label>
          <textarea id={`q${i}`} rows={2} value={q.text} onChange={e => setQ(i, { text: e.target.value })} />
          <label>Question image (optional)</label>
          <ImagePicker value={q.image} onChange={v => setQ(i, { image: v })} onError={setError} />

          <label>Options: tick the correct one (or several for multi-select). Each option can be text, an image, or both. Leave the last ones empty for fewer than 4.</label>
          {q.options.map((o, k) => (
            <div key={k} className="row" style={{ marginBottom: 8, flexWrap: 'nowrap' }}>
              <input type="checkbox" checked={q.correct.includes(k)}
                onChange={() => setQ(i, { correct: q.correct.includes(k) ? q.correct.filter(x => x !== k) : [...q.correct, k] })}
                style={{ width: 22, flex: 'none' }} aria-label={`Option ${LETTERS[k]} is correct`} />
              <b style={{ width: 20, flex: 'none' }}>{LETTERS[k]}</b>
              <input value={o} aria-label={`Option ${LETTERS[k]} text`}
                onChange={e => setQ(i, { options: setAt(q.options, k, e.target.value) })} />
              <ImagePicker compact value={q.optionImages[k]} label={`Option ${LETTERS[k]} image`}
                onChange={v => setQ(i, { optionImages: setAt(q.optionImages, k, v) })} onError={setError} />
            </div>
          ))}

          <div className="row">
            <div>
              <label htmlFor={`t${i}`}>Time limit (seconds)</label>
              <input id={`t${i}`} type="number" min={5} max={300} value={q.time} style={{ width: 120 }}
                onChange={e => setQ(i, { time: Number(e.target.value) })} />
            </div>
            <div>
              <label htmlFor={`p${i}`}>Points for a correct answer</label>
              <input id={`p${i}`} type="number" min={1} max={10000} value={q.points} style={{ width: 120 }}
                onChange={e => setQ(i, { points: e.target.value === '' ? '' : Number(e.target.value) })} />
            </div>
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
