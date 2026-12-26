// layout.mjs — one branded shell for every LogMem email.
//
// Colors and type come from the landscape look in public/ds/tokens/logmem.css.
// Email clients do not read CSS variables or web fonts reliably, so the light
// values are inlined, every font has a system fallback, and the dark values sit
// in one style block for clients that honor it. The landscape itself is left out.
// No images: the mark is drawn with table cells, so nothing is blocked or
// fetched from our servers. Every value from a caller is escaped.
//
// A template passes blocks. renderEmail returns { html, text } with the same
// content in both, so the plain-text part is never an afterthought.

export const BRAND = Object.freeze({
  bg: "#EEF3F0", surface: "#FDFDFC", sunken: "#E2EAE6", border: "#D3DAD8",
  text: "#121A19", muted: "#46534F", subtle: "#5C6966",
  brand: "#0E6863", action: "#1E1E1E", onAction: "#FFFFFF", link: "#0B5E59", brandSubtle: "#DDF1EE",
  mark: "#121A19", markCarry: "#0E6863",
  dark: {
    bg: "#0C1211", surface: "#121A19", sunken: "#080D0C", border: "#2B3835",
    text: "#E9EEEC", muted: "#B3BEBA", subtle: "#97A4A0",
    brand: "#4FC3B8", action: "#E9EEEC", onAction: "#121A19", link: "#6FD2C7", brandSubtle: "#0F2D2A",
    mark: "#E9EEEC", markCarry: "#4FC3B8",
  },
});

const SANS = "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif";
const DISPLAY = "Newsreader, Georgia, 'Times New Roman', serif";
const WORDMARK = `'Schibsted Grotesk', ${SANS}`;
const SITE = "https://logmem.si";

export function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

/** Only https links leave a LogMem email. Anything else becomes the site root. */
export function safeUrl(url) {
  try {
    const u = new URL(String(url));
    return u.protocol === "https:" ? u.toString() : SITE;
  } catch {
    return SITE;
  }
}

// The LogMem symbol, drawn with table cells: three log lines, and a dot after the last one.
const cell = (width, height, color, cls, radius) => `<td class="${cls}" width="${width}" height="${height}" style="width:${width}px;height:${height}px;line-height:${height}px;font-size:0;background:${color};border-radius:${radius}px;">&nbsp;</td>`;
const row = (cells) => `<tr><td style="padding:0 0 3px 0;"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>${cells}</tr></table></td></tr>`;
const MARK = `<table role="presentation" cellpadding="0" cellspacing="0" border="0" aria-hidden="true">${row(cell(18, 4, BRAND.mark, "lm-mark", 1))}${row(cell(13, 4, BRAND.mark, "lm-mark", 1))}${row(`${cell(20, 4, BRAND.markCarry, "lm-mark-carry", 1)}<td width="3" style="width:3px;font-size:0;">&nbsp;</td>${cell(5, 4, BRAND.markCarry, "lm-mark-carry", 3)}`)}</table>`;

const P = `margin:0 0 16px 0;font-family:${SANS};font-size:16px;line-height:24px;color:${BRAND.text};`;

function blockHtml(b) {
  if (typeof b === "string") return `<p class="lm-text" style="${P}">${escapeHtml(b)}</p>`;
  if (b.type === "heading") return `<h2 class="lm-text" style="margin:28px 0 8px 0;font-family:${DISPLAY};font-size:22px;line-height:28px;font-weight:400;letter-spacing:-0.3px;color:${BRAND.text};">${escapeHtml(b.text)}</h2>`;
  if (b.type === "list") return `<ul class="lm-text" style="margin:0 0 16px 0;padding:0 0 0 20px;font-family:${SANS};font-size:16px;line-height:24px;color:${BRAND.text};">${b.items.map((i) => `<li style="margin:0 0 6px 0;">${escapeHtml(i)}</li>`).join("")}</ul>`;
  if (b.type === "note") return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 16px 0;"><tr><td class="lm-note" style="background:${BRAND.brandSubtle};border-radius:12px;padding:14px 18px;font-family:${SANS};font-size:15px;line-height:22px;color:${BRAND.text};">${escapeHtml(b.text)}</td></tr></table>`;
  if (b.type === "button") {
    const href = escapeHtml(safeUrl(b.url));
    return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 24px 0;"><tr><td class="lm-btn" style="background:${BRAND.action};border-radius:6px;"><a class="lm-btn-a" href="${href}" style="display:inline-block;padding:13px 22px;font-family:${SANS};font-size:16px;line-height:20px;font-weight:600;color:${BRAND.onAction};text-decoration:none;">${escapeHtml(b.label)}</a></td></tr></table><p class="lm-muted" style="margin:-12px 0 16px 0;font-family:${SANS};font-size:13px;line-height:20px;color:${BRAND.subtle};">Or open this link: <a class="lm-link" href="${href}" style="color:${BRAND.link};word-break:break-all;">${href}</a></p>`;
  }
  if (b.type === "signature") return `<p class="lm-text" style="margin:24px 0 0 0;font-family:${SANS};font-size:16px;line-height:24px;color:${BRAND.text};">${b.lines.map(escapeHtml).join("<br>")}</p>`;
  throw new Error(`unknown email block: ${b?.type}`);
}

function blockText(b) {
  if (typeof b === "string") return b;
  if (b.type === "heading") return b.text;
  if (b.type === "list") return b.items.map((i) => `- ${i}`).join("\n");
  if (b.type === "note") return b.text;
  if (b.type === "button") return `${b.label}: ${safeUrl(b.url)}`;
  if (b.type === "signature") return b.lines.join("\n");
  throw new Error(`unknown email block: ${b?.type}`);
}

/**
 * @param {object} o
 * @param {string} o.title      The heading inside the card.
 * @param {string} o.preheader  The preview line a mail client shows after the subject.
 * @param {Array}  o.blocks     Strings (paragraphs) or { type: heading|list|note|button|signature }.
 * @param {string} [o.footer]   Why the reader got this email.
 */
export function renderEmail({ title, preheader = "", blocks, footer = "You get this email because you have a LogMem account." }) {
  if (!title || !Array.isArray(blocks) || blocks.length === 0) throw new Error("an email needs a title and at least one block");
  const d = BRAND.dark;
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>${escapeHtml(title)}</title>
<style>
@media (prefers-color-scheme: dark) {
  .lm-bg { background: ${d.bg} !important; }
  .lm-card { background: ${d.surface} !important; border-color: ${d.border} !important; }
  .lm-text { color: ${d.text} !important; }
  .lm-muted { color: ${d.subtle} !important; }
  .lm-link { color: ${d.link} !important; }
  .lm-note { background: ${d.brandSubtle} !important; color: ${d.text} !important; }
  .lm-btn { background: ${d.action} !important; }
  .lm-btn-a { color: ${d.onAction} !important; }
  .lm-mark { background: ${d.mark} !important; }
  .lm-mark-carry { background: ${d.markCarry} !important; }
  .lm-rule { border-top-color: ${d.border} !important; }
}
@media (max-width: 620px) { .lm-pad { padding: 24px 20px !important; } }
</style>
</head>
<body class="lm-bg" style="margin:0;padding:0;background:${BRAND.bg};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(preheader)}</div>
<table role="presentation" class="lm-bg" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${BRAND.bg};">
<tr><td align="center" style="padding:32px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;">
<tr><td style="padding:0 0 20px 4px;">
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
<td style="vertical-align:middle;">${MARK}</td>
<td class="lm-text" style="vertical-align:middle;padding:0 0 3px 10px;font-family:${WORDMARK};font-size:20px;line-height:24px;font-weight:800;color:${BRAND.text};letter-spacing:-0.2px;">LogMem</td>
</tr></table>
</td></tr>
<tr><td class="lm-card lm-pad" style="background:${BRAND.surface};border:1px solid ${BRAND.sunken};border-radius:28px;box-shadow:0 30px 50px -40px rgba(8,30,27,0.45);padding:36px 40px;">
<h1 class="lm-text" style="margin:0 0 20px 0;font-family:${DISPLAY};font-size:32px;line-height:38px;font-weight:400;color:${BRAND.text};letter-spacing:-0.8px;">${escapeHtml(title)}</h1>
${blocks.map(blockHtml).join("\n")}
</td></tr>
<tr><td style="padding:20px 4px 0 4px;">
<p class="lm-muted" style="margin:0 0 6px 0;font-family:${SANS};font-size:13px;line-height:20px;color:${BRAND.subtle};">${escapeHtml(footer)}</p>
<p class="lm-muted" style="margin:0;font-family:${SANS};font-size:13px;line-height:20px;color:${BRAND.subtle};">LogMem is shared memory and signed decisions for agent teams. <a class="lm-link" href="${SITE}" style="color:${BRAND.link};">logmem.si</a> · <a class="lm-link" href="${SITE}/privacy" style="color:${BRAND.link};">Privacy</a> · <a class="lm-link" href="${SITE}/terms" style="color:${BRAND.link};">Terms</a></p>
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
  const text = [title, "", ...blocks.map(blockText).flatMap((t) => [t, ""]), "--", footer, `LogMem · ${SITE}`, ""].join("\n");
  return { html, text };
}
