// Excel en Word door de app (server: py -3 -m http.server 8790). Gebruik: node test/documenten.mjs
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
const pad = n => fileURLToPath(new URL(n, import.meta.url));
const browser = await chromium.launch(), page = await browser.newPage(), fouten = [];
page.on("pageerror", e => fouten.push(e.message));
page.on("console", m => m.type() === "error" && fouten.push(m.text()));
await page.goto("http://localhost:8790/");
await page.click("summary >> text=Namen"); await page.fill("#namen", "Jan Peeters");
await page.setInputFiles("#bestand", [pad("fictief.xlsx"), pad("fictief.docx")]);
await page.waitForSelector("#resultaat:not([hidden])", { timeout: 60000 });
const t = await page.inputValue("#tekst");
console.log(t + "\n---\n" + await page.textContent("#samenvatting"));
for (const g of ["Peeters", "BE71"]) assert.ok(!t.includes(g), `niet afgedekt: ${g}`);
for (const m of ["## blad: VAA wagen", "Cataloguswaarde | 45,000.00", "VAA per jaar | {=C3*6/7*0.94}", "/VAA | Voordeel alle aard | 120,00", "# Berekening VAA", "- Rekening [IBAN_1]"]) assert.ok(t.includes(m), `ontbreekt: ${m}`);
assert.ok(!t.includes("blad: Leeg"));
assert.deepEqual(fouten, []);
await browser.close(); console.log("OK: documenten in de browser");
