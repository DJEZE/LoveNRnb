import type { ReactNode } from 'react'
import { AnimatedSection } from '@/components/ui/AnimatedSection'
import { FLink } from './base'

export const btn = 'inline-flex min-h-12 items-center justify-center whitespace-nowrap px-7 font-body text-sm font-semibold transition-colors'
export const btnSolid = `${btn} bg-white text-black hover:bg-[#F3062D] hover:text-white`
export const btnRed = `${btn} bg-[#F3062D] text-white hover:bg-white hover:text-black`
export const btnLine = `${btn} border border-white/50 text-white hover:border-white hover:bg-white hover:text-black`
export const textLink = 'fhg-line font-body text-sm font-semibold text-white'

export function Section({ children, className = '', id, label }: { children: ReactNode; className?: string; id?: string; label?: string }) {
  return <section id={id} aria-label={label} className={`fhg-pad py-20 sm:py-28 lg:py-36 ${className}`}><div className="fhg-wrap">{children}</div></section>
}

/** Section heading with an optional link on the right. */
export function Head({ title, copy, href, action, as: Tag = 'h2' }: { title: string; copy?: string; href?: string; action?: string; as?: 'h1' | 'h2' }) {
  return (
    <AnimatedSection className="mb-10 flex flex-wrap items-end justify-between gap-x-10 gap-y-6 lg:mb-16">
      <div>
        <Tag className="fhg-d fhg-lg">{title}</Tag>
        {copy ? <p className="mt-5 max-w-xl font-body text-lg leading-relaxed text-white/70">{copy}</p> : null}
      </div>
      {href && action ? <FLink href={href} className={textLink}>{action}</FLink> : null}
    </AnimatedSection>
  )
}

/** Top of every inside page. Clears the fixed navigation. */
export function PageHead({ title, copy, children }: { title: string; copy?: string; children?: ReactNode }) {
  return (
    <header className="fhg-pad pb-12 pt-36 sm:pt-44 lg:pb-16 lg:pt-52">
      <div className="fhg-wrap">
        <h1 className="fhg-d fhg-xl">{title}</h1>
        {copy ? <p className="mt-7 max-w-2xl font-body text-lg leading-relaxed text-white/70 sm:text-xl">{copy}</p> : null}
        {children}
      </div>
    </header>
  )
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return <div className="border-t border-white/20 py-12"><p className="fhg-d fhg-md">{title}</p>{children ? <div className="mt-4 max-w-xl font-body text-base text-white/70">{children}</div> : null}</div>
}

export function JsonLd({ data }: { data: unknown }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }} />
}

export function PageLoading() {
  return <div role="status" aria-label="Loading" className="fhg-pad min-h-screen pt-52"><div className="fhg-wrap"><div className="h-20 w-2/3 animate-pulse bg-white/10 lg:h-28" /><div className="mt-8 h-6 w-1/3 animate-pulse bg-white/10" /></div></div>
}
