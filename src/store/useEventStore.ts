import { create } from 'zustand'

const STORAGE_KEY = 'event-clock-state'

export type Mode = 'duration' | 'end'

export interface EventState {
  eventName: string
  timezone: string
  mode: Mode
  durationMinutes: number
  endMs: number | null
  pausedMs: number | null
  isPaused: boolean
}

export interface EventActions {
  setEventName: (name: string) => void
  setTimezone: (tz: string) => void
  setMode: (mode: Mode) => void
  setDuration: (minutes: number) => void
  setEndTime: (iso: string) => void
  start: () => void
  pause: () => void
  resume: () => void
  adjustMinutes: (delta: number) => void
  reset: (confirmed: boolean) => void
  remainingMs: () => number | null
  isRunning: () => boolean
  isAtZero: () => boolean
}

export type EventStore = EventState & EventActions

const defaultState: EventState = {
  eventName: 'Untitled event',
  timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  mode: 'duration',
  durationMinutes: 60,
  endMs: null,
  pausedMs: null,
  isPaused: false,
}

function load(): Partial<EventState> | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    return JSON.parse(raw)
  } catch {
    return null
  }
}

function save(state: EventState) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  } catch {
    // storage unavailable; state lives in memory for this session
  }
}

// Offset (ms) of the selected IANA zone at instant ts: wall-clock - UTC.
function offsetMs(ts: number, tz: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(new Date(ts))
  const get = (type: string) => Number(parts.find((p) => p.type === type)!.value)
  const wallAsUTC = Date.UTC(
    get('year'),
    get('month') - 1,
    get('day'),
    get('hour'),
    get('minute'),
    get('second')
  )
  return wallAsUTC - ts
}

// Interpret a datetime-local wall clock (no zone) in the selected IANA zone.
export function endTimeFromLocal(isoLocal: string, tz: string): number {
  const [datePart, timePart] = isoLocal.split('T')
  const [y, mo, da] = datePart.split('-').map(Number)
  const [h, mi] = timePart.split(':').map(Number)
  let guess = Date.UTC(y, mo - 1, da, h, mi, 0)
  let off = offsetMs(guess, tz)
  let ts = guess - off
  off = offsetMs(ts, tz)
  ts = guess - off
  return ts
}

const DATA_KEYS = [
  'eventName',
  'timezone',
  'mode',
  'durationMinutes',
  'endMs',
  'pausedMs',
  'isPaused',
] as const

function pickData(state: EventStore): EventState {
  const data: Record<string, string | number | boolean | null> = {}
  for (const key of DATA_KEYS) {
    data[key] = state[key]
  }
  return data as unknown as EventState
}

export function createEventStore(initial?: Partial<EventState>) {
  let lastBroadcast = ''
  // Suppress re-broadcast while applying an incoming message, so two
  // instances sharing one channel name don't echo changes back and forth.
  let applying = false

  const channel =
    typeof BroadcastChannel !== 'undefined'
      ? new BroadcastChannel('event-clock')
      : null

  const store = create<EventStore>((set, get) => ({
    ...defaultState,
    ...(load() ? pickData(load() as EventStore) : {}),
    ...initial,

    setEventName: (name) => set({ eventName: name }),
    setTimezone: (tz) => set({ timezone: tz }),
    setMode: (mode) => set({ mode }),
    setDuration: (minutes) => set({ durationMinutes: Math.max(0, minutes) }),
    setEndTime: (iso) => set({ endMs: endTimeFromLocal(iso, get().timezone) }),

    start: () => {
      const { durationMinutes, endMs, pausedMs } = get()
      // Never discard paused time: when paused, resuming from the stored
      // remaining milliseconds takes precedence over a fresh duration/end time.
      const target =
        pausedMs != null
          ? Date.now() + pausedMs
          : endMs ?? Date.now() + durationMinutes * 60000
      set({ endMs: target, isPaused: false, pausedMs: null })
    },

    pause: () => {
      const rem = get().remainingMs()
      if (rem == null) return
      set({ pausedMs: rem, isPaused: true, endMs: null })
    },

    resume: () => {
      const { pausedMs } = get()
      if (pausedMs == null) return
      set({ endMs: Date.now() + pausedMs, pausedMs: null, isPaused: false })
    },

    adjustMinutes: (delta) => {
      const rem = get().remainingMs()
      if (rem == null) return
      const next = Math.max(0, rem + delta * 60000)
      if (get().isPaused) {
        set({ pausedMs: next })
      } else {
        set({ endMs: Date.now() + next })
      }
    },

    reset: (confirmed) => {
      if (!confirmed) return
      // Clear the countdown only; keep event name, time zone, mode and duration.
      set({ endMs: null, pausedMs: null, isPaused: false })
    },

    remainingMs: () => {
      const { isPaused, pausedMs, endMs } = get()
      if (isPaused) return pausedMs ?? null
      if (endMs == null) return null
      return Math.max(0, endMs - Date.now())
    },

    isRunning: () => get().endMs != null && !get().isPaused,

    isAtZero: () => get().remainingMs() === 0,
  }))

  // Persist every change and sync across tabs. Only plain data is sent - the
  // zustand state also holds functions, which structured clone cannot copy.
  // While applying an incoming message we suppress re-broadcast so two
  // instances sharing one channel name don't echo changes back and forth.
  store.subscribe((state) => {
    if (applying) return
    const data = pickData(state)
    const payload = JSON.stringify(data)
    if (payload !== lastBroadcast) {
      lastBroadcast = payload
      save(data)
      channel?.postMessage(data)
    }
  })

  if (channel) {
    channel.onmessage = (event) => {
      const incoming = event.data as Partial<EventState> | undefined
      if (!incoming) return
      const current = pickData(store.getState())
      const next: Record<string, string | number | boolean | null> = {}
      for (const key of DATA_KEYS) {
        if (key in incoming && incoming[key] !== undefined) {
          next[key] = incoming[key] as string | number | boolean | null
        }
      }
      if (
        Object.keys(next).length &&
        JSON.stringify(next) !== JSON.stringify(current)
      ) {
        applying = true
        try {
          store.setState(next as Partial<EventState>) // merge data; actions stay intact
        } finally {
          applying = false
        }
      }
    }
  }

  return store
}

export const useEventStore = createEventStore()
