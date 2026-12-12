# Bestanden naar tekst

Telefoon-app (iPhone en Android) die screenshots, pdf's, Excel- en Word-bestanden omzet naar compacte tekst
om in Claude te plakken: veel minder tokens dan een beeld of bestand. Persoonsgegevens (namen, IBAN, INSZ,
e-mail, btw, adres, geboortedatum) worden vervangen door labels zoals `[NAAM_1]`.

**Alles gebeurt op het toestel.** Er wordt niets geüpload; de pagina mag volgens haar beveiligingsregel
(Content-Security-Policy) met geen enkele andere site verbinden. De namenlijst blijft in de browser van je telefoon.

Gebruik: open de site, tik op *Kies bestanden*, daarna *Kopieer tekst* of *Deel naar Claude*.
Zet de app op je beginscherm (iPhone: Safari → Deel → Zet op beginscherm; Android: Chrome → ⋮ → App installeren).
Op Android kun je daarna ook vanuit Foto's of Bestanden *Delen → Naar tekst* kiezen.

Tests: `npm i`, `py -3 -m http.server 8790`, dan `npm test` en `node test/documenten.mjs`.
Na een wijziging: verhoog `VERSIE` in `sw.js`.

Gebruikt: tesseract.js (Apache-2.0), pdf.js (Apache-2.0), SheetJS CE (Apache-2.0), mammoth (BSD-2).
