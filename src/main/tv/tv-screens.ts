import type { TvMonitorInfo } from '../../shared/ipc'
import { screenQuery, tvAddress } from './tv-address'
import type { TvMonitor, TvStore } from './tv-store'

export const RETRY_BASE_MS = 2_000
export const RETRY_MAX_MS = 60_000

export interface Bounds {
  x: number
  y: number
  width: number
  height: number
}

export interface TvDisplay {
  id: number
  label: string
  bounds: Bounds
  /** The monitor with the taskbar: the one the cashier works on. */
  primary: boolean
}

export interface TvWindowEvents {
  /** The page did not load, or it crashed. */
  onFail: () => void
  onLoaded: () => void
  onAddress: (url: string) => void
  /** Escape, or the window was closed by hand. */
  onLeave: () => void
}

export interface TvWindow {
  load: (url: string) => void
  move: (bounds: Bounds) => void
  close: () => void
}

export interface TvScreensOptions {
  webUrl: string
  store: TvStore
  displays: () => TvDisplay[]
  openWindow: (bounds: Bounds, events: TvWindowEvents) => TvWindow
  /** Keeps the monitors from sleeping while a screen is shown. */
  keepAwake: (on: boolean) => void
  onChange?: () => void
  schedule?: (delayMs: number, callback: () => void) => () => void
}

interface Shown {
  window: TvWindow
  bounds: Bounds
  attempt: number
  cancelRetry: (() => void) | null
}

function defaultSchedule(delayMs: number, callback: () => void): () => void {
  const timer = setTimeout(callback, delayMs)
  return () => clearTimeout(timer)
}

function samePlace(a: Bounds, b: Bounds): boolean {
  return a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height
}

/** Left to right, then top to bottom: the order of the numbers. */
export function orderDisplays(displays: TvDisplay[]): TvDisplay[] {
  return [...displays].sort((a, b) => a.bounds.x - b.bounds.x || a.bounds.y - b.bounds.y)
}

/**
 * Finds the monitor of every saved entry: by id, otherwise by name and place. The primary monitor
 * is never taken, so a missing TV cannot cover the cashier's work.
 */
export function matchMonitors(
  monitors: TvMonitor[],
  displays: TvDisplay[],
): Map<TvMonitor, TvDisplay> {
  const free = new Set(displays.filter((display) => !display.primary))
  const found = new Map<TvMonitor, TvDisplay>()
  const take = (monitor: TvMonitor, fits: (display: TvDisplay) => boolean) => {
    if (found.has(monitor)) return
    const display = [...free].find(fits)
    if (!display) return
    free.delete(display)
    found.set(monitor, display)
  }
  for (const monitor of monitors) take(monitor, (display) => display.id === monitor.displayId)
  for (const monitor of monitors) {
    take(
      monitor,
      (display) => display.label === monitor.label && samePlace(display.bounds, monitor),
    )
  }
  return found
}

function remember(display: TvDisplay, query: string): TvMonitor {
  return { displayId: display.id, label: display.label, ...display.bounds, query }
}

/** Opens the web app's TV menu on the chosen monitors (plan 13). It never draws anything itself. */
export class TvScreens {
  private monitors: TvMonitor[]
  private readonly shown = new Map<TvMonitor, Shown>()
  /** Left with Escape or "Close": stays closed until asked again or the next start. */
  private readonly left = new Set<TvMonitor>()
  private awake = false
  private readonly schedule: (delayMs: number, callback: () => void) => () => void

  constructor(private readonly options: TvScreensOptions) {
    this.monitors = options.webUrl ? options.store.load() : []
    this.schedule = options.schedule ?? defaultSchedule
  }

  /** The connected monitors, then the chosen ones that are missing now. */
  list(): TvMonitorInfo[] {
    const displays = orderDisplays(this.options.displays())
    const found = matchMonitors(this.monitors, displays)
    const connected = displays.map((display, index) => ({
      id: display.id,
      number: index + 1,
      width: display.bounds.width,
      height: display.bounds.height,
      primary: display.primary,
      enabled: [...found.values()].includes(display),
      connected: true,
    }))
    const missing = this.monitors
      .filter((monitor) => !found.has(monitor))
      .map((monitor) => ({
        id: monitor.displayId,
        number: null,
        width: monitor.width,
        height: monitor.height,
        primary: false,
        enabled: true,
        connected: false,
      }))
    return [...connected, ...missing]
  }

  setEnabled(displayId: number, enabled: boolean): void {
    if (!this.options.webUrl) return
    const found = matchMonitors(this.monitors, this.options.displays())
    const current =
      [...found].find(([, display]) => display.id === displayId)?.[0] ??
      this.monitors.find((monitor) => !found.has(monitor) && monitor.displayId === displayId)

    if (enabled) {
      if (current) this.left.delete(current)
      else {
        const display = this.options.displays().find((item) => item.id === displayId)
        if (!display || display.primary) return
        this.monitors.push(remember(display, ''))
      }
    } else if (current) {
      this.close(current)
      this.left.delete(current)
      this.monitors = this.monitors.filter((monitor) => monitor !== current)
    }
    this.save()
    this.sync()
  }

  /** Opens, moves and closes windows to fit the monitors that are connected now. */
  sync(): void {
    const found = matchMonitors(this.monitors, this.options.displays())
    let renamed = false
    for (const monitor of this.monitors) {
      const display = found.get(monitor)
      if (!display) {
        // Closed at once: Windows would move the window onto the cashier's monitor.
        this.close(monitor)
        continue
      }
      if (monitor.displayId !== display.id || !samePlace(monitor, display.bounds)) {
        Object.assign(monitor, remember(display, monitor.query))
        renamed = true
      }
      const shown = this.shown.get(monitor)
      if (shown) {
        if (!samePlace(shown.bounds, display.bounds)) {
          shown.bounds = display.bounds
          shown.window.move(display.bounds)
        }
      } else if (!this.left.has(monitor)) {
        this.open(monitor, display)
      }
    }
    if (renamed) this.save()
    this.changed()
  }

  /** 'open' while a screen is shown, 'closed' when one is chosen but none is shown. */
  state(): 'open' | 'closed' | 'none' {
    if (this.shown.size > 0) return 'open'
    return this.monitors.length > 0 ? 'closed' : 'none'
  }

  closeAll(): void {
    for (const monitor of this.monitors) {
      this.left.add(monitor)
      this.close(monitor)
    }
    this.changed()
  }

  openAll(): void {
    this.left.clear()
    this.sync()
  }

  private open(monitor: TvMonitor, display: TvDisplay): void {
    const current = () => this.shown.get(monitor)
    const window = this.options.openWindow(display.bounds, {
      onFail: () => this.retry(monitor),
      onLoaded: () => {
        const shown = current()
        if (shown) shown.attempt = 0
      },
      onAddress: (url) => {
        const query = screenQuery(url)
        if (!current() || query === monitor.query) return
        monitor.query = query
        this.save()
      },
      onLeave: () => {
        if (!current()) return
        this.left.add(monitor)
        this.close(monitor)
        this.changed()
      },
    })
    this.shown.set(monitor, { window, bounds: display.bounds, attempt: 0, cancelRetry: null })
    window.load(tvAddress(this.options.webUrl, monitor.query))
  }

  private retry(monitor: TvMonitor): void {
    const shown = this.shown.get(monitor)
    if (!shown || shown.cancelRetry) return
    const delay = Math.min(RETRY_MAX_MS, RETRY_BASE_MS * 2 ** shown.attempt)
    shown.attempt += 1
    shown.cancelRetry = this.schedule(delay, () => {
      shown.cancelRetry = null
      shown.window.load(tvAddress(this.options.webUrl, monitor.query))
    })
  }

  private close(monitor: TvMonitor): void {
    const shown = this.shown.get(monitor)
    if (!shown) return
    // Removed first: closing the window reports "leave" again.
    this.shown.delete(monitor)
    shown.cancelRetry?.()
    shown.window.close()
  }

  private save(): void {
    try {
      this.options.store.save(this.monitors)
    } catch {
      // A full or locked disk must not stop anything.
    }
  }

  private changed(): void {
    const awake = this.shown.size > 0
    if (awake !== this.awake) {
      this.awake = awake
      this.options.keepAwake(awake)
    }
    this.options.onChange?.()
  }
}
