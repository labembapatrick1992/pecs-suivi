// Lecture locale des fichiers Excel (.xlsx), Stata (.dta) et CSV. Aucun envoi réseau.
// Chaque lecteur rend une liste de tables : { nom, colonnes: [..], lignes: [[..], ..] }
{
const P = globalThis.PECS ??= {};
const jourIso = n => new Date(n * 864e5).toISOString().slice(0, 10);

P.texte = octets => {
  try { return new TextDecoder("utf-8", { fatal: true }).decode(octets); }
  catch { return new TextDecoder("windows-1252").decode(octets); }
};

P.lireCsv = (octets, nom = "") => {
  const t = P.texte(octets).replace(/^\uFEFF/, "");
  const tete = t.slice(0, (t.indexOf("\n") + 1 || t.length + 1) - 1).replace(/"[^"]*"/g, "");
  const sep = [",", ";", "\t"].map(s => [tete.split(s).length, s]).sort((a, b) => b[0] - a[0])[0][1];
  const L = []; let l = [], c = "", q = false;
  for (let i = 0; i < t.length; i++) {
    const x = t[i];
    if (q) { if (x === '"') { if (t[i + 1] === '"') { c += '"'; i++; } else q = false; } else c += x; }
    else if (x === '"' && c === "") q = true;
    else if (x === sep) { l.push(c); c = ""; }
    else if (x === "\n" || x === "\r") { if (x === "\r" && t[i + 1] === "\n") i++; l.push(c); L.push(l); l = []; c = ""; }
    else c += x;
  }
  if (c !== "" || l.length) { l.push(c); L.push(l); }
  if (q) throw new Error("Le fichier CSV semble coupé (guillemet non fermé). Demandez un nouvel envoi.");
  return [P.table(nom, L)];
};

P.table = (nom, L) => {
  L = L.filter(l => l.some(x => String(x ?? "").trim() !== ""));
  const [e = [], ...r] = L;
  return { nom, colonnes: e.map(x => String(x ?? "").trim()), lignes: r.map(l => e.map((_, i) => l[i] ?? "")) };
};

// ---------- Excel
async function dezipper(u8) {
  const v = new DataView(u8.buffer, u8.byteOffset, u8.byteLength); let f = -1;
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) if (v.getUint32(i, true) === 0x06054b50) { f = i; break; }
  if (f < 0) throw new Error("Fichier Excel illisible ou protégé par un mot de passe.");
  const sortie = {}; let p = v.getUint32(f + 16, true);
  for (let k = v.getUint16(f + 10, true); k > 0; k--) {
    const m = v.getUint16(p + 10, true), t = v.getUint32(p + 20, true), n = v.getUint16(p + 28, true), nom = new TextDecoder().decode(u8.subarray(p + 46, p + 46 + n));
    const o = v.getUint32(p + 42, true), d = o + 30 + v.getUint16(o + 26, true) + v.getUint16(o + 28, true), brut = u8.subarray(d, d + t);
    sortie[nom] = async () => new TextDecoder().decode(m ? await new Response(new Blob([brut]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer() : brut);
    p += 46 + n + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  return sortie;
}
P.dezipper = dezipper;
const ENT = { lt: "<", gt: ">", amp: "&", quot: '"', apos: "'" };
const dec = s => s.replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e) => e[0] === "#" ? String.fromCodePoint(e[1] === "x" ? parseInt(e.slice(2), 16) : +e.slice(1)) : ENT[e] ?? m);
const att = (s, a) => dec(new RegExp(`(?:^|\\s)${a}="([^"]*)"`).exec(s)?.[1] ?? "");
const textes = s => [...s.replace(/<rPh[\s\S]*?<\/rPh>/g, "").matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map(m => dec(m[1])).join("");

P.lireXlsx = async (octets, nom = "") => {
  const z = await dezipper(octets), lire = async f => z[f] ? (await z[f]()).replace(/<(\/?)x:/g, "<$1") : "";
  const ss = [...(await lire("xl/sharedStrings.xml")).matchAll(/<si(?:\s[^>]*)?>([\s\S]*?)<\/si>|<si\/>/g)].map(m => textes(m[1] ?? ""));
  const rel = Object.fromEntries([...(await lire("xl/_rels/workbook.xml.rels")).matchAll(/<Relationship\s([^>]*)>/g)].map(m => [att(m[1], "Id"), att(m[1], "Target")]));
  const T = [];
  for (const m of (await lire("xl/workbook.xml")).matchAll(/<sheet\s([^>]*)>/g)) {
    const cible = rel[att(m[1], "r:id")]; if (!cible) continue;
    const x = await lire(cible[0] === "/" ? cible.slice(1) : "xl/" + cible), L = [];
    for (const r of x.matchAll(/<row[\s>][\s\S]*?<\/row>/g)) {
      const l = []; let i = -1;
      for (const c of r[0].matchAll(/<c(\s[^>]*?)?(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const ref = att(c[1] ?? "", "r").replace(/\d/g, ""), t = att(c[1] ?? "", "t"), d = c[2] ?? "";
        i = ref ? [...ref].reduce((a, q) => a * 26 + q.charCodeAt(0) - 64, 0) - 1 : i + 1;
        const b = /<v(?:\s[^>]*)?>([\s\S]*?)<\/v>/.exec(d)?.[1];
        l[i] = t === "inlineStr" ? textes(d) : b == null ? "" : t === "s" ? ss[+b] ?? "" : t === "str" || t === "d" ? dec(b) : t === "e" ? "" : t === "b" ? b : +b;
      }
      L.push(Array.from(l, q => q ?? ""));
    }
    const tb = P.table(nom + " › " + att(m[1], "name"), L); if (tb.lignes.length) T.push(tb);
  }
  return T;
};

// ---------- Stata : formats 114, 115 (Stata 10 à 12), 117 (13) et 118 (14 et plus)
P.lireDta = (u8, nom = "") => {
  const v = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), moderne = new TextDecoder("latin1").decode(u8.subarray(0, 11)) === "<stata_dta>";
  const rel = moderne ? +new TextDecoder().decode(u8.subarray(28, 31)) : u8[0];
  if (![114, 115, 117, 118].includes(rel)) throw new Error(`Version Stata non prise en charge (${rel}). Demandez un export CSV, ou « saveold, version(13) ».`);
  const D = new TextDecoder(rel === 118 ? "utf-8" : "windows-1252");
  const str = (o, n) => { let f = o; while (f < o + n && u8[f]) f++; return D.decode(u8.subarray(o, f)); };
  let LE, K, N, typ, noms, fmt, lab, pos, map, etiq = {}, strl = {};
  const tableLabels = (o, l) => { const n = v.getInt32(o, l), off = o + 8, val = off + 4 * n, txt = val + 4 * n, r = {}; for (let i = 0; i < n; i++) { const q = txt + v.getInt32(off + 4 * i, l); r[v.getInt32(val + 4 * i, l)] = str(q, u8.length - q); } return r; };
  if (moderne) {
    LE = new TextDecoder().decode(u8.subarray(52, 55)) === "LSF"; const g = rel === 118, n33 = g ? 129 : 33;
    K = v.getUint16(70, LE); N = g ? Number(v.getBigUint64(79, LE)) : v.getUint32(79, LE);
    const tm = new TextDecoder("latin1").decode(u8.subarray(0, 1200)).indexOf("<map>") + 5;
    map = [...Array(14)].map((_, i) => Number(v.getBigUint64(tm + 8 * i, LE)));
    const lire = (k, bal, f) => [...Array(K)].map((_, i) => f(map[k] + bal.length + 2, i));
    typ = lire(2, "variable_types", (o, i) => v.getUint16(o + 2 * i, LE));
    noms = lire(3, "varnames", (o, i) => str(o + n33 * i, n33));
    fmt = lire(5, "formats", (o, i) => str(o + (g ? 57 : 49) * i, g ? 57 : 49));
    lab = lire(6, "value_label_names", (o, i) => str(o + n33 * i, n33));
    pos = map[9] + 6;
    for (let p = map[10] + 7; u8[p] === 71 && u8[p + 1] === 83;) { // « GSO »
      const vv = v.getUint32(p + 3, LE), o = g ? Number(v.getBigUint64(p + 7, LE)) : v.getUint32(p + 7, LE), q = p + (g ? 15 : 11), t = u8[q], n = v.getUint32(q + 1, LE);
      strl[vv + "," + o] = t === 130 ? str(q + 5, n) : ""; p = q + 5 + n;
    }
    for (let p = map[11] + 14; u8[p] === 60 && u8[p + 1] === 108;) { const n = v.getInt32(p + 5, LE); etiq[str(p + 9, n33)] = tableLabels(p + 9 + n33 + 3, LE); p += 9 + n33 + 3 + n + 6; }
  } else {
    LE = u8[1] === 2; K = v.getUint16(4, LE); N = v.getUint32(6, LE); let p = 109; const A = [...Array(K)];
    typ = A.map((_, i) => { const t = u8[p + i]; return t > 244 ? { 251: 65530, 252: 65529, 253: 65528, 254: 65527, 255: 65526 }[t] : t; }); p += K;
    noms = A.map((_, i) => str(p + 33 * i, 33)); p += 33 * K + 2 * (K + 1);
    fmt = A.map((_, i) => str(p + 49 * i, 49)); p += 49 * K;
    lab = A.map((_, i) => str(p + 33 * i, 33)); p += 33 * K + 81 * K;
    for (;;) { const t = u8[p], n = v.getInt32(p + 1, LE); p += 5; if (!t && !n) break; p += n; }
    pos = p;
  }
  const larg = t => t <= 2045 ? t : { 32768: 8, 65526: 8, 65527: 4, 65528: 4, 65529: 2, 65530: 1 }[t], W = typ.reduce((a, t) => a + larg(t), 0);
  if (pos + W * N > u8.length) throw new Error("Le fichier Stata est incomplet. Demandez un nouvel envoi.");
  if (!moderne) for (let p = pos + W * N; p + 40 < u8.length;) { const n = v.getInt32(p, LE); etiq[str(p + 4, 33)] = tableLabels(p + 40, LE); p += 40 + n; }
  const val = (o, t) => {
    if (t <= 2045) return str(o, t);
    if (t === 32768) { const g = rel === 118, a = g ? v.getUint16(o, LE) : v.getUint32(o, LE), b = g ? (LE ? v.getUint32(o + 2, LE) + v.getUint16(o + 6, LE) * 2 ** 32 : v.getUint16(o + 2) * 2 ** 32 + v.getUint32(o + 4)) : v.getUint32(o + 4, LE); return strl[a + "," + b] ?? ""; }
    const [x, max] = t === 65530 ? [v.getInt8(o), 100] : t === 65529 ? [v.getInt16(o, LE), 32740] : t === 65528 ? [v.getInt32(o, LE), 2147483620] : t === 65527 ? [v.getFloat32(o, LE), 1.7e38] : [v.getFloat64(o, LE), 8.98e307];
    return x > max ? "" : x;
  };
  const lignes = [];
  for (let i = 0; i < N; i++) { let o = pos + W * i; lignes.push(typ.map((t, j) => {
    let x = val(o, t); o += larg(t); if (typeof x !== "number") return x;
    if (/^%-?t?c/i.test(fmt[j]) && /^%-?tc/i.test(fmt[j])) return new Date(x - 315619200000).toISOString().slice(0, 19);
    if (/^%-?(td|d)/.test(fmt[j])) return jourIso(x - 3653);
    return etiq[lab[j]]?.[x] ?? x; })); }
  return [{ nom, colonnes: noms, lignes }];
};

P.lire = async (octets, nom) => {
  const u = octets instanceof Uint8Array ? octets : new Uint8Array(octets);
  if (/\.(xlsx|xlsm)$/i.test(nom)) return P.lireXlsx(u, nom);
  if (/\.dta$/i.test(nom)) return P.lireDta(u, nom);
  if (/\.(csv|txt|tsv)$/i.test(nom)) return P.lireCsv(u, nom);
  throw new Error("Format non pris en charge. Utilisez un fichier .xlsx, .dta ou .csv.");
};

// ---------- Écriture Excel (sans compression)
const CRC = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ n >>> 1 : n >>> 1; return n; });
const crc = u => { let c = -1; for (const b of u) c = CRC[(c ^ b) & 255] ^ c >>> 8; return (c ^ -1) >>> 0; };
function zipper(F) {
  const E = new TextEncoder(), M = [], C = []; let o = 0;
  for (const [n, t] of F) {
    const nb = E.encode(n), d = typeof t === "string" ? E.encode(t) : t, h = new DataView(new ArrayBuffer(30)), c = new DataView(new ArrayBuffer(46)), k = crc(d);
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x800, true); h.setUint16(12, 33, true); h.setUint32(14, k, true); h.setUint32(18, d.length, true); h.setUint32(22, d.length, true); h.setUint16(26, nb.length, true);
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x800, true); c.setUint16(14, 33, true); c.setUint32(16, k, true); c.setUint32(20, d.length, true); c.setUint32(24, d.length, true); c.setUint16(28, nb.length, true); c.setUint32(42, o, true);
    M.push(new Uint8Array(h.buffer), nb, d); C.push(new Uint8Array(c.buffer), nb); o += 30 + nb.length + d.length;
  }
  const tc = C.reduce((a, x) => a + x.length, 0), f = new DataView(new ArrayBuffer(22));
  f.setUint32(0, 0x06054b50, true); f.setUint16(8, F.length, true); f.setUint16(10, F.length, true); f.setUint32(12, tc, true); f.setUint32(16, o, true);
  const S = new Uint8Array(o + tc + 22); let p = 0; for (const x of [...M, ...C, new Uint8Array(f.buffer)]) { S.set(x, p); p += x.length; } return S;
}
const ech = s => String(s).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
P.zipper = zipper; P.ech = ech;
const lettre = i => { let s = ""; for (i++; i; i = (i - 1) / 26 | 0) s = String.fromCharCode(65 + (i - 1) % 26) + s; return s; };
// feuilles : [[nom, [entetes], [[..]]]]. Les dates « AAAA-MM-JJ » deviennent de vraies dates Excel.
P.ecrireXlsx = feuilles => {
  const cel = (x, r, c) => { const a = `r="${lettre(c)}${r}"`; if (x == null || x === "") return ""; if (typeof x === "number") return `<c ${a}><v>${x}</v></c>`;
    if (/^\d{4}-\d\d-\d\d$/.test(x)) return `<c ${a} s="1"><v>${Date.parse(x) / 864e5 + 25569}</v></c>`; return `<c ${a} t="inlineStr"><is><t xml:space="preserve">${ech(x)}</t></is></c>`; };
  const X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', NS = "http://schemas.openxmlformats.org/", R = NS + "officeDocument/2006/relationships", MT = "application/vnd.openxmlformats-officedocument.spreadsheetml.";
  return zipper([
    ["[Content_Types].xml", `${X}<Types xmlns="${NS}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${MT}sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${MT}styles+xml"/>${feuilles.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${MT}worksheet+xml"/>`).join("")}</Types>`],
    ["_rels/.rels", `${X}<Relationships xmlns="${NS}package/2006/relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ["xl/workbook.xml", `${X}<workbook xmlns="${NS}spreadsheetml/2006/main" xmlns:r="${R}"><sheets>${feuilles.map(([n], i) => `<sheet name="${ech(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets></workbook>`],
    ["xl/_rels/workbook.xml.rels", `${X}<Relationships xmlns="${NS}package/2006/relationships">${feuilles.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${R}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${feuilles.length + 1}" Type="${R}/styles" Target="styles.xml"/></Relationships>`],
    ["xl/styles.xml", `${X}<styleSheet xmlns="${NS}spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="3"><xf xfId="0"/><xf xfId="0" numFmtId="14" applyNumberFormat="1"/><xf xfId="0" fontId="1" applyFont="1"/></cellXfs></styleSheet>`],
    ...feuilles.map(([, e, L], i) => [`xl/worksheets/sheet${i + 1}.xml`, `${X}<worksheet xmlns="${NS}spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols><col min="1" max="${e.length}" width="18" customWidth="1"/></cols><sheetData><row r="1">${e.map((x, c) => `<c r="${lettre(c)}1" s="2" t="inlineStr"><is><t>${ech(x)}</t></is></c>`).join("")}</row>${L.map((l, r) => `<row r="${r + 2}">${l.map((x, c) => cel(x, r + 2, c)).join("")}</row>`).join("")}</sheetData></worksheet>`])
  ]);
};
}
