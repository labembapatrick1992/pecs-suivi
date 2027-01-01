// Carte à couches, commune à l'outil du PC et à l'appli : fond satellite ou rues, limite, ménages dedans et dehors.
// Sans connexion ou sans fond, la limite et les ménages restent visibles. Les images du fond viennent d'un service
// en ligne, qui voit la zone regardée mais ne reçoit ni les ménages, ni la limite.
{
const P = globalThis.PECS ??= {}, TAU = 2 * Math.PI, esc = s => String(s ?? "").replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
const monde = (la, lo) => { const s = Math.sin(la * Math.PI / 180); return [lo / 360 + .5, .5 - Math.log((1 + s) / (1 - s)) / (2 * TAU)]; };
// Fonds possibles. Esri (ArcGIS Location Platform) demande une clé ; OpenStreetMap demande une vraie page web (adresse https).
P.fondsCarte = (cle, web) => { const k = encodeURIComponent(cle ?? ""), F = {};
  if (cle) F.satellite = { nom: "Satellite", url: (z, x, y) => `https://ibasemaps-api.arcgis.com/arcgis/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}?token=${k}`, max: 19, t: 256, credit: "Powered by Esri | Esri, Vantor, Earthstar Geographics, and the GIS User Community" };
  if (cle) F.rues = { nom: "Rues", url: (z, x, y) => `https://static-map-tiles-api.arcgis.com/arcgis/rest/services/static-basemap-tiles-service/v1/arcgis/streets/static/tile/${z}/${y}/${x}?token=${k}`, max: 20, t: 512, credit: "Powered by Esri | Esri, TomTom, Garmin, FAO, NOAA, USGS, © OpenStreetMap contributors, and the GIS User Community" };
  else if (web) F.rues = { nom: "Rues", url: (z, x, y) => `https://tile.openstreetmap.org/${z}/${x}/${y}.png`, max: 19, t: 256, credit: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors' };
  return F; };
// Positions pour l'appli, seulement si CODHOD l'a choisi : degrés × 100 000 (1 m environ), triés pour ne pas suivre l'ordre des ménages.
const e5 = ([a, b]) => [Math.round(a * 1e5), Math.round(b * 1e5)];
P.geoCarte = c => !c || !c.points.length ? null : [c.zones.flat().map(q => [q.bord, ...q.trous].map(a => a.flatMap(e5))), ...[0, 1].map(k => c.points.filter(p => p[2] === k).map(e5).sort((a, b) => a[0] - b[0] || a[1] - b[1]).flat())];
P.lireGeo = g => { const d = L => { const r = []; for (let i = 0; i < L.length; i += 2) r.push([L[i] / 1e5, L[i + 1] / 1e5]); return r; }; return { polygones: g[0].map(a => ({ bord: d(a[0]), trous: a.slice(1).map(d) })), dedans: d(g[1]), dehors: d(g[2]) }; };
P.avecPositions = (appli, carte, cle) => ({ ...appli, ...(cle ? { fond: cle } : {}), grappes: appli.grappes.map(g => [...g.slice(0, 31), g[28] ? P.geoCarte(carte(g[0])) : null]) });

// Une clé collée peut contenir des espaces, des guillemets ou « token= ».
P.nettoyerCle = t => String(t ?? "").replace(/[\s"'«»\u200b]/g, "").replace(/^.*token=/i, "");
// Cherche pourquoi un fond ne s'affiche pas : connexion, clé refusée ou droit manquant.
P.raisonFond = async url => { let r, t; try { r = await fetch(url, { cache: "no-store" }); t = await r.text(); } catch { return "le service ne répond pas. Vérifiez la connexion à internet, puis un éventuel blocage de arcgis.com ou openstreetmap.org"; }
  let c = r.ok ? 0 : r.status; try { c = JSON.parse(t).error?.code ?? c; } catch {} return c === 498 || c === 499 || c === 401 ? "Esri refuse la clé (incorrecte ou expirée). Collez à nouveau la clé complète" : c === 403 ? "la clé n'a pas le droit d'utiliser ce fond, ou elle est limitée à un autre site. Vérifiez ses privilèges et laissez « Referrers » vide" : c ? `le service répond par l'erreur ${c}. Réessayez plus tard` : "l'image reçue n'est pas lisible. Réessayez"; };
// fond null : pas encore choisi, le premier fond disponible est affiché
const CHOIX = { fond: null, limite: true, dedans: true, dehors: true };
let tour = 0;
const STYLE = `.cc{position:relative;height:min(62vh,520px);overflow:hidden;background:#f4f1f5;border:1px solid #c9c2ce;border-radius:8px;touch-action:none;cursor:grab;color:#191919}.cc img{position:absolute;left:0;top:0;transform-origin:0 0;max-width:none;user-select:none;pointer-events:none}.cc canvas{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
.ccz{position:absolute;right:8px;top:8px;display:grid;gap:6px}.ccz button{width:44px;min-height:44px;padding:0;font-size:20px;background:#fff;color:#191919;border:1px solid #8893a1;border-radius:6px}.ccr{position:absolute;right:0;bottom:0;max-width:100%;background:#ffffffe0;font-size:11px;line-height:1.35;padding:2px 6px}.ccr a{color:inherit}.cce{position:absolute;left:10px;bottom:30px;background:#ffffffe0;font-size:12px;padding:1px 6px;border-bottom:3px solid #191919}
.ccl{display:flex;flex-wrap:wrap;gap:4px 16px;align-items:center;margin:8px 0;border:0;padding:0}.ccl label{display:inline-flex;gap:7px;align-items:center;min-height:36px;margin:0;font-size:.95rem;color:inherit}.ccl input{width:18px;height:18px;min-height:0;margin:0}.ccl select{width:auto;min-height:40px}.ccm{font-size:.88rem;margin:6px 0}`;
// c : { polygones, dedans, dehors } ; o : { cle, web, nom, aide }
P.carteCouches = (el, c, o = {}) => {
  const F = P.fondsCarte(o.cle, o.web), ch = CHOIX; if (o.fond) ch.fond = o.fond; if (ch.fond == null || ch.fond && !F[ch.fond]) ch.fond = F.satellite ? "satellite" : F.rues ? "rues" : null; el.carteFin?.();
  el.innerHTML = `<style>${STYLE}</style><div class="ccl"><label>Fond <select data-l="fond"><option value="">Aucun</option>${[["satellite", "Satellite"], ["rues", "Rues"]].map(([k, n]) => `<option value="${k}"${F[k] ? "" : " disabled"}${k === ch.fond ? " selected" : ""}>${n}${F[k] ? "" : " (clé à ajouter)"}</option>`).join("")}</select></label>${[["limite", "Limite"], ["dedans", c.polygones.length ? "Ménages dans les limites" : "Ménages"], ["dehors", "Ménages dehors"]].filter(([k]) => c.polygones.length || k === "dedans").map(([k, n]) => `<label><input type="checkbox" data-l="${k}"${ch[k] ? " checked" : ""}>${n}</label>`).join("")}</div>
  <div class="cc" tabindex="0" role="application" aria-label="Carte de la grappe ${esc(o.nom)}. ${c.dedans.length} ménages dans les limites, ${c.dehors.length} dehors. Flèches pour déplacer, plus et moins pour zoomer."><div data-f></div><canvas></canvas><span class="cce"></span><div class="ccz"><button type="button" data-z="1" aria-label="Zoomer">+</button><button type="button" data-z="-1" aria-label="Dézoomer">−</button><button type="button" data-z="0" aria-label="Revoir toute la grappe">⤢</button></div><div class="ccr"></div></div><p class="ccm" role="status"></p>`;
  const B = el.querySelector(".cc"), fd = B.querySelector("[data-f]"), cv = B.querySelector("canvas"), x = cv.getContext("2d"), msg = el.querySelector(".ccm"), T = new Map();
  const pol = c.polygones.map(q => [q.bord, ...q.trous].map(a => a.map(p => monde(...p)))), pts = { dedans: c.dedans.map(p => monde(...p)), dehors: c.dehors.map(p => monde(...p)) };
  let W = 0, H = 0, v = null, rate = 0, recu = 0, img = 0, raison = "", essai = 0;
  const S = () => 256 * 2 ** v.z;
  // Cadre : la limite et les points, sans les 2 % les plus éloignés (erreurs de GPS).
  const cadre = () => { const q = [...pts.dedans, ...pts.dehors], tri = i => q.map(p => p[i]).sort((a, b) => a - b), k = Math.floor(q.length * .02), X = tri(0), Y = tri(1), L = [...pol.flat(2), ...(q.length ? [[X[k], Y[k]], [X[q.length - 1 - k], Y[q.length - 1 - k]]] : [])], a = L.map(p => p[0]), b = L.map(p => p[1]), m = [Math.min(...a), Math.max(...a), Math.min(...b), Math.max(...b)];
    v = { x: (m[0] + m[1]) / 2, y: (m[2] + m[3]) / 2, z: Math.min(20, Math.max(3, Math.log2(Math.min((W - 40) / Math.max(1e-9, m[1] - m[0]), (H - 60) / Math.max(1e-9, m[3] - m[2])) / 256))) }; };
  const ecran = p => [(p[0] - v.x) * S() + W / 2, (p[1] - v.y) * S() + H / 2];
  const fond = () => { const f = F[ch.fond], vus = new Set(); if (f) {
      const dz = Math.log2(f.t / 256), z = Math.max(0, Math.min(f.max, Math.round(v.z - dz))), n = 2 ** z, c0 = S() / n, [x0, y0] = [(v.x - W / 2 / S()) * n, (v.y - H / 2 / S()) * n], [x1, y1] = [(v.x + W / 2 / S()) * n, (v.y + H / 2 / S()) * n];
      for (let i = Math.floor(x0); i <= x1; i++) for (let j = Math.max(0, Math.floor(y0)); j <= y1 && j < n; j++) { const k = [ch.fond, z, i, j].join("/"); vus.add(k); let t = T.get(k);
        if (!t) { t = new Image(); t.alt = ""; t.draggable = false; t.referrerPolicy = "strict-origin-when-cross-origin"; t.style.visibility = "hidden"; t.onload = () => { recu++; t.style.visibility = ""; etat(); }; t.onerror = () => { rate++; if (!essai) { const n = essai = ++tour; P.raisonFond(t.src).then(x => { if (essai === n) { raison = x; etat(); } }); } etat(); }; t.src = f.url(z, ((i % n) + n) % n, j); T.set(k, t); fd.append(t); }
        t.style.width = t.style.height = f.t + "px"; t.style.transform = `translate(${(i - v.x * n) * c0 + W / 2}px,${(j - v.y * n) * c0 + H / 2}px) scale(${(c0 + .5) / f.t})`; } }
    for (const [k, t] of T) if (!vus.has(k)) { t.onload = t.onerror = null; t.remove(); T.delete(k); } B.querySelector(".ccr").innerHTML = f ? f.credit : ""; };
  const etat = () => { msg.textContent = ch.fond && rate && !recu ? raison ? `▲ Le fond ne s'affiche pas : ${raison}. La limite et les ménages restent visibles.` : "Le fond ne s'affiche pas. Recherche de la cause…" : !ch.fond ? o.aide ?? "" : ""; };
  const dessin = () => { const r = devicePixelRatio || 1; if (cv.width !== Math.round(W * r) || cv.height !== Math.round(H * r)) { cv.width = Math.round(W * r); cv.height = Math.round(H * r); } x.setTransform(r, 0, 0, r, 0, 0); x.clearRect(0, 0, W, H);
    if (ch.limite && pol.length) { x.beginPath(); for (const a of pol.flat()) { a.forEach((p, i) => x[i ? "lineTo" : "moveTo"](...ecran(p))); x.closePath(); } x.lineJoin = "round"; x.strokeStyle = "#fff"; x.lineWidth = 6; x.stroke(); x.strokeStyle = "#804494"; x.lineWidth = 3; x.stroke(); }
    const ray = Math.max(3, Math.min(6, v.z - 11)); if (ch.dedans) for (const p of pts.dedans) { const [a, b] = ecran(p); x.beginPath(); x.arc(a, b, ray, 0, TAU); x.fillStyle = pol.length ? "#804494" : "#5c5c5c"; x.fill(); x.strokeStyle = "#fff"; x.lineWidth = 1.5; x.stroke(); }
    if (ch.dehors) for (const [l, k] of [[6, "#fff"], [3, "#dc3c3d"]]) { x.beginPath(); for (const p of pts.dehors) { const [a, b] = ecran(p), d = ray + 1; x.moveTo(a - d, b - d); x.lineTo(a + d, b + d); x.moveTo(a + d, b - d); x.lineTo(a - d, b + d); } x.strokeStyle = k; x.lineWidth = l; x.stroke(); }
    const la = 2 * Math.atan(Math.exp((.5 - v.y) * TAU)) - Math.PI / 2, m = 40075017 * Math.cos(la) / S(), t = Math.min(160, W / 3) * m, p = 10 ** Math.floor(Math.log10(t)), q = [5, 2, 1].find(k => k * p <= t) * p, e = B.querySelector(".cce"); e.style.width = q / m + "px"; e.textContent = q >= 1000 ? q / 1000 + " km" : q >= 1 ? q + " m" : ""; };
  const rendre = () => { if (img) return; img = requestAnimationFrame(() => { img = 0; if (!W || !B.isConnected) return; fond(); dessin(); }); };
  const zoomer = (d, a = W / 2, b = H / 2) => { const z = Math.min(21, Math.max(3, v.z + d)), s = S(), px = v.x + (a - W / 2) / s, py = v.y + (b - H / 2) / s; v.z = z; v.x = px - (a - W / 2) / S(); v.y = py - (b - H / 2) / S(); rendre(); };
  const doigts = new Map(), pos = e => { const r = B.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  B.onpointerdown = e => { if (e.target.closest("button,a")) return; doigts.set(e.pointerId, pos(e)); B.setPointerCapture(e.pointerId); };
  B.onpointermove = e => { const av = doigts.get(e.pointerId); if (!av) return; const n = pos(e), autre = [...doigts].find(([k]) => k !== e.pointerId)?.[1];
    if (autre) { const d = p => Math.hypot(p[0] - autre[0], p[1] - autre[1]); if (d(av) > 5 && d(n) > 5) zoomer(Math.log2(d(n) / d(av)), (n[0] + autre[0]) / 2, (n[1] + autre[1]) / 2); v.x -= (n[0] - av[0]) / 2 / S(); v.y -= (n[1] - av[1]) / 2 / S(); } else { v.x -= (n[0] - av[0]) / S(); v.y -= (n[1] - av[1]) / S(); } doigts.set(e.pointerId, n); rendre(); };
  B.onpointerup = B.onpointercancel = e => doigts.delete(e.pointerId);
  B.addEventListener("wheel", e => { if (!e.ctrlKey && document.activeElement !== B) return; e.preventDefault(); zoomer(-Math.sign(e.deltaY) * .5, ...pos(e)); }, { passive: false }); // molette : après un clic sur la carte
  B.onkeydown = e => { const d = { ArrowLeft: [-60, 0], ArrowRight: [60, 0], ArrowUp: [0, -60], ArrowDown: [0, 60] }[e.key]; if (d) { v.x += d[0] / S(); v.y += d[1] / S(); rendre(); } else if (e.key === "+" || e.key === "=") zoomer(1); else if (e.key === "-") zoomer(-1); else return; e.preventDefault(); };
  B.querySelector(".ccz").onclick = e => { const z = e.target.dataset.z; if (z == null) return; if (z === "0") { cadre(); rendre(); } else zoomer(+z); };
  el.querySelector(".ccl").onchange = e => { const k = e.target.dataset.l; ch[k] = k === "fond" ? e.target.value : e.target.checked; rate = recu = essai = 0; raison = ""; etat(); rendre(); e.stopPropagation(); };
  const ro = new ResizeObserver(() => { const w = B.clientWidth, t = B.clientHeight; if (!w || w === W && t === H) return; W = w; H = t; if (!v) cadre(); rendre(); }); ro.observe(B); el.carteFin = () => ro.disconnect(); etat();
};
}
