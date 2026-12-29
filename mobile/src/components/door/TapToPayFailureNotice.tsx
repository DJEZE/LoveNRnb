import { useEffect } from 'react'
import { AppState } from 'react-native'
import { useStaffRole } from '@/lib/staff'
import { TAP_TO_PAY_ENABLED } from '@/lib/tap-to-pay'
import { showUnshownResult } from '@/lib/tap-to-pay-failure'

/** Admins only: if the app closed before a Tap to Pay result was seen, says so as soon as the app is open again. */
export function TapToPayFailureNotice() {
  const role = useStaffRole()
  const staff = TAP_TO_PAY_ENABLED && role === 'admin'
  useEffect(() => {
    if (!staff) return
    void showUnshownResult()
    const sub = AppState.addEventListener('change', (state) => { if (state === 'active') void showUnshownResult() })
    return () => sub.remove()
  }, [staff])
  return null
}
