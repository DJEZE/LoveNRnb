import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

function source(path: string) {
  return readFileSync(new URL(path, import.meta.url), 'utf8')
}

test('terms spell out marketing email and text consent', () => {
  const terms = source('../../app/terms/page.tsx')
  const section = terms.slice(terms.indexOf('id="marketing-emails-and-text-messages"'))
  assert.match(section, /Marketing Emails and Text Messages/)
  assert.match(terms, /Last updated: \{LAST_UPDATED\}/)
  assert.match(terms, /const LAST_UPDATED = 'December 6, 2026'/)
  assert.match(section, /creating an account or buying tickets/)
  assert.match(section, /recurring marketing emails and autodialed marketing text messages/)
  assert.match(section, /LoveNRnB \/ Fifty Hospitality/)
  assert.match(section, /events, presales, and offers/)
  assert.match(section, /Consent is not a condition of purchase/)
  assert.match(section, /Message frequency varies/)
  assert.match(section, /Msg &amp; data rates may apply/)
  assert.match(section, /Reply STOP to opt out of texts, or HELP for help/)
  assert.match(section, /unsubscribe link/)
  assert.match(section, /account settings/)
  assert.match(section, /eze@lovenrnb.com/)
  assert.match(section, /Carriers are not liable for delayed or undelivered messages/)
  assert.match(section, /href="\/privacy"/)
})

test('the point-of-collection line sits under sign-up and the final buy action', () => {
  const notice = source('../../components/legal/MarketingConsentNotice.tsx')
  assert.match(notice, /By continuing you agree to our/)
  assert.match(notice, /href=\{TERMS_HREF\}|href="\/terms#marketing-emails-and-text-messages"/)
  assert.match(notice, /\/terms#marketing-emails-and-text-messages/)
  assert.match(notice, /LoveNRnB event emails and texts/)
  assert.match(notice, /Msg &amp; data rates may apply\. Reply STOP to opt out\./)

  const buttons = source('../../components/ClerkAccountButtons.tsx')
  assert.equal(buttons.includes('<MarketingConsentNotice'), true)
  const signUp = source('../../app/sign-up/[[...sign-up]]/page.tsx')
  assert.match(signUp, /<SignUp \/>\s*<MarketingConsentNotice/)
  const signIn = source('../../app/sign-in/[[...sign-in]]/page.tsx')
  assert.match(signIn, /<SignIn \/>\s*<MarketingConsentNotice/)

  const sheet = source('../../components/event/TicketSheet.tsx')
  const payForm = sheet.slice(sheet.indexOf('data-testid="pay-total"'))
  assert.match(payForm, /<MarketingConsentNotice/)
  const checkout = source('../../components/event/EmbeddedCheckout.tsx')
  const portal = checkout.slice(checkout.indexOf('data-testid="pay-total"'))
  assert.match(portal, /<MarketingConsentNotice/)
  const buy = source('../../components/tickets/BuyForm.tsx')
  const buyButton = buy.slice(buy.indexOf('Get tickets'))
  assert.match(buyButton, /<MarketingConsentNotice/)
})

test('account opt-out toggles write both channels and account creation still opts in', () => {
  const form = source('../../components/account/ProfileForm.tsx')
  assert.match(form, /marketingEmail: marketing\.email, marketingSms: marketing\.sms/)
  const fields = source('../../components/account/MarketingPreferenceFields.tsx')
  assert.match(fields, /Email me about events/)
  assert.match(fields, /Text me about events/)
  const sync = source('../../lib/accounts/sync.ts')
  const created = sync.slice(sync.indexOf('prisma.customer.create'), sync.indexOf('referralCode: referralCode()'))
  assert.match(created, /marketingEmail: true/)
  assert.match(created, /marketingSms: true/)
  assert.match(sync, /data\.marketingSms = prefs\.marketingSms/)
  assert.match(sync, /marketingOptIn: customer\.marketingEmail/)
})
