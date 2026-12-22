/**
 * PharmaDZ Finder - Cloudflare Worker API bridge
 * Routes:
 *   GET /api/clinical?brand=...&dci=...&strength=...&form=...
 *   GET /api/source-search?q=...
 *
 * IMPORTANT: External foreign drug databases are discovery sources only.
 * Never return their clinical content as verified without strict product match
 * and editorial review. This bridge deliberately returns candidates as
 * needs_review and does not write them into the verified JSON database.
 */
const API_BASE = "https://medicaments-api.giygas.dev/v1";
const json = (data, status=200) => new Response(JSON.stringify(data), {
  status, headers: {"content-type":"application/json; charset=utf-8",
  "cache-control":"public, max-age=300"}
});
const norm = s => (s||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"")
  .toLowerCase().replace(/[^a-z0-9]+/g," ").trim();

export default {
 async fetch(request, env, ctx) {
  const url = new URL(request.url);
  if (url.pathname === "/api/health") return json({ok:true,service:"pharmadz-api",version:"1.0"});
  if (url.pathname === "/api/source-search") {
    const q = (url.searchParams.get("q")||"").trim();
    if (q.length < 2) return json({error:"q doit contenir au moins 2 caractères"},400);
    const cacheKey = new Request(url.toString(), request);
    const cache = caches.default;
    let response = await cache.match(cacheKey);
    if (!response) {
      try {
        const upstream = await fetch(`${API_BASE}/medicaments?search=${encodeURIComponent(q)}&pageSize=20`, {
          headers: {"accept":"application/json"}
        });
        if (!upstream.ok) return json({error:"source externe indisponible",upstream_status:upstream.status},502);
        const data = await upstream.json();
        response = json({
          source:"API Médicaments FR / BDPM",
          warning:"Base française : résultats candidats uniquement, non validés pour un produit algérien.",
          status:"needs_review", results:data
        });
        ctx.waitUntil(cache.put(cacheKey,response.clone()));
      } catch (e) { return json({error:"échec de la source externe"},502); }
    }
    return response;
  }
  if (url.pathname === "/api/clinical") {
    const dci = url.searchParams.get("dci")||"";
    const strength = url.searchParams.get("strength")||"";
    const form = url.searchParams.get("form")||"";
    if (!dci || !strength || !form)
      return json({error:"dci, strength et form sont obligatoires"},400);
    // Le vrai endpoint doit interroger clinical-db.json côté application.
    // Pas de fallback clinique automatique à partir d'une simple recherche de nom.
    return json({
      status:"not_found",
      message:"Aucune fiche clinique locale validée pour cette combinaison exacte.",
      requested_match:{dci,strength,form,route:url.searchParams.get("route")||"",release:url.searchParams.get("release")||""},
      next_step:"Consulter les sources documentaires puis créer une fiche vérifiée FR/AR."
    },404);
  }
  return json({error:"not_found"},404);
 }
};
