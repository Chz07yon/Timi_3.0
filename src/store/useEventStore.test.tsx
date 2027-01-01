import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, act, fireEvent, cleanup } from '@testing-library/react'
import '@testing-library/jest-dom'
import {
  createEventStore,
  endTimeFromLocal,
  useEventStore,
} from './useEventStore'
import Settings from '../pages/Settings'
import Display from '../pages/Display'

const EPOCH = new Date('2026-01-01T12:00:00Z').getTime()

function setNow(ms: number) {
  vi.setSystemTime(ms)
}

function utcWallClock(ms: number): string {
  return new Date(ms).toISOString().replace(/:\d{2}\.\d{3}Z$/, '')
}

function resetSingleton() {
  useEventStore.setState({
    eventName: 'Untitled event',
    timezone: 'UTC',
    mode: 'duration',
    durationMinutes: 60,
    endMs: null,
    pausedMs: null,
    isPaused: false,
  })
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
    setNow(EPOCH + 7 * 60000)
    act.pause()

    expect(st().isPaused).toBe(true)
    expect(st().endMs).toBeNull()
    expect(st().pausedMs).toBe(13 * 60000)
    expect(st().remainingMs()).toBe(13 * 60000)

    setNow(EPOCH + 12 * 60000)
    expect(st().remainingMs()).toBe(13 * 60000)

    act.resume()
    expect(st().isPaused).toBe(false)
    expect(st().endMs).toBe(EPOCH + 12 * 60000 + 13 * 60000)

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
    setNow(EPOCH + 50 * 60000)
    expect(st().remainingMs()).toBe(10 * 60000)

    setNow(EPOCH + 61 * 60000)
    expect(st().remainingMs()).toBe(0)
    expect(st().isAtZero()).toBe(true)
  })

  it('clamps at zero and never goes negative', () => {
    const store = createEventStore()
    const act = store.getState()
    act.setTimezone('UTC')
    act.setEndTime(utcWallClock(EPOCH - 5 * 60000))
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
    act.setEndTime(utcWallClock(EPOCH + 60000))
    act.start()
    const st = () => store.getState()

    setNow(EPOCH + 59000)
    expect(st().remainingMs()).toBe(1000)
    expect(st().isAtZero()).toBe(false)

    setNow(EPOCH + 60000)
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
    setNow(EPOCH + 5 * 60000)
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

    act.setTimezone('America/New_York')
    act.setEndTime('2026-07-01T12:00')
    expect(st().endMs).toBe(new Date('2026-07-01T16:00:00Z').getTime())

    act.setTimezone('America/Los_Angeles')
    act.setEndTime('2026-07-01T12:00')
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
    act.setEndTime('2026-01-01T12:00')
    expect(st().endMs).toBe(new Date('2026-01-01T17:00:00Z').getTime())

    act.setEndTime('2026-07-01T12:00')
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

describe('Settings component — end time input', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    setNow(EPOCH)
    localStorage.clear()
    resetSingleton()
  })

  afterEach(() => {
    vi.useRealTimers()
    localStorage.clear()
    vi.restoreAllMocks()
    cleanup()
  })

  it('keeps what the user types visible in the end-time input', () => {
    const { getByTestId } = render(<Settings />)
    act(() => {
      fireEvent.click(
        screen.getAllByRole('radio', { name: /End time/i })[0]
      )
    })
    const input = getByTestId('end-time-input')
    fireEvent.change(input, { target: { value: '2026-07-01T15:00' } })
    expect(input).toHaveValue('2026-07-01T15:00')
  })

  it('does not start or set the countdown until Start is pressed', () => {
    const { getByTestId, getByRole } = render(<Settings />)
    act(() => {
      fireEvent.click(
        screen.getAllByRole('radio', { name: /End time/i })[0]
      )
    })
    const input = getByTestId('end-time-input')
    fireEvent.change(input, { target: { value: '2026-07-01T15:00' } })
    // Not started yet: endMs still null (typing alone does nothing).
    expect(useEventStore.getState().endMs).toBeNull()

    act(() => {
      fireEvent.click(getByRole('button', { name: /Start/i }))
    })
    const st = useEventStore.getState()
    expect(st.endMs).not.toBeNull()
    expect(st.isRunning()).toBe(true)
  })

  it('ignores empty end-time value on Start', () => {
    // Switch to end mode so Start reads the end-time input.
    const { getByTestId, getByRole } = render(<Settings />)
    act(() => {
      fireEvent.click(
        screen.getAllByRole('radio', { name: /End time/i })[0]
      )
    })
    const input = getByTestId('end-time-input')
    fireEvent.change(input, { target: { value: '' } })

    act(() => {
      fireEvent.click(getByRole('button', { name: /Start/i }))
    })
    expect(useEventStore.getState().endMs).toBeNull()
    expect(
      screen.queryByText(/End time must be in the future/i)
    ).not.toBeInTheDocument()
  })

  it('shows an error for a past end time and does not start', () => {
    const { getByTestId, getByRole } = render(<Settings />)
    act(() => {
      fireEvent.click(
        screen.getAllByRole('radio', { name: /End time/i })[0]
      )
    })
    const input = getByTestId('end-time-input')
    fireEvent.change(input, { target: { value: '2026-01-01T10:00' } }) // 2h before EPOCH

    act(() => {
      fireEvent.click(getByRole('button', { name: /Start/i }))
    })

    expect(
      screen.getByText(/End time must be in the future/i)
    ).toBeInTheDocument()
    expect(useEventStore.getState().endMs).toBeNull()
  })

  it('starts a future end-time countdown when Start is pressed', () => {
    const { getByTestId, getByRole } = render(<Settings />)
    act(() => {
      fireEvent.click(
        screen.getAllByRole('radio', { name: /End time/i })[0]
      )
    })
    const input = getByTestId('end-time-input')
    fireEvent.change(input, { target: { value: '2026-01-01T13:00' } }) // 1h after EPOCH

    act(() => {
      fireEvent.click(getByRole('button', { name: /Start/i }))
    })

    const st = useEventStore.getState()
    expect(st.endMs).toBe(EPOCH + 60 * 60000)
    expect(st.isRunning()).toBe(true)
    expect(
      screen.queryByText(/End time must be in the future/i)
    ).not.toBeInTheDocument()
  })

  it('duration mode starts from duration without an end-time value', () => {
    const { getByRole } = render(<Settings />)
    act(() => {
      fireEvent.click(getByRole('button', { name: /Start/i }))
    })
    const st = useEventStore.getState()
    expect(st.endMs).toBe(EPOCH + 60 * 60000)
    expect(st.isRunning()).toBe(true)
  })

  it('reset clears the countdown only, keeping event name and time zone', () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    const { getByRole } = render(<Settings />)
    const st = useEventStore.getState()
    st.setEventName('My Gala')
    st.setTimezone('America/New_York')
    st.setEndTime(utcWallClock(EPOCH + 60 * 60000))
    st.start()
    expect(st.isRunning()).toBe(true)

    act(() => {
      fireEvent.click(getByRole('button', { name: /Reset/i }))
    })

    const after = useEventStore.getState()
    expect(after.eventName).toBe('My Gala')
    expect(after.timezone).toBe('America/New_York')
    expect(after.endMs).toBeNull()
    expect(after.isRunning()).toBe(false)
  })

  it('disables Start while paused; Resume and Reset remain enabled', () => {
    const st = useEventStore.getState()
    st.setTimezone('UTC')
    st.setEndTime(utcWallClock(EPOCH + 60 * 60000))
    st.start()
    setNow(EPOCH + 40 * 60000) // 20 minutes remain
    st.pause() // frozen at 20:00, paused

    const { getByRole } = render(<Settings />)
    const startBtn = getByRole('button', { name: /Start/i })
    const resumeBtn = getByRole('button', { name: /Resume/i })
    const resetBtn = getByRole('button', { name: /Reset/i })

    expect(startBtn).toBeDisabled()
    expect(resumeBtn).not.toBeDisabled()
    expect(resetBtn).not.toBeDisabled()

    act(() => {
      fireEvent.click(resumeBtn)
    })
    expect(useEventStore.getState().isPaused).toBe(false)
    expect(useEventStore.getState().remainingMs()).toBe(20 * 60000)
  })
})

describe('Display component', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    setNow(EPOCH)
    localStorage.clear()
    resetSingleton()
  })

  afterEach(() => {
    vi.useRealTimers()
    localStorage.clear()
    cleanup()
  })

  it('shows the event name', () => {
    const st = useEventStore.getState()
    st.setEventName('Product Launch')
    render(<Display />)
    expect(screen.getByText('Product Launch')).toBeInTheDocument()
  })

  it('shows the clock large when no countdown is set, instead of dashes', () => {
    const st = useEventStore.getState()
    st.setEventName('No Countdown Yet')
    render(<Display />)
    expect(screen.getByText(/\d{2}:\d{2}:\d{2}/)).toBeInTheDocument()
    expect(screen.queryByText(/--:--:--/)).not.toBeInTheDocument()
    expect(screen.getAllByText(/\d{2}:\d{2}:\d{2}/)[0].closest('.clock--large')).toBeInTheDocument()
  })

  it('makes the countdown the largest element when a countdown is running', () => {
    const st = useEventStore.getState()
    st.setEventName('Launch')
    st.setEndTime(utcWallClock(EPOCH + 60 * 60000))
    st.start()
    render(<Display />)
    expect(screen.getByText('Launch')).toBeInTheDocument()
    // Countdown shows remaining time (unique from clock which shows EPOCH).
    expect(screen.getByText('01:00:00')).toBeInTheDocument()
    expect(screen.queryByText(/--:--:--/)).not.toBeInTheDocument()
  })

  it('shows Time\'s up when the countdown reaches zero', () => {
    const st = useEventStore.getState()
    st.setEndTime(utcWallClock(EPOCH - 10 * 60000))
    st.start()
    render(<Display />)
    expect(screen.getByText(/Time\'s up/i)).toBeInTheDocument()
  })

  it('allows a new countdown after Time\'s up without reset', () => {
    const st = useEventStore.getState()
    st.setEndTime(utcWallClock(EPOCH - 10 * 60000))
    st.start()
    expect(st.isAtZero()).toBe(true)

    st.setEndTime(utcWallClock(EPOCH + 60 * 60000))
    st.start()
    expect(st.isRunning()).toBe(true)
    expect(st.isAtZero()).toBe(false)
    expect(st.remainingMs()).toBe(60 * 60000)
  })

  it('shows frozen remaining time with a "Paused" label when paused', () => {
    const st = useEventStore.getState()
    st.setTimezone('UTC')
    st.setEndTime(utcWallClock(EPOCH + 60 * 60000))
    st.start()
    setNow(EPOCH + 40 * 60000) // 20 minutes remain
    st.pause() // freeze at 20:00

    render(<Display />)
    expect(screen.getByText(/00:20:00/)).toBeInTheDocument()
    expect(screen.getByText(/Paused/i)).toBeInTheDocument()
    // Still frozen as time advances while paused.
    setNow(EPOCH + 45 * 60000)
    expect(screen.getByText(/00:20:00/)).toBeInTheDocument()
  })

  it('shows countdown neutral when over 10 min remain', () => {
    const st = useEventStore.getState()
    st.setTimezone('UTC')
    st.setEndTime(utcWallClock(EPOCH + 20 * 60000))
    st.start()
    render(<Display />)
    expect(screen.getByText('00:20:00')).toBeInTheDocument()
    expect(screen.getByText('00:20:00').closest('.countdown')).not.toHaveClass('countdown--warning')
    expect(screen.getByText('00:20:00').closest('.countdown')).not.toHaveClass('countdown--urgent')
  })

  it('shows countdown amber under 10 min remain', () => {
    const st = useEventStore.getState()
    st.setTimezone('UTC')
    st.setEndTime(utcWallClock(EPOCH + 8 * 60000))
    st.start()
    render(<Display />)
    expect(screen.getByText('00:08:00').closest('.countdown')).toHaveClass('countdown--warning')
  })

  it('shows countdown red under 1 min remain', () => {
    const st = useEventStore.getState()
    st.setTimezone('UTC')
    st.setEndTime(utcWallClock(EPOCH + 60000)) // 1 minute from EPOCH
    st.start()
    setNow(EPOCH + 30000) // 30 seconds elapsed → 30 seconds remain
    render(<Display />)
    expect(screen.getByText('00:00:30').closest('.countdown')).toHaveClass('countdown--urgent')
  })

  it('shows countdown red when Time\'s up', () => {
    const st = useEventStore.getState()
    st.setEndTime(utcWallClock(EPOCH - 10 * 60000))
    st.start()
    render(<Display />)
    expect(screen.getByText(/Time\'s up/i).closest('.countdown')).toHaveClass('times-up')
  })
})

describe('live cross-tab sync — two stores and channels, no reload', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  afterEach(() => {
    localStorage.clear()
    vi.useRealTimers()
  })

  it('propagates start, pause, resume, +/-10 min and reset between two stores', async () => {
    vi.useRealTimers()

    // Real setTimeout fires, so BroadcastChannel macrotask delivery works.
    const flush = () => new Promise((r) => setTimeout(r, 60))

    const A = createEventStore()
    const B = createEventStore()

    const actA = A.getState()
    actA.setTimezone('UTC')
    actA.setEndTime(new Date(Date.now() + 60 * 60000).toISOString().replace(/:\d{2}\.\d{3}Z$/, ''))
    actA.start()

    await flush()

    const stB = () => B.getState()
    expect(stB().endMs).toBeGreaterThan(Date.now())
    expect(stB().isRunning()).toBe(true)

    // B pauses -> A picks it up.
    const actB = B.getState()
    actB.pause()
    await flush()
    expect(A.getState().isPaused).toBe(true)
    expect(A.getState().pausedMs).toBe(stB().pausedMs)

    // B resumes -> A picks it up.
    actB.resume()
    await flush()
    expect(A.getState().isPaused).toBe(false)

    // B adjusts +/-10 min -> A picks it up.
    actB.adjustMinutes(10)
    await flush()
    expect(Math.abs(A.getState().remainingMs()! - stB().remainingMs()!)).toBeLessThanOrEqual(1000)

    actB.adjustMinutes(-10)
    await flush()
    expect(Math.abs(A.getState().remainingMs()! - stB().remainingMs()!)).toBeLessThanOrEqual(1000)

    // B resets (confirmed) -> A picks it up.
    actB.reset(true)
    await flush()
    const stA = () => A.getState()
    expect(stA().isRunning()).toBe(false)
    expect(stA().endMs).toBeNull()
    expect(stA().pausedMs).toBeNull()
  })
})
