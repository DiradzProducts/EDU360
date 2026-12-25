import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

// Protected portal routes that require an authenticated session
const PROTECTED_ROUTES = [
  '/student',
  '/junior',
  '/teacher',
  '/admin',
  '/parent',
  '/academic_coordinator',
  '/exam_coordinator',
  '/transport_coordinator',
  '/inventory_coordinator',
  '/operation_coordinator',
  '/admissions_coordinator',
  '/accounts_coordinator',
  '/campus_ops'
];

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Check if current route is a protected portal route
  const isAuthRoute = pathname === '/login' || pathname === '/register';
  const isProtected = PROTECTED_ROUTES.some(route => pathname === route || pathname.startsWith(`${route}/`));

  // Retrieve institutional session cookie
  const sessionCookie = request.cookies.get('edu360_session')?.value;

  // Keep already-authenticated users in their active portal on Back/Forward to /login or /register
  if (isAuthRoute && sessionCookie && /^[a-z0-9_]+$/.test(sessionCookie)) {
    return NextResponse.redirect(new URL(`/${sessionCookie}`, request.url));
  }

  if (!isProtected) {
    return NextResponse.next();
  }

  // If no active session cookie exists, redirect immediately to login
  if (!sessionCookie) {
    const loginUrl = new URL('/login', request.url);
    loginUrl.searchParams.set('redirect', pathname);
    return NextResponse.redirect(loginUrl);
  }

  // Determine portal role from path
  const targetPortal = PROTECTED_ROUTES.find(r => pathname === r || pathname.startsWith(`${r}/`))?.replace('/', '');

  // Role validation: if session role does not match the target portal, redirect to their rightful portal
  if (targetPortal && sessionCookie !== targetPortal) {
    // Junior K-5 students authenticate with role 'student' and access /junior
    if (targetPortal === 'junior' && sessionCookie === 'student') {
      const juniorResponse = NextResponse.next();
      juniorResponse.headers.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
      juniorResponse.headers.set('Pragma', 'no-cache');
      juniorResponse.headers.set('Expires', '0');
      return juniorResponse;
    }

    // School Admin (Principal) has oversight privilege to inspect coordinator operational desks
    const isCoordinatorPortal = [
      'academic_coordinator',
      'exam_coordinator',
      'transport_coordinator',
      'inventory_coordinator',
      'operation_coordinator',
      'admissions_coordinator',
      'accounts_coordinator'
    ].includes(targetPortal);

    if (sessionCookie === 'admin' && isCoordinatorPortal) {
      const adminResponse = NextResponse.next();
      adminResponse.headers.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
      adminResponse.headers.set('Pragma', 'no-cache');
      adminResponse.headers.set('Expires', '0');
      return adminResponse;
    }

    if (targetPortal === 'campus_ops' && ['admin', 'super_admin', 'academic_coordinator', 'inventory_coordinator', 'teacher'].includes(sessionCookie)) {
      return NextResponse.next();
    }

    // Redirect to the user's rightful portal (validate slug to prevent open redirect)
    const safePortal = /^[a-z0-9_]+$/.test(sessionCookie) ? sessionCookie : 'login';
    const authorizedUrl = new URL(`/${safePortal}`, request.url);
    return NextResponse.redirect(authorizedUrl);
  }

  const response = NextResponse.next();
  // Prevent browser BFCache and history replay of protected portal pages
  response.headers.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  response.headers.set('Pragma', 'no-cache');
  response.headers.set('Expires', '0');
  return response;
}

export const config = {
  matcher: [
    '/login',
    '/register',
    '/student/:path*',
    '/junior/:path*',
    '/teacher/:path*',
    '/admin/:path*',
    '/parent/:path*',
    '/academic_coordinator/:path*',
    '/exam_coordinator/:path*',
    '/transport_coordinator/:path*',
    '/inventory_coordinator/:path*',
    '/admissions_coordinator/:path*',
    '/accounts_coordinator/:path*'
  ],
};
