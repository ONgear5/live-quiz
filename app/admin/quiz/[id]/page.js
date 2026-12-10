'use client'
import { useEffect, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { LETTERS } from '@/lib/live'

const blankQ = () => ({ text: '', options: ['', '', '', ''], correct: [0], time: 30, image: '' })
const DEFAULT_INSTRUCTIONS =
  '1. One phone per team.\n2. Scan the QR code (or open the link) and enter your team name and email.\n3. Select your answer and tap Submit. You cannot change it after submitting.\n4. 100 points per correct answer. Ties are broken by total time taken.'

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
        options: [...q.options, '', '', ''].slice(0, 4),
      }))
      setQuiz(j)
    })
  }, [id])

  if (!quiz) return <main className="page">{error ? <p className="error">{error}</p> : <p className="muted">Loading…</p>}</main>

  const set = patch => setQuiz(q => ({ ...q, ...patch }))
  const setQ = (i, patch) => set({ questions: quiz.questions.map((q, j) => (j === i ? { ...q, ...patch } : q)) })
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
          <label>Options (tick the correct one, or several for multi-select; leave the last ones empty for fewer than 4)</label>
          {q.options.map((o, k) => (
            <div key={k} className="row" style={{ marginBottom: 8, flexWrap: 'nowrap' }}>
              <input type="checkbox" checked={q.correct.includes(k)}
                onChange={() => setQ(i, { correct: q.correct.includes(k) ? q.correct.filter(x => x !== k) : [...q.correct, k] })}
                style={{ width: 22 }} aria-label={`Option ${LETTERS[k]} is correct`} />
              <b style={{ width: 20 }}>{LETTERS[k]}</b>
              <input value={o} aria-label={`Option ${LETTERS[k]}`}
                onChange={e => setQ(i, { options: q.options.map((x, j) => (j === k ? e.target.value : x)) })} />
            </div>
          ))}
          <label htmlFor={`t${i}`}>Time limit (seconds)</label>
          <input id={`t${i}`} type="number" min={5} max={300} value={q.time} style={{ width: 120 }}
            onChange={e => setQ(i, { time: Number(e.target.value) })} />
          <label htmlFor={`img${i}`}>Image (optional: https:// link, or /charts/file.svg from the public folder)</label>
          <input id={`img${i}`} value={q.image} onChange={e => setQ(i, { image: e.target.value })} />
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
