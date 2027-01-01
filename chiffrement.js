// Chiffrement partagé par l'outil et l'appli : PBKDF2-SHA256 (600 000 tours) puis AES-256-GCM, contenu compressé.
{
const P = globalThis.PECS ??= {};
const b64 = u => { let s = ""; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
const d64 = t => Uint8Array.from(atob(t), c => c.charCodeAt(0));
const flux = async (u, T) => new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(T)).arrayBuffer());
const cle = async (mdp, salt, iterations, usage) => crypto.subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt, iterations },
  await crypto.subtle.importKey("raw", new TextEncoder().encode(mdp.trim()), "PBKDF2", false, ["deriveKey"]), { name: "AES-GCM", length: 256 }, false, [usage]);

P.chiffrer = async (objet, mdp) => {
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12)), iter = 600000;
  const clair = await flux(new TextEncoder().encode(JSON.stringify(objet)), new CompressionStream("deflate"));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await cle(mdp, salt, iter, "encrypt"), clair));
  return JSON.stringify({ format: "pecs-enc-1", iter, salt: b64(salt), iv: b64(iv), ct: b64(ct) });
};
// Un fichier, plusieurs accès : chaque code ouvre son propre bloc, qui ne contient que les données de cet accès.
// Les blocs sont mélangés et sans étiquette : le fichier public montre seulement leur nombre et leur taille.
const norme = c => String(c).toLowerCase().replace(/[^a-z0-9]/g, "");
P.chiffrerAcces = async acces => {
  if (!acces.length || new Set(acces.map(a => norme(a.code))).size < acces.length || acces.some(a => norme(a.code).length < 16)) throw new Error("codes d'accès absents, trop courts ou en double");
  const salt = crypto.getRandomValues(new Uint8Array(16)), iter = 600000, blocs = [];
  for (const a of acces) { const iv = crypto.getRandomValues(new Uint8Array(12)), clair = await flux(new TextEncoder().encode(JSON.stringify(a.donnees)), new CompressionStream("deflate"));
    blocs.push({ iv: b64(iv), ct: b64(new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await cle(norme(a.code), salt, iter, "encrypt"), clair))) }); }
  for (let i = blocs.length - 1; i > 0; i--) { const j = crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1); [blocs[i], blocs[j]] = [blocs[j], blocs[i]]; }
  return JSON.stringify({ format: "pecs-enc-2", iter, salt: b64(salt), blocs });
};
// Extrait pour un superviseur : ses équipes, leurs grappes et leurs fiches, rien d'autre.
P.extraireEquipes = (d, equipes, acces) => {
  const T = new Set(equipes.map(String)), gi = new Map(), ei = new Map(), G = [], E = []; d.grappes.forEach((g, i) => { if (T.has(String(g[2]))) { gi.set(i, G.length); G.push(g); } });
  const e = i => { if (i < 0) return -1; if (!ei.has(i)) { ei.set(i, E.length); E.push(d.enqueteurs[i]); } return ei.get(i); };
  d.enqueteurs.forEach((x, i) => { if (T.has(String(x[1]))) e(i); });
  const garder = L => (L ?? []).filter(x => gi.has(x[0])).map(x => [gi.get(x[0]), e(x[1]), ...x.slice(2)]);
  const { couv, ...base } = d; // la couverture provisoire est réservée à HKI et CODHOD
  return { ...base, acces, grappes: G, menages: garder(d.menages), denQ: garder(d.denQ), revisites: garder(d.revisites), journal: d.journal.filter(j => j[1] >= 0 ? gi.has(j[1]) : j[2] >= 0 && T.has(String(d.enqueteurs[j[2]][1]))).map(j => [j[0], j[1] >= 0 ? gi.get(j[1]) : -1, e(j[2]), ...j.slice(3)]), enqueteurs: E };
};
P.estFichierPecs = t => { try { return /^pecs-enc-[12]$/.test(JSON.parse(t).format); } catch { return false; } };
P.dechiffrer = async (texte, mdp) => {
  const f = JSON.parse(texte);
  if (!/^pecs-enc-[12]$/.test(f.format) || !(f.iter >= 100000 && f.iter <= 5000000)) throw new Error("format");
  const k = await cle(f.format === "pecs-enc-2" ? norme(mdp) : mdp, d64(f.salt), f.iter, "decrypt"); let clair = null;
  for (const b of f.blocs ?? [f]) try { clair = await crypto.subtle.decrypt({ name: "AES-GCM", iv: d64(b.iv) }, k, d64(b.ct)); break; } catch {}
  if (!clair) throw new Error("code");
  return JSON.parse(new TextDecoder().decode(await flux(new Uint8Array(clair), new DecompressionStream("deflate"))));
};
// 16 signes sans ambiguïté (pas de 0/o, 1/l) : environ 79 bits
P.proposerMotDePasse = () => { const A = "abcdefghjkmnpqrstuvwxyz23456789", r = []; while (r.length < 16) { const b = crypto.getRandomValues(new Uint8Array(1))[0]; if (b < 248) r.push(A[b % 31]); } return r.join("").replace(/(.{4})(?=.)/g, "$1-"); };
}
