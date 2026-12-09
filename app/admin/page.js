'use client'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'

export default function Admin() {
  const [quizzes, setQuizzes] = useState(null)
  const [error, setError] = useState('')
  const router = useRouter()

  async function load() {
    const r = await fetch('/api/quizzes', { cache: 'no-store' })
    if (r.status === 401) return router.replace('/admin/login')
    const j = await r.json()
    r.ok ? setQuizzes(j) : setError(j.error)
  }
  useEffect(() => { load() }, [])

  async function host(id) {
    const r = await fetch('/api/games', { method: 'POST', body: JSON.stringify({ quiz_id: id }) })
    const j = await r.json()
    r.ok ? router.push(`/host/${j.code}`) : setError(j.error)
  }

  async function remove(q) {
    if (!confirm(`Delete "${q.title}" and all its past results?`)) return
    await fetch(`/api/quizzes/${q.id}`, { method: 'DELETE' })
    load()
  }

  return (
    <main className="page">
      <div className="row spread">
        <h1>Your quizzes</h1>
        <button onClick={() => router.push('/admin/quiz/new')}>+ New quiz</button>
      </div>
      {error && <p className="error">{error}</p>}
      {!quizzes ? (
        <p className="muted">Loading…</p>
      ) : !quizzes.length ? (
        <p className="muted">No quizzes yet. Create one.</p>
      ) : (
        quizzes.map(q => (
          <div key={q.id} className="card row spread">
            <div>
              <strong>{q.title}</strong>
              <div className="muted">{q.count} questions</div>
            </div>
            <div className="row">
              <button onClick={() => host(q.id)}>▶ Host live</button>
              <button className="ghost" onClick={() => router.push(`/admin/quiz/${q.id}`)}>Edit</button>
              <button className="ghost" onClick={() => remove(q)}>Delete</button>
            </div>
          </div>
        ))
      )}
    </main>
  )
}
