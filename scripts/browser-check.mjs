/**
 * Cross-browser smoke check.
 *
 * Renders the niche picker and, once a sandbox exists, the demo page in real
 * WebKit (Safari) and Chromium, at desktop and iPhone sizes, and reports
 * console errors, horizontal overflow and whether the speech APIs exist.
 * Screenshots land in .browser-check/.
 *
 *   npm run check:browsers          (dev server must be on :3333)
 */
import { webkit, chromium, devices } from "playwright";
import { mkdirSync } from "node:fs";

const URL = process.env.CHECK_URL ?? "http://localhost:3333";
const OUT = ".browser-check";
mkdirSync(OUT, { recursive: true });

const results = [];

for (const [engine, launcher] of [["safari", webkit], ["chrome", chromium]]) {
  const browser = await launcher.launch();

  for (const [name, opts] of [
    ["desktop", { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 }],
    ["iphone", devices["iPhone 14 Pro"]],
  ]) {
    const ctx = await browser.newContext(opts);
    const page = await ctx.newPage();
    const errors = [];
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    page.on("pageerror", (e) => errors.push("pageerror: " + e.message));

    await page.goto(URL, { waitUntil: "load" });
    await page.waitForTimeout(2500);
    // Pick a niche and open the demo, the way a visitor would.
    await page.getByRole("radio").first().click();
    await page.getByRole("button", { name: "Pornește demo-ul" }).click();
    await page.waitForURL(/\/demo/, { timeout: 90_000 });
    await page.waitForTimeout(3000);

    const base = await page.evaluate(() => {
      const w = window;
      return {
        stt: !!(w.SpeechRecognition || w.webkitSpeechRecognition),
        tts: typeof speechSynthesis !== "undefined",
        canvases: document.querySelectorAll("canvas").length,
        overflowsX:
          document.documentElement.scrollWidth > window.innerWidth + 1,
      };
    });

    for (const tab of ["Scrie", "Sună", "Recenzie"]) {
      await page.getByRole("button", { name: tab, exact: true }).click();
      await page.waitForTimeout(800);
      await page.screenshot({ path: `${OUT}/${engine}-${name}-${tab}.png` });
    }

    results.push({ engine, name, ...base, errors: errors.slice(0, 5) });
    await ctx.close();
  }
  await browser.close();
}

console.table(results.map((r) => ({ ...r, errors: r.errors.length })));
const failed = results.filter((r) => r.overflowsX || r.errors.length);
if (failed.length) {
  console.error("\nFAILURES:", JSON.stringify(failed, null, 2));
  process.exit(1);
}
console.log("\nAll engines clean.");
