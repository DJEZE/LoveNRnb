import { useAuth } from '@clerk/clerk-expo'
import { useEffect, useState } from 'react'
import { api, type StaffRole } from './api'
import { useTokenGetter } from './auth'

/** The server decides the role from the signed-in email. Fans (and any error) get 'fan', so nothing new shows. */
export function useStaffRole(): StaffRole {
  const { isSignedIn } = useAuth()
  const getToken = useTokenGetter()
  const [role, setRole] = useState<StaffRole>('fan')
  useEffect(() => {
    if (!isSignedIn) { setRole('fan'); return }
    let alive = true
    api.myRole(getToken).then((r) => { if (alive) setRole(r) }).catch(() => { if (alive) setRole('fan') })
    return () => { alive = false }
  }, [isSignedIn, getToken])
  return role
}
