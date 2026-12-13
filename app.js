// Loonfiches naar tekst - telefoonversie. Alles gebeurt op het toestel: geen upload, geen server.
const K = Kern;
const $ = s => document.querySelector(s);
const abs = p => new URL(p, location.href).href;
const MIN_WOORDEN = 12, MIN_GEM_ZEKERHEID = 70;

let lab = new K.Labels();
let resultaat = { tekst: "", beelden: [] };
let ocr = null;

// ------------------------------------------------------------ namenlijst (enkel op dit toestel)
const namenVeld = $("#namen");
namenVeld.value = localStorage.getItem("namen") || "";
namenVeld.addEventListener("input", () => localStorage.setItem("namen", namenVeld.value));
const namen = () => K.laadNamen(namenVeld.value);

// ------------------------------------------------------------ voortgang
function meld(t) { $("#status").textContent = t; }

async function ocrWorker() {
  if (!ocr) {
    meld("Leesmodule laden (eerste keer even geduld)…");
    ocr = await Tesseract.createWorker(["nld", "fra", "eng"], 1, {
      workerPath: abs("vendor/worker.min.js"),
      corePath: abs("vendor/core/"),
      langPath: abs("vendor/lang"),
      gzip: true,
    });
    await ocr.setParameters({ tessedit_pageseg_mode: "6", preserve_interword_spaces: "1" });
  }
  return ocr;
}

// ------------------------------------------------------------ beeld
function canvasVan(bron, b = bron.width, h = bron.height) {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(b));
  c.height = Math.max(1, Math.round(h));
  const x = c.getContext("2d", { willReadFrequently: true });
  x.fillStyle = "#fff"; // transparante PNG's worden anders zwart
  x.fillRect(0, 0, c.width, c.height);
  x.imageSmoothingQuality = "high";
  x.drawImage(bron, 0, 0, c.width, c.height);
  return c;
}

// Grijswaarden met donkere tekst op lichte achtergrond (ook bij donkere modus), met autocontrast.
function lichteGrijs(c) {
  const g = canvasVan(c), x = g.getContext("2d"), d = x.getImageData(0, 0, g.width, g.height), p = d.data;
  let lo = 255, hi = 0, som = 0;
  for (let i = 0; i < p.length; i += 4) {
    const v = (p[i] * 299 + p[i + 1] * 587 + p[i + 2] * 114) / 1000;
    p[i] = v; if (v < lo) lo = v; if (v > hi) hi = v;
  }
  const f = hi > lo ? 255 / (hi - lo) : 1;
  for (let i = 0; i < p.length; i += 4) { const v = (p[i] - lo) * f; p[i] = v; som += v; }
  const donker = som / (p.length / 4) < 110;
  for (let i = 0; i < p.length; i += 4) { const v = donker ? 255 - p[i] : p[i]; p[i] = p[i + 1] = p[i + 2] = v; p[i + 3] = 255; }
  x.putImageData(d, 0, 0);
  return g;
}

// Effen randen rond een screenshot wegknippen.
function randenWeg(c) {
  const x = c.getContext("2d"), { data: p } = x.getImageData(0, 0, c.width, c.height);
  const grijs = i => (p[i] * 299 + p[i + 1] * 587 + p[i + 2] * 114) / 1000, hoek = grijs(0);
  let x0 = c.width, y0 = c.height, x1 = -1, y1 = -1;
  for (let y = 0; y < c.height; y++) for (let xx = 0; xx < c.width; xx++)
    if (Math.abs(grijs((y * c.width + xx) * 4) - hoek) > 25) { if (xx < x0) x0 = xx; if (xx > x1) x1 = xx; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) return c;
  const m = Math.max(12, Math.round(0.01 * Math.max(c.width, c.height)));
  x0 = Math.max(0, x0 - m); y0 = Math.max(0, y0 - m); x1 = Math.min(c.width, x1 + 1 + m); y1 = Math.min(c.height, y1 + 1 + m);
  if ((x1 - x0) * (y1 - y0) >= 0.97 * c.width * c.height) return c;
  return knip(c, x0, y0, x1, y1);
}

function knip(c, x0, y0, x1, y1) {
  const n = document.createElement("canvas");
  n.width = Math.max(1, x1 - x0); n.height = Math.max(1, y1 - y0);
  n.getContext("2d").drawImage(c, x0, y0, n.width, n.height, 0, 0, n.width, n.height);
  return n;
}

async function leesWoorden(c, schaal) {
  const w = await ocrWorker();
  const { data } = await w.recognize(c, {}, { blocks: true });
  const uit = [];
  for (const bl of data.blocks || []) for (const pa of bl.paragraphs) for (const li of pa.lines) for (const wo of li.words) {
    const t = wo.text.trim(), conf = wo.confidence;
    if (t && conf >= 0 && !(conf < 40 && t.length <= 2))
      uit.push({ t, c: conf, x: wo.bbox.x0 / schaal, y: wo.bbox.y0 / schaal, b: (wo.bbox.x1 - wo.bbox.x0) / schaal, h: (wo.bbox.y1 - wo.bbox.y0) / schaal });
  }
  return uit;
}

// OCR met woordkaders en zekerheid; tekst wordt eerst op ca. 30 px hoogte gebracht.
async function ocrWoorden(c) {
  let grijs = lichteGrijs(c), verklein = Math.min(1, 5000 / Math.max(grijs.width, grijs.height));
  if (verklein < 1) grijs = canvasVan(grijs, grijs.width * verklein, grijs.height * verklein);
  let woorden = await leesWoorden(grijs, verklein);
  const hoogtes = woorden.filter(w => w.c > 50).map(w => w.h * verklein);
  // ook op een gsm snel genoeg: hooguit ca. 8 MP lezen
  const f = hoogtes.length ? Math.max(1, Math.min(4, 30 / K.median(hoogtes), Math.sqrt(8e6 / (grijs.width * grijs.height)))) : 1;
  if (f > 1.15) woorden = await leesWoorden(canvasVan(grijs, grijs.width * f, grijs.height * f), f * verklein);
  return woorden;
}

// Lees de code in de eerste kolom opnieuw, uitvergroot, als enkele regel. Verschil = twijfel.
async function herleesCodes(c, regels) {
  const kandidaten = regels.map(r => r.w[0]).filter(w => !w.zwart && (/\d/.test(w.t) || "/[{|(".includes(w.t[0])));
  if (!kandidaten.length) return;
  const norm = t => t.toUpperCase().replace(/O/g, "0").replace(/^[.:;]+|[.:;]+$/g, "");
  const ocrW = await ocrWorker();
  await ocrW.setParameters({ tessedit_pageseg_mode: "7" });
  try {
    for (const w of kandidaten) {
      const p = Math.round(w.h * 0.5);
      const stuk = knip(c, Math.max(0, Math.round(w.x) - p), Math.max(0, Math.round(w.y) - p), Math.min(c.width, Math.round(w.x + w.b) + p), Math.min(c.height, Math.round(w.y + w.h) + p));
      const f = Math.max(0.25, Math.min(4, 40 / Math.max(1, w.h)));
      const groot = lichteGrijs(canvasVan(stuk, stuk.width * f, stuk.height * f));
      const rand = canvasVan(groot, groot.width + 2 * p * f, groot.height + 2 * p * f); // witte rand rond het woord
      rand.getContext("2d").fillRect(0, 0, rand.width, rand.height);
      rand.getContext("2d").drawImage(groot, p * f, p * f);
      const { data } = await ocrW.recognize(rand);
      if (norm(data.text.trim()) !== norm(w.t)) w.c = Math.min(w.c, K.MIN_ZEKERHEID - 1);
    }
  } finally {
    await ocrW.setParameters({ tessedit_pageseg_mode: "6" });
  }
}

// Knip een beeld tot de zone met goed gelezen tekst (bureau, rand, taakbalk weg).
function knipTotTekst(c, woorden) {
  const goed = woorden.filter(w => w.c >= 60);
  if (goed.length < 5) return c;
  const m = 2 * K.median(goed.map(w => w.h));
  const x0 = Math.max(0, Math.min(...goed.map(w => w.x)) - m), y0 = Math.max(0, Math.min(...goed.map(w => w.y)) - m);
  const x1 = Math.min(c.width, Math.max(...goed.map(w => w.x + w.b)) + m), y1 = Math.min(c.height, Math.max(...goed.map(w => w.y + w.h)) + m);
  return (x1 - x0) * (y1 - y0) < 0.9 * c.width * c.height ? knip(c, Math.round(x0), Math.round(y0), Math.round(x1), Math.round(y1)) : c;
}

function zwartTekenen(c, regels) {
  const x = c.getContext("2d");
  for (const r of regels) {
    const groepen = [];
    for (const w of r.w) if (w.zwart) {
      if (w.label) groepen.push([w.label, [w]]); else if (groepen.length) groepen.at(-1)[1].push(w);
    }
    for (const [label, ws] of groepen) {
      const k = [Math.min(...ws.map(w => w.x)) - 3, Math.min(...ws.map(w => w.y)) - 3,
        Math.max(...ws.map(w => w.x + w.b)) + 3, Math.max(...ws.map(w => w.y + w.h)) + 3];
      x.fillStyle = "#000"; x.fillRect(k[0], k[1], k[2] - k[0], k[3] - k[1]);
      const h = k[3] - k[1], soort = label.slice(1, -1).replace(/_\d+$/, "");
      x.font = `bold ${Math.max(8, Math.round(h * 0.7))}px Arial, sans-serif`;
      if (h >= 9 && x.measureText(soort).width < k[2] - k[0] - 4) {
        x.fillStyle = "#fff"; x.textBaseline = "top"; x.fillText(soort, k[0] + 3, k[1] + h * 0.12);
      }
    }
  }
}

// Verkleind tot de maat die Claude toch zou gebruiken.
async function alsPng(c, naam) {
  const [tok, b, h] = K.tokensBeeld(c.width, c.height);
  const k = b !== c.width ? canvasVan(c, b, h) : c;
  const blob = await new Promise(r => k.toBlob(r, "image/png"));
  return { bestand: new File([blob], naam, { type: "image/png" }), url: URL.createObjectURL(blob), tokens: tok };
}

// Enkel de twijfelregels, onder elkaar, met regelnummer.
function controlebeeld(c, onzeker) {
  const stroken = onzeker.map(([nr, r]) => {
    const y0 = Math.max(0, Math.round(r.mid - r.h * 0.9)), y1 = Math.min(c.height, Math.round(r.mid + r.h * 0.9));
    const x0 = Math.max(0, Math.round(Math.min(...r.w.map(w => w.x)) - 10)), x1 = Math.min(c.width, Math.round(Math.max(...r.w.map(w => w.x + w.b)) + 10));
    return [nr, knip(c, x0, y0, x1, y1)];
  });
  const marge = 70, blad = document.createElement("canvas");
  blad.width = Math.max(...stroken.map(([, s]) => s.width)) + marge;
  blad.height = stroken.reduce((n, [, s]) => n + s.height + 6, 0);
  const x = blad.getContext("2d");
  x.fillStyle = "#fff"; x.fillRect(0, 0, blad.width, blad.height);
  x.font = "16px Arial, sans-serif"; x.fillStyle = "#d00"; x.textBaseline = "middle";
  let y = 0;
  for (const [nr, s] of stroken) { x.drawImage(s, marge, y); x.fillText(`r${nr}`, 4, y + s.height / 2); y += s.height + 6; }
  return blad;
}

// Geeft { md | null, beelden: [], voor, na }
async function verwerkBeeld(naam, bron, stam) {
  let c = canvasVan(bron);
  const voor = K.tokensBeeld(c.width, c.height)[0];
  // shortcut: geen rechtzetten/scheefstand (screenshots staan recht); toevoegen als gsm-foto's van papier vaak mislukken
  c = randenWeg(c);
  // shortcut: verlichting wegdelen voor gsm-foto's van een scherm getest op 17 echte foto's: geen winst, wel 3x trager
  const woorden = await ocrWoorden(c);
  const gem = woorden.length ? woorden.reduce((s, w) => s + w.c, 0) / woorden.length : 0;
  K.bepaalNotatie(woorden);
  const regels = woorden.length ? K.bouwRegels(woorden) : [];
  K.anonimiseerRegels(regels, namen(), lab);
  await herleesCodes(c, regels);
  zwartTekenen(c, regels);
  const alsBeeld = async uitleg => {
    const png = await alsPng(knipTotTekst(c, woorden), `${stam}_klein.png`);
    return { md: null, beelden: [png], voor, na: png.tokens, uitleg };
  };

  if (woorden.length < MIN_WOORDEN || gem < MIN_GEM_ZEKERHEID)
    return alsBeeld(`weinig of onduidelijke tekst (zekerheid ${Math.round(gem)}%): opgeschoond beeld`);
  const lijnen = [], onzeker = [];
  regels.forEach((r, i) => {
    const nr = i + 1;
    let [t, twijfel] = K.regelNaarTekst(r);
    if (twijfel) { onzeker.push([nr, r]); t += "  (?)"; }
    lijnen.push(twijfel ? `r${nr}: ${t}` : t);
  });
  let md = `### ${naam}\n` + lijnen.join("\n"), na = K.tokensTekst(md);
  const beelden = [];
  if (onzeker.length) {
    const png = await alsPng(controlebeeld(c, onzeker), `${stam}_controle.png`);
    beelden.push(png); na += png.tokens;
    md += `\n(?) = onzeker gelezen. Gebruik voor deze regels het controlebeeld ${png.bestand.name} (r${onzeker.map(([n]) => n).join(", r")}); het beeld primeert op de tekst.`;
    // tekst + controlebeeld duurder dan het beeld zelf: dan is het beeld goedkoper en betrouwbaarder
    if (na >= voor * 0.9) return alsBeeld(`${onzeker.length} van ${regels.length} regels onzeker: opgeschoond beeld is goedkoper`);
  }
  return { md, beelden, voor, na, uitleg: `${regels.length} regels, zekerheid ${Math.round(gem)}%` + (onzeker.length ? `, ${onzeker.length} twijfelregel(s)` : "") };
}

// ------------------------------------------------------------ pdf
let pdfjs = null;
async function verwerkPdf(bestand) {
  pdfjs ||= await import(abs("vendor/pdf.min.mjs"));
  pdfjs.GlobalWorkerOptions.workerSrc = abs("vendor/pdf.worker.min.mjs");
  let pdf;
  try { pdf = await pdfjs.getDocument({ data: await bestand.arrayBuffer(), isEvalSupported: false }).promise; }
  catch (e) { throw new Error(e?.name === "PasswordException" ? "pdf is beveiligd met een wachtwoord" : "pdf is beschadigd of geen echte pdf"); }
  const n = pdf.numPages, paginas = [];
  for (let i = 1; i <= n; i++) {
    const p = await pdf.getPage(i), vp = p.getViewport({ scale: 1 }), tc = await p.getTextContent();
    const woorden = [];
    for (const it of tc.items) { // tekstblokken opsplitsen in woorden, breedte naar rato
      if (!it.str?.trim()) continue;
      const h = Math.hypot(it.transform[2], it.transform[3]) || it.height, top = vp.height - it.transform[5] - h;
      const perTeken = it.width / Math.max(1, it.str.length);
      for (const m of it.str.matchAll(/\S+/g))
        woorden.push({ t: m[0], c: 100, x: it.transform[4] + m.index * perTeken, y: top, b: m[0].length * perTeken, h });
    }
    paginas.push({ p, vp, regels: K.bouwRegels(woorden) });
  }
  // kop- en voetregels die op de meeste pagina's terugkomen maar 1 keer tonen
  const teller = {};
  for (const { vp, regels } of paginas) for (const r of regels) {
    const tekst = r.w.map(w => w.t).join(" ");
    if ((r.mid < 0.10 * vp.height || r.mid > 0.93 * vp.height) && !/\d[.,]\d/.test(tekst)) teller[tekst] = (teller[tekst] || 0) + 1;
  }
  const herhaald = new Set(Object.keys(teller).filter(k => n >= 3 && teller[k] >= 0.5 * n)), gezien = new Set();
  const delen = [], beelden = [];
  let voor = 0, na = 0;
  for (const [i, { p, regels }] of paginas.entries()) {
    meld(`${bestand.name}: pagina ${i + 1}/${n}`);
    voor += 2000;
    if (regels.length < 3) { // gescande pagina -> OCR
      const vp2 = p.getViewport({ scale: 200 / 72 }), c = document.createElement("canvas");
      c.width = vp2.width; c.height = vp2.height;
      await p.render({ canvasContext: c.getContext("2d"), viewport: vp2 }).promise;
      const r = await verwerkBeeld(`${bestand.name} p${i + 1}`, c, `${stam(bestand)}_p${i + 1}`);
      if (r.md) delen.push(r.md);
      beelden.push(...r.beelden); na += r.na;
      continue;
    }
    K.bepaalNotatie(regels.flatMap(r => r.w));
    K.anonimiseerRegels(regels, namen(), lab);
    const lijnen = [];
    for (const r of regels) {
      const sleutel = r.w.map(w => w.t).join(" ");
      if (herhaald.has(sleutel)) { if (gezien.has(sleutel)) continue; gezien.add(sleutel); }
      lijnen.push(K.regelNaarTekst(r)[0]);
    }
    const stuk = `### ${bestand.name} - pagina ${i + 1}\n` + lijnen.join("\n");
    delen.push(stuk); na += K.tokensTekst(stuk);
  }
  return { md: delen.join("\n\n") || null, beelden, voor, na, uitleg: `${n} pagina('s)` + (herhaald.size ? `, ${herhaald.size} herhaalde kop-/voetregel(s) 1 keer getoond` : "") };
}

// ------------------------------------------------------------ Excel, Word, tekst
const EXCEL = /\.(xlsx|xlsm|xlsb|xls|ods|csv|tsv)$/i, WORD = /\.docx$/i, TEKST = /\.(txt|md|json|xml|html?)$/i;

async function verwerkExcel(f) {
  const wb = XLSX.read(await f.arrayBuffer(), { dense: true, cellDates: true, sheetStubs: true });
  const delen = [];
  for (const naam of wb.SheetNames) {
    // waarde zoals getoond in Excel, plus de formule erachter (Claude moet de berekening kunnen volgen)
    const rijen = (wb.Sheets[naam]["!data"] || []).map(r => (r || []).map(c => !c ? "" : c.t === "z" ? (c.f ? `{=${c.f}}` : "") :
      (c.w ?? (c.v instanceof Date ? c.v.toISOString().slice(0, 10) : c.v ?? "")) + (c.f ? ` {=${c.f}}` : "")));
    const t = K.bladNaarTekst(rijen, namen(), lab);
    if (t) delen.push(`## blad: ${naam}\n${t}`);
  }
  const md = delen.length ? `### ${f.name}\n` + delen.join("\n\n") : null;
  return { md, beelden: [], voor: 0, na: md ? K.tokensTekst(md) : 0, uitleg: `${delen.length} blad(en) met inhoud` };
}

async function verwerkWord(f) {
  const { value: html } = await mammoth.convertToHtml({ arrayBuffer: await f.arrayBuffer() });
  const doc = new DOMParser().parseFromString(html, "text/html"), lijnen = [];
  for (const el of doc.body.querySelectorAll("p, h1, h2, h3, h4, h5, h6, li, tr")) {
    if (el.closest("table") && el.tagName !== "TR") continue; // tabelinhoud komt via de rij
    const cellen = el.tagName === "TR" ? [...el.cells].map(c => c.textContent.replace(/\s+/g, " ").trim()) : [el.textContent.replace(/\s+/g, " ").trim()];
    if (!cellen.some(Boolean)) continue;
    const t = K.anonimiseerCellen(cellen, namen(), lab).join(el.tagName === "TR" ? " | " : "");
    lijnen.push(/^H\d$/.test(el.tagName) ? "#".repeat(+el.tagName[1] + 3) + " " + t : el.tagName === "LI" ? "- " + t : t);
  }
  const md = lijnen.length ? `### ${f.name}\n` + lijnen.join("\n") : null;
  return { md, beelden: [], voor: 0, na: md ? K.tokensTekst(md) : 0, uitleg: `${lijnen.length} alinea's/rijen` };
}

async function verwerkTekst(f) {
  const lijnen = (await f.text()).split(/\r?\n/).map(l => K.anonimiseerCellen([l], namen(), lab)[0].trimEnd());
  const md = `### ${f.name}\n` + lijnen.join("\n").replace(/\n{3,}/g, "\n\n").trim();
  return { md, beelden: [], voor: 0, na: K.tokensTekst(md), uitleg: `${lijnen.length} regels` };
}

// Geplakte tekst of Excel-cellen (tab = kolom): zelfde opmaak en afdekking als een Excel-blad.
function verwerkPlak(tekst) {
  lab = new K.Labels();
  resultaat = { tekst: "", beelden: [] };
  const rijen = tekst.replace(/\r/g, "").split("\n").map(l => l.split("\t"));
  const md = K.bladNaarTekst(rijen, namen(), lab);
  if (!md) { meld("Niets om te verwerken."); return; }
  resultaat.tekst = md;
  toon([`geplakte tekst: ${rijen.filter(r => r.some(Boolean)).length} regels`], 0, K.tokensTekst(md), 0, []);
}

// ------------------------------------------------------------ verwerken
const stam = f => f.name.replace(/\.[^.]+$/, "");

async function laadAfbeelding(f) {
  try { return await createImageBitmap(f, { imageOrientation: "from-image" }); }
  catch { // bv. HEIC op Android: browser kan het niet openen
    const img = new Image(), url = URL.createObjectURL(f);
    try { img.src = url; await img.decode(); return img; }
    finally { URL.revokeObjectURL(url); }
  }
}

async function verwerk(bestanden) {
  bestanden = [...bestanden];
  if (!bestanden.length) return;
  lab = new K.Labels();
  resultaat = { tekst: "", beelden: [] };
  $("#resultaat").hidden = true;
  $("#kies").disabled = true;
  const teksten = [], log = [], nietAfgedekt = [];
  let voor = 0, na = 0, naBeeld = 0;
  const namenTeller = {};
  for (const [i, f] of bestanden.entries()) {
    // dubbele bestandsnamen (iPhone noemt alles image.png) uniek maken
    namenTeller[f.name] = (namenTeller[f.name] || 0) + 1;
    const st = stam(f) + (namenTeller[f.name] > 1 ? `_${namenTeller[f.name]}` : "");
    meld(`Bezig met ${i + 1}/${bestanden.length}: ${f.name}`);
    try {
      let r;
      if (f.type === "application/pdf" || /\.pdf$/i.test(f.name)) r = await verwerkPdf(f);
      else if (EXCEL.test(f.name)) r = await verwerkExcel(f);
      else if (WORD.test(f.name)) r = await verwerkWord(f);
      else if (TEKST.test(f.name) || f.type.startsWith("text/")) r = await verwerkTekst(f);
      else if (!f.type.startsWith("image/") && !/\.(png|jpe?g|webp|gif|bmp|heic|heif|tiff?)$/i.test(f.name)) throw new Error("dit bestandstype kan de app niet lezen");
      else {
        const bron = await laadAfbeelding(f);
        try { r = await verwerkBeeld(f.name, bron, st); }
        catch (e) { // tekstverwerking valt om: toch een beeld, maar uitdrukkelijk NIET afgedekt
          const png = await alsPng(randenWeg(canvasVan(bron)), `${st}_klein.png`);
          nietAfgedekt.push(png.bestand.name);
          r = { md: null, beelden: [png], voor: K.tokensBeeld(bron.width, bron.height)[0], na: png.tokens, uitleg: `tekstverwerking mislukt (${e.message}): beeld zonder afdekking` };
        }
      }
      if (r.md) teksten.push(r.md);
      resultaat.beelden.push(...r.beelden);
      voor += r.voor; na += r.na; if (r.voor) naBeeld += r.na;
      log.push(`${f.name}: ${r.uitleg}`);
    } catch (e) {
      log.push(`${f.name}: FOUT - ${e.message}`);
    }
  }
  resultaat.tekst = teksten.join("\n\n");
  toon(log, voor, na, naBeeld, nietAfgedekt);
  $("#kies").disabled = false;
}

function toon(log, voor, na, naBeeld, nietAfgedekt) {
  $("#tekst").value = resultaat.tekst;
  $("#tekst").hidden = !resultaat.tekst;
  $("#beelden").replaceChildren(...resultaat.beelden.map(b => {
    const fig = document.createElement("figure"), img = new Image(), cap = document.createElement("figcaption");
    img.src = b.url; img.alt = b.bestand.name; cap.textContent = b.bestand.name;
    fig.append(img, cap); return fig;
  }));
  const besparing = [voor ? `Beelden/pdf: ca. ${voor} → ${naBeeld} tokens (−${Math.max(0, Math.round(100 - naBeeld / voor * 100))}%)` : "", `Resultaat in totaal: ca. ${na} tokens`].filter(Boolean).join("\n");
  $("#samenvatting").textContent = [`Afgedekt: ${lab.samenvatting()}`, besparing, ...log].filter(Boolean).join("\n");
  $("#waarschuwing").hidden = !nietAfgedekt.length;
  $("#waarschuwing").textContent = nietAfgedekt.length ? `NIET AFGEDEKT: ${nietAfgedekt.join(", ")}. Dek persoonsgegevens zelf af of deel dit beeld niet.` : "";
  $("#kopieer").hidden = !resultaat.tekst;
  $("#deel").hidden = !(resultaat.tekst || resultaat.beelden.length);
  $("#resultaat").hidden = false;
  meld("Klaar. Kijk kort na of alle persoonsgegevens afgedekt zijn.");
  $("#resultaat").scrollIntoView({ behavior: "smooth", block: "start" });
}

// ------------------------------------------------------------ bijsnijden (foto van een scherm: enkel de tabel en kleiner = minder tokens)
const SNIJ_RAND = 1000; // lange zijde na verkleinen; getest op een gsm-foto van Expay: cijfers bleven leesbaar bij 900
const veld = $("#snijveld");
let snij = null, start = null;

function zetKader(k) {
  snij.kader = k;
  Object.assign($("#kader").style, { left: k[0] * 100 + "%", top: k[1] * 100 + "%", width: (k[2] - k[0]) * 100 + "%", height: (k[3] - k[1]) * 100 + "%" });
}

async function toonSnij() {
  const f = snij.files[snij.i];
  try { snij.bron = await laadAfbeelding(f); }
  catch { snij.log.push(`${f.name}: FOUT - deze foto kan de browser niet openen`); return snijVolgende(true); }
  $("#snijFoto").src = URL.createObjectURL(f);
  $("#snijNr").textContent = `${snij.i + 1} van ${snij.files.length}`;
  zetKader([0, 0, 1, 1]);
}

function startSnij(files) {
  files = [...files];
  if (!files.length) return;
  snij = { files, i: 0, uit: [], log: [], voor: 0, na: 0 };
  $("#resultaat").hidden = true;
  $("#snijvak").hidden = false;
  toonSnij();
  $("#snijvak").scrollIntoView({ behavior: "smooth", block: "start" });
}

async function snijVolgende(overslaan = false) {
  if (!overslaan) {
    const b = snij.bron, [x0, y0, x1, y1] = snij.kader, f0 = snij.files[snij.i];
    const stuk = knip(canvasVan(b), Math.round(x0 * b.width), Math.round(y0 * b.height), Math.round(x1 * b.width), Math.round(y1 * b.height));
    const f = Math.min(1, SNIJ_RAND / Math.max(stuk.width, stuk.height)), klein = canvasVan(stuk, stuk.width * f, stuk.height * f);
    const blob = await new Promise(r => klein.toBlob(r, "image/jpeg", 0.9));
    const naam = `${stam(f0)}_bijgesneden.jpg`, voor = K.tokensFoto(b.width, b.height), na = K.tokensFoto(klein.width, klein.height);
    snij.uit.push({ bestand: new File([blob], naam, { type: "image/jpeg" }), url: URL.createObjectURL(blob) });
    snij.voor += voor; snij.na += na;
    snij.log.push(`${f0.name}: ca. ${voor} → ${na} tokens`);
    URL.revokeObjectURL($("#snijFoto").src);
  }
  if (++snij.i < snij.files.length) return toonSnij();
  $("#snijvak").hidden = true;
  lab = new K.Labels();
  resultaat = { tekst: "", beelden: snij.uit };
  // enkel bijgesneden, niet gelezen: namen op de foto blijven zichtbaar
  toon(snij.log, snij.voor, snij.na, snij.na, snij.uit.map(b => b.bestand.name));
}

const punt = e => {
  const r = veld.getBoundingClientRect(), tussen = v => Math.min(1, Math.max(0, v));
  return [tussen((e.clientX - r.left) / r.width), tussen((e.clientY - r.top) / r.height)];
};
veld.addEventListener("pointerdown", e => { e.preventDefault(); start = punt(e); veld.setPointerCapture(e.pointerId); });
veld.addEventListener("pointermove", e => {
  if (!start) return;
  const p = punt(e), k = [Math.min(start[0], p[0]), Math.min(start[1], p[1]), Math.max(start[0], p[0]), Math.max(start[1], p[1])];
  if (k[2] - k[0] > 0.03 && k[3] - k[1] > 0.03) zetKader(k); // een tik verandert het kader niet
});
for (const ev of ["pointerup", "pointercancel"]) veld.addEventListener(ev, () => { start = null; });

// ------------------------------------------------------------ knoppen
$("#snij").addEventListener("click", () => $("#snijBestand").click());
$("#snijBestand").addEventListener("change", e => { startSnij(e.target.files); e.target.value = ""; });
$("#snijHeel").addEventListener("click", () => zetKader([0, 0, 1, 1]));
$("#snijVolgende").addEventListener("click", () => snijVolgende());
$("#kies").addEventListener("click", () => $("#bestand").click());
$("#bestand").addEventListener("change", e => { verwerk(e.target.files); e.target.value = ""; });
$("#scan").addEventListener("click", () => $("#cam").click());
$("#cam").addEventListener("change", e => { verwerk(e.target.files); e.target.value = ""; });
$("#plakKnop").addEventListener("click", () => verwerkPlak($("#plak").value));

$("#kopieer").addEventListener("click", async () => {
  const t = $("#tekst").value; // eigen aanpassingen in het tekstvak tellen mee
  try { await navigator.clipboard.writeText(t); meld(`Tekst gekopieerd (${t.length} tekens). Plak hem in de Claude-chat.`); }
  catch { $("#tekst").select(); document.execCommand("copy"); meld("Tekst geselecteerd en gekopieerd. Plak hem in de Claude-chat."); }
});

$("#deel").addEventListener("click", async () => {
  const t = $("#tekst").value, files = resultaat.beelden.map(b => b.bestand);
  const data = files.length ? { files, text: t } : { text: t };
  if (!navigator.share || (files.length && !navigator.canShare?.(data))) {
    meld("Delen kan niet in deze browser: gebruik Kopieer en houd de beelden ingedrukt om ze te bewaren.");
    return;
  }
  try { await navigator.share(data); }
  catch (e) { if (e.name !== "AbortError") meld(`Delen mislukt: ${e.message}`); }
});

// Android: bestanden die via "Delen" binnenkwamen (sw.js zet ze klaar)
async function gedeeldeBestanden() {
  if (!new URLSearchParams(location.search).has("gedeeld") || !("caches" in window)) return;
  history.replaceState(null, "", location.pathname);
  const cache = await caches.open("gedeeld"), sleutels = await cache.keys(), files = [];
  for (const k of sleutels) {
    const r = await cache.match(k), blob = await r.blob();
    files.push(new File([blob], decodeURIComponent(r.headers.get("x-naam") || "gedeeld"), { type: blob.type }));
    await cache.delete(k);
  }
  if (files.length) verwerk(files);
}

if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js");
gedeeldeBestanden();
