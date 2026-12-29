// The logmem.si homepage. Step 2 of the move rewrites logmem.si/ here (root vercel.json),
// so visitors see logmem.si/ and every asset path on the page resolves there.
//
// A route handler, not a page: the homepage must stay out of the dashboard's root
// layout (Clerk, Tailwind) and must not hydrate, because the shared vanilla
// scripts change its DOM. The markup lives in src/site/home so that the tests and
// the self-host server render the same string.
import { renderHomePage } from '../../../../src/site/home/index.mjs';

// Built once per deploy. The CDN keeps it for five minutes, then revalidates in the background.
export const dynamic = 'force-static';

export function GET() {
  return new Response(renderHomePage(), {
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'public, max-age=0, must-revalidate',
      'cdn-cache-control': 'public, s-maxage=300, stale-while-revalidate=86400',
      // The page belongs to logmem.si. app.logmem.si/home is only the rewrite target.
      link: '<https://logmem.si/>; rel="canonical"',
    },
  });
}
