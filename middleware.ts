import { clerkMiddleware, createRouteMatcher } from '@clerk/nextjs/server'
import { type NextFetchEvent, type NextRequest, NextResponse } from 'next/server'
import { verifyAdminJWT, verifySession, ADMIN_JWT_COOKIE } from '@/lib/admin/auth'

const isAccountRoute = createRouteMatcher(['/account/:path*'])

async function adminMiddleware(request: NextRequest): Promise<NextResponse> {
  const { pathname } = request.nextUrl
  if (pathname === '/admin/login') return NextResponse.next()

  const redirectToLogin = (clearCookies = false) => {
    const login = new URL('/admin/login', request.url)
    login.searchParams.set('next', pathname)
    const res = NextResponse.redirect(login)
    if (clearCookies) {
      res.cookies.delete('admin_session')
      res.cookies.delete(ADMIN_JWT_COOKIE)
    }
    return res
  }

  // Fast path: verify JWT locally — no DB call
  const jwt = request.cookies.get(ADMIN_JWT_COOKIE)?.value
  if (jwt) {
    const claims = await verifyAdminJWT(jwt).catch(() => null)
    if (claims) return NextResponse.next()
    return redirectToLogin(true)
  }

  // Slow path: legacy DB session for users who logged in before JWT was added
  const sessionToken = request.cookies.get('admin_session')?.value ?? ''
  if (!sessionToken) return redirectToLogin()
  const admin = await verifySession(sessionToken).catch(() => null)
  if (!admin) return redirectToLogin(true)
  return NextResponse.next()
}

// Runs on all non-admin routes — just injects session state for public pages,
// only blocks on /account/* routes
const clerkHandler = clerkMiddleware(async (auth, request) => {
  if (isAccountRoute(request)) {
    await auth.protect()
  }
})

export default async function middleware(request: NextRequest, event: NextFetchEvent) {
  if (request.nextUrl.pathname.startsWith('/admin')) {
    return adminMiddleware(request)
  }
  return clerkHandler(request, event)
}

export const config = {
  matcher: [
    '/admin/:path*',
    // All pages except Next.js internals and static files — Clerk needs this to inject session state
    '/((?!_next/static|_next/image|favicon\\.ico|images/).*)',
  ],
}
