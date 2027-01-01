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

  // Force a re-render on second boundaries so the displayed seconds advance
  // in step with real time, independent of store actions.
  const [tick, setTick] = useState(0)

  useEffect(() => {
    let timeout: any
    let interval: any
    const start = () => {
      clearTimeout(timeout)
      clearInterval(interval)
      // Tick once now so any state change that remounts the component shows
      // the current second right away.
      setTick((t) => t + 1)
      const msToBoundary = 1000 - (Date.now() % 1000)
      timeout = setTimeout(() => {
        setTick((t) => t + 1)
        interval = setInterval(() => setTick((t) => t + 1), 1000)
      }, msToBoundary)
    }
    start()
    const resync = start
    window.addEventListener('visibilitychange', resync)
    window.addEventListener('focus', resync)
    window.addEventListener('pageshow', resync)
    return () => {
      clearTimeout(timeout)
      clearInterval(interval)
      window.removeEventListener('visibilitychange', resync)
      window.removeEventListener('focus', resync)
      window.removeEventListener('pageshow', resync)
    }
  }, [])

  // Reading `tick` in render makes Date.now()-driven remainingMs recompute
  // every second instead of going stale between ticks.
  void tick

  // Color states: neutral while plenty of time remains, amber under 10 min,
  // red under 1 min. Paused shows amber; Time's up stays red.
  let colorClass = ''
  if (isAtZero) {
    colorClass = 'times-up'
  } else if (isPaused) {
    colorClass = 'countdown--paused'
  } else if (remaining != null && remaining < 60000) {
    colorClass = 'countdown--urgent'
  } else if (remaining != null && remaining < 600000) {
    colorClass = 'countdown--warning'
  }

  if (isAtZero) {
    return <div className={`countdown ${colorClass}`}>Time's up</div>
  }
  if (isPaused) {
    return (
      <div className={`countdown ${colorClass}`}>
        <div className="countdown__time">{formatRemaining(remaining)}</div>
        <div className="countdown__label">Paused</div>
      </div>
    )
  }
  return <div className={`countdown ${colorClass}`}>{formatRemaining(remaining)}</div>
}
