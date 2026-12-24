import { clerkMiddleware } from '@clerk/nextjs/server'
import { type NextFetchEvent, type NextRequest, NextResponse } from 'next/server'
import { verifyAdminJWT, ADMIN_JWT_COOKIE } from '@/lib/admin/jwt'
import { brandRoute, parseBrandDomains } from '@/lib/brands/domains'

const BRAND_DOMAINS = parseBrandDomains(process.env.BRAND_DOMAINS)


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

const CLERK_PAGE = /^\/(account|sign-in|sign-up|partner|fiftyfridays\/team)(\/|$)/
const CLERK_API = /^\/api\/(auth\/customer|customer|partner|fiftyfridays\/(?:scan|export))(\/|$)/
// The iOS app signs in with a Clerk bearer token instead of a cookie. Run Clerk for those
// requests only, so signed-in buyers get their account on checkout. Website calls are unchanged.
const CLERK_APP_API = /^\/api\/(tickets|mobile|terminal)(\/|$)/

function hasBearerToken(request: NextRequest) {
  return /^Bearer\s+\S+/i.test(request.headers.get('authorization') ?? '')
}

function hasClerkCookie(request: NextRequest) {
  return request.cookies.getAll().some((cookie) => (
    cookie.name === '__session' ||
    cookie.name === '__client_uat' ||
    cookie.name.startsWith('__clerk')
  ))
}

export default async function middleware(request: NextRequest, event: NextFetchEvent) {
  // Brand domains (BRAND_DOMAINS) serve their own pages from this same app. Unset = no change at all.
  const route = brandRoute(request.headers.get('host'), request.nextUrl.pathname, request.nextUrl.search, BRAND_DOMAINS)
  if (route?.kind === 'redirect') return NextResponse.redirect(route.url, 308)
  if (route?.kind === 'rewrite') {
    const res = NextResponse.rewrite(new URL(`${route.path}${request.nextUrl.search}`, request.url))
    res.headers.set('Link', `<${route.canonical}>; rel="canonical"`)
    return res
  }
  const res = await mainMiddleware(request, event)
  if (route?.kind === 'canonical' && res) res.headers.set('Link', `<${route.canonical}>; rel="canonical"`)
  return res
}

async function mainMiddleware(request: NextRequest, event: NextFetchEvent) {
  const { pathname } = request.nextUrl
  if (pathname.startsWith('/admin')) {
    return adminMiddleware(request)
  }

  // Anonymous visits to public pages skip Clerk. Sign-in, account, and any
  // request that already carries a Clerk cookie or handshake still run it.
  const needsClerk =
    CLERK_PAGE.test(pathname) ||
    CLERK_API.test(pathname) ||
    (CLERK_APP_API.test(pathname) && hasBearerToken(request)) ||
    pathname === '/buy/success' ||
    request.nextUrl.searchParams.has('__clerk_handshake') ||
    hasClerkCookie(request)

  if (!needsClerk) return NextResponse.next()
  return clerkHandler(request, event)
}

export const config = {
  matcher: [
    // Pages and APIs, but not static assets. Public HTML still matches so a
    // Clerk handshake can be handled; the function above returns immediately
    // when the visitor has no session.
    '/((?!_next/static|_next/image|images/|.*\\.(?:ico|png|jpg|jpeg|gif|webp|avif|svg|css|js|map|txt|xml|woff2?|ttf|webmanifest|json)$).*)',
  ],
}
