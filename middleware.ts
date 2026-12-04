import { type NextRequest, NextResponse } from 'next/server'

export const config = { matcher: ['/admin/:path*'] }

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl

  // Login page is always accessible
  if (pathname === '/admin/login') {
    return NextResponse.next()
  }

  const token = request.cookies.get('admin_session')?.value ?? ''

  // We cannot call getPrisma() in Edge runtime, so proxy to a lightweight verify endpoint
  if (!token) {
    const login = new URL('/admin/login', request.url)
    login.searchParams.set('next', pathname)
    return NextResponse.redirect(login)
  }

  // Validate session via internal API route (runs in Node runtime)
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
