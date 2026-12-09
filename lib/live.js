'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import { createClient } from '@supabase/supabase-js'

let sb
const supabase = () =>
  (sb ??= createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY))

// Fetch `url` now, whenever the game row changes (Realtime push), when the tab regains focus,
// and every `pollMs` as a fallback (phones drop websockets when the screen sleeps).
export function useLive(code, url, pollMs) {
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
  const seq = useRef(0)

  const load = useCallback(async () => {
    if (!url) return
    const mine = ++seq.current
    try {
      const r = await fetch(url, { cache: 'no-store' })
      const j = await r.json()
      if (mine !== seq.current) return // a newer request already answered
      if (!r.ok) return setError({ status: r.status, message: j.error })
      j.offset = j.serverNow - Date.now() // phone clock vs server clock
      setData(j)
      setError(null)
    } catch {
      if (mine === seq.current) setError({ status: 0, message: 'Connection problem, retrying…' })
    }
  }, [url])

  useEffect(() => {
    if (!url) return
    load()
    const ch = supabase()
      .channel('game-' + code)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'games', filter: `code=eq.${code}` }, load)
      .subscribe()
    const t = setInterval(load, pollMs)
    const onVis = () => document.visibilityState === 'visible' && load()
    document.addEventListener('visibilitychange', onVis)
    return () => {
      supabase().removeChannel(ch)
      clearInterval(t)
      document.removeEventListener('visibilitychange', onVis)
    }
  }, [code, url, load, pollMs])

  return { data, error, reload: load }
}

// Whole seconds left on the current question, using server time.
export function useSecondsLeft(startedAt, limitS, offset = 0) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(t)
  }, [])
  if (!startedAt || !limitS) return null
  return Math.max(0, Math.ceil((Date.parse(startedAt) + limitS * 1000 - (now + offset)) / 1000))
}

export const LETTERS = 'ABCD'
export const secs = ms => (ms / 1000).toFixed(1) + 's'
