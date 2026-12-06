import { clerkMiddleware } from '@clerk/nextjs/server'
import { type NextFetchEvent, type NextRequest, NextResponse } from 'next/server'
import { verifyAdminJWT, ADMIN_JWT_COOKIE } from '@/lib/admin/jwt'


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

  // No JWT — force re-login to get one
  return redirectToLogin()
}

// Inject pathname as request header so server components can read it
// for constructing redirect URLs without needing client-side window.location
const clerkHandler = clerkMiddleware(async (_auth, request) => {
  const reqHeaders = new Headers(request.headers)
  reqHeaders.set('x-pathname', request.nextUrl.pathname)
  return NextResponse.next({ request: { headers: reqHeaders } })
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
