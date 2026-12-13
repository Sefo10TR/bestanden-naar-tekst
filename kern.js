// Kernlogica (regels, kolommen, twijfel), oorspronkelijk uit loonfiche_naar_tekst.py.
// Geen DOM: draait in de browser en in node (test/kern.mjs).
const Kern = (() => {
  const MIN_ZEKERHEID = 85;

  const median = a => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  const strip = (s, ch) => { let b = 0, e = s.length; while (b < e && ch.includes(s[b])) b++; while (e > b && ch.includes(s[e - 1])) e--; return s.slice(b, e); };

  // ------------------------------------------------------------ getallen
  const GETAL = /\d/;
  const BE_GETAL = /^[-(]?\d{1,3}(?:\.\d{3})*,\d{1,4}[-)%]?$/;
  const EN_GETAL = /^[-(]?\d{1,3}(?:,\d{3})*\.\d{1,4}[-)%]?$/;
  let stijl = "BE";

  function bepaalNotatie(woorden) {
    const be = woorden.filter(w => BE_GETAL.test(w.t)).length;
    const en = woorden.filter(w => EN_GETAL.test(w.t)).length;
    stijl = be >= en ? "BE" : "EN";
  }

  // Getal met decimalen dat niet in de notatie van het document past (bv. 9,792,17).
  function verdachtGetal(t) {
    t = strip(t, ":;");
    if (!/\d[.,]\d/.test(t) || /[A-Za-z/]/.test(t)) return false;
    if (/^\d{1,2}[./-]\d{1,2}[./-]\d{2,4}$/.test(t)) return false; // datum
    if (/^\d{2}\.\d{2}\.\d{2}[-.]?\d{3}\.?\d{2}$|^\d{4}\.\d{3}\.\d{3}$/.test(t)) return false; // rijksregister- of ondernemingsnummer
    const goed = stijl === "BE" ? BE_GETAL : EN_GETAL;
    if (goed.test(t) || /^-?\d+[-%]?$/.test(t)) return false;
    return true;
  }

  // ------------------------------------------------------------ regels
  // Groepeer woorden op dezelfde visuele regel, ook over kolommen heen.
  function bouwRegels(woorden) {
    woorden = [...woorden].sort((a, b) => (a.y + a.h / 2) - (b.y + b.h / 2));
    const regels = [];
    for (const w of woorden) {
      const mid = w.y + w.h / 2;
      const r = regels.find(r => Math.abs(r.mid - mid) < 0.55 * Math.max(r.h, w.h));
      if (r) {
        r.w.push(w);
        r.mid = (r.mid * (r.w.length - 1) + mid) / r.w.length;
        r.h = Math.max(r.h, w.h);
      } else regels.push({ mid, h: w.h, w: [w] });
    }
    for (const r of regels) r.w.sort((a, b) => a.x - b.x);
    regels.sort((a, b) => a.mid - b.mid);
    return regels;
  }

  // Woorden samenvoegen; grote tussenruimte = nieuwe kolom ' | '.
  function regelNaarTekst(r) {
    const woorden = r.w;
    const bt = median(woorden.map(w => w.b / Math.max(1, w.t.length)));
    const delen = [];
    let huidig = [], onzeker = false;
    woorden.forEach((w, i) => {
      if (i && w.x - (woorden[i - 1].x + woorden[i - 1].b) > 2.5 * bt) { delen.push(huidig.join(" ")); huidig = []; }
      if (GETAL.test(w.t) && (w.c < MIN_ZEKERHEID || verdachtGetal(w.t))) onzeker = true;
      else if (i === 0 && (w.c < MIN_ZEKERHEID || /^[\[\]|{}()]/.test(w.t))) onzeker = true;
      huidig.push(w.t);
    });
    delen.push(huidig.join(" "));
    return [delen.filter(Boolean).join(" | "), onzeker];
  }

  // Excel-blad (array van rijen) -> compacte tekst: lege rijen/kolommen weg, cellen met ' | '.
  function bladNaarTekst(rijen) {
    rijen = rijen.map(r => r.map(c => String(c ?? "").replace(/\s+/g, " ").replace(/\|/g, "/").trim())).filter(r => r.some(Boolean));
    const breedte = Math.max(0, ...rijen.map(r => r.length));
    const kolommen = [...Array(breedte).keys()].filter(k => rijen.some(r => r[k]));
    return rijen.map(r => {
      const cellen = kolommen.map(k => r[k] || "");
      while (cellen.length && !cellen.at(-1)) cellen.pop();
      return cellen.join(" | ");
    }).join("\n");
  }

  const tokensTekst = t => Math.round(t.length / 3.5);
  // Claude 4.7+/5.x (hoge resolutie): blokjes van 28x28 px, lange zijde max 2576, max 4784 blokjes; groter wordt verkleind.
  function tokensFoto(b, h) {
    const p = f => Math.ceil(b * f / 28) * Math.ceil(h * f / 28);
    let f = Math.min(1, 2576 / Math.max(b, h));
    while (p(f) > 4784) f *= 0.99;
    return p(f);
  }

  return { MIN_ZEKERHEID, median, bepaalNotatie, verdachtGetal, bouwRegels, regelNaarTekst, bladNaarTekst, tokensTekst, tokensFoto };
})();
if (typeof module !== "undefined") module.exports = Kern;
