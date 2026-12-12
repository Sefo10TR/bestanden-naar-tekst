// Echte browsertest: fictieve loonbrief door de app, niets mag ongemaskeerd uitkomen.
// Vooraf: py -3 -m http.server 8790 (in de app-map). Gebruik: node test/browser.mjs
import { chromium, devices } from "playwright";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";

const browser = await chromium.launch();
const ctx = await browser.newContext({ ...devices["iPhone 13"], defaultBrowserType: undefined });
const page = await ctx.newPage();
const BASIS = process.env.BASIS || "http://localhost:8790/";
const fouten = [], extern = [];
page.on("console", m => m.type() === "error" && fouten.push(m.text()));
page.on("pageerror", e => fouten.push(e.message));
page.on("request", r => { if (!r.url().startsWith(BASIS) && !r.url().startsWith("blob:") && !r.url().startsWith("data:")) extern.push(r.url()); });
await page.goto(BASIS);
await page.click("summary >> text=Namen");
await page.fill("#namen", "Jan Peeters");
const t0 = Date.now();
await page.setInputFiles("#bestand", fileURLToPath(new URL("fictieve-loonbrief.png", import.meta.url)));
await page.waitForSelector("#resultaat:not([hidden])", { timeout: 180000 });
const tekst = await page.inputValue("#tekst");
console.log(tekst + "\n---\n" + await page.textContent("#samenvatting") + `\n(${((Date.now() - t0) / 1000).toFixed(1)} s)`);
await page.screenshot({ path: fileURLToPath(new URL("scherm.png", import.meta.url)), fullPage: true });
for (const geheim of ["Peeters", "Kerkstraat", "85.07.30", "BE71"]) assert.ok(!tekst.includes(geheim), `niet afgedekt: ${geheim}`);
for (const moet of ["[NAAM_1]", "[IBAN_1]", "[INSZ_1]", "3.456,78", "2.312,58", "Bedrijfsvoorheffing"]) assert.ok(tekst.includes(moet), `ontbreekt: ${moet}`);
assert.deepEqual(extern, [], "verbinding naar buiten");
assert.deepEqual(fouten, [], "fouten in de console");
await browser.close();
console.log("OK: browsertest geslaagd");
