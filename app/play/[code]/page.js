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

  const [sent, setSent] = useState(null) // q_idx just submitted: locks instantly, before the server confirms
  const [draft, setDraft] = useState({ q: null, v: null }) // answer being built (can change until Submit)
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
    const done = !!data.mine || sent === data.q_idx
    const locked = done || left === 0 // left is null when there is no timer
    const v = draft.q === data.q_idx ? draft.v : startValue(q)
    const setV = nv => setDraft({ q: data.q_idx, v: nv })

    async function submit() {
      setSent(data.q_idx)
      const r = await fetch(`/api/play/${code}`, { method: 'POST', body: JSON.stringify({ type: 'answer', team, q_idx: data.q_idx, answer: v }) })
      if (!r.ok) {
        const j = await r.json()
        setMsg(j.error)
        if (r.status !== 409) setSent(null) // 409 = already answered: keep locked
      }
      reload()
    }

    return (
      <main className="phone">
        {head}
        <div className="row spread">
          <span className="muted">Question {data.q_idx + 1} / {data.total} · {q.scored ? `⭐ ${q.points} pts` : 'no points'}</span>
          {left !== null && <span className={`timer ${left <= 5 ? 'low' : ''}`}>{left}</span>}
        </div>
        <div className="qtext pre">{q.text}</div>
        {q.image && q.type !== 'hotspot' && <img className="qimg" src={q.image} alt="" />}
        <AnswerInput q={q} v={v} setV={setV} locked={locked} mine={data.myChoice} />
        {done && data.mine && !CHOICE.includes(q.type) && <p className="center">Your answer: <b>{data.mine.text}</b></p>}
        <button className="big" disabled={locked || !ready(q, v)} onClick={submit}>Submit</button>
        <p className="center muted">
          {done
            ? `Answer submitted${data.myMs !== null ? ` in ${secs(data.myMs)}` : ''}. Waiting for results…`
            : left === 0 ? "Time's up!" : ''}
        </p>
        {msg && <p className="error center">{msg}</p>}
      </main>
    )
  }

  if (data.phase === 'reveal') {
    const q = data.question
    const pts = data.mine?.points ?? 0
    const [icon, line] = !data.mine ? ['⏱️', 'No answer']
      : !q.scored ? ['🙌', 'Thanks for answering!']
      : pts >= q.points ? ['✅', `Correct! +${pts}`]
      : pts > 0 ? ['🟡', `Partly right: +${pts}`]
      : ['❌', 'Wrong']
    return (
      <main className="phone">
        {head}
        <div className="big-msg">
          <div className="badge">{icon}</div>
          <div>{line}</div>
          {data.mine && <p>⏱️ You answered in <b>{secs(data.myMs)}</b></p>}
          {data.mine && q.type !== 'hotspot' && <p className="muted">Your answer: {data.mine.text}</p>}
          {data.correctText && <p className="muted">Correct answer: {data.correctText}</p>}
          {q.type === 'hotspot' && (
            <div className="hotspot" style={{ fontSize: 16 }}>
              <img src={q.image} alt="" />
              <span className="ring" style={{ left: `${data.target.x}%`, top: `${data.target.y}%`, width: `${data.target.r * 2}%` }} />
              {data.myChoice && <span className="pin" style={{ left: `${data.myChoice[0] / 10}%`, top: `${data.myChoice[1] / 10}%` }} />}
            </div>
          )}
          <p>You are <b>#{data.me.rank}</b> of {data.me.of}</p>
          <p className="muted">Look at the main screen for the results</p>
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

const CHOICE = ['single', 'multiple', 'truefalse', 'picture', 'poll']

function startValue(q) {
  if (q.type === 'sequence') return q.items.map((_, i) => i)
  if (q.type === 'match') return q.left.map(() => -1)
  if (q.type === 'slider') return q.min
  if (q.type === 'wordcloud') return Array(q.words).fill('')
  if (CHOICE.includes(q.type)) return []
  return q.type === 'hotspot' || q.type === 'rating' ? null : ''
}

function ready(q, v) {
  if (CHOICE.includes(q.type)) return v.length === q.picks
  if (q.type === 'match') return v.every(x => x >= 0)
  if (q.type === 'number') return v !== '' && Number.isFinite(Number(v))
  if (q.type === 'wordcloud') return v.some(w => w.trim())
  if (q.type === 'text' || q.type === 'open') return v.trim() !== ''
  return v !== null
}

// The answer area for each question type. Tapping only changes the draft; nothing is sent until Submit.
function AnswerInput({ q, v, setV, locked, mine }) {
  if (CHOICE.includes(q.type)) {
    const multi = q.picks > 1
    const tap = i => setV(!multi ? [i] : v.includes(i) ? v.filter(x => x !== i) : [...v, i].slice(-q.picks))
    const shown = mine || v
    return (
      <>
        <div className="muted">{multi ? `Select ${q.picks} answers, then tap Submit` : 'Select ONE answer, then tap Submit'}</div>
        <div className={`opts ${q.optionImages ? 'imgs' : ''}`}>
          {q.options.map((o, i) => (
            <button key={i} className={`opt o${i} ${shown.includes(i) ? 'right' : mine ? 'dim' : ''}`}
              disabled={locked} onClick={() => tap(i)} aria-pressed={shown.includes(i)}>
              <b>{LETTERS[i]}</b>
              {q.optionImages?.[i] && <img src={q.optionImages[i]} alt={o || `Option ${LETTERS[i]}`} />}
              {o && <span>{o}</span>}
            </button>
          ))}
        </div>
      </>
    )
  }
  if (locked) return null // the submitted answer is shown as text
  switch (q.type) {
    case 'sequence': {
      const swap = (k, d) => { const n = [...v]; [n[k], n[k + d]] = [n[k + d], n[k]]; setV(n) }
      return (
        <>
          <div className="muted">Put these in the right order (first at the top), then tap Submit</div>
          {v.map((it, k) => (
            <div key={it} className="seq">
              <b>{k + 1}</b><span>{q.items[it]}</span>
              <button className="ghost" disabled={k === 0} onClick={() => swap(k, -1)} aria-label="Move up">▲</button>
              <button className="ghost" disabled={k === v.length - 1} onClick={() => swap(k, 1)} aria-label="Move down">▼</button>
            </div>
          ))}
        </>
      )
    }
    case 'match':
      return (
        <>
          <div className="muted">Match each item, then tap Submit</div>
          {q.left.map((l, k) => (
            <div key={k} className="seq">
              <span>{l}</span>
              <select value={v[k]} onChange={e => setV(v.map((x, j) => (j === k ? Number(e.target.value) : x)))} aria-label={`Match for ${l}`}>
                <option value={-1} disabled>Choose…</option>
                {q.right.map((r, i) => <option key={i} value={i}>{r}</option>)}
              </select>
            </div>
          ))}
        </>
      )
    case 'text':
    case 'open':
      return q.type === 'text'
        ? <input value={v} maxLength={60} placeholder="Type your answer" onChange={e => setV(e.target.value)} autoComplete="off" />
        : <textarea rows={4} value={v} maxLength={200} placeholder="Type your answer" onChange={e => setV(e.target.value)} />
    case 'number':
      return (
        <div className="row" style={{ flexWrap: 'nowrap' }}>
          <input type="number" inputMode="decimal" step="any" value={v} placeholder="Your number" onChange={e => setV(e.target.value)} />
          {q.unit && <span>{q.unit}</span>}
        </div>
      )
    case 'slider':
      return (
        <>
          <div className="qtext" style={{ textAlign: 'center', fontSize: 40 }}>{v}{q.unit ? ` ${q.unit}` : ''}</div>
          <input type="range" min={q.min} max={q.max} step={q.step} value={v} onChange={e => setV(Number(e.target.value))} aria-label="Your answer" />
          <div className="row spread muted"><span>{q.min}</span><span>{q.max}</span></div>
        </>
      )
    case 'hotspot': {
      const tap = e => {
        const b = e.currentTarget.getBoundingClientRect()
        setV([((e.clientX - b.left) / b.width) * 100, ((e.clientY - b.top) / b.height) * 100])
      }
      return (
        <>
          <div className="muted">Tap the right spot on the image, then tap Submit</div>
          <div className="hotspot" onClick={tap}>
            <img src={q.image} alt="" />
            {v && <span className="pin" style={{ left: `${v[0]}%`, top: `${v[1]}%` }} />}
          </div>
        </>
      )
    }
    case 'rating':
      return (
        <>
          <div className="rating">
            {Array.from({ length: q.scale }, (_, i) => (
              <button key={i} className={v === i + 1 ? '' : 'ghost'} onClick={() => setV(i + 1)}>{i + 1}</button>
            ))}
          </div>
          <div className="row spread muted"><span>{q.lowLabel}</span><span>{q.highLabel}</span></div>
        </>
      )
    case 'wordcloud':
      return v.map((w, k) => (
        <input key={k} value={w} maxLength={25} placeholder={`Word ${k + 1}`} autoComplete="off"
          onChange={e => setV(v.map((x, j) => (j === k ? e.target.value : x)))} />
      ))
  }
  return null
}
