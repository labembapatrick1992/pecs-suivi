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
P.estFichierPecs = t => { try { return JSON.parse(t).format === "pecs-enc-1"; } catch { return false; } };
P.dechiffrer = async (texte, mdp) => {
  const f = JSON.parse(texte);
  if (f.format !== "pecs-enc-1" || !(f.iter >= 100000 && f.iter <= 5000000)) throw new Error("format");
  const clair = await crypto.subtle.decrypt({ name: "AES-GCM", iv: d64(f.iv) }, await cle(mdp, d64(f.salt), f.iter, "decrypt"), d64(f.ct));
  return JSON.parse(new TextDecoder().decode(await flux(new Uint8Array(clair), new DecompressionStream("deflate"))));
};
// 16 signes sans ambiguïté (pas de 0/o, 1/l) : environ 79 bits
P.proposerMotDePasse = () => { const A = "abcdefghjkmnpqrstuvwxyz23456789", r = []; while (r.length < 16) { const b = crypto.getRandomValues(new Uint8Array(1))[0]; if (b < 248) r.push(A[b % 31]); } return r.join("").replace(/(.{4})(?=.)/g, "$1-"); };
}
