#!/usr/bin/env node
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const ROOT = new URL("..", import.meta.url).pathname;
const CONTENT_DIR = path.join(ROOT, "content/blog");
const PUBLIC_DIR = path.join(ROOT, "public");
const BLOG_OUT_DIR = path.join(PUBLIC_DIR, "blog");
const ORIGIN = "https://logmem.si";
const DEFAULT_OG = "/og/logmem-launch-og.png";
const CHECK_ONLY = process.argv.includes("--check");

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function escapeXml(value) {
  return escapeHtml(value).replace(/'/g, "&apos;");
}

function stripQuotes(value) {
  const s = value.trim();
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
    return s.slice(1, -1);
  }
  return s;
}

function parseFrontmatter(raw) {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!match) throw new Error("Missing YAML frontmatter block");
  const data = {};
  for (const line of match[1].split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const idx = line.indexOf(":");
    if (idx === -1) continue;
    const key = line.slice(0, idx).trim();
    const val = line.slice(idx + 1).trim();
    if (val.startsWith("[") && val.endsWith("]")) {
      const inner = val.slice(1, -1).trim();
      data[key] = inner ? inner.split(",").map(stripQuotes).filter(Boolean) : [];
    } else {
      data[key] = stripQuotes(val);
    }
  }
  return { data, body: match[2].trim() };
}

function renderInline(text) {
  let out = escapeHtml(text);
  out = out.replace(/`([^`]+)`/g, "<code>$1</code>");
  out = out.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, label, href) => {
    const safeHref = /^(https?:\/\/|\/|#)/.test(href) ? href : "#";
    const external = safeHref.startsWith("https://") || safeHref.startsWith("http://");
    const attrs = external ? ' target="_blank" rel="noopener noreferrer"' : "";
    return `<a href="${escapeHtml(safeHref)}"${attrs}>${label}</a>`;
  });
  out = out.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  out = out.replace(/\*([^*]+)\*/g, "<em>$1</em>");
  return out;
}

function renderMarkdown(md) {
  const lines = md.split(/\r?\n/);
  const html = [];
  let inList = false;
  let listTag = "ul";
  let inCode = false;
  let codeLines = [];
  let paraLines = [];

  const flushPara = () => {
    if (paraLines.length) {
      html.push(`<p>${renderInline(paraLines.join(" "))}</p>`);
      paraLines = [];
    }
  };
  const closeList = () => {
    if (inList) {
      html.push(`</${listTag}>`);
      inList = false;
    }
  };

  for (const line of lines) {
    if (line.trim().startsWith("```")) {
      flushPara();
      closeList();
      if (!inCode) {
        inCode = true;
        codeLines = [];
      } else {
        html.push(`<pre><code>${escapeHtml(codeLines.join("\n"))}</code></pre>`);
        inCode = false;
      }
      continue;
    }
    if (inCode) {
      codeLines.push(line);
      continue;
    }
    const trimmed = line.trim();
    if (!trimmed) {
      flushPara();
      closeList();
      continue;
    }
    if (trimmed.startsWith("## ")) {
      flushPara();
      closeList();
      html.push(`<h2>${renderInline(trimmed.slice(3))}</h2>`);
      continue;
    }
    if (trimmed.startsWith("### ")) {
      flushPara();
      closeList();
      html.push(`<h3>${renderInline(trimmed.slice(4))}</h3>`);
      continue;
    }
    if (trimmed.startsWith("- ")) {
      flushPara();
      if (!inList || listTag !== "ul") {
        closeList();
        listTag = "ul";
        html.push("<ul>");
        inList = true;
      }
      html.push(`<li>${renderInline(trimmed.slice(2))}</li>`);
      continue;
    }
    const olMatch = trimmed.match(/^\d+\.\s+(.*)$/);
    if (olMatch) {
      flushPara();
      if (!inList || listTag !== "ol") {
        closeList();
        listTag = "ol";
        html.push("<ol>");
        inList = true;
      }
      html.push(`<li>${renderInline(olMatch[1])}</li>`);
      continue;
    }
    closeList();
    paraLines.push(trimmed);
  }
  flushPara();
  closeList();
  return html.join("\n          ");
}

function formatDate(iso) {
  const d = new Date(`${iso}T00:00:00Z`);
  return d.toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });
}

function loadPosts() {
  const files = readdirSync(CONTENT_DIR).filter((f) => f.endsWith(".md")).sort();
  const posts = files.map((file) => {
    const raw = readFileSync(path.join(CONTENT_DIR, file), "utf8");
    const { data, body } = parseFrontmatter(raw);
    for (const req of ["title", "slug", "description", "publishedAt", "author", "category"]) {
      if (!data[req]) throw new Error(`${file}: missing required field "${req}"`);
    }
    return {
      file,
      title: data.title,
      slug: data.slug,
      description: data.description,
      publishedAt: data.publishedAt,
      updatedAt: data.updatedAt || data.publishedAt,
      author: data.author,
      category: data.category,
      tags: Array.isArray(data.tags) ? data.tags : [],
      readTime: data.readTime || "4 min read",
      ogImage: data.ogImage || DEFAULT_OG,
      html: renderMarkdown(body),
    };
  });
  return posts.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt) || a.slug.localeCompare(b.slug));
}

function pageShell({ title, description, canonicalPath, ogType, ogImage, publishedAt, updatedAt, jsonLdScripts, bodyHtml }) {
  const canonical = `${ORIGIN}${canonicalPath}`;
  const absoluteImage = `${ORIGIN}${ogImage}`;
  const articleMeta =
    ogType === "article"
      ? `\n<meta property="article:published_time" content="${escapeHtml(publishedAt)}">\n<meta property="article:modified_time" content="${escapeHtml(updatedAt)}">`
      : "";

  return `<!doctype html>
<html lang="en">
  <head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(title)}</title>
<meta name="description" content="${escapeHtml(description)}">
<link rel="canonical" href="${canonical}">
<link rel="alternate" type="application/rss+xml" title="LogMem Blog RSS" href="${ORIGIN}/rss.xml">
<meta property="og:type" content="${ogType}">
<meta property="og:site_name" content="LogMem">
<meta property="og:url" content="${canonical}">
<meta property="og:title" content="${escapeHtml(title)}">
<meta property="og:description" content="${escapeHtml(description)}">${articleMeta}
<meta property="og:image" content="${absoluteImage}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${escapeHtml(title)}">
<script defer src="/_vercel/insights/script.js"></script>
<link rel="icon" href="/ds/logos/logmem-symbol.svg" type="image/svg+xml">
<script src="/attrib.js" defer></script>
<link rel="stylesheet" href="/ds/tokens/logmem.css">
<link rel="stylesheet" href="/ds/components/bundle.css">
<link rel="stylesheet" href="/pages.css">
<link rel="stylesheet" href="/blog.css">
  <script type="module" src="/site-nav.js"></script><script src="/theme-boot.js"></script><link rel="stylesheet" href="/setup-theme.css"><link rel="stylesheet" href="/consent.css">
<script src="/gtm.js" defer></script>
<script src="/consent.js" defer></script>
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${escapeHtml(title)}">
<meta name="twitter:description" content="${escapeHtml(description)}">
<meta name="twitter:image" content="${absoluteImage}">
${jsonLdScripts.map((schema) => `<script type="application/ld+json">${JSON.stringify(schema)}</script>`).join("\n")}
<link rel="stylesheet" href="/page-template.css">
<script src="/wake-glyph.js" defer></script>
<script src="/meadow-footer.js" defer></script>
</head>
  <body class="lm-themed"><canvas id="lm-wake-glyph" aria-hidden="true" style="position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:0;opacity:0.16"></canvas>
    <header class="nav" data-site-nav data-current=""><a href="/" class="wordmark" aria-label="LogMem home"><img class="brand-lockup logo-l" src="/ds/logos/logmem-lockup.svg" alt="LogMem" width="145" height="32"><img class="brand-lockup logo-d" src="/ds/logos/logmem-lockup-reversed.svg" alt="" width="145" height="32"></a><nav aria-label="Main"><a href="/#network">How it works</a><a href="/#privacy">Your control</a><a href="/agents">Agent setup</a><a href="/pricing">Pricing</a><a href="/app">Sign in</a></nav><a class="lm-btn lm-btn--primary dark small" href="/#early-access">Get early access</a><a class="lm-btn lm-btn--secondary dark small" href="/start">Self-host free</a></header>
    <main class="page-main" id="main">
      <div class="page-wrap">
${bodyHtml}
      </div>
    </main>
    <footer id="lm-meadow-footer" class="mrf-root"></footer>
  </body>
</html>
`;
}

function buildBlogIndex(posts) {
  const blogSchema = {
    "@context": "https://schema.org",
    "@type": "Blog",
    "@id": `${ORIGIN}/blog#blog`,
    name: "LogMem Blog",
    description: "Architecture notes on shared agent memory, MCP handoffs, and human approval gates from LogMem.",
    url: `${ORIGIN}/blog`,
    publisher: { "@id": `${ORIGIN}/#organization` },
    blogPost: posts.map((p) => ({
      "@type": "Article",
      headline: p.title,
      description: p.description,
      url: `${ORIGIN}/blog/${p.slug}`,
      datePublished: p.publishedAt,
      dateModified: p.updatedAt,
      author: { "@type": "Organization", name: p.author, url: `${ORIGIN}/` },
    })),
  };

  const cards = posts
    .map(
      (p) => `          <article class="lm-blog-card">
            <div class="lm-blog-meta">
              <span class="lm-blog-cat">${escapeHtml(p.category)}</span>
              <time datetime="${escapeHtml(p.publishedAt)}">${escapeHtml(formatDate(p.publishedAt))}</time>
              <span>${escapeHtml(p.readTime)}</span>
            </div>
            <h2><a href="/blog/${escapeHtml(p.slug)}">${escapeHtml(p.title)}</a></h2>
            <p>${escapeHtml(p.description)}</p>
            <a class="lm-blog-read" href="/blog/${escapeHtml(p.slug)}">Read article</a>
          </article>`
    )
    .join("\n");

  const bodyHtml = `        <section class="page-hero">
          <div class="lm-blog-eyebrow-row">
            <span class="page-eyebrow">Blog</span>
            <a class="lm-blog-rss" href="/rss.xml">RSS feed</a>
          </div>
          <h1>Notes on shared agent memory</h1>
          <p>Architecture notes on Who, Now, and Log memory, tracked handoffs, and human decision gates over MCP.</p>
        </section>
        <section class="lm-blog-list" aria-label="Blog articles">
${cards}
        </section>`;

  return pageShell({
    title: "LogMem Blog — Shared Agent Memory & MCP Coordination",
    description: "Architecture notes on shared agent memory, MCP handoffs, and human approval gates from LogMem.",
    canonicalPath: "/blog",
    ogType: "website",
    ogImage: DEFAULT_OG,
    jsonLdScripts: [blogSchema],
    bodyHtml,
  });
}

function buildPostPage(post, allPosts) {
  const canonical = `${ORIGIN}/blog/${post.slug}`;
  const articleSchema = {
    "@context": "https://schema.org",
    "@type": "Article",
    "@id": `${canonical}#article`,
    headline: post.title,
    description: post.description,
    url: canonical,
    image: `${ORIGIN}${post.ogImage}`,
    datePublished: post.publishedAt,
    dateModified: post.updatedAt,
    articleSection: post.category,
    keywords: post.tags.join(", "),
    inLanguage: "en-US",
    mainEntityOfPage: { "@type": "WebPage", "@id": canonical },
    author: { "@type": "Organization", name: post.author, url: `${ORIGIN}/` },
    publisher: { "@id": `${ORIGIN}/#organization` },
  };
  const breadcrumbSchema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: `${ORIGIN}/` },
      { "@type": "ListItem", position: 2, name: "Blog", item: `${ORIGIN}/blog` },
      { "@type": "ListItem", position: 3, name: post.title, item: canonical },
    ],
  };

  const related = allPosts.filter((p) => p.slug !== post.slug).slice(0, 2);
  const relatedHtml = related.length
    ? `\n        <section class="lm-blog-related" aria-label="More articles">\n          <h2>More from LogMem</h2>\n          <div class="lm-blog-list">\n${related
        .map(
          (r) =>
            `            <article class="lm-blog-card">\n              <div class="lm-blog-meta"><span class="lm-blog-cat">${escapeHtml(r.category)}</span><time datetime="${escapeHtml(r.publishedAt)}">${escapeHtml(formatDate(r.publishedAt))}</time></div>\n              <h3><a href="/blog/${escapeHtml(r.slug)}">${escapeHtml(r.title)}</a></h3>\n              <p>${escapeHtml(r.description)}</p>\n            </article>`
        )
        .join("\n")}\n          </div>\n        </section>`
    : "";

  const bodyHtml = `        <nav class="lm-blog-crumb" aria-label="Breadcrumb"><a href="/blog">Blog</a> <span aria-hidden="true">/</span> <span>${escapeHtml(post.category)}</span></nav>
        <section class="page-hero">
          <div class="lm-blog-meta">
            <span class="lm-blog-cat">${escapeHtml(post.category)}</span>
            <time datetime="${escapeHtml(post.publishedAt)}">${escapeHtml(formatDate(post.publishedAt))}</time>
            <span>${escapeHtml(post.readTime)}</span>
          </div>
          <h1>${escapeHtml(post.title)}</h1>
          <p>${escapeHtml(post.description)}</p>
        </section>
        <article class="prose lm-blog-article">
          ${post.html}
        </article>
        <aside class="lm-blog-cta">
          <div>
            <h2>Give your agents shared memory</h2>
            <p>Connect local stdio MCP or hosted OAuth in minutes and keep irreversible actions behind human decisions.</p>
          </div>
          <div class="lm-blog-cta-actions">
            <a class="lm-btn lm-btn--primary dark small" href="/start">Self-host free</a>
            <a class="lm-btn lm-btn--secondary dark small" href="/agents">Agent setup</a>
          </div>
        </aside>${relatedHtml}`;

  return pageShell({
    title: `${post.title} — LogMem Blog`,
    description: post.description,
    canonicalPath: `/blog/${post.slug}`,
    ogType: "article",
    ogImage: post.ogImage,
    publishedAt: post.publishedAt,
    updatedAt: post.updatedAt,
    jsonLdScripts: [articleSchema, breadcrumbSchema],
    bodyHtml,
  });
}

function buildRss(posts) {
  const lastBuild = posts[0]
    ? new Date(`${posts[0].updatedAt}T00:00:00Z`).toUTCString()
    : new Date().toUTCString();
  const items = posts
    .map((p) => {
      const link = `${ORIGIN}/blog/${p.slug}`;
      const pubDate = new Date(`${p.publishedAt}T00:00:00Z`).toUTCString();
      return `    <item>
      <title>${escapeXml(p.title)}</title>
      <link>${link}</link>
      <guid isPermaLink="true">${link}</guid>
      <pubDate>${pubDate}</pubDate>
      <category>${escapeXml(p.category)}</category>
      <description>${escapeXml(p.description)}</description>
    </item>`;
    })
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>LogMem Blog</title>
    <link>${ORIGIN}/blog</link>
    <description>Architecture notes on shared agent memory, MCP handoffs, and human approval gates from LogMem.</description>
    <language>en-us</language>
    <lastBuildDate>${lastBuild}</lastBuildDate>
    <atom:link href="${ORIGIN}/rss.xml" rel="self" type="application/rss+xml" />
${items}
  </channel>
</rss>
`;
}

const posts = loadPosts();
const outputs = new Map([
  [path.join(PUBLIC_DIR, "blog.html"), buildBlogIndex(posts)],
  [path.join(PUBLIC_DIR, "rss.xml"), buildRss(posts)],
]);
for (const post of posts) {
  outputs.set(path.join(BLOG_OUT_DIR, `${post.slug}.html`), buildPostPage(post, posts));
}

if (CHECK_ONLY) {
  const stale = [];
  for (const [filePath, expected] of outputs) {
    const actual = existsSync(filePath) ? readFileSync(filePath, "utf8") : null;
    if (actual !== expected) stale.push(path.relative(ROOT, filePath));
  }
  if (stale.length) {
    console.error(`Blog outputs out of sync: ${stale.join(", ")}. Run npm run blog:build.`);
    process.exit(1);
  }
  console.log(`blog:check passed (${posts.length} posts, ${outputs.size} outputs up to date)`);
} else {
  mkdirSync(BLOG_OUT_DIR, { recursive: true });
  for (const [filePath, content] of outputs) {
    writeFileSync(filePath, content, "utf8");
  }
  console.log(`blog:build generated ${outputs.size} files for ${posts.length} posts`);
}
