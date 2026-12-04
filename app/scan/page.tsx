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
  const [authed, setAuthed] = useState<boolean | null>(null) // null = loading
  const [tokenInput, setTokenInput] = useState('')
  const [loginError, setLoginError] = useState('')
  const [loginLoading, setLoginLoading] = useState(false)

  // Check auth on mount — also auto-login if token is in the URL hash
  useEffect(() => {
    async function init() {
      // Auto-login from link: /scan#token=xxx
      const hash = window.location.hash
      if (hash.startsWith('#token=')) {
        const t = hash.slice(7)
        const res = await fetch('/api/scanner-auth', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token: t }),
        })
        window.history.replaceState(null, '', '/scan') // remove token from URL
        if (res.ok) { setAuthed(true); return }
      }
      fetch('/api/tickets/scan', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: '' }) })
        .then((r) => setAuthed(r.status !== 401))
        .catch(() => setAuthed(false))
    }
    void init()
  }, [])

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault()
    setLoginLoading(true)
    setLoginError('')
    const res = await fetch('/api/scanner-auth', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: tokenInput.trim() }),
    })
    if (res.ok) {
      setAuthed(true)
    } else {
      setLoginError('Invalid token. Ask the event organizer for a valid scanner link.')
    }
    setLoginLoading(false)
  }

  if (authed === null) {
    return <div className="min-h-screen bg-black flex items-center justify-center"><div className="w-8 h-8 border-2 border-zinc-700 border-t-white rounded-full animate-spin" /></div>
  }

  if (!authed) {
    return (
      <div className="min-h-screen bg-black text-white flex flex-col items-center justify-center px-6">
        <div className="w-full max-w-sm">
          <div className="mb-8 text-center">
            <p className="text-[#CC0000] font-black uppercase tracking-widest text-sm mb-2">LoveNRnB</p>
            <h1 className="text-2xl font-bold">Door Scanner</h1>
            <p className="text-zinc-400 text-sm mt-1">Enter your scanner token to continue</p>
          </div>
          <form onSubmit={handleLogin} className="flex flex-col gap-3">
            <input
              type="text"
              value={tokenInput}
              onChange={(e) => setTokenInput(e.target.value)}
              placeholder="Paste scanner token…"
              className="w-full bg-zinc-900 border border-zinc-700 rounded-2xl px-4 py-4 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-zinc-500"
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="none"
            />
            {loginError && <p className="text-red-400 text-xs px-1">{loginError}</p>}
            <button
              type="submit"
              disabled={loginLoading || !tokenInput.trim()}
              className="w-full bg-white text-black font-bold py-4 rounded-2xl text-sm disabled:opacity-40 transition-opacity"
            >
              {loginLoading ? 'Verifying…' : 'Open Scanner'}
            </button>
          </form>
        </div>
      </div>
    )
  }

  return <Scanner />
}

function Scanner() {
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const [result, setResult] = useState<ScanResult>(null)
  const [scanning, setScanning] = useState(false)
  const [cameraError, setCameraError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const cooldownRef = useRef(false)

  const scan = useCallback(async (ticketToken: string) => {
    if (cooldownRef.current || submitting) return
    cooldownRef.current = true
    setSubmitting(true)
    try {
      const res = await fetch('/api/tickets/scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: ticketToken }),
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
      setTimeout(() => { cooldownRef.current = false }, 3000)
    }
  }, [submitting])

  useEffect(() => {
    type BD = { new(opts: { formats: string[] }): { detect(src: HTMLVideoElement): Promise<{ rawValue: string }[]> } }
    const BarcodeDetector = 'BarcodeDetector' in window ? (window as unknown as { BarcodeDetector: BD }).BarcodeDetector : null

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
          setCameraError('Auto-scan not supported on this browser. Use manual entry below.')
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

  return (
    <div className="min-h-screen bg-black text-white flex flex-col">
      {/* Header */}
      <div className="flex items-center gap-3 px-4 pt-14 pb-4 bg-zinc-900 border-b border-zinc-800 shrink-0">
        <div className="w-2 h-2 rounded-full bg-green-400 animate-pulse" />
        <div>
          <h1 className="text-base font-semibold">LoveNRnB · Door Scanner</h1>
          <p className="text-xs text-zinc-400">{scanning ? 'Point camera at ticket QR code' : 'Starting camera…'}</p>
        </div>
      </div>

      {/* Camera */}
      <div className="relative bg-zinc-950 overflow-hidden" style={{ height: '55vh' }}>
        <video ref={videoRef} className="w-full h-full object-cover" playsInline muted autoPlay />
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

      {cameraError && (
        <div className="mx-4 mt-3 bg-yellow-950/50 border border-yellow-800 rounded-xl px-4 py-3">
          <p className="text-yellow-400 text-sm">{cameraError}</p>
        </div>
      )}

      {/* Manual entry */}
      <div className="px-4 py-4 border-t border-zinc-800 mt-auto">
        <form
          onSubmit={async (e) => {
            e.preventDefault()
            const fd = new FormData(e.currentTarget)
            const t = (fd.get('token') as string).trim()
            if (t) { await scan(t); (e.target as HTMLFormElement).reset() }
          }}
          className="flex gap-2"
        >
          <input
            name="token"
            placeholder="Paste ticket token…"
            className="flex-1 bg-zinc-900 border border-zinc-700 rounded-xl px-3 py-2.5 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-zinc-500"
          />
          <button type="submit" disabled={submitting} className="bg-white text-black font-semibold text-sm px-4 py-2.5 rounded-xl disabled:opacity-40">
            Check
          </button>
        </form>
      </div>

      {/* Result overlay */}
      {result && (
        <div className="fixed inset-0 z-50 flex items-end pb-10 px-4 bg-black/70" onClick={() => setResult(null)}>
          <div
            className={`w-full rounded-3xl px-6 py-8 ${result.ok ? 'bg-green-950 border border-green-700' : 'bg-red-950 border border-red-800'}`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-4 mb-4">
              <div className={`w-16 h-16 rounded-full flex items-center justify-center text-3xl font-bold ${result.ok ? 'bg-green-500' : 'bg-red-600'}`}>
                {result.ok ? '✓' : '✕'}
              </div>
              <div>
                <p className={`text-2xl font-bold ${result.ok ? 'text-green-300' : 'text-red-300'}`}>
                  {result.ok ? 'Admitted' : 'Denied'}
                </p>
                <p className="text-zinc-400 text-sm">
                  {result.ok ? result.tierName : (REASON_LABEL[result.reason] ?? result.reason)}
                </p>
              </div>
            </div>
            {result.ok && (
              <div className="bg-black/30 rounded-2xl px-4 py-3 mb-4">
                <p className="text-white font-semibold text-lg">{result.name}</p>
                <p className="text-zinc-400 text-xs mt-0.5">{result.publicNumber}</p>
              </div>
            )}
            <button onClick={() => setResult(null)} className="w-full bg-white/10 hover:bg-white/20 text-white font-medium py-3 rounded-2xl transition-colors">
              Scan next
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
