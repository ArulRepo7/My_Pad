// Render the editable brand mark into the sizes consumed by Expo and the web.
// Run from apps/client: node scripts/generate-brand.mjs
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const directory = new URL("../assets/brand/", import.meta.url);
const mark = (await readFile(new URL("mark.svg", directory), "utf8"))
  .replace(/<svg[^>]*>/, "")
  .replace("</svg>", "");
const plum = "#440844";
function svg({ rounded = false, adaptive = false } = {}) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 256 256">${adaptive ? "" : `<rect width="256" height="256" rx="${rounded ? 55 : 0}" fill="${plum}"/>`}<g${adaptive ? ' transform="translate(44.8 44.8) scale(.65)"' : ""}>${mark}</g></svg>`;
}
let browser;
try {
  browser = await chromium.launch({ headless: true });
} catch {
  browser = await chromium.launch({ channel: "msedge", headless: true });
}
try {
  const page = await browser.newPage({ deviceScaleFactor: 1 });
  for (const [name, size, options] of [
    ["icon", 1024, {}],
    ["adaptive-foreground", 1024, { adaptive: true }],
    ["logo", 256, { rounded: true }],
    ["favicon", 64, { rounded: true }],
  ]) {
    const source = svg(options);
    await writeFile(new URL(`${name}.svg`, directory), source);
    await page.setViewportSize({ width: size, height: size });
    await page.setContent(`<style>html,body{margin:0;background:transparent}svg{display:block;width:100vw;height:100vh}</style>${source}`);
    await page.screenshot({ path: fileURLToPath(new URL(`${name}.png`, directory)), omitBackground: true });
    console.log(`Rendered ${name}.png (${size} x ${size})`);
  }
} finally {
  await browser.close();
}
