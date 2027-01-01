// Garde l'appli (jamais les données) pour l'ouvrir sans connexion. Changer CACHE à chaque version.
const CACHE = "pecs-v13", F = ["./", "index.html", "style.css", "config.js", "chiffrement.js", "lecture.js", "couches.js", "demo.js", "app.js", "manifest.webmanifest", "icone-192.png", "icone-512.png", "codhod.jpg"];
addEventListener("install", e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(F)).then(() => skipWaiting())));
addEventListener("activate", e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith("pecs-") && x !== CACHE).map(x => caches.delete(x)))).then(() => clients.claim())));
addEventListener("fetch", e => { const u = new URL(e.request.url); if (e.request.method !== "GET" || u.origin !== location.origin || u.pathname.endsWith(".enc")) return;
  e.respondWith(fetch(e.request, { cache: "no-cache" }).then(r => { const c = r.clone(); caches.open(CACHE).then(x => x.put(e.request, c)); return r; }).catch(() => caches.match(e.request).then(r => r || caches.match("index.html")))); });
