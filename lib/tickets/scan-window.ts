import { formatWallTime } from './zoned-time'

export type ScanWindow = {
  opensAt: Date | null
  cutoffAt: Date | null
  timeZone: string
}

export function scanWindowStatus(now: Date, window: ScanWindow): {
  open: boolean
  reason: 'scan_closed' | null
  message: string | null
  minutesUntilCutoff: number | null
} {
  if (window.opensAt && now.getTime() < window.opensAt.getTime()) {
    return {
      open: false,
      reason: 'scan_closed',
      message: `Scanning opens at ${formatWallTime(window.opensAt, window.timeZone)}`,
      minutesUntilCutoff: null,
    }
  }
  if (window.cutoffAt && now.getTime() >= window.cutoffAt.getTime()) {
    return {
      open: false,
      reason: 'scan_closed',
      message: `Scanning closed at ${formatWallTime(window.cutoffAt, window.timeZone)}`,
      minutesUntilCutoff: 0,
    }
  }
  const minutesUntilCutoff = window.cutoffAt
    ? Math.ceil((window.cutoffAt.getTime() - now.getTime()) / 60_000)
    : null
  return { open: true, reason: null, message: null, minutesUntilCutoff }
}
