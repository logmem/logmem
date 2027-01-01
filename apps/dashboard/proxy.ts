// Clerk proxy (Next.js 16 renamed middleware to proxy): it only reads the session and finishes the Clerk handshake.
// It protects nothing. Each page and layout authorizes itself (lib/server/auth.ts).
// It also passes the requested path on, so an expired sign-in can renew and return to the same screen.
import { clerkMiddleware } from '@clerk/nextjs/server';
import { NextResponse, type NextFetchEvent, type NextRequest } from 'next/server';
import { INVITE_COOKIE, INVITE_PATH, inviteHandoff, PATH_HEADER, upgradeHandoff } from './lib/server/routes.mjs';

// The marketing homepage (app/home/route.ts). logmem.si/ rewrites to it.
const HOME_PATH = '/home';

const withClerk = clerkMiddleware((_auth, req) => {
  const headers = new Headers(req.headers);
  // The settings address also holds the chosen plan. safeRenewTarget keeps only that.
  const { pathname, search } = req.nextUrl;
  headers.set(PATH_HEADER, pathname.endsWith('/settings') ? pathname + search : pathname);
  return NextResponse.next({ request: { headers } });
});

export default function proxy(req: NextRequest, event: NextFetchEvent) {
  // The public homepage needs no session, so it never waits on a Clerk handshake.
  if (req.nextUrl.pathname === HOME_PATH) return NextResponse.next();
  // First, so that a Clerk handshake never carries the invitation token in its return address.
  const invite = inviteHandoff(req.nextUrl.pathname, req.nextUrl.searchParams);
  if (!invite) {
    const upgrade = upgradeHandoff(req.nextUrl.pathname, req.nextUrl.searchParams);
    if (upgrade) return NextResponse.redirect(new URL(upgrade, req.url));
    return withClerk(req, event);
  }
  const res = NextResponse.redirect(new URL(INVITE_PATH, req.url));
  res.headers.set('cache-control', 'no-store');
  res.cookies.set(INVITE_COOKIE, invite.token ?? '', {
    httpOnly: true,
    // Lax: the cookie must come back after a sign-in with Google or another site.
    sameSite: 'lax',
    secure: req.nextUrl.protocol === 'https:',
    path: '/',
    // One hour is enough to sign in or create an account. The emailed link still works after that.
    maxAge: invite.token ? 3600 : 0,
  });
  return res;
}

export const config = {
  matcher: [
    // Skip Next internals and static files.
    '/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)',
    '/(api|trpc)(.*)',
    // A job id may contain .js or .css, which the first rule skips.
    '/space/(.*)',
  ],
};
