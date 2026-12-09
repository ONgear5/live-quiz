'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'

export default function Login() {
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const router = useRouter()

  async function submit(e) {
    e.preventDefault()
    const r = await fetch('/api/login', { method: 'POST', body: JSON.stringify({ password }) })
    if (r.ok) router.replace('/admin')
    else setError((await r.json()).error)
  }

  return (
    <main className="page narrow">
      <h1>Organiser login</h1>
      <form className="card" onSubmit={submit}>
        <label htmlFor="pw">Password</label>
        <input id="pw" type="password" value={password} onChange={e => setPassword(e.target.value)} autoFocus />
        <p><button>Log in</button></p>
        {error && <p className="error">{error}</p>}
      </form>
    </main>
  )
}
