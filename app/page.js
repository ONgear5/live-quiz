'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'

export default function Home() {
  const [code, setCode] = useState('')
  const router = useRouter()
  return (
    <main className="page narrow">
      <h1>Live Quiz</h1>
      <form
        className="card"
        onSubmit={e => {
          e.preventDefault()
          if (code.trim()) router.push(`/play/${code.trim().toUpperCase()}`)
        }}
      >
        <label htmlFor="code">Join code</label>
        <input id="code" value={code} onChange={e => setCode(e.target.value)} autoCapitalize="characters" />
        <p><button>Join quiz</button></p>
      </form>
      <p className="muted">
        Organiser? <a href="/admin">Admin</a>
      </p>
    </main>
  )
}
