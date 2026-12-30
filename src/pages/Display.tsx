import { Clock } from '../components/Clock'
import { Countdown } from '../components/Countdown'
import { useEventStore } from '../store/useEventStore'

export default function Display() {
  const eventName = useEventStore((state) => state.eventName)
  const endMs = useEventStore((state) => state.endMs)
  const isRunning = useEventStore((state) => state.isRunning())
  const hasCountdown = endMs != null && isRunning

  return (
    <div className="display">
      <div className="face">
        {eventName && <div className="event-name">{eventName}</div>}
        {hasCountdown ? (
          <>
            <Clock size="small" />
            <Countdown />
          </>
        ) : (
          <Clock size="large" />
        )}
      </div>
    </div>
  )
}
