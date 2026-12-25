// Bare Clerk proxy (Next.js 16 renamed middleware to proxy): it only reads the session and finishes the Clerk handshake.
// It protects nothing. Each page and layout authorizes itself (lib/server/auth.ts).
// It also passes the requested path on, so an expired sign-in can renew and return to the same screen.
import { clerkMiddleware } from '@clerk/nextjs/server';
import { NextResponse } from 'next/server';
import { PATH_HEADER } from './lib/server/routes.mjs';

export default clerkMiddleware((_auth, req) => {
  const headers = new Headers(req.headers);
  headers.set(PATH_HEADER, req.nextUrl.pathname);
  return NextResponse.next({ request: { headers } });
});

export const config = {
  matcher: [
    // Skip Next internals and static files.
    '/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)',
    '/(api|trpc)(.*)',
    // A job id may contain .js or .css, which the first rule skips.
    '/space/(.*)',
  ],
};
