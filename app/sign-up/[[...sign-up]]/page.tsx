import { SignUp } from '@clerk/nextjs'
import { AppClerkProvider } from '@/components/AppClerkProvider'
import { MarketingConsentNotice } from '@/components/legal/MarketingConsentNotice'

export default function SignUpPage() {
  return (
    <AppClerkProvider>
      <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-black px-4 py-10">
        <SignUp />
        <MarketingConsentNotice className="max-w-sm text-center" />
      </main>
    </AppClerkProvider>
  )
}
