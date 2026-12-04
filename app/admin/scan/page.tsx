'use client'

import { useEffect, useRef, useState, useCallback } from 'react'

type ScanResult =
  | { ok: true; name: string; publicNumber: string; tierName: string }
  | { ok: false; reason: string }
  | null

const REASON_LABEL: Record<string, string> = {
  malformed: 'Invalid QR code',
  unknown_key: 'Unknown ticket key',
  bad_signature: 'Ticket signature invalid',
  not_found: 'Ticket not found',
  version_mismatch: 'Ticket has been invalidated',
  void: 'Ticket voided',
  refunded: 'Ticket refunded',
  transferred: 'Ticket transferred',
  checked_in: 'Already checked in',
}

export default function ScanPage() {
  const videoRef = useRef<HTMLVideoElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const [result, setResult] = useState<ScanResult>(null)
  const [scanning, setScanning] = useState(false)
  const [cameraError, setCameraError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const cooldownRef = useRef(false)

  const scan = useCallback(async (token: string) => {
    if (cooldownRef.current || submitting) return
    cooldownRef.current = true
    setSubmitting(true)
    try {
      const res = await fetch('/api/tickets/scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token }),
      })
      const data = await res.json() as { ok: boolean; ticket?: { name: string; publicNumber: string; tierName: string }; reason?: string }
      if (data.ok && data.ticket) {
        setResult({ ok: true, ...data.ticket })
      } else {
        setResult({ ok: false, reason: data.reason ?? 'unknown' })
      }
    } catch {
      setResult({ ok: false, reason: 'Network error' })
    } finally {
      setSubmitting(false)
      // 3s cooldown before scanning again
      setTimeout(() => { cooldownRef.current = false }, 3000)
    }
  }, [submitting])

  useEffect(() => {
    let BarcodeDetector: { new(opts: { formats: string[] }): { detect(src: HTMLVideoElement): Promise<{ rawValue: string }[]> } } | undefined

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    if ('BarcodeDetector' in window) BarcodeDetector = (window as any).BarcodeDetector

    async function startCamera() {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } },
        })
        streamRef.current = stream
        if (videoRef.current) {
          videoRef.current.srcObject = stream
          await videoRef.current.play()
        }
        setScanning(true)

        if (BarcodeDetector) {
          const detector = new BarcodeDetector({ formats: ['qr_code'] })
          intervalRef.current = setInterval(async () => {
            if (!videoRef.current || cooldownRef.current) return
            try {
              const codes = await detector.detect(videoRef.current)
              if (codes.length > 0) void scan(codes[0].rawValue)
            } catch { /* ignore */ }
          }, 300)
        } else {
          // Fallback: manual entry only
          setCameraError('QR scanning not supported on this browser. Use manual entry below.')
        }
      } catch {
        setCameraError('Camera access denied. Grant camera permission and reload.')
      }
    }

    void startCamera()
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current)
      streamRef.current?.getTracks().forEach((t) => t.stop())
    }
  }, [scan])

  function dismiss() {
    setResult(null)
  }

  return (
    <div className="min-h-screen bg-black text-white flex flex-col">
      {/* Header */}
      <div className="flex items-center gap-3 px-4 pt-14 pb-4 bg-zinc-900 border-b border-zinc-800">
        <a href="/admin" className="w-8 h-8 flex items-center justify-center rounded-full bg-zinc-800">
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
        </a>
        <div>
          <h1 className="text-base font-semibold">Door Scanner</h1>
          <p className="text-xs text-zinc-400">{scanning ? 'Point camera at ticket QR code' : 'Starting camera…'}</p>
        </div>
      </div>

      {/* Camera viewfinder */}
      <div className="relative flex-1 bg-zinc-950 overflow-hidden" style={{ maxHeight: '60vh' }}>
        <video
          ref={videoRef}
          className="w-full h-full object-cover"
          playsInline
          muted
          autoPlay
        />
        <canvas ref={canvasRef} className="hidden" />

        {/* Scan frame overlay */}
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div className="relative w-56 h-56">
            <div className="absolute top-0 left-0 w-10 h-10 border-t-2 border-l-2 border-white rounded-tl-sm" />
            <div className="absolute top-0 right-0 w-10 h-10 border-t-2 border-r-2 border-white rounded-tr-sm" />
            <div className="absolute bottom-0 left-0 w-10 h-10 border-b-2 border-l-2 border-white rounded-bl-sm" />
            <div className="absolute bottom-0 right-0 w-10 h-10 border-b-2 border-r-2 border-white rounded-br-sm" />
            {submitting && (
              <div className="absolute inset-0 flex items-center justify-center">
                <div className="w-8 h-8 border-2 border-white border-t-transparent rounded-full animate-spin" />
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Camera error */}
      {cameraError && (
        <div className="mx-4 mt-4 bg-yellow-950/50 border border-yellow-800 rounded-xl px-4 py-3">
          <p className="text-yellow-400 text-sm">{cameraError}</p>
        </div>
      )}

      {/* Manual entry */}
      <div className="px-4 py-4 border-t border-zinc-800">
        <form
          onSubmit={async (e) => {
            e.preventDefault()
            const fd = new FormData(e.currentTarget)
            const token = (fd.get('token') as string).trim()
            if (token) {
              await scan(token);
              (e.target as HTMLFormElement).reset()
            }
          }}
          className="flex gap-2"
        >
          <input
            name="token"
            placeholder="Paste ticket token…"
            className="flex-1 bg-zinc-900 border border-zinc-700 rounded-xl px-3 py-2.5 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-zinc-500"
          />
          <button
            type="submit"
            disabled={submitting}
            className="bg-white text-black font-semibold text-sm px-4 py-2.5 rounded-xl disabled:opacity-40"
          >
            Check
          </button>
        </form>
      </div>

      {/* Result overlay */}
      {result && (
        <div
          className="fixed inset-0 z-50 flex items-end pb-10 px-4 bg-black/70"
          onClick={dismiss}
        >
          <div
            className={`w-full rounded-3xl px-6 py-8 ${result.ok ? 'bg-green-950 border border-green-700' : 'bg-red-950 border border-red-800'}`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-4 mb-4">
              <div className={`w-16 h-16 rounded-full flex items-center justify-center text-3xl ${result.ok ? 'bg-green-500' : 'bg-red-600'}`}>
                {result.ok ? '✓' : '✕'}
              </div>
              <div>
                <p className={`text-2xl font-bold ${result.ok ? 'text-green-300' : 'text-red-300'}`}>
                  {result.ok ? 'Admitted' : 'Denied'}
                </p>
                {result.ok ? (
                  <p className="text-zinc-400 text-sm">{result.tierName}</p>
                ) : (
                  <p className="text-zinc-400 text-sm">{REASON_LABEL[result.reason] ?? result.reason}</p>
                )}
              </div>
            </div>
            {result.ok && (
              <div className="bg-black/30 rounded-2xl px-4 py-3 mb-4">
                <p className="text-white font-semibold text-lg">{result.name}</p>
                <p className="text-zinc-400 text-xs mt-0.5">{result.publicNumber}</p>
              </div>
            )}
            <button
              onClick={dismiss}
              className="w-full bg-white/10 hover:bg-white/20 text-white font-medium py-3 rounded-2xl transition-colors"
            >
              Scan next
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
