'use client'

import { usePathname } from 'next/navigation'
import { type ReactNode } from 'react'
import { MetaRegistrationGate } from '@/components/meta/MetaRegistrationGate'
import { CartProvider } from './CartContext'
import { CartDrawer } from './CartDrawer'

export function ShopProviders({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? ''
  const showCart = pathname.startsWith('/shop') || pathname === '/'
  return (
    <CartProvider>
      {children}
      {showCart ? <CartDrawer /> : null}
      {/* Under the root Clerk provider. Loads the registration pixel only when a session or account route needs it. */}
      <MetaRegistrationGate />
    </CartProvider>
  )
}
