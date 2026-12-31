import { useState } from 'react'
import { useEventStore, endTimeFromLocal } from '../store/useEventStore'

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
    endMs: state.endMs,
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

  // The end-time input is owned locally so what the user types stays visible.
  // It is only committed to the store when Start is pressed with a valid value.
  const [endTimeValue, setEndTimeValue] = useState('')
  const [endTimeError, setEndTimeError] = useState('')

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
              onChange={() => {
                setMode('duration')
                setEndTimeError('')
              }}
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
              data-testid="end-time-input"
              type="datetime-local"
              value={endTimeValue}
              onChange={(e) => {
                setEndTimeValue(e.target.value)
                setEndTimeError('')
              }}
            />
            {endTimeError && <span className="error">{endTimeError}</span>}
          </label>
        )}

        <div className="actions">
          <button type="button" className="button" onClick={handleStart} disabled={isRunning || isPaused}>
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

  function handleStart() {
    if (mode === 'duration') {
      setEndTimeError('')
      start()
      return
    }
    const value = endTimeValue.trim()
    if (!value) {
      setEndTimeError('')
      return
    }
    const target = endTimeFromLocal(value, timezone)
    if (Number.isNaN(target) || target <= Date.now()) {
      setEndTimeError('End time must be in the future.')
      return
    }
    setEndTimeError('')
    setEndTime(value)
    start()
  }

  function handleReset() {
    if (window.confirm('Reset the countdown?')) {
      reset(true)
    }
  }
}
