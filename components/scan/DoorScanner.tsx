'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { decodeQrFromPixels } from '@/lib/scan/decode-qr'
import { scanReasonLabel } from '@/lib/scan/reasons'
import { formatWallTime } from '@/lib/tickets/zoned-time'

type ScanResult =
  | { ok: true; name: string; publicNumber: string; tierName: string }
  | { ok: false; reason: string; message?: string; ticketType?: string; window?: string; scanTime?: string; canOverride?: boolean }
  | null

type CameraState = 'starting' | 'live' | 'need-gesture' | 'denied' | 'insecure' | 'missing' | 'failed'

const CAMERA_COPY: Record<Exclude<CameraState, 'starting' | 'live' | 'need-gesture'>, string> = {
  denied: 'Denied. Allow the camera for this site, then tap Start camera.',
  insecure: 'Denied. The camera needs a secure page. Open this scanner over HTTPS.',
  missing: 'No camera was found on this device.',
  failed: 'No camera could be started. Paste the ticket code below.',
}

type DetectorCtor = {
  new(opts: { formats: string[] }): {
    detect(src: HTMLVideoElement): Promise<{ rawValue: string }[]>
  }
}

function barcodeDetector(): DetectorCtor | null {
  if (typeof window === 'undefined' || !('BarcodeDetector' in window)) return null
  return (window as unknown as { BarcodeDetector: DetectorCtor }).BarcodeDetector
}

export function DoorScanner({
  title,
  backHref,
  ordersHref,
  allowOverride = false,
  scanCutoffAt = null,
  timeZone = 'America/Chicago',
  endpoint = '/api/tickets/scan',
}: {
  title: string
  backHref?: string
  ordersHref?: string
  allowOverride?: boolean
  scanCutoffAt?: string | null
  timeZone?: string
  /** Same request and answer as /api/tickets/scan. */
  endpoint?: string
}) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const cooldownRef = useRef(false)
  const fromGesture = useRef(false)
  const lastToken = useRef('')
  const [result, setResult] = useState<ScanResult>(null)
  const [camera, setCamera] = useState<CameraState>('starting')
  const [submitting, setSubmitting] = useState(false)
  const [paste, setPaste] = useState('')

  const stopLoop = useCallback(() => {
    if (timerRef.current) clearInterval(timerRef.current)
    timerRef.current = null
  }, [])

  const submitToken = useCallback(async (token: string, override = false, reason?: string) => {
    const trimmed = token.trim()
    if (!trimmed || cooldownRef.current) return
    lastToken.current = trimmed
    cooldownRef.current = true
    setSubmitting(true)
    let holdCooldown = true
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: trimmed, override, ...(reason ? { reason } : {}) }),
      })
      if (res.status === 401) {
        setResult({ ok: false, reason: 'unauthorized' })
        return
      }
      const data = await res.json().catch(() => ({})) as {
        ok?: boolean
        reason?: string
        message?: string
        ticketType?: string
        window?: string
        scanTime?: string
        canOverride?: boolean
        ticket?: { name: string; publicNumber: string; tierName: string }
      }
      if (data.ok && data.ticket) setResult({ ok: true, ...data.ticket })
      else {
        if (data.reason === 'scan_closed' || data.canOverride) holdCooldown = false
        setResult({
          ok: false,
          reason: data.reason ?? 'unknown',
          message: data.message,
          ticketType: data.ticketType,
          window: data.window,
          scanTime: data.scanTime,
          canOverride: data.canOverride,
        })
      }
    } catch {
      setResult({ ok: false, reason: 'Network error' })
    } finally {
      setSubmitting(false)
      if (holdCooldown) window.setTimeout(() => { cooldownRef.current = false }, 2500)
      else cooldownRef.current = false
    }
  }, [endpoint])

  const readFrame = useCallback(() => {
    const video = videoRef.current
    const canvas = canvasRef.current
    if (!video || !canvas || cooldownRef.current || video.readyState < 2) return
    const width = video.videoWidth
    const height = video.videoHeight
    if (!width || !height) return
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d', { willReadFrequently: true })
    if (!context) return
    context.drawImage(video, 0, 0, width, height)
    const frame = context.getImageData(0, 0, width, height)
    const text = decodeQrFromPixels(frame.data, width, height)
    if (text) void submitToken(text)
  }, [submitToken])

  const startLoop = useCallback(() => {
    stopLoop()
    const Detector = barcodeDetector()
    if (Detector) {
      const detector = new Detector({ formats: ['qr_code'] })
      timerRef.current = setInterval(async () => {
        const video = videoRef.current
        if (!video || cooldownRef.current) return
        try {
          const codes = await detector.detect(video)
          if (codes[0]?.rawValue) void submitToken(codes[0].rawValue)
        } catch {
          readFrame()
        }
      }, 150)
      return
    }
    timerRef.current = setInterval(readFrame, 150)
  }, [readFrame, stopLoop, submitToken])

  const startCamera = useCallback(async () => {
    setCamera('starting')
    if (typeof window !== 'undefined' && !window.isSecureContext) {
      setCamera('insecure')
      return
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setCamera('missing')
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: 'environment' } },
      })
      streamRef.current?.getTracks().forEach((track) => track.stop())
      streamRef.current = stream
      const video = videoRef.current
      if (!video) return
      video.srcObject = stream
      video.muted = true
      video.defaultMuted = true
      video.setAttribute('playsinline', 'true')
      video.setAttribute('webkit-playsinline', 'true')
      try {
        await video.play()
      } catch {
        setCamera('need-gesture')
        return
      }
      setCamera('live')
      startLoop()
    } catch (error) {
      const name = error instanceof DOMException ? error.name : ''
      if (name === 'NotAllowedError' || name === 'SecurityError' || name === 'PermissionDeniedError') {
        setCamera(fromGesture.current ? 'denied' : 'need-gesture')
        return
      }
      if (name === 'NotFoundError' || name === 'OverconstrainedError' || name === 'DevicesNotFoundError') {
        setCamera('missing')
        return
      }
      setCamera('failed')
    }
  }, [startLoop])

  useEffect(() => {
    void startCamera()
    return () => {
      stopLoop()
      streamRef.current?.getTracks().forEach((track) => track.stop())
    }
  }, [startCamera, stopLoop])

  const status = submitting || camera === 'live'
    ? 'Scanning'
    : camera === 'starting' || camera === 'need-gesture'
      ? 'Asking for permission'
      : camera === 'denied' || camera === 'insecure'
        ? 'Denied'
        : 'No camera'

  return (
    <div className="flex min-h-[100dvh] flex-col bg-black text-white pb-28 md:pb-6">
      <div className="flex items-center gap-3 border-b border-zinc-800 bg-zinc-900 px-4 pb-4 pt-14">
        {backHref ? (
          <a href={backHref} className="flex h-8 w-8 items-center justify-center rounded-full bg-zinc-800" aria-label="Back">
            <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
          </a>
        ) : (
          <div className="h-2 w-2 rounded-full bg-green-400" />
        )}
        <div className="min-w-0 flex-1">
          <h1 className="text-base font-semibold">{title}</h1>
          <p className="text-xs text-zinc-300" role="status">{status}</p>
        </div>
        {ordersHref ? (
          <Link
            href={ordersHref}
            className="inline-flex h-11 shrink-0 items-center rounded-full bg-white px-4 text-sm font-semibold text-black"
          >
            Orders
          </Link>
        ) : null}
      </div>

      {scanCutoffAt ? <CutoffBanner cutoffAt={scanCutoffAt} timeZone={timeZone} /> : null}
      <div className="relative h-[55vh] overflow-hidden bg-zinc-950">
        <video
          ref={videoRef}
          className="h-full w-full object-cover"
          playsInline
          muted
          autoPlay
        />
        <canvas ref={canvasRef} className="hidden" />
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div className="relative h-56 w-56">
            <div className="absolute left-0 top-0 h-10 w-10 border-l-2 border-t-2 border-white" />
            <div className="absolute right-0 top-0 h-10 w-10 border-r-2 border-t-2 border-white" />
            <div className="absolute bottom-0 left-0 h-10 w-10 border-b-2 border-l-2 border-white" />
            <div className="absolute bottom-0 right-0 h-10 w-10 border-b-2 border-r-2 border-white" />
          </div>
        </div>
        {camera === 'need-gesture' && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/70 px-6">
            <button
              type="button"
              onClick={() => {
                fromGesture.current = true
                void startCamera()
              }}
              className="h-14 w-full max-w-xs bg-white text-base font-semibold text-black"
            >
              Start camera
            </button>
          </div>
        )}
      </div>

      {camera !== 'live' && camera !== 'starting' && camera !== 'need-gesture' && (
        <div className="mx-4 mt-3 border border-yellow-800 bg-yellow-950/50 px-4 py-3">
          <p className="text-sm text-yellow-300">{CAMERA_COPY[camera]}</p>
        </div>
      )}

      <form
        className="mt-auto flex gap-2 border-t border-zinc-800 px-4 py-4"
        onSubmit={(event) => {
          event.preventDefault()
          const token = paste.trim()
          if (!token) return
          void submitToken(token)
          setPaste('')
        }}
      >
        <input
          value={paste}
          onChange={(event) => setPaste(event.target.value)}
          placeholder="Paste ticket code"
          aria-label="Ticket code"
          autoCapitalize="none"
          autoCorrect="off"
          className="h-12 flex-1 border border-zinc-700 bg-zinc-900 px-3 text-sm text-white placeholder:text-zinc-500"
        />
        <button type="submit" disabled={submitting || paste.trim().length === 0} className="h-12 bg-white px-4 text-sm font-semibold text-black disabled:opacity-40">
          Check
        </button>
      </form>

      {result && (
        <div className="fixed inset-0 z-[60] flex items-end bg-black/70 px-4 pb-28 md:pb-10" onClick={() => setResult(null)}>
          <div
            className={`w-full border px-6 py-8 ${result.ok ? 'border-green-700 bg-green-950' : 'border-red-800 bg-red-950'}`}
            onClick={(event) => event.stopPropagation()}
          >
            <p className={`text-2xl font-bold ${result.ok ? 'text-green-300' : 'text-red-300'}`}>
              {result.ok
                ? 'Valid Ticket — Entry Approved'
                : result.reason === 'entry_expired' ? 'Entry Window Expired'
                  : result.reason === 'entry_not_open' ? 'Entry Window Not Yet Open'
                    : result.reason === 'checked_in' ? 'Ticket Already Used'
                      : result.reason === 'scan_closed' ? 'Scanning Closed'
                        : result.reason === 'unauthorized' ? 'Sign In Again'
                          : 'Invalid Ticket'}
            </p>
            <p className="mt-1 text-sm text-zinc-300">
              {result.ok ? result.tierName : (result.message || scanReasonLabel(result.reason))}
            </p>
            {!result.ok && result.ticketType ? (
              <div className="mt-3 space-y-0.5 text-xs text-zinc-400">
                <p>Ticket type: <span className="text-zinc-200">{result.ticketType}</span></p>
                {result.window ? <p>Entry window: <span className="text-zinc-200">{result.window}</span></p> : null}
                {result.scanTime ? <p>Scanned at: <span className="text-zinc-200">{result.scanTime}</span></p> : null}
              </div>
            ) : null}
            {!result.ok && result.canOverride && allowOverride ? (
              <button
                type="button"
                onClick={() => {
                  const reason = window.prompt('Reason for letting this ticket in (saved with your name):')?.trim()
                  if (reason) void submitToken(lastToken.current, true, reason)
                }}
                className="mt-4 h-12 w-full bg-white text-sm font-semibold text-black"
              >
                Admin override: let in
              </button>
            ) : null}
            {!result.ok && result.reason === 'scan_closed' && allowOverride ? (
              <button
                type="button"
                onClick={() => void submitToken(lastToken.current, true)}
                className="mt-4 h-12 w-full bg-white text-sm font-semibold text-black"
              >
                Check in anyway
              </button>
            ) : null}
            {result.ok && (
              <div className="mt-4 bg-black/30 px-4 py-3">
                <p className="text-lg font-semibold text-white">{result.name}</p>
                <p className="text-xs text-zinc-400">{result.publicNumber}</p>
              </div>
            )}
            <button type="button" onClick={() => setResult(null)} className="mt-4 h-12 w-full bg-white/10 text-white">
              Scan next
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

function CutoffBanner({ cutoffAt, timeZone }: { cutoffAt: string; timeZone: string }) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 30_000)
    return () => window.clearInterval(id)
  }, [])
  const minutes = Math.ceil((new Date(cutoffAt).getTime() - now) / 60_000)
  if (minutes <= 0) {
    return <p className="bg-red-950 px-4 py-3 text-sm text-red-200">Scanning closed</p>
  }
  if (minutes <= 15) {
    return <p className="bg-amber-950 px-4 py-3 text-sm text-amber-200">Scanning closes in {minutes} min</p>
  }
  return <p className="px-4 py-3 text-sm text-zinc-300">Scanning closes at {formatWallTime(new Date(cutoffAt), timeZone)}</p>
}
