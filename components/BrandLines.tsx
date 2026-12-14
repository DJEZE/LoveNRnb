import { Fragment } from 'react'

/** Text with `\n` shown as line breaks (the website). The app shows a space instead. */
export function Lines({ text }: { text: string }) {
  const parts = text.split('\n')
  return <>{parts.map((line, i) => <Fragment key={i}>{i > 0 ? <br /> : null}{line}</Fragment>)}</>
}

/** "Line one<br/><span accent>Accent line</span>", the heading pattern used on the brand pages. */
export function Accented({ text, accent, accentClass }: { text: string; accent?: string; accentClass: string }) {
  return (
    <>
      <Lines text={text} />
      {accent ? <><br /><span className={accentClass}>{accent}</span></> : null}
    </>
  )
}
