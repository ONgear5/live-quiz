'use client'
import { useEffect, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { QRCodeSVG } from 'qrcode.react'
import { useLive, useSecondsLeft, LETTERS, secs, place, Confetti } from '@/lib/live'
import { correctOf, correctText } from '@/lib/qtypes'

// The projector screen. Organiser drives the game from here.
export default function Host() {
  const code = useParams().code.toUpperCase()
  const router = useRouter()
  const { data, error, reload } = useLive(code, `/api/host/${code}`, 2000)
  const game = data?.game
  const q = data?.quiz.questions[game?.q_idx]
  const timed = data?.quiz.use_timer !== false
  // null when there is no timer: the question stays open until "End question".
  const left = useSecondsLeft(game?.phase === 'question' && timed && game.q_started_at, q?.time, data?.offset)

  async function act(action) {
    await fetch(`/api/host/${code}`, { method: 'POST', body: JSON.stringify({ action }) })
    reload()
  }

  // Timer ran out → close the question.
  useEffect(() => {
    if (game?.phase === 'question' && left === 0) act('reveal')
  }, [left, game?.phase])

  useEffect(() => {
    if (error?.status === 401) router.replace('/admin/login')
  }, [error])

  if (!data) return <main className="screen">{error ? <p className="error">{error.message}</p> : <p className="muted">Loading…</p>}</main>

  const { quiz, teams, answered, view, summary, board } = data
  const total = quiz.questions.length
  const isLast = game.q_idx + 1 >= total
  const stop = () => confirm('Stop the quiz and show final results?') && act('end')

  if (game.phase === 'lobby') {
    const url = `${window.location.origin}/play/${code}`
    return (
      <main className="screen">
        <h1>{quiz.title}</h1>
        <div className="lobby">
          <div className="card">
            <h2>Instructions</h2>
            <div className="pre">{quiz.instructions || 'Scan the QR code, enter your team name and email, and wait for the first question.'}</div>
          </div>
          <div className="card center">
            <div className="qr"><QRCodeSVG value={url} size={260} /></div>
            <div className="muted" style={{ marginTop: 12 }}>or go to {window.location.host} and enter</div>
            <div className="code">{code}</div>
          </div>
        </div>
        <div>
          <h2>Teams joined: {teams.length}</h2>
          <div className="chips">
            {teams.map(t => <span key={t.id} className="chip">{t.name}</span>)}
          </div>
        </div>
        <div className="actions">
          <button className="big" disabled={!teams.length} onClick={() => act('next')}>Start ▶</button>
        </div>
      </main>
    )
  }

  if (game.phase === 'question' || game.phase === 'reveal') {
    const reveal = game.phase === 'reveal'
    const live = ['wordcloud', 'open'].includes(view.type) // answers appear as they come in
    return (
      <main className="screen">
        <div className="bar">
          <span>Question {game.q_idx + 1} / {total} · {view.scored ? `⭐ ${view.points} pts` : 'no points'}</span>
          {reveal ? <span>Results</span> : left !== null ? <span className={`timer ${left <= 5 ? 'low' : ''}`}>{left}</span> : <span>No timer</span>}
          <span>{answered} / {teams.length} answered</span>
        </div>
        <h1 className="qtext pre" style={reveal ? { fontSize: 34 } : undefined}>{q.text}</h1>
        {!reveal && q.image && view.type !== 'hotspot' && <img className="qimg" src={q.image} alt="" />}
        {reveal || live ? <Results key={game.q_idx} q={q} view={view} s={summary} answered={answered} reveal={reveal} /> : <Prompt view={view} />}
        {reveal && view.scored && <Board rows={board} />}
        <div className="actions">
          {reveal ? (
            <button className="big" onClick={() => act('next')}>{isLast ? 'Final results 🏆' : 'Next question ▶'}</button>
          ) : (
            <button className={timed ? 'ghost' : 'big'} onClick={() => act('reveal')}>
              {timed ? 'End question now' : 'End question ▶ Results'}
            </button>
          )}
          {!(reveal && isLast) && <button className="ghost" onClick={stop}>Stop quiz</button>}
        </div>
      </main>
    )
  }

  return <Final quiz={quiz} board={board} code={code} onBack={() => router.push('/admin')} />
}

// Final screen reveal, every 0.5s: everyone below 3rd → 🥉 → 🥈 → 🥇 → winner banner + confetti.
const STEP_MS = 500
function Final({ quiz, board, code, onBack }) {
  const [step, setStep] = useState(0)
  const done = step >= 5
  useEffect(() => {
    if (done) return
    const t = setTimeout(() => setStep(s => s + 1), STEP_MS)
    return () => clearTimeout(t)
  }, [step, done])

  const shownAt = rank => (rank > 3 ? 1 : 5 - rank) // rank 3 → step 2, 2 → 3, 1 → 4
  const max = Math.max(1, ...board.map(r => r.score))
  return (
    <main className="screen">
      {done && board[0] && <Confetti key={`c${step}`} />}
      <h1 className="center">{quiz.title}: Final results</h1>
      {board[0] ? (
        <div className="winner">
          <div className="trophy">🏆</div>
          <div className="muted">And the winner is…</div>
          {done ? (
            <>
              <div className="name">{board[0].name}</div>
              <div>{board[0].score} points in {secs(board[0].ms)}</div>
            </>
          ) : (
            <div className="name drum">🥁</div>
          )}
        </div>
      ) : (
        <p className="center muted">No teams played.</p>
      )}
      <div className="card chart">
        {board.map(r => {
          const shown = step >= shownAt(r.rank)
          return (
            <div key={r.id} className={`line reveal ${shown ? 'in' : ''}`}>
              <div className="label">{place(r.rank)} {r.name}</div>
              <div>
                <div className="fill" style={{ width: shown ? `${Math.max(2, (r.score / max) * 100)}%` : 0 }}>
                  {r.score} pts <span>· {secs(r.ms)}</span>
                </div>
              </div>
            </div>
          )
        })}
      </div>
      <div className="actions">
        <button onClick={() => (window.location.href = `/api/host/${code}/csv`)}>⬇ Download results (CSV)</button>
        <button className="ghost" onClick={() => setStep(0)} disabled={!done}>↻ Replay</button>
        <button className="ghost" onClick={onBack}>Back to quizzes</button>
      </div>
    </main>
  )
}

function Board({ rows }) {
  return (
    <div className="card" style={{ padding: 8 }}>
      <table>
        <thead>
          <tr><th>Rank</th><th>Team</th><th className="num">Score</th><th className="num">Time taken</th></tr>
        </thead>
        <tbody>
          {rows.map(r => (
            <tr key={r.id} className={r.rank === 1 ? 'top' : ''}>
              <td>{place(r.rank)}</td><td>{r.name}</td><td className="num">{r.score}</td><td className="num">{secs(r.ms)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

const CHOICE = ['single', 'multiple', 'truefalse', 'picture', 'poll']

// While the question is open: what teams are answering (never the answer; orders are shuffled).
function Prompt({ view: v }) {
  if (CHOICE.includes(v.type)) return (
    <>
      <div className="center muted">{v.picks > 1 ? `Select ${v.picks} answers` : 'Select ONE answer'}</div>
      <Options v={v} />
    </>
  )
  switch (v.type) {
    case 'sequence':
      return <><div className="center muted">Put these in the right order</div><ul className="plain">{v.items.map(it => <li key={it}>{it}</li>)}</ul></>
    case 'match':
      return (
        <div className="lobby">
          <ul className="plain">{v.left.map(l => <li key={l}>{l}</li>)}</ul>
          <ul className="plain">{v.right.map(r => <li key={r}>{r}</li>)}</ul>
        </div>
      )
    case 'text': return <div className="center muted">Type the answer on your phone</div>
    case 'number': return <div className="center muted">Enter a number{v.unit ? ` (${v.unit})` : ''} on your phone</div>
    case 'slider': return <div className="center muted">Pick a value from {v.min} to {v.max}{v.unit ? ` ${v.unit}` : ''} on your phone</div>
    case 'hotspot': return <><div className="center muted">Tap the right spot on your phone</div><div className="hotspot big"><img src={v.image} alt="" /></div></>
    case 'rating': return <div className="center muted">Rate 1–{v.scale}: {v.lowLabel} … {v.highLabel}</div>
  }
  return null
}

function Options({ v, correct = [], counts }) {
  return (
    <div className={`opts ${v.optionImages ? 'imgs' : ''} ${counts ? 'small' : ''}`}>
      {v.options.map((o, i) => (
        <div key={i} className={`opt o${i} ${counts && v.scored ? (correct.includes(i) ? 'right' : 'dim') : ''}`}
          style={counts ? { padding: 14, fontSize: 24 } : undefined}>
          <b>{LETTERS[i]}</b>
          {v.optionImages?.[i] && <img src={v.optionImages[i]} alt={o || `Option ${LETTERS[i]}`} />}
          {o && <span>{o}</span>}
          {counts && <span className="count">{correct.includes(i) && '✓ '}{counts[i]} teams</span>}
        </div>
      ))}
    </div>
  )
}

const Bars = ({ rows }) => {
  const max = Math.max(1, ...rows.map(r => r.n))
  return (
    <div className="bars">
      {rows.map((r, i) => (
        <div key={i} className={`hbar ${r.correct ? 'ok' : ''}`}>
          <span>{r.label}</span>
          <div><i style={{ width: `${(r.n / max) * 100}%` }} /></div>
          <b>{r.n}</b>
        </div>
      ))}
    </div>
  )
}

// After the question closes (and live for word cloud / open-ended).
function Results({ q, view: v, s, answered, reveal }) {
  const [hidden, setHidden] = useState([]) // organiser can hide an entry from the screen
  const hide = k => setHidden(h => [...h, k])
  const pct = n => (answered ? Math.round((n / answered) * 100) : 0)
  const answer = reveal && v.scored && <div className="center answer">✓ {correctText(q)}</div>
  if (CHOICE.includes(v.type)) return <Options v={v} correct={correctOf(q)} counts={s.counts} />
  switch (v.type) {
    case 'sequence':
      return <>{answer}<div className="center muted">{s.full} of {answered} teams ({pct(s.full)}%) got the exact order</div></>
    case 'match':
      return <>{answer}<Bars rows={q.left.map((l, i) => ({ label: `${l} → ${q.right[i]}`, n: s.perPair[i], correct: true }))} />
        <div className="center muted">{s.full} teams matched every pair</div></>
    case 'text':
      return <>{answer}<Bars rows={s.groups.map(g => ({ label: g.text, n: g.n, correct: g.correct }))} /></>
    case 'number':
    case 'slider':
      return <>{answer}<div className="center muted">{s.full} of {answered} in range{s.avg !== null && ` · average ${+s.avg.toFixed(2)}`}</div>
        <Bars rows={s.values.slice(0, 12).map(x => ({ label: `${x.value}${q.unit ? ' ' + q.unit : ''}`, n: x.n, correct: x.correct }))} /></>
    case 'hotspot':
      return (
        <>
          <div className="center muted">{s.full} of {answered} teams hit the spot</div>
          <div className="hotspot big">
            <img src={q.image} alt="" />
            <span className="ring" style={{ left: `${q.target.x}%`, top: `${q.target.y}%`, width: `${q.target.r * 2}%` }} />
            {s.taps.map((t, i) => <span key={i} className={`pin ${t.hit ? 'hit' : ''}`} style={{ left: `${t.x}%`, top: `${t.y}%` }} />)}
          </div>
        </>
      )
    case 'rating':
      return <><div className="center answer">Average {s.avg === null ? '–' : s.avg.toFixed(1)} / {q.scale}</div>
        <Bars rows={s.counts.map((n, i) => ({ label: String(i + 1), n }))} /></>
    case 'wordcloud': {
      const words = s.words.filter(w => !hidden.includes(w.key))
      const max = Math.max(1, ...words.map(w => w.n))
      return (
        <div className="cloud">
          {words.map(w => (
            <button key={w.key} className="word" title="Click to hide" onClick={() => hide(w.key)}
              style={{ fontSize: 18 + (w.n / max) * 46 }}>{w.key}</button>
          ))}
          {!words.length && <span className="muted">Words appear here as teams answer…</span>}
        </div>
      )
    }
    case 'open':
      return (
        <div className="texts">
          {s.texts.filter(t => !hidden.includes(t.id)).map(t => (
            <div key={t.id} className="card">{t.text} <button className="ghost" onClick={() => hide(t.id)} aria-label="Hide">✕</button></div>
          ))}
          {!s.texts.length && <span className="muted">Answers appear here as teams send them…</span>}
        </div>
      )
  }
  return null
}
