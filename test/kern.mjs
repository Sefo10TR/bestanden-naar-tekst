// Leeslogica zonder browser: regels, kolommen en twijfel. Gebruik: node test/kern.mjs
import { createRequire } from "node:module";
import assert from "node:assert/strict";
const K = createRequire(import.meta.url)("../kern.js");

// [regel, verwacht onzeker]; woordzekerheid 95 tenzij in CONF
const GEVALLEN = [
  ["Naam: Jan Peeters Functie: bediende", false],
  ["INSZ 85.07.30-033.61 Geboortedatum: 30/07/1985", false], // rijksregisternummer is geen fout getal
  ["BTW BE 0123.456.789", false],
  ["1010 Bruto loon 3.456,78", true],          // code met lage zekerheid
  ["/VAA Voordeel alle aard 9,792,17", true],  // getal past niet in de notatie
  ["[VAA Voordeel 120,00", true],              // vreemd eerste teken
  ["Netto te betalen 2.345,6", false],
  ["Datum 01/12/2026 Uren 152", false],
];
const CONF = { "1010": 70 };
const woorden = (r, y) => { let x = 0; return r.split(" ").map(t => { const w = { t, c: CONF[t] ?? 95, x, y, b: t.length * 10, h: 20 }; x += t.length * 10 + 10; return w; }); };
const alle = GEVALLEN.flatMap(([r], i) => woorden(r, i * 40));
K.bepaalNotatie(alle);
const uit = K.bouwRegels(alle).map(K.regelNaarTekst);
GEVALLEN.forEach(([r, o], i) => assert.deepEqual(uit[i], [r, o], `regel ${i + 1}`));

// kolommen: grote tussenruimte wordt ' | '
const kol = [{ t: "Bruto", c: 95, x: 0, y: 0, b: 50, h: 20 }, { t: "3.456,78", c: 95, x: 400, y: 0, b: 80, h: 20 }];
assert.deepEqual(K.regelNaarTekst(K.bouwRegels(kol)[0]), ["Bruto | 3.456,78", false]);

// Excel-blad: lege rijen/kolommen weg, | in een cel wordt /
assert.equal(K.bladNaarTekst([["Naam:", "Jan Peeters", "", null], [], ["", "", "", ""], ["VAA", "a|b", "", "120,00"]]), "Naam: | Jan Peeters\nVAA | a/b | 120,00");

// tokens per foto (Claude 4.7+/5.x)
assert.equal(K.tokensFoto(1659, 2212), 4740);
assert.equal(K.tokensFoto(900, 697), 825);
console.log("OK: leeslogica");
