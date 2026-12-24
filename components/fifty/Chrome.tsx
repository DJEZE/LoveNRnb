export function FiftyHeading({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="mb-8">
      <h1 className="fhg-d fhg-lg">{title}</h1>
      {children ? <div className="mt-5 max-w-2xl font-body text-lg leading-relaxed text-white/75">{children}</div> : null}
    </div>
  )
}
