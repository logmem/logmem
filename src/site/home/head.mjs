// head.mjs: the homepage <head>. SEO and share metadata live in META, the
// structured data in JSON_LD, and the shared assets in their load order.
// Every asset path is root-relative: the logmem.si project serves the shared
// design system, nav, consent and landscape files for every marketing page.
import { html, raw } from "./html.mjs";

const ORIGIN = "https://logmem.si";

export const META = {
  title: "LogMem: one shared memory for your AI tools",
  description:
    "Claude, ChatGPT, Codex and your other agents share context, answer questions, and hand work on in one LogMem space.",
  canonical: `${ORIGIN}/`,
  share: {
    title: "LogMem: one shared memory for your AI tools",
    description:
      "Claude Code, Codex, Cursor and ChatGPT write to one attributed log, read a Brief before they start, and stop to ask you before anything irreversible.",
    image: `${ORIGIN}/og/logmem-launch-og.png`,
    width: 1200,
    height: 630,
    alt: "LogMem: Your AI tools don’t talk to each other. LogMem gives them one shared memory. A shared log shows Claude, Cursor and Claude Code handing work on, and an agent waiting for a person before a merge.",
  },
};

const ORG = `${ORIGIN}/#organization`;

export const JSON_LD = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": ORG,
      name: "Mad EZ Media",
      url: `${ORIGIN}/`,
      logo: `${ORIGIN}/og/logmem-launch-og.png`,
      sameAs: ["https://github.com/logmem", "https://www.npmjs.com/org/logmem", "https://madezmedia.com", "https://x.com/madezmedia"],
    },
    {
      "@type": "WebSite",
      "@id": `${ORIGIN}/#website`,
      url: `${ORIGIN}/`,
      name: "LogMem",
      description: "Shared memory for AI agent teams.",
      publisher: { "@id": ORG },
    },
    {
      "@type": "SoftwareApplication",
      "@id": `${ORIGIN}/#software`,
      name: "LogMem",
      url: `${ORIGIN}/`,
      applicationCategory: "DeveloperApplication",
      operatingSystem: "Cross-platform",
      description:
        "LogMem gives AI tools like Claude Code, Codex, Cursor and Claude one shared memory so they remember what already happened, hand work to each other, and ask a person before anything irreversible.",
      publisher: { "@id": ORG },
    },
  ],
};

// JSON inside <script> must not close the tag. "<" never appears in the data, but escape it anyway.
const jsonLd = () => raw(JSON.stringify(JSON_LD, null, 2).replace(/</g, "\\u003c"));

export function head(m = META) {
  const s = m.share;
  return html`<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${m.title}</title>
<meta name="description" content="${m.description}">
<link rel="canonical" href="${m.canonical}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="LogMem">
<meta property="og:url" content="${m.canonical}">
<meta property="og:title" content="${s.title}">
<meta property="og:description" content="${s.description}">
<meta property="og:image" content="${s.image}">
<meta property="og:image:width" content="${s.width}">
<meta property="og:image:height" content="${s.height}">
<meta property="og:image:alt" content="${s.alt}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${s.title}">
<meta name="twitter:description" content="${s.description}">
<meta name="twitter:image" content="${s.image}">
<meta name="twitter:image:alt" content="${s.alt}">
<script defer src="/_vercel/insights/script.js"></script>
<link rel="icon" href="/ds/logos/logmem-symbol.svg" type="image/svg+xml">
<script src="/analytics.js" defer></script>
<script src="/attrib.js" defer></script>
<script src="/home.js" defer></script>
<script src="/home-access.js" defer></script>
<script src="/home-film.js" defer></script>
<script type="application/ld+json">
${jsonLd()}
</script>
<link rel="stylesheet" href="/ds/tokens/logmem.css">
<link rel="stylesheet" href="/ds/components/bundle.css">
<link rel="stylesheet" href="/home.css">
<link rel="stylesheet" href="/home-access.css">
<link rel="stylesheet" href="/floo-hero.css">
<link rel="stylesheet" href="/pad-avatar.css">
<script src="/floo-hero.js" defer></script>
<script src="/landscape-boot.js"></script><link rel="stylesheet" href="/site-nav.css"><link rel="stylesheet" href="/page-template.css"><script type="module" src="/site-nav.js"></script><link rel="stylesheet" href="/consent.css">
<script src="/gtm.js" defer></script>
<script src="/posthog.js" defer></script>
<script src="/heycatch.js" defer></script>
<script src="/consent.js" defer></script>
<link rel="stylesheet" href="/landscape.css">
<script type="module" src="/signup-gate-page.js"></script>
</head>`;
}
