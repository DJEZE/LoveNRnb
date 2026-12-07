export function MarketingPreferenceFields({
  email,
  sms,
  onEmail,
  onSms,
  idPrefix = 'marketing',
}: {
  email: boolean
  sms: boolean
  onEmail: (value: boolean) => void
  onSms: (value: boolean) => void
  idPrefix?: string
}) {
  return (
    <fieldset className="space-y-3">
      <legend className="font-body text-xs text-zinc-400">Event updates</legend>
      <label className="flex items-start gap-2 font-body text-sm text-zinc-300" htmlFor={`${idPrefix}-email`}>
        <input
          id={`${idPrefix}-email`}
          type="checkbox"
          className="mt-1"
          checked={email}
          onChange={(event) => onEmail(event.target.checked)}
        />
        <span>Email me about events</span>
      </label>
      <label className="flex items-start gap-2 font-body text-sm text-zinc-300" htmlFor={`${idPrefix}-sms`}>
        <input
          id={`${idPrefix}-sms`}
          type="checkbox"
          className="mt-1"
          checked={sms}
          onChange={(event) => onSms(event.target.checked)}
        />
        <span>Text me about events</span>
      </label>
    </fieldset>
  )
}
