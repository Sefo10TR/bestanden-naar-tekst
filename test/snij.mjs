// Bijsnijden: kader slepen, verkleinen tot max 1000 px, minder tokens, waarschuwing "niet afgedekt". Server op 8790.
import { chromium, devices } from "playwright";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
const K = createRequire(import.meta.url)("../kern.js");
assert.equal(K.tokensFoto(1659, 2212), 4740); // gsm-foto van Sefa (hoge resolutie, wordt verkleind)
assert.equal(K.tokensFoto(900, 697), 825);   // bijgesneden + verkleind: gemeten leesbaar
const b = await chromium.launch(), ctx = await b.newContext({ ...devices["iPhone 13"], defaultBrowserType: undefined }), p = await ctx.newPage(), fouten = [];
p.on("pageerror", e => fouten.push(e.message));
await p.goto("http://localhost:8790/");
await p.setInputFiles("#snijBestand", fileURLToPath(new URL("scherm.png", import.meta.url)));
await p.waitForSelector("#snijvak:not([hidden])");
await p.waitForFunction(() => document.querySelector("#snijFoto").complete && document.querySelector("#snijFoto").naturalWidth > 0);
await p.waitForTimeout(1500); const r = await p.locator("#snijveld").boundingBox();
await p.mouse.move(r.x + r.width * 0.1, r.y + r.height * 0.2); await p.mouse.down();
await p.mouse.move(r.x + r.width * 0.9, r.y + r.height * 0.5, { steps: 5 }); await p.mouse.up();
await p.click("#snijVolgende");
await p.waitForSelector("#resultaat:not([hidden])");
const maat = await p.$eval("#beelden img", i => new Promise(ok => i.complete ? ok([i.naturalWidth, i.naturalHeight]) : i.onload = () => ok([i.naturalWidth, i.naturalHeight])));
const sam = await p.textContent("#samenvatting");
console.log(maat, "\n" + sam);
assert.ok(Math.max(...maat) <= 1000, "niet verkleind");
assert.ok(/−\d+%/.test(sam), "geen besparing getoond");
assert.ok(!(await p.isHidden("#waarschuwing")), "waarschuwing 'niet afgedekt' ontbreekt");
assert.deepEqual(fouten, []);
await b.close();
console.log("OK: bijsnijden");
