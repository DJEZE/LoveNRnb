'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { cn } from '@/lib/utils'

interface AnimatedSectionProps {
  children: ReactNode
  className?: string
  delay?: number
  direction?: 'up' | 'fade'
}

/**
 * Content in the first screen stays visible so the heading can paint immediately.
 * Sections below the fold still fade in once they scroll near the viewport.
 */
export function AnimatedSection({
  children,
  className,
  delay = 0,
  direction = 'up',
}: AnimatedSectionProps) {
  const ref = useRef<HTMLDivElement>(null)
  const [phase, setPhase] = useState<'visible' | 'hidden' | 'shown'>('visible')

  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const rect = el.getBoundingClientRect()
    const inFirstScreen = rect.top < window.innerHeight * 0.92 && rect.bottom > 0
    if (inFirstScreen) return

    setPhase('hidden')
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return
        setPhase('shown')
        observer.disconnect()
      },
      { rootMargin: '0px 0px -8% 0px' },
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  const style =
    phase === 'hidden'
      ? { opacity: 0, transform: direction === 'up' ? 'translateY(28px)' : undefined }
      : phase === 'shown'
        ? {
            opacity: 1,
            transform: 'none',
            transition: `opacity 0.7s cubic-bezier(0.16, 1, 0.3, 1) ${delay}s, transform 0.7s cubic-bezier(0.16, 1, 0.3, 1) ${delay}s`,
          }
        : undefined

  return (
    <div ref={ref} className={cn(className)} style={style}>
      {children}
    </div>
  )
}
