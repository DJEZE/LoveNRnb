import { useAuth } from '@clerk/clerk-expo'
import { useCallback, useEffect, useSyncExternalStore } from 'react'
import { api, type StaffRole } from './api'
import { useTokenGetter } from './auth'
import { checkRole, clearRole, roleState, subscribeRole } from './staff-role'

export type StaffRoleState = {
  role: StaffRole
  /** True until the server's first answer for this person. `role` means nothing yet. */
  loading: boolean
  /** The first check failed, like with no signal. It tries again by itself a few times. */
  failed: boolean
  retry: () => void
}

/**
 * The server decides the role from the signed-in email, and every staff endpoint checks again.
 * All screens share one answer. It is only dropped when Clerk has loaded and says nobody is signed in.
 */
export function useStaffRoleState(): StaffRoleState {
  const { isLoaded, isSignedIn, userId } = useAuth()
  const getToken = useTokenGetter()
  const state = useSyncExternalStore(subscribeRole, roleState, roleState)
  const retry = useCallback(() => { if (userId) void checkRole(userId, () => api.myRole(getToken)) }, [userId, getToken])
  useEffect(() => {
    if (!isLoaded) return
    if (!isSignedIn) clearRole()
    else retry()
  }, [isLoaded, isSignedIn, retry])

  if (isLoaded && !isSignedIn) return { role: 'fan', loading: false, failed: false, retry }
  // Someone else just signed in, and their check hasn't started yet.
  if (isLoaded && state.userId !== userId) return { role: 'fan', loading: true, failed: false, retry }
  return { role: state.role, loading: !state.checkedAt, failed: state.failed, retry }
}

/** 'fan' until the server's first answer, so nothing for staff shows early. */
export function useStaffRole(): StaffRole {
  return useStaffRoleState().role
}
