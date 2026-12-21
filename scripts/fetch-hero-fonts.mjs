// One-off: fetch the Google Fonts woff2 files the homepage hero needs and save
// them under public/ds/fonts, keeping only the latin subset. Prints the
// @font-face blocks to paste into the stylesheet.
import { writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";

const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const OUT = new URL("../public/ds/fonts/", import.meta.url);

const jobs = [
  { family: "Inter", css: "family=Inter:wght@400;500;600", file: "inter-latin-variable.woff2" },
  { family: "JetBrains Mono", css: "family=JetBrains+Mono:wght@400;500", file: "jetbrains-mono-latin-variable.woff2" },
  { family: "Newsreader", css: "family=Newsreader:opsz,wght@6..72,400..500", file: "newsreader-latin-variable.woff2" },
];

for (const job of jobs) {
  const url = `https://fonts.googleapis.com/css2?${job.css}&display=swap`;
  const css = await (await fetch(url, { headers: { "User-Agent": UA } })).text();
  const latin = css
    .split("/*")
    .map((b) => `/*${b}`)
    .filter((b) => b.startsWith("/* latin */"));
  if (!latin.length) throw new Error(`no latin block for ${job.family}`);
  const block = latin[0];
  const weight = (block.match(/font-weight:\s*([^;]+);/) || [])[1]?.trim() || "400";
  const src = (block.match(/src:\s*url\(([^)]+)\)/) || [])[1];
  if (!src) throw new Error(`no src for ${job.family}`);
  const data = Buffer.from(await (await fetch(src, { headers: { "User-Agent": UA } })).arrayBuffer());
  await writeFile(new URL(job.file, OUT), data);
  const sha = createHash("sha256").update(data).digest("hex").slice(0, 12);
  console.log(`@font-face { font-family: '${job.family}'; font-style: normal; font-weight: ${weight}; font-display: swap; src: url('../ds/fonts/${job.file}') format('woff2'); }  // ${data.length} bytes, sha ${sha}`);
}
