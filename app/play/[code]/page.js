'use client'
import { useEffect, useState } from 'react'
import { useParams } from 'next/navigation'
import { useLive, useSecondsLeft, LETTERS, secs, place, Confetti } from '@/lib/live'

const store = {
  get: k => { try { return localStorage.getItem(k) } catch { return null } },
  set: (k, v) => { try { localStorage.setItem(k, v) } catch {} },
}

// A team's phone.
export default function Play() {
  const code = useParams().code.toUpperCase()
  const key = `quiz-team-${code}`
  const [team, setTeam] = useState(undefined) // undefined = not read from storage yet
  useEffect(() => setTeam(store.get(key)), [key])

  const url = team === undefined ? null : `/api/play/${code}${team ? `?team=${team}` : ''}`
  const { data, error, reload } = useLive(code, url, 5000)
  const left = useSecondsLeft(data?.phase === 'question' && data.timed && data.q_started_at, data?.question?.time, data?.offset)

  const [picked, setPicked] = useState(null) // { q, choice } locks buttons instantly
  const [sel, setSel] = useState({ q: null, list: [] }) // picks before Submit (can still change)
  const [msg, setMsg] = useState('')
  useEffect(() => setMsg(''), [data?.q_idx, data?.phase])

  if (!data) return <main className="phone"><p className="big-msg muted">{error?.status === 404 ? error.message : 'Loading…'}</p></main>

  if (!data.team) return <Join code={code} data={data} onJoined={id => { store.set(key, id); setTeam(id) }} />

  const head = (
    <div className="row spread muted">
      <span>{data.team}</span>
      <span>{data.me.score} pts · #{data.me.rank} of {data.me.of}</span>
    </div>
  )

  if (data.phase === 'lobby')
    return <main className="phone">{head}<p className="big-msg">You're in! 🎉<br /><span className="muted">Waiting for the host to start…</span></p></main>

  if (data.phase === 'question') {
    const q = data.question
    const mine = data.myChoice ?? (picked?.q === data.q_idx ? picked.choice : null)
    const chosen = sel.q === data.q_idx ? sel.list : []
    const multi = q.picks > 1
    const locked = mine !== null || left === 0 // left is null when there is no timer

    // Tapping only selects; nothing is sent until Submit.
    function tap(i) {
      const list = !multi ? [i] : chosen.includes(i) ? chosen.filter(x => x !== i) : [...chosen, i].slice(-q.picks)
      setSel({ q: data.q_idx, list })
    }

    async function answer(choice) {
      setPicked({ q: data.q_idx, choice })
      const r = await fetch(`/api/play/${code}`, { method: 'POST', body: JSON.stringify({ type: 'answer', team, q_idx: data.q_idx, choice }) })
      if (!r.ok) {
        const j = await r.json()
        setMsg(j.error)
        if (r.status !== 409) setPicked(null) // 409 = already answered: keep locked
      }
      reload()
    }

    return (
      <main className="phone">
        {head}
        <div className="row spread">
          <span className="muted">Question {data.q_idx + 1} / {data.total} · ⭐ {q.points} pts</span>
          {left !== null && <span className={`timer ${left <= 5 ? 'low' : ''}`}>{left}</span>}
        </div>
        <div className="qtext pre">{q.text}</div>
        {q.image && <img className="qimg" src={q.image} alt="" />}
        <div className="muted">{multi ? `Select ${q.picks} answers, then tap Submit` : 'Select ONE answer, then tap Submit'}</div>
        <div className={`opts ${q.optionImages ? 'imgs' : ''}`}>
          {q.options.map((o, i) => (
            <button key={i}
              className={`opt o${i} ${mine ? (mine.includes(i) ? 'right' : 'dim') : chosen.includes(i) ? 'right' : ''}`}
              disabled={locked} onClick={() => tap(i)} aria-pressed={chosen.includes(i)}>
              <b>{LETTERS[i]}</b>
              {q.optionImages?.[i] && <img src={q.optionImages[i]} alt={o || `Option ${LETTERS[i]}`} />}
              {o && <span>{o}</span>}
            </button>
          ))}
        </div>
        <button className="big" disabled={locked || chosen.length !== q.picks} onClick={() => answer(chosen)}>
          Submit
        </button>
        <p className="center muted">
          {mine
            ? `Answer submitted${data.myMs !== null ? ` in ${secs(data.myMs)}` : ''}. Waiting for results…`
            : left === 0 ? "Time's up!" : ''}
        </p>
        {msg && <p className="error center">{msg}</p>}
      </main>
    )
  }

  if (data.phase === 'reveal') {
    const q = data.question
    const mine = data.myChoice
    const right = mine && String([...mine].sort()) === String(data.correct)
    return (
      <main className="phone">
        {head}
        <div className="big-msg">
          <div className="badge">{mine === null ? '⏱️' : right ? '✅' : '❌'}</div>
          <div>{mine === null ? 'No answer' : right ? `Correct! +${q.points}` : 'Wrong'}</div>
          {mine !== null && <p>⏱️ You answered in <b>{secs(data.myMs)}</b></p>}
          <p className="muted">Answer: {data.correct.map(c => LETTERS[c] + (q.options[c] ? `. ${q.options[c]}` : '')).join(' + ')}</p>
          <p>You are <b>#{data.me.rank}</b> of {data.me.of}</p>
          <p className="muted">Look at the main screen for the leaderboard</p>
        </div>
      </main>
    )
  }

  // ended
  const won = data.me.rank === 1
  return (
    <main className="phone">
      {data.me.rank <= 3 && <Confetti count={won ? 90 : 40} />}
      <div className="big-msg">
        <div className="badge">{won ? '🏆' : data.me.rank <= 3 ? place(data.me.rank) : '🎉'}</div>
        <h2>{won ? 'Your team won!' : `Winner: ${data.winner}`}</h2>
        <p>{data.team} finished <b>{place(data.me.rank)}</b> of {data.me.of}</p>
        <p className="muted">{data.me.score} points · total time {secs(data.me.ms)}</p>
      </div>
    </main>
  )
}

function Join({ code, data, onJoined }) {
  const NEW = '__new__'
  const list = data.teamNames || []
  const [pick, setPick] = useState('')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  if (data.phase === 'ended') return <main className="phone"><p className="big-msg">This quiz has ended.</p></main>

  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    const team = list.length && pick !== NEW ? pick : name
    const r = await fetch(`/api/play/${code}`, { method: 'POST', body: JSON.stringify({ type: 'join', name: team, email }) })
    const j = await r.json()
    setBusy(false)
    r.ok ? onJoined(j.team) : setError(j.error)
  }

  return (
    <main className="phone">
      <h1>{data.title}</h1>
      {data.phase !== 'lobby' && <p className="muted">Quiz already started. You can still join, missed questions score 0.</p>}
      <form className="card" onSubmit={submit}>
        {list.length > 0 && (
          <>
            <label htmlFor="pick">Your team</label>
            <select id="pick" required value={pick} onChange={e => setPick(e.target.value)}>
              <option value="" disabled>Select your team…</option>
              {list.map(n => <option key={n} value={n}>{n}</option>)}
              <option value={NEW}>➕ Not in the list, create a new team</option>
            </select>
          </>
        )}
        {(!list.length || pick === NEW) && (
          <>
            <label htmlFor="name">{list.length ? 'New team name' : 'Team name'}</label>
            <input id="name" required maxLength={40} value={name} onChange={e => setName(e.target.value)} autoComplete="off" />
          </>
        )}
        <label htmlFor="email">Email</label>
        <input id="email" type="email" required value={email} onChange={e => setEmail(e.target.value)} autoComplete="email" />
        <p><button disabled={busy}>{busy ? 'Joining…' : 'Join quiz'}</button></p>
        {error && <p className="error">{error}</p>}
      </form>
    </main>
  )
}
