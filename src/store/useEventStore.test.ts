import { beforeEach, afterEach, describe, it, expect, vi } from 'vitest'
import { createEventStore, endTimeFromLocal } from './useEventStore'

const EPOCH = new Date('2026-01-01T12:00:00Z').getTime()

function setNow(ms: number) {
  vi.setSystemTime(ms)
}

function utcWallClock(ms: number): string {
  // A datetime-local string whose wall clock equals the UTC instant ms.
  return new Date(ms).toISOString().replace(/:\d{2}\.\d{3}Z$/, '')
}

describe('event store timing rules', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    setNow(EPOCH)
    localStorage.clear()
  })

  afterEach(() => {
    vi.useRealTimers()
    localStorage.clear()
  })

  it('computes remaining from end timestamp + Date.now(), not per-interval subtraction', () => {
    const store = createEventStore()
    const act = store.getState()
    act.setTimezone('UTC')
    act.setEndTime(utcWallClock(EPOCH + 10 * 60000))
    act.start()

    const st = () => store.getState()
    expect(st().isRunning()).toBe(true)

    setNow(EPOCH + 5 * 60000)
    expect(st().remainingMs()).toBe(5 * 60000)
    expect(st().isAtZero()).toBe(false)
  })

  it('pause stores remaining ms; resume sets a new end time', () => {
    const store = createEventStore()
    const act = store.getState()
    act.setTimezone('UTC')
    act.setEndTime(utcWallClock(EPOCH + 20 * 60000))
    act.start()

    const st = () => store.getState()
    setNow(EPOCH + 7 * 60000) // 13 minutes remain
    act.pause()

    expect(st().isPaused).toBe(true)
    expect(st().endMs).toBeNull()
    expect(st().pausedMs).toBe(13 * 60000)
    expect(st().remainingMs()).toBe(13 * 60000)

    setNow(EPOCH + 12 * 60000) // time passes while paused
    expect(st().remainingMs()).toBe(13 * 60000)

    act.resume()
    expect(st().isPaused).toBe(false)
    expect(st().endMs).toBe(EPOCH + 12 * 60000 + 13 * 60000) // now + stored

    setNow(EPOCH + 25 * 60000)
    expect(st().remainingMs()).toBe(0)
    expect(st().isAtZero()).toBe(true)
  })

  it('state survives refresh; a newly opened tab shows it at once', () => {
    const first = createEventStore()
    const actA = first.getState()
    actA.setTimezone('UTC')
    actA.setEndTime(utcWallClock(EPOCH + 30 * 60000))
    actA.start()

    setNow(EPOCH + 8 * 60000)
    const second = createEventStore()
    const stB = () => second.getState()
    const stA = () => first.getState()

    expect(stB().endMs).toBe(stA().endMs)
    expect(stB().remainingMs()).toBe(22 * 60000)
  })

  it('does not drift after a long sleep; remaining always equals end - now', () => {
    const store = createEventStore()
    const act = store.getState()
    act.setTimezone('UTC')
    act.setEndTime(utcWallClock(EPOCH + 60 * 60000))
    act.start()

    const st = () => store.getState()
    setNow(EPOCH + 50 * 60000) // laptop sleeps 50 minutes in one jump
    expect(st().remainingMs()).toBe(10 * 60000)

    setNow(EPOCH + 61 * 60000) // past the end
    expect(st().remainingMs()).toBe(0)
    expect(st().isAtZero()).toBe(true)
  })

  it('clamps at zero and never goes negative', () => {
    const store = createEventStore()
    const act = store.getState()
    act.setTimezone('UTC')
    act.setEndTime(utcWallClock(EPOCH - 5 * 60000)) // already 5 min past end
    act.start()

    const st = () => store.getState()
    expect(st().remainingMs()).toBe(0)
    expect(st().isAtZero()).toBe(true)

    setNow(EPOCH + 60 * 60000)
    expect(st().remainingMs()).toBe(0)
    expect(st().isAtZero()).toBe(true)
  })

  it('rounds remaining up so Time\'s up only fires when time has run out', () => {
    const store = createEventStore()
    const act = store.getState()
    act.setTimezone('UTC')
    act.setEndTime(utcWallClock(EPOCH + 60000)) // one minute from epoch
    act.start()
    const st = () => store.getState()

    setNow(EPOCH + 59000) // one second left
    expect(st().remainingMs()).toBe(1000) // exact, not rounded down early
    expect(st().isAtZero()).toBe(false) // not Time's up yet

    setNow(EPOCH + 60000) // exactly at the end
    expect(st().remainingMs()).toBe(0)
    expect(st().isAtZero()).toBe(true)
  })

  it('adjusts remaining by +/- 10 minutes', () => {
    const store = createEventStore()
    const act = store.getState()
    act.setTimezone('UTC')
    act.setEndTime(utcWallClock(EPOCH + 20 * 60000))
    act.start()

    const st = () => store.getState()
    setNow(EPOCH + 5 * 60000) // 15 minutes remain
    act.adjustMinutes(10)
    expect(st().remainingMs()).toBe(25 * 60000)

    act.adjustMinutes(-10)
    expect(st().remainingMs()).toBe(15 * 60000)

    act.adjustMinutes(-100)
    expect(st().remainingMs()).toBe(0)
  })

  it('duration mode sets the end time from now + duration', () => {
    const store = createEventStore()
    const act = store.getState()
    act.setTimezone('UTC')
    act.setMode('duration')
    act.setDuration(25)
    act.start()

    const st = () => store.getState()
    expect(st().endMs).toBe(EPOCH + 25 * 60000)

    setNow(EPOCH + 10 * 60000)
    expect(st().remainingMs()).toBe(15 * 60000)
  })

  it('reset only clears state when confirmed', () => {
    const store = createEventStore()
    const act = store.getState()
    act.setTimezone('UTC')
    act.setEndTime(utcWallClock(EPOCH + 30 * 60000))
    act.start()

    const st = () => store.getState()
    act.reset(false)
    expect(st().isRunning()).toBe(true)
    expect(st().remainingMs()).toBe(30 * 60000)

    act.reset(true)
    expect(st().isRunning()).toBe(false)
    expect(st().endMs).toBeNull()
    expect(st().pausedMs).toBeNull()
    expect(st().remainingMs()).toBeNull()
    expect(st().isAtZero()).toBe(false)
  })
})

describe('end time in the selected time zone', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    setNow(EPOCH)
    localStorage.clear()
  })

  afterEach(() => {
    vi.useRealTimers()
    localStorage.clear()
  })

  it('reads the end-at wall clock in the selected zone, not the device zone', () => {
    const store = createEventStore()
    const act = store.getState()
    const st = () => store.getState()

    // Same wall clock, different zones -> different absolute instants.
    act.setTimezone('America/New_York')
    act.setEndTime('2026-07-01T12:00') // July = EDT (UTC-4)
    expect(st().endMs).toBe(new Date('2026-07-01T16:00:00Z').getTime())

    act.setTimezone('America/Los_Angeles')
    act.setEndTime('2026-07-01T12:00') // July = PDT (UTC-7)
    expect(st().endMs).toBe(new Date('2026-07-01T19:00:00Z').getTime())

    act.setTimezone('UTC')
    act.setEndTime('2026-07-01T12:00')
    expect(st().endMs).toBe(new Date('2026-07-01T12:00:00Z').getTime())
  })

  it('honors DST: the same wall clock maps to a different instant across the DST boundary', () => {
    const store = createEventStore()
    const act = store.getState()
    const st = () => store.getState()

    act.setTimezone('America/New_York')
    act.setEndTime('2026-01-01T12:00') // January = EST (UTC-5)
    expect(st().endMs).toBe(new Date('2026-01-01T17:00:00Z').getTime())

    act.setEndTime('2026-07-01T12:00') // July = EDT (UTC-4)
    expect(st().endMs).toBe(new Date('2026-07-01T16:00:00Z').getTime())
  })

  it('converts a wall clock to the correct timestamp via endTimeFromLocal', () => {
    expect(endTimeFromLocal('2026-07-01T12:00', 'America/New_York')).toBe(
      new Date('2026-07-01T16:00:00Z').getTime()
    )
    expect(endTimeFromLocal('2026-01-01T12:00', 'America/New_York')).toBe(
      new Date('2026-01-01T17:00:00Z').getTime()
    )
  })
})

describe('two store instances stay in sync across tabs', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    setNow(EPOCH)
    localStorage.clear()
  })

  afterEach(() => {
    vi.useRealTimers()
    localStorage.clear()
  })

  it('start, pause, resume, +/-10 min and reset sync; a new tab does not overwrite', () => {
    const A = createEventStore()
    const actA = A.getState()
    actA.setTimezone('UTC')
    actA.setEndTime(utcWallClock(EPOCH + 60 * 60000))
    actA.start()
    const stA = () => A.getState()

    // A newly opened tab (B) shows A's state at once and does not overwrite it.
    setNow(EPOCH + 10 * 60000)
    const B = createEventStore()
    const stB = () => B.getState()

    expect(stB().endMs).toBe(stA().endMs)
    expect(stB().remainingMs()).toBe(50 * 60000)
    expect(stA().isRunning()).toBe(true)

    // B pauses; a freshly opened tab (C) sees the paused state.
    const actB = B.getState()
    actB.pause()
    const C = createEventStore()
    const stC = () => C.getState()
    expect(stC().isPaused).toBe(true)
    expect(stC().pausedMs).toBe(stB().pausedMs)

    // B resumes; a new tab (D) sees it running again with a new end time.
    actB.resume()
    const D = createEventStore()
    const stD = () => D.getState()
    expect(stD().isPaused).toBe(false)
    expect(stD().endMs).toBe(stB().endMs)

    // B adjusts +/-10 min; new tabs (E, F) see the adjusted remaining time.
    actB.adjustMinutes(10)
    const E = createEventStore()
    const stE = () => E.getState()
    expect(stE().remainingMs()).toBe(stB().remainingMs())

    actB.adjustMinutes(-10)
    const F = createEventStore()
    const stF = () => F.getState()
    expect(stF().remainingMs()).toBe(stB().remainingMs())

    // B resets (confirmed); a new tab (G) sees the cleared state.
    actB.reset(true)
    const G = createEventStore()
    const stG = () => G.getState()
    expect(stG().isRunning()).toBe(false)
    expect(stG().endMs).toBeNull()
    expect(stG().pausedMs).toBeNull()
    expect(stG().remainingMs()).toBeNull()
  })
})

describe('edge cases', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    setNow(EPOCH)
    localStorage.clear()
  })

  afterEach(() => {
    vi.useRealTimers()
    localStorage.clear()
  })

  it('end time in the past is Time\'s up immediately', () => {
    const store = createEventStore()
    const act = store.getState()
    act.setTimezone('UTC')
    act.setEndTime(utcWallClock(EPOCH - 10 * 60000))
    act.start()

    const st = () => store.getState()
    expect(st().remainingMs()).toBe(0)
    expect(st().isAtZero()).toBe(true)
  })

  it('empty, zero or negative duration runs out at once', () => {
    const store = createEventStore()
    const act = store.getState()
    act.setTimezone('UTC')
    act.setMode('duration')

    act.setDuration(0)
    act.start()
    expect(store.getState().remainingMs()).toBe(0)
    expect(store.getState().isAtZero()).toBe(true)

    localStorage.clear()
    const store2 = createEventStore()
    const act2 = store2.getState()
    act2.setTimezone('UTC')
    act2.setMode('duration')
    act2.setDuration(-5)
    act2.start()
    expect(store2.getState().durationMinutes).toBe(0)
    expect(store2.getState().remainingMs()).toBe(0)
    expect(store2.getState().isAtZero()).toBe(true)
  })

  it('-10 min while paused with under 10 min left clamps at zero', () => {
    const store = createEventStore()
    const act = store.getState()
    act.setTimezone('UTC')
    act.setEndTime(utcWallClock(EPOCH + 20 * 60000))
    act.start()

    const st = () => store.getState()
    setNow(EPOCH + 17 * 60000) // 3 minutes left
    act.pause()
    expect(st().pausedMs).toBe(3 * 60000)

    act.adjustMinutes(-10)
    expect(st().remainingMs()).toBe(0)
    expect(st().isAtZero()).toBe(true)
  })

  it('corrupted localStorage falls back to defaults', () => {
    localStorage.setItem('event-clock-state', 'not valid json{{{')
    const store = createEventStore()
    const st = () => store.getState()
    expect(st().eventName).toBe('Untitled event')
    expect(st().endMs).toBeNull()
    expect(st().isRunning()).toBe(false)
  })

  it('changes after Time\'s up stay clamped at zero', () => {
    const store = createEventStore()
    const act = store.getState()
    act.setTimezone('UTC')
    act.setEndTime(utcWallClock(EPOCH - 1 * 60000))
    act.start()

    const st = () => store.getState()
    expect(st().isAtZero()).toBe(true)

    act.adjustMinutes(-10)
    expect(st().remainingMs()).toBe(0)
    expect(st().isAtZero()).toBe(true)

    act.reset(true)
    expect(st().isRunning()).toBe(false)
    expect(st().remainingMs()).toBeNull()
  })
})
