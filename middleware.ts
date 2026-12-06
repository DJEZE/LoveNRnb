import { clerkMiddleware, createRouteMatcher } from '@clerk/nextjs/server'
import { type NextFetchEvent, type NextRequest, NextResponse } from 'next/server'
import { verifySession } from '@/lib/admin/auth'

const isAccountRoute = createRouteMatcher(['/account/:path*'])

async function adminMiddleware(request: NextRequest): Promise<NextResponse> {
  const { pathname } = request.nextUrl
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
