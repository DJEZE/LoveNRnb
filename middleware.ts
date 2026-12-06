import { clerkMiddleware, createRouteMatcher } from '@clerk/nextjs/server'
import { type NextRequest, NextResponse } from 'next/server'
import { verifySession } from '@/lib/admin/auth'

const isAdminRoute = createRouteMatcher(['/admin/:path*'])
const isAccountRoute = createRouteMatcher(['/account/:path*'])

export default clerkMiddleware(async (auth, request: NextRequest) => {
  const { pathname } = request.nextUrl

  // Admin routes use their own session cookie system
  if (isAdminRoute(request)) {
    if (pathname === '/admin/login') return NextResponse.next()

    const token = request.cookies.get('admin_session')?.value ?? ''
    if (!token) {
      const login = new URL('/admin/login', request.url)
      login.searchParams.set('next', pathname)
      return NextResponse.redirect(login)
    }

    const admin = await verifySession(token).catch(() => null)
    if (!admin) {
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
    '/api/customer/(.*)',
  ],
}
