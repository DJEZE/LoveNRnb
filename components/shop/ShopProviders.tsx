'use client'

import { usePathname } from 'next/navigation'
import { type ReactNode } from 'react'
import { CartProvider } from './CartContext'
import { CartDrawer } from './CartDrawer'

export function ShopProviders({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? ''
  const showCart = pathname.startsWith('/shop') || pathname === '/'
  return (
    <CartProvider>
      {children}
      {showCart ? <CartDrawer /> : null}
    </CartProvider>
  )
}
