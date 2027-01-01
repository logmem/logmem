// The logmem.si homepage, rendered on the server as one HTML string.
//
// The Next.js app serves it at /home (apps/dashboard/app/home/route.ts), and the
// logmem.si project rewrites / to that route (vercel.json). The self-host server
// and scripts/dev-site.mjs render the same string, and the tests read it.
//
// The page ships no React: the shared vanilla scripts (home.js, landscape.js,
// site-nav.js and the rest) still run it in the browser. A section moves to a
// React component only together with its script, so nothing hydrates over DOM
// that a script already changed.
import { html } from "./html.mjs";
import { head, META } from "./head.mjs";
import { backdrop } from "./sections/backdrop.mjs";
import { nav } from "./sections/nav.mjs";
import { hero } from "./sections/hero.mjs";
import { mesh } from "./sections/mesh.mjs";
import { film } from "./sections/film.mjs";
import { useCases } from "./sections/useCases.mjs";
import { how } from "./sections/how.mjs";
import { control } from "./sections/control.mjs";
import { objections } from "./sections/objections.mjs";
import { earlyAccess } from "./sections/earlyAccess.mjs";

export { META } from "./head.mjs";
export { SHOTS, DEFAULT_SHOT } from "./shots.mjs";
export { FILM } from "./sections/film.mjs";

/** The whole homepage document. */
export function renderHomePage() {
  return String(html`<!doctype html>
<html lang="en" class="ls-still" data-look="landscape" data-theme="light">
  ${head(META)}
  <body class="lm home">
${backdrop()}
${nav()}
    <main id="main">
${hero()}
${mesh()}
${film()}
${useCases()}
${how()}
${control()}
${objections()}
${earlyAccess()}
    </main>
    <footer id="lm-meadow-footer" class="mrf-root"></footer>
  <script type="module" src="/pad-avatar.js"></script><script src="/meadow-footer.js" defer></script><script src="/landscape.js" defer></script></body>
</html>
`);
}
