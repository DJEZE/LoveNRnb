import { useAuth } from '@clerk/clerk-expo'
import { useCallback } from 'react'
import type { TokenGetter } from './api'

export function useTokenGetter(): TokenGetter {
  const { getToken } = useAuth()
  return useCallback((options) => getToken(options), [getToken])
}
