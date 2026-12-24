'use client'

import { unstable_rethrow, usePathname } from 'next/navigation'
import { Component, type ReactNode } from 'react'
import { FLink } from './base'
import { btnLine, btnSolid, PageHead } from './ui'

/**
 * If a page breaks, the menu and footer stay and the visitor can try again. This replaces an error.tsx file on
 * purpose: with one here, about 1 in 10 page loads was drawn twice (React error 418).
 */
class Guard extends Component<{ path: string; children: ReactNode }, { failed: boolean; path: string }> {
  state = { failed: false, path: this.props.path }
  static getDerivedStateFromError(error: unknown) {
    unstable_rethrow(error) // "not found" and redirects are not errors
    return { failed: true }
  }
  static getDerivedStateFromProps(p: { path: string }, s: { path: string }) { return p.path === s.path ? null : { failed: false, path: p.path } }
  render() {
    if (!this.state.failed) return this.props.children
    return <div className="min-h-[80svh]"><PageHead title="This page did not load" copy="Try again. If it keeps happening, the rest of the site still works."><div className="mt-10 flex flex-wrap gap-3"><button type="button" onClick={() => window.location.reload()} className={btnSolid}>Try again</button><FLink href="/" className={btnLine}>Home</FLink></div></PageHead></div>
  }
}
export function FhgErrors({ children }: { children: ReactNode }) { return <Guard path={usePathname() ?? ''}>{children}</Guard> }
