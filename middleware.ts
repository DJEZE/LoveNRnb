import { clerkMiddleware } from '@clerk/nextjs/server'
import { type NextFetchEvent, type NextRequest, NextResponse } from 'next/server'
import { verifySession } from '@/lib/admin/auth'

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

const clerkHandler = clerkMiddleware(async (auth) => {
  await auth.protect()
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
    '/account/:path*',
    '/api/customer/(.*)',
  ],
}
