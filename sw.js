// Offline-cache + Android "Delen naar". Verhoog VERSIE bij elke wijziging aan de bestanden.
const VERSIE = "v17";
const BESTANDEN = ["./", "index.html", "app.js", "kern.js", "manifest.webmanifest", "icoon-180.png", "icoon-192.png", "icoon-512.png",
  "vendor/tesseract.min.js", "vendor/xlsx.full.min.js", "vendor/mammoth.browser.min.js", "vendor/worker.min.js", "vendor/pdf.min.mjs", "vendor/pdf.worker.min.mjs",
  "vendor/core/tesseract-core-lstm.wasm.js", "vendor/core/tesseract-core-simd-lstm.wasm.js",
  "vendor/lang/nld.traineddata.gz", "vendor/lang/fra.traineddata.gz", "vendor/lang/eng.traineddata.gz"];

self.addEventListener("install", e => e.waitUntil(caches.open(VERSIE).then(c => c.addAll(BESTANDEN.map(u => new Request(u, { cache: "reload" })))).then(() => self.skipWaiting())));
self.addEventListener("activate", e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSIE && k !== "gedeeld").map(k => caches.delete(k)))).then(() => self.clients.claim())));

self.addEventListener("fetch", e => {
  const url = new URL(e.request.url);
  if (e.request.method === "POST" && url.searchParams.has("delen")) { e.respondWith(ontvang(e.request)); return; }
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(r => r || fetch(e.request)));
});

// Gedeelde bestanden enkel lokaal klaarzetten; app.js haalt ze op en wist ze meteen.
async function ontvang(request) {
  const form = await request.formData(), cache = await caches.open("gedeeld");
  let i = 0;
  for (const f of form.getAll("files")) {
    if (!(f instanceof File)) continue;
    await cache.put(`gedeeld/${Date.now()}-${i++}`, new Response(f, { headers: { "content-type": f.type, "x-naam": encodeURIComponent(f.name) } }));
  }
  return Response.redirect("./?gedeeld=1", 303);
}
