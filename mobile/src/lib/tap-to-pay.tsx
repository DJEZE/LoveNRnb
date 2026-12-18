import AsyncStorage from '@react-native-async-storage/async-storage'
import Constants from 'expo-constants'
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AppState, Platform } from 'react-native'
import { StripeTerminalProvider, useStripeTerminal, type PaymentStatus, type Reader } from '@stripe/stripe-terminal-react-native'
import { api } from './api'
import { useTokenGetter } from './auth'
import { useStaffRole } from './staff'
import { presentTapToPayEducation } from './tapToPayEducation'
import { EDUCATION_SHOWN_KEY, UPDATE_IOS_MESSAGE, classifyTapToPayError, iosTooOld } from './tap-to-pay-errors'

/**
 * Tap to Pay needs Apple's entitlement on the app. It is on when expo.extra.tapToPay is true in app.json.
 */
export const TAP_TO_PAY_ENABLED = Constants.expoConfig?.extra?.tapToPay === true

export type TapToPayStatus = 'idle' | 'initializing' | 'installing' | 'ready' | 'unsupported' | 'needs_terms' | 'error'

type Ctx = {
  enabled: boolean
  status: TapToPayStatus
  /** 0..1 while the reader software installs, otherwise null. */
  progress: number | null
  message: string
  paymentStatus: PaymentStatus
  /** Starts (or joins) setup and connects the phone's Tap to Pay reader. Safe to call any time. */
  connect: () => Promise<{ ok: boolean; message: string }>
}

const OFF: Ctx = {
  enabled: false,
  status: 'idle',
  progress: null,
  message: '',
  paymentStatus: 'notReady',
  connect: async () => ({ ok: false, message: 'Tap to Pay is not turned on for this build.' }),
}

const TapToPayContext = createContext<Ctx>(OFF)

export function useTapToPay(): Ctx {
  return useContext(TapToPayContext)
}

/**
 * One shared Stripe Terminal provider for the whole app, mounted from the root layout. When the signed-in
 * user is an admin or door staff, it sets up Tap to Pay when the app opens and each time it comes back to
 * the front, so Apple's tap sheet opens quickly at the door. Fans never trigger any setup.
 */
export function TapToPayProvider({ children }: { children: ReactNode }) {
  const getToken = useTokenGetter()
  const tokenProvider = useCallback(async () => (await api.terminalToken(getToken)).secret, [getToken])
  if (!TAP_TO_PAY_ENABLED) return <>{children}</>
  return (
    <StripeTerminalProvider tokenProvider={tokenProvider} logLevel="error" localeConfig={{ type: 'cardLanguagePreferenceIfAvailable' }}>
      <Manager>{children}</Manager>
    </StripeTerminalProvider>
  )
}

async function showEducationOnce(force = false) {
  try {
    if (!force && (await AsyncStorage.getItem(EDUCATION_SHOWN_KEY))) return
    await AsyncStorage.setItem(EDUCATION_SHOWN_KEY, '1')
  } catch {
    // Storage blocked: still show it this once.
  }
  void presentTapToPayEducation()
}

function Manager({ children }: { children: ReactNode }) {
  const role = useStaffRole()
  const getToken = useTokenGetter()
  const roleRef = useRef(role)
  roleRef.current = role
  const readers = useRef<Reader.Type[]>([])
  const inflight = useRef<Promise<{ ok: boolean; message: string }> | null>(null)
  const initialized = useRef(false)
  const connected = useRef(false)
  const [status, setStatus] = useState<TapToPayStatus>('idle')
  const [progress, setProgress] = useState<number | null>(null)
  const [message, setMessage] = useState('')
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>('notReady')

  const { initialize, discoverReaders, connectReader } = useStripeTerminal({
    onUpdateDiscoveredReaders: (list) => { readers.current = list },
    onDidStartInstallingUpdate: () => { setStatus('installing'); setProgress(0); setMessage('Setting up Tap to Pay on iPhone…') },
    onDidReportReaderSoftwareUpdateProgress: (value) => setProgress(value),
    onDidFinishInstallingUpdate: () => { setProgress(null); setStatus('initializing'); setMessage('Initializing Tap to Pay…') },
    onDidChangePaymentStatus: (value) => setPaymentStatus(value),
    onDidChangeConnectionStatus: (value) => { if (value === 'notConnected') connected.current = false },
    onDidDisconnect: () => { connected.current = false },
    // An admin just accepted Apple's terms: show Apple's "how to tap" education right away.
    onDidAcceptTermsOfService: () => { void showEducationOnce(true) },
  })

  const connect = useCallback((): Promise<{ ok: boolean; message: string }> => {
    if (roleRef.current === 'fan') return Promise.resolve({ ok: false, message: 'Tap to Pay is for LoveNRnB staff.' })
    if (Platform.OS === 'ios' && iosTooOld(Platform.Version)) {
      setStatus('unsupported'); setMessage(UPDATE_IOS_MESSAGE)
      return Promise.resolve({ ok: false, message: UPDATE_IOS_MESSAGE })
    }
    if (connected.current) return Promise.resolve({ ok: true, message: '' })
    if (inflight.current) return inflight.current
    const run = (async () => {
      try {
        setStatus('initializing'); setMessage('Initializing Tap to Pay…'); setProgress(null)
        const { locationId } = await api.terminalToken(getToken)
        if (!initialized.current) {
          const init = await initialize()
          if (init.error) throw new Error(init.error.message)
          initialized.current = true
        }
        const found = await discoverReaders({ discoveryMethod: 'tapToPay' })
        if (found.error) throw new Error(found.error.message)
        const reader = readers.current[0]
        if (!reader) throw new Error('Tap to Pay is not supported on this phone. It needs an iPhone XS or newer.')
        const result = await connectReader({
          discoveryMethod: 'tapToPay',
          reader,
          locationId,
          // Only an admin can accept Apple's Tap to Pay terms for the business.
          tosAcceptancePermitted: roleRef.current === 'admin',
        })
        if (result.error) throw new Error(result.error.message)
        connected.current = true
        setStatus('ready'); setMessage('Tap to Pay on iPhone is ready.'); setProgress(null)
        void showEducationOnce(false)
        return { ok: true, message: '' }
      } catch (e) {
        const problem = classifyTapToPayError(e instanceof Error ? e.message : String(e), roleRef.current)
        setStatus(problem.kind === 'terms' ? 'needs_terms' : problem.kind === 'unsupported' ? 'unsupported' : 'error')
        setMessage(problem.message); setProgress(null)
        return { ok: false, message: problem.message }
      } finally {
        inflight.current = null
      }
    })()
    inflight.current = run
    return run
  }, [connectReader, discoverReaders, getToken, initialize])

  const staff = role === 'admin' || role === 'door_staff'
  // Staff open the app: set up. They come back to the app: set up again (a no-op if already connected).
  useEffect(() => {
    if (!staff) return
    void connect()
    const sub = AppState.addEventListener('change', (state) => { if (state === 'active') void connect() })
    return () => sub.remove()
  }, [staff, connect])

  const value = useMemo<Ctx>(
    () => ({ enabled: true, status, progress, message, paymentStatus, connect }),
    [status, progress, message, paymentStatus, connect],
  )
  return <TapToPayContext.Provider value={value}>{children}</TapToPayContext.Provider>
}
