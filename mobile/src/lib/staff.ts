import { useAuth } from '@clerk/clerk-expo'
import { useEffect, useState } from 'react'
import { api, type StaffRole } from './api'
import { useTokenGetter } from './auth'

/** The last answer from the server, so each new screen doesn't start by treating staff as fans. */
let known: { userId: string; role: StaffRole } | null = null

/**
 * The server decides the role from the signed-in email. Until its first answer this is 'fan', so nothing new shows.
 * If a later check fails, like with no signal at the door, the last answer stays. Every staff endpoint checks again.
 */
export function useStaffRole(): StaffRole {
  const { isSignedIn, userId } = useAuth()
  const getToken = useTokenGetter()
  const [role, setRole] = useState<StaffRole>(() => (known && known.userId === userId ? known.role : 'fan'))
  useEffect(() => {
    if (!isSignedIn || !userId) { setRole('fan'); return }
    let alive = true
    setRole(known?.userId === userId ? known.role : 'fan')
    api.myRole(getToken).then((r) => { known = { userId, role: r }; if (alive) setRole(r) }).catch(() => {})
    return () => { alive = false }
  }, [isSignedIn, userId, getToken])
  return role
}
