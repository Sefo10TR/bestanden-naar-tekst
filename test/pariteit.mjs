// Vergelijkt kern.js met het Python-origineel op dezelfde gevallen. Gebruik: node test/pariteit.mjs
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";

const K = createRequire(import.meta.url)("../kern.js");
const hier = new URL(".", import.meta.url);
const g = JSON.parse(readFileSync(new URL("gevallen.json", hier), "utf8"));
const pyMap = process.env.PYMAP || "C:/Users/sefae/Documents/02. Claude/Loonfiches naar tekst";

const woorden = (regel, y) => { let x = 0; return regel.split(" ").map(t => { const w = { t, c: g.conf[t] ?? 95, x, y, b: t.length * 10, h: 20 }; x += t.length * 10 + 10; return w; }); };
const alle = g.regels.flatMap((r, i) => woorden(r, i * 40));
const lab = new K.Labels();
K.bepaalNotatie(alle);
const regels = K.bouwRegels(alle);
K.anonimiseerRegels(regels, K.laadNamen(g.namen.join("\n")), lab);
const js = { tekst: regels.map(K.regelNaarTekst), lab: lab.samenvatting() };

const py = JSON.parse(execFileSync("py", ["-3", fileURLToPath(new URL("pariteit.py", hier)), pyMap], { encoding: "utf8", env: { ...process.env, PYTHONIOENCODING: "utf-8" } }));
for (let i = 0; i < py.tekst.length; i++) assert.deepEqual(js.tekst[i], py.tekst[i], `regel ${i + 1}`);
assert.equal(js.lab, py.lab);
// harde eisen, los van Python: geen persoonsgegeven mag nog leesbaar zijn
const uit = js.tekst.map(x => x[0]).join("\n");
for (const geheim of ["Peeters", "Çelik", "BE71", "85.07.30", "85073003361", "jan.peeters@", "0123.456.789", "Kerkstraat", "Dupont"])
  assert.ok(!uit.includes(geheim), `niet afgedekt: ${geheim}`);
assert.ok(uit.includes("Evaline"), "Eva mag niet in Evaline afgedekt worden");
console.log(uit + "\n" + js.lab + "\nOK: JS = Python op " + py.tekst.length + " regels");

// documenten: cellen blijven cellen, gegevens weg
const lab2 = new K.Labels(), nm = K.laadNamen("Jan Peeters");
const blad = K.bladNaarTekst([["Naam:", "Jan Peeters", "", null], [], ["", "", "", ""], ["IBAN", "BE71 0961 2345 6769", "", ""], ["VAA", "a|b", "", "120,00"]], nm, lab2);
assert.equal(blad, "Naam: | [NAAM_1]\nIBAN | [IBAN_1]\nVAA | a/b | 120,00");
assert.deepEqual(K.anonimiseerCellen(["Mail jan.peeters@x.be nu"], nm, lab2), ["Mail [E-MAIL_1] nu"]);
console.log("OK: documenten");
