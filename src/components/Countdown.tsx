import { useEffect, useState } from 'react'
import { useEventStore } from '../store/useEventStore'

function formatRemaining(ms: number | null) {
  if (ms == null) return '--:--:--'
  // Round up to the next second so "Time's up" only appears when time has
  // actually run out; a fraction of a second still shows as one second left.
  const total = Math.max(0, Math.ceil(ms / 1000))
  const h = String(Math.floor(total / 3600)).padStart(2, '0')
  const m = String(Math.floor((total % 3600) / 60)).padStart(2, '0')
  const s = String(total % 60).padStart(2, '0')
  return `${h}:${m}:${s}`
}

export function Countdown() {
  const isPaused = useEventStore((state) => state.isPaused)
  const isAtZero = useEventStore((state) => state.isAtZero())
  const remaining = useEventStore((state) => state.remainingMs())

  const [shown, setShown] = useState(() => formatRemaining(remaining))

  useEffect(() => {
    const tick = () => setShown(formatRemaining(useEventStore.getState().remainingMs()))
    tick()
    const interval = setInterval(tick, 1000)
    const resync = () => tick()
    window.addEventListener('visibilitychange', resync)
    window.addEventListener('focus', resync)
    window.addEventListener('pageshow', resync)
    return () => {
      clearInterval(interval)
      window.removeEventListener('visibilitychange', resync)
      window.removeEventListener('focus', resync)
      window.removeEventListener('pageshow', resync)
    }
  }, [])

  if (isAtZero) {
    return <div className="countdown times-up">Time's up</div>
  }
  if (isPaused) {
    return <div className="countdown paused">{shown} &mdash; paused</div>
  }
  return <div className="countdown">{shown}</div>
}
