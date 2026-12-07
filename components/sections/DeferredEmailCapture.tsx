'use client'

import { useEffect, useRef, useState, type ComponentType } from 'react'

const loadEmailCapture = () =>
  import('@/components/sections/EmailCapture').then((mod) => mod.EmailCapture)

/** Keep the subscribe form off the first load. It mounts when the section nears the viewport. */
export function DeferredEmailCapture() {
  const ref = useRef<HTMLDivElement>(null)
  const [Form, setForm] = useState<ComponentType | null>(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    let cancelled = false
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return
        observer.disconnect()
        void loadEmailCapture().then((Component) => {
          if (!cancelled) setForm(() => Component)
        })
      },
      { rootMargin: '480px' },
    )
    observer.observe(el)
    return () => {
      cancelled = true
      observer.disconnect()
    }
  }, [])

  if (Form) return <Form />
  return <div ref={ref} className="min-h-64" aria-hidden={Form ? undefined : true} />
}
