// "Plak tekst"-vak: Excel-cellen (tab) → compacte, geanonimiseerde tekst. Server op 8790.
import { chromium } from "playwright";
import assert from "node:assert/strict";
const b = await chromium.launch(), p = await b.newPage(), fouten = [];
p.on("pageerror", e => fouten.push(e.message));
await p.goto("http://localhost:8790/");
await p.click("summary >> text=Namen"); await p.fill("#namen", "Feng Yihao");
await p.click("summary >> text=plak tekst");
const geplakt = "Naam:\tFeng Yihao\t\nIBAN\tBE71 0961 2345 6769\t\nVAA per jaar\t394,88\t=C3*6/7\nAnnual gross salary\t0,00\t0,00\t0,00";
await p.fill("#plak", geplakt);
await p.click("#plakKnop");
await p.waitForSelector("#resultaat:not([hidden])", { timeout: 20000 });
const t = await p.inputValue("#tekst");
console.log(t + "\n---\n" + await p.textContent("#samenvatting"));
for (const g of ["Feng", "Yihao", "BE71"]) assert.ok(!t.includes(g), `niet afgedekt: ${g}`);
for (const m of ["Naam: | [NAAM_1]", "IBAN | [IBAN_1]", "VAA per jaar | 394,88 | =C3*6/7", "Annual gross salary | 0,00 | 0,00 | 0,00"]) assert.ok(t.includes(m), `ontbreekt: ${m}`);
assert.deepEqual(fouten, []);
await b.close(); console.log("OK: plak-tekst");
