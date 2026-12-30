import { useEffect, useState } from 'react'
import { useEventStore } from '../store/useEventStore'

type ClockSize = 'large' | 'small'

function formatTime(date: Date, timezone: string) {
  return date.toLocaleTimeString('en-US', {
    timeZone: timezone,
    hourCycle: 'h23',
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })
}

export function Clock({ size = 'large' }: { size?: ClockSize }) {
  const timezone = useEventStore((state) => state.timezone)
  const [time, setTime] = useState(() => formatTime(new Date(), timezone))

  useEffect(() => {
    const tick = () => setTime(formatTime(new Date(), timezone))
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
  }, [timezone])

  return (
    <div className={`clock clock--${size}`} aria-label="Current time">
      {time}
    </div>
  )
}
