// Kernlogica, 1-op-1 overgezet uit loonfiche_naar_tekst.py (anonimiseren, regels, twijfel).
// Geen DOM: draait in de browser en in node (test.mjs vergelijkt met de Python-versie).
const Kern = (() => {
  const MIN_ZEKERHEID = 85;

  const PATRONEN = [
    ["E-MAIL", String.raw`[\w.+-]+@[\w-]+(?:\.[\w-]+)+`],
    ["IBAN", String.raw`\b[A-Z]{2}\d{2}(?:\s?[A-Z0-9]{4}){1,7}(?:\s?[A-Z0-9]{1,3})?\b`],
    ["INSZ", String.raw`\b\d{2}\.\d{2}\.\d{2}[-\s]?\d{3}[.\s]?\d{2}\b`],
    ["INSZ", String.raw`(?<![\d.,])\d{11}(?![\d.,])`],
    ["SSN", String.raw`\b\d{3}-\d{2}-\d{4}\b`],
    ["BTW", String.raw`\bBE\s?[01]\d{3}[.\s]?\d{3}[.\s]?\d{3}\b`],
  ];
  const LABELS = {
    "NAAM": [4, ["naam", "name", "nom", "nombre", "werknemer", "medewerker", "employee",
      "employé", "salarié", "travailleur", "arbeitnehmer", "trabajador",
      "voornaam", "prénom", "familienaam", "achternaam"]],
    "ADRES": [7, ["adres", "address", "adresse", "domicile", "woonplaats", "dirección"]],
    "GEB.DATUM": [3, ["geboortedatum", "geboren", "date de naissance", "naissance",
      "date of birth", "dob", "geburtsdatum"]],
    "ID": [2, ["personeelsnummer", "matricule", "employee id", "personnel number",
      "personalnummer", "werknemersnummer", "rijksregisternummer", "niss",
      "insz", "bsn", "ssn", "n° employé", "nº employé"]],
  };
  const REKENING_WOORDEN = new Set(["iban", "rekening", "rekeningnummer", "bankrekening", "compte",
    "compte bancaire", "account", "bank account", "konto", "cuenta", "bic"]);
  const ALLE_LABELS = new Set([...Object.values(LABELS).flatMap(([, l]) => l),
    "iban", "bic", "niss", "insz", "bsn", "tel", "e-mail", "email"]);

  const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const median = a => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  const stripR = (s, ch) => { let e = s.length; while (e && ch.includes(s[e - 1])) e--; return s.slice(0, e); };
  const strip = (s, ch) => { let b = 0; while (b < s.length && ch.includes(s[b])) b++; return stripR(s.slice(b), ch); };

  function laadNamen(tekst) {
    const namen = tekst.split(/\r?\n/).map(x => x.trim()).filter(x => x && !x.startsWith("#") && x.length >= 3);
    return namen.sort((a, b) => b.length - a.length);
  }

  // Zelfde waarde -> zelfde label over alle bestanden heen ([IBAN_1], ...).
  class Labels {
    constructor() { this.map = new Map(); this.teller = {}; }
    label(soort, waarde) {
      const k = soort + "\u0000" + waarde.replace(/[\s.\-:]/g, "").toLowerCase();
      if (!this.map.has(k)) {
        this.teller[soort] = (this.teller[soort] || 0) + 1;
        this.map.set(k, `[${soort}_${this.teller[soort]}]`);
      }
      return this.map.get(k);
    }
    samenvatting() {
      return Object.keys(this.teller).sort().map(s => `${s}: ${this.teller[s]}`).join(", ") || "niets herkend";
    }
  }

  // woorden = [{t}] -> [[indices], soort] van gevoelige reeksen
  function gevoeligeWoorden(woorden, namen) {
    let tekst = "";
    const spans = [];
    woorden.forEach((w, i) => {
      if (tekst) tekst += " ";
      spans.push([tekst.length, tekst.length + w.t.length, i]);
      tekst += w.t;
    });
    const res = [];
    for (const naam of namen) {
      const re = new RegExp(`(?<![\\p{L}\\p{N}_])${esc(naam)}(?![\\p{L}\\p{N}_])`, "giu");
      for (const m of tekst.matchAll(re)) res.push([m.index, m.index + m[0].length, "NAAM"]);
    }
    for (const [soort, p] of PATRONEN)
      for (const m of tekst.matchAll(new RegExp(p, "g"))) res.push([m.index, m.index + m[0].length, soort]);
    res.sort((a, b) => a[0] - b[0] || (b[1] - b[0]) - (a[1] - a[0]));
    const uit = [], bezet = new Set();
    for (const [s, e, soort] of res) {
      const idx = spans.filter(([a, b]) => a < e && b > s).map(x => x[2]);
      if (idx.length && !idx.some(i => bezet.has(i))) {
        uit.push([idx, soort]);
        idx.forEach(i => bezet.add(i));
      }
    }
    const laag = woorden.map(w => w.t.toLowerCase());
    for (const [soort, [maxw, labelsArr]] of Object.entries(LABELS)) {
      const labels = new Set(labelsArr);
      for (let i = 0; i < woorden.length; i++) {
        for (const lengte of [1, 2, 3]) {
          const stuk = laag.slice(i, i + lengte);
          if (stuk.length < lengte) continue;
          const label = stripR(stuk.join(" "), ":").trim();
          let einde = i + lengte, dp = stuk[stuk.length - 1].endsWith(":");
          if (!dp && einde < laag.length && laag[einde] === ":") { dp = true; einde++; }
          if (dp && labels.has(label)) {
            const idx = [];
            for (let j = einde; j < Math.min(einde + maxw, woorden.length); j++) {
              if (bezet.has(j) || ALLE_LABELS.has(stripR(laag[j], ":")) || (idx.length && laag[j].endsWith(":"))) break;
              if (woorden[j].t !== ":") idx.push(j);
            }
            if (idx.length) { uit.push([idx, soort]); idx.forEach(j => bezet.add(j)); }
          }
        }
      }
    }
    // rekeningnummer na een sleutelwoord, ook zonder dubbelpunt
    laag.forEach((t, i) => {
      if (!REKENING_WOORDEN.has(stripR(t, ":"))) return;
      const idx = [];
      for (let j = i + 1; j < Math.min(i + 9, woorden.length); j++) {
        if (bezet.has(j) || !/^[:.]?[A-Za-z0-9]{2,4}[.,:]?$/.test(woorden[j].t)) break;
        if (woorden[j].t !== ":" && woorden[j].t !== ".") idx.push(j);
      }
      if (idx.length && idx.some(j => /\d/.test(woorden[j].t))) { uit.push([idx, "IBAN"]); idx.forEach(j => bezet.add(j)); }
    });
    return uit;
  }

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
      const t = w.label || w.t;
      if (!w.label) {
        if (GETAL.test(w.t) && (w.c < MIN_ZEKERHEID || verdachtGetal(w.t))) onzeker = true;
        else if (i === 0 && (w.c < MIN_ZEKERHEID || /^[\[\]|{}()]/.test(w.t))) onzeker = true;
      }
      if (w.label_vervolg) return;
      huidig.push(t);
    });
    delen.push(huidig.join(" "));
    return [delen.filter(Boolean).join(" | "), onzeker];
  }

  function anonimiseerRegels(regels, namen, lab) {
    for (const r of regels)
      for (const [idx, soort] of gevoeligeWoorden(r.w, namen)) {
        const label = lab.label(soort, idx.map(i => r.w[i].t).join(" "));
        idx.forEach((i, n) => {
          r.w[i].zwart = true;
          if (n === 0) r.w[i].label = label; else r.w[i].label_vervolg = true;
        });
      }
  }

  // Voor documenten zonder coördinaten (Excel-rij, Word-alinea): cellen blijven cellen.
  function anonimiseerCellen(cellen, namen, lab) {
    const woorden = [];
    cellen.forEach((c, ci) => String(c).split(/\s+/).filter(Boolean).forEach(t => woorden.push({ t, ci })));
    const weg = new Map();
    for (const [idx, soort] of gevoeligeWoorden(woorden, namen)) {
      const label = lab.label(soort, idx.map(i => woorden[i].t).join(" "));
      idx.forEach((i, n) => weg.set(i, n === 0 ? label : null));
    }
    if (!weg.size) return cellen.map(String);
    const uit = cellen.map(() => []);
    woorden.forEach((w, i) => { const v = weg.has(i) ? weg.get(i) : w.t; if (v !== null) uit[w.ci].push(v); });
    return uit.map(x => x.join(" "));
  }

  // Excel-blad (array van rijen) -> compacte tekst: lege rijen/kolommen weg, cellen met ' | '.
  function bladNaarTekst(rijen, namen, lab) {
    rijen = rijen.map(r => r.map(c => String(c ?? "").replace(/\s+/g, " ").replace(/\|/g, "/").trim()));
    rijen = rijen.filter(r => r.some(Boolean));
    const breedte = Math.max(0, ...rijen.map(r => r.length));
    const kolommen = [...Array(breedte).keys()].filter(k => rijen.some(r => r[k]));
    return rijen.map(r => {
      const cellen = anonimiseerCellen(kolommen.map(k => r[k] || ""), namen, lab);
      while (cellen.length && !cellen.at(-1)) cellen.pop();
      return cellen.join(" | ");
    }).join("\n");
  }

  const tokensTekst = t => Math.round(t.length / 3.5);
  function tokensBeeld(b, h) {
    const f = Math.min(1, 1568 / Math.max(b, h), Math.sqrt(1150000 / (b * h)));
    return [Math.round(b * f * h * f / 750), Math.max(1, Math.round(b * f)), Math.max(1, Math.round(h * f))];
  }

  // Claude 4.7+/5.x (hoge resolutie): blokjes van 28x28 px, lange zijde max 2576, max 4784 blokjes; groter wordt verkleind.
  function tokensFoto(b, h) {
    const p = f => Math.ceil(b * f / 28) * Math.ceil(h * f / 28);
    let f = Math.min(1, 2576 / Math.max(b, h));
    while (p(f) > 4784) f *= 0.99;
    return p(f);
  }

  return { MIN_ZEKERHEID, median, laadNamen, Labels, gevoeligeWoorden, bepaalNotatie, verdachtGetal,
    bouwRegels, regelNaarTekst, anonimiseerRegels, anonimiseerCellen, bladNaarTekst, tokensTekst, tokensBeeld, tokensFoto };
})();
if (typeof module !== "undefined") module.exports = Kern;
