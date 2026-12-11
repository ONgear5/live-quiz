'use client'
import { useEffect, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { QRCodeSVG } from 'qrcode.react'
import { useLive, useSecondsLeft, LETTERS, secs, place, Confetti } from '@/lib/live'
import { correctOf } from '@/lib/board'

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

  const { quiz, teams, answered, counts, board } = data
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
    const correct = correctOf(q)
    return (
      <main className="screen">
        <div className="bar">
          <span>Question {game.q_idx + 1} / {total} · ⭐ {q.points ?? 100} pts</span>
          {reveal ? <span>Scoreboard</span> : left !== null ? <span className={`timer ${left <= 5 ? 'low' : ''}`}>{left}</span> : <span>No timer</span>}
          <span>{answered} / {teams.length} answered</span>
        </div>
        <h1 className="qtext pre" style={reveal ? { fontSize: 34 } : undefined}>{q.text}</h1>
        {!reveal && q.image && <img className="qimg" src={q.image} alt="" />}
        {!reveal && <div className="center muted">{correct.length > 1 ? `Select ${correct.length} answers` : 'Select ONE answer'}</div>}
        <div className={`opts ${q.optionImages ? 'imgs' : ''} ${reveal ? 'small' : ''}`}>
          {q.options.map((o, i) => (
            <div key={i} className={`opt o${i} ${reveal ? (correct.includes(i) ? 'right' : 'dim') : ''}`}
              style={reveal ? { padding: 14, fontSize: 24 } : undefined}>
              <b>{LETTERS[i]}</b>
              {q.optionImages?.[i] && <img src={q.optionImages[i]} alt={o || `Option ${LETTERS[i]}`} />}
              {o && <span>{o}</span>}
              {reveal && <span className="count">{correct.includes(i) && '✓ '}{counts[i]} teams</span>}
            </div>
          ))}
        </div>
        {reveal && <Board rows={board} />}
        <div className="actions">
          {reveal ? (
            <button className="big" onClick={() => act('next')}>{isLast ? 'Final results 🏆' : 'Next question ▶'}</button>
          ) : (
            <button className={timed ? 'ghost' : 'big'} onClick={() => act('reveal')}>
              {timed ? 'End question now' : 'End question ▶ Scoreboard'}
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
