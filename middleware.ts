import { clerkMiddleware, createRouteMatcher } from '@clerk/nextjs/server'
import { type NextRequest, NextResponse } from 'next/server'

const isAdminRoute = createRouteMatcher(['/admin/:path*'])
const isAccountRoute = createRouteMatcher(['/account/:path*'])

export default clerkMiddleware(async (auth, request: NextRequest) => {
  const { pathname } = request.nextUrl

  // Admin routes use their own session cookie system — let admin middleware handle them
  if (isAdminRoute(request)) {
    if (pathname === '/admin/login') return NextResponse.next()

    const token = request.cookies.get('admin_session')?.value ?? ''
    if (!token) {
      const login = new URL('/admin/login', request.url)
      login.searchParams.set('next', pathname)
      return NextResponse.redirect(login)
    }

    const verifyUrl = new URL('/api/admin/auth/verify', request.url)
    const res = await fetch(verifyUrl, {
      method: 'POST',
      headers: { cookie: `admin_session=${token}`, 'content-type': 'application/json' },
    }).catch(() => null)

    if (!res || !res.ok) {
      const login = new URL('/admin/login', request.url)
      login.searchParams.set('next', pathname)
      const response = NextResponse.redirect(login)
      response.cookies.delete('admin_session')
      return response
    }

    return NextResponse.next()
  }

  // Protect customer account routes with Clerk
  if (isAccountRoute(request)) {
    await auth.protect()
  }
})

export const config = {
  matcher: [
    '/admin/:path*',
    '/account/:path*',
    '/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)',
    '/(api|trpc)(.*)',
  ],
}
