import { useEventStore } from '../store/useEventStore'

const TIMEZONES = [
  'UTC',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'Europe/London',
  'Europe/Paris',
  'Europe/Berlin',
  'Asia/Tokyo',
  'Asia/Shanghai',
  'Australia/Sydney',
]

export default function Settings() {
  const {
    eventName,
    timezone,
    mode,
    durationMinutes,
    isPaused,
    isRunning,
    setEventName,
    setTimezone,
    setMode,
    setDuration,
    setEndTime,
    start,
    pause,
    resume,
    adjustMinutes,
    reset,
  } = useEventStore((state) => ({
    eventName: state.eventName,
    timezone: state.timezone,
    mode: state.mode,
    durationMinutes: state.durationMinutes,
    isPaused: state.isPaused,
    isRunning: state.isRunning(),
    setEventName: state.setEventName,
    setTimezone: state.setTimezone,
    setMode: state.setMode,
    setDuration: state.setDuration,
    setEndTime: state.setEndTime,
    start: state.start,
    pause: state.pause,
    resume: state.resume,
    adjustMinutes: state.adjustMinutes,
    reset: state.reset,
  }))

  return (
    <div className="settings">
      <h1>Event clock</h1>
      <form className="panel">
        <label>
          Event name
          <input
            className="input"
            value={eventName}
            onChange={(e) => setEventName(e.target.value)}
          />
        </label>

        <label>
          Time zone
          <select className="input" value={timezone} onChange={(e) => setTimezone(e.target.value)}>
            <option value={Intl.DateTimeFormat().resolvedOptions().timeZone}>
              Local ({Intl.DateTimeFormat().resolvedOptions().timeZone})
            </option>
            {TIMEZONES.map((tz) => (
              <option key={tz} value={tz}>
                {tz}
              </option>
            ))}
          </select>
        </label>

        <fieldset className="field">
          <legend>Start by</legend>
          <label>
            <input
              type="radio"
              name="mode"
              value="duration"
              checked={mode === 'duration'}
              onChange={() => setMode('duration')}
            />
            Duration
          </label>
          <label>
            <input
              type="radio"
              name="mode"
              value="end"
              checked={mode === 'end'}
              onChange={() => setMode('end')}
            />
            End time
          </label>
        </fieldset>

        {mode === 'duration' && (
          <label>
            Duration (minutes)
            <input
              className="input"
              type="number"
              min="0"
              value={durationMinutes}
              onChange={(e) => setDuration(Number(e.target.value) || 0)}
            />
          </label>
        )}

        {mode === 'end' && (
          <label>
            End time
            <span className="zone">Read in {timezone}</span>
            <input
              className="input"
              type="datetime-local"
              value=""
              onChange={(e) => setEndTime(e.target.value)}
            />
          </label>
        )}

        <div className="actions">
          <button type="button" className="button" onClick={start} disabled={isRunning}>
            Start
          </button>
          {isPaused ? (
            <button type="button" className="button" onClick={resume}>
              Resume
            </button>
          ) : (
            <button type="button" className="button" onClick={pause} disabled={!isRunning}>
              Pause
            </button>
          )}
          <button type="button" className="button button--adjust" onClick={() => adjustMinutes(10)}>
            +10 min
          </button>
          <button type="button" className="button button--adjust" onClick={() => adjustMinutes(-10)}>
            -10 min
          </button>
          <button type="button" className="button button--danger" onClick={handleReset}>
            Reset
          </button>
        </div>
      </form>

      <p className="hint">
        State persists across refreshes and stays in sync between the{' '}
        <a href="/display">display</a> and settings tabs.
      </p>
    </div>
  )

  function handleReset() {
    if (window.confirm('Reset the event clock and clear the countdown?')) {
      reset(true)
    }
  }
}
