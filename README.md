# Bestanden naar tekst

Telefoon-app (iPhone en Android) om minder tokens te gebruiken in Claude:
- **Foto van een scherm bijsnijden**: kader rond de tabel, verkleind tot max 1000 px (bv. 4.740 → 825 tokens).
- **Papier scannen** en **bestand lezen** (pdf, Excel, Word, screenshot): wordt compacte tekst.
- **Tekst of Excel-cellen plakken**: wordt een compacte tabel.

**Alles gebeurt op het toestel.** Er wordt niets geüpload; de pagina mag volgens haar beveiligingsregel
(Content-Security-Policy) met geen enkele andere site verbinden.

Gebruik: open de site, kies een knop, daarna *Kopieer tekst* of *Deel naar Claude*.
Zet de app op je beginscherm (iPhone: Safari → Deel → Zet op beginscherm; Android: Chrome → ⋮ → App installeren).
Op Android kun je daarna ook vanuit Foto's of Bestanden *Delen → Naar tekst* kiezen.

Tests: `npm i`, `py -3 -m http.server 8790`, dan `npm test`.
Na een wijziging: verhoog `VERSIE` in `sw.js`.

Gebruikt: tesseract.js (Apache-2.0), pdf.js (Apache-2.0), SheetJS CE (Apache-2.0), mammoth (BSD-2).
