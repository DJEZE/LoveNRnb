import { SignIn } from '@clerk/nextjs'
import { AppClerkProvider } from '@/components/AppClerkProvider'

export default function SignInPage() {
  return (
    <AppClerkProvider>
      <div className="flex min-h-screen items-center justify-center bg-black px-4">
        <SignIn />
      </div>
    </AppClerkProvider>
  )
}
