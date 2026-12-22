/**
 * PharmaDZ Finder — passerelle API (Cloudflare Worker), adaptée du worker.js du kit hybride.
 *
 * Routes
 *   GET /api/health
 *   GET /api/source-search?q=<2-6 mots, 3-50 car.>   candidats documentaires BDPM + DailyMed + openFDA
 *   GET /api/clinical?dci=&strength=&form=           volontairement « not_found » : les fiches vérifiées vivent dans clinical-db.json (site)
 *
 * RÈGLE : ces sources étrangères servent à TROUVER des documents candidats. Rien n'est jamais renvoyé comme « vérifié »
 * (status = needs_review) et rien n'est écrit dans la base clinique vérifiée.
 *
 * Corrections par rapport au worker du kit :
 *  - l'API BDPM refuse `pageSize` sans `page` et refuse de combiner `search` avec un autre paramètre → `search` seul ;
 *  - l'API BDPM exige 3–50 caractères, ≤ 6 mots, jeu de caractères restreint (sinon HTTP 400) → validation en amont ;
 *  - erreurs « Search too broad » (400) et limitation de débit (429 + Retry-After) renvoyées explicitement par source ;
 *  - CORS (site et API sont sur deux origines), délai d'attente par source, sources indépendantes (une panne n'annule pas les autres),
 *    pas de mise en cache des erreurs.
 */
const BDPM_API = 'https://medicaments-api.giygas.dev/v1';
const DAILYMED = 'https://dailymed.nlm.nih.gov/dailymed/services/v2/spls.json';
const OPENFDA = 'https://api.fda.gov/drug/label.json';
const TIMEOUT_MS = 6000;
const MAX_ITEMS = 10;
const ALLOWED = /^[a-zA-Z0-9àâäéèêëïîôöùûüÿçÀÂÄÉÈÊËÏÎÔÖÙÛÜŸÇ\s\-.+/']+$/;

/** Dénominations communes françaises ≠ américaines (DailyMed/openFDA emploient les noms USAN). */
const USAN = {
  paracetamol: 'acetaminophen', adrenaline: 'epinephrine', noradrenaline: 'norepinephrine', salbutamol: 'albuterol',
  ciclosporine: 'cyclosporine', rifampicine: 'rifampin', amoxicilline: 'amoxicillin', ciprofloxacine: 'ciprofloxacin',
  ibuprofene: 'ibuprofen', metformine: 'metformin', omeprazole: 'omeprazole', diclofenac: 'diclofenac', furosemide: 'furosemide',
  gosereline: 'goserelin', trimetazidine: 'trimetazidine', diosmine: 'diosmin', 'alpha-amylase': 'amylase',
};

const cors = (origin) => ({
  'access-control-allow-origin': origin || '*',
  'access-control-allow-methods': 'GET, OPTIONS',
  'access-control-allow-headers': 'content-type',
  vary: 'origin',
});
const json = (data, status, env, extra = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', ...cors(env?.ALLOWED_ORIGIN), ...extra },
  });

export const norm = (s) => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

export function validateQuery(raw) {
  const q = (raw || '').replace(/\s+/g, ' ').trim();
  if (q.length < 3) return { error: 'q doit contenir au moins 3 caractères' };
  if (q.length > 50) return { error: 'q ne doit pas dépasser 50 caractères' };
  if (q.split(' ').length > 6) return { error: 'q ne doit pas dépasser 6 mots' };
  if (!ALLOWED.test(q)) return { error: 'q contient des caractères non autorisés' };
  return { q };
}

async function getJson(url, fetchImpl) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  try {
    const res = await fetchImpl(url, { headers: { accept: 'application/json' }, signal: ctl.signal });
    let data = null;
    try {
      data = await res.json();
    } catch {
      /* corps non JSON */
    }
    return { ok: res.ok, status: res.status, data, retryAfter: res.headers?.get?.('retry-after') ?? null };
  } catch (e) {
    return { ok: false, status: 0, data: null, timeout: e?.name === 'AbortError' };
  } finally {
    clearTimeout(timer);
  }
}

const fail = (source, label, r, msg) => ({
  source, label, ok: false, count: 0, items: [],
  error: r.timeout ? 'délai dépassé' : r.status === 429 ? 'limite de débit atteinte' : msg || `HTTP ${r.status}`,
  ...(r.retryAfter ? { retry_after: r.retryAfter } : {}),
});

export async function searchBdpm(q, f) {
  const r = await getJson(`${BDPM_API}/medicaments?search=${encodeURIComponent(q)}`, f);
  if (!r.ok) {
    const msg = typeof r.data?.message === 'string' ? r.data.message : typeof r.data?.error === 'string' ? r.data.error : undefined;
    if (r.status === 400 && /too broad/i.test(msg || '')) return { ...fail('bdpm', 'BDPM (France)', r, 'recherche trop large : précisez (dosage, forme)'), too_broad: true };
    return fail('bdpm', 'BDPM (France)', r, msg);
  }
  const list = Array.isArray(r.data) ? r.data : Array.isArray(r.data?.data) ? r.data.data : [];
  const items = list.slice(0, MAX_ITEMS).map((m) => ({
    id: String(m.cis),
    name: m.elementPharmaceutique,
    form: m.formePharmaceutique,
    routes: m.voiesAdministration ?? [],
    marketed: /commercialis/i.test(m.etatComercialisation ?? '') && !/non commercialis/i.test(m.etatComercialisation ?? ''),
    holder: m.titulaire,
    composition: (m.composition ?? []).map((c) => ({ substance: c.denominationSubstance, dosage: c.dosage, reference: c.referenceDosage, nature: c.natureComposant })),
    url: `https://base-donnees-publique.medicaments.gouv.fr/medicament/${m.cis}/extrait`,
  }));
  return { source: 'bdpm', label: 'BDPM (France)', ok: true, count: list.length, items };
}

export async function searchDailyMed(q, f) {
  const name = USAN[norm(q)] ?? q;
  const r = await getJson(`${DAILYMED}?drug_name=${encodeURIComponent(name)}&pagesize=${MAX_ITEMS}`, f);
  if (!r.ok) return fail('dailymed', 'DailyMed (États-Unis)', r);
  const list = Array.isArray(r.data?.data) ? r.data.data : [];
  return {
    source: 'dailymed', label: 'DailyMed (États-Unis)', ok: true, count: r.data?.metadata?.total_elements ?? list.length,
    items: list.slice(0, MAX_ITEMS).map((x) => ({ id: x.setid, name: x.title, version: x.spl_version, published: x.published_date, url: `https://dailymed.nlm.nih.gov/dailymed/lookup.cfm?setid=${x.setid}` })),
  };
}

export async function searchOpenFda(q, f) {
  const name = (USAN[norm(q)] ?? q).replace(/"/g, '');
  const search = `openfda.generic_name:"${name}"+openfda.brand_name:"${name}"`;
  const r = await getJson(`${OPENFDA}?search=${encodeURIComponent(search).replace(/%2B/g, '+')}&limit=5`, f);
  if (r.status === 404) return { source: 'openfda', label: 'openFDA (États-Unis)', ok: true, count: 0, items: [] }; // openFDA : 404 = aucun résultat
  if (!r.ok) return fail('openfda', 'openFDA (États-Unis)', r, r.data?.error?.message);
  const list = Array.isArray(r.data?.results) ? r.data.results : [];
  return {
    source: 'openfda', label: 'openFDA (États-Unis)', ok: true, count: r.data?.meta?.results?.total ?? list.length,
    items: list.slice(0, 5).map((x) => ({
      id: x.set_id || x.id, name: (x.openfda?.brand_name ?? x.openfda?.generic_name ?? [''])[0], generic: x.openfda?.generic_name ?? [],
      effective: x.effective_time, url: x.set_id ? `https://dailymed.nlm.nih.gov/dailymed/lookup.cfm?setid=${x.set_id}` : undefined,
    })),
  };
}

export default {
  async fetch(request, env, ctx, deps = {}) {
    const fetchImpl = deps.fetch ?? fetch;
    const cache = deps.cache ?? (typeof caches !== 'undefined' ? caches.default : null);
    const url = new URL(request.url);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(env?.ALLOWED_ORIGIN) });
    if (request.method !== 'GET') return json({ error: 'méthode non autorisée' }, 405, env);

    if (url.pathname === '/api/health') return json({ ok: true, service: 'pharmadz-api', version: '1.1', sources: ['bdpm', 'dailymed', 'openfda'] }, 200, env);

    if (url.pathname === '/api/source-search') {
      const v = validateQuery(url.searchParams.get('q'));
      if (v.error) return json({ error: v.error }, 400, env);
      const cacheKey = new Request(`${url.origin}/api/source-search?q=${encodeURIComponent(norm(v.q))}`);
      const hit = cache ? await cache.match(cacheKey) : null;
      if (hit) return new Response(hit.body, { status: hit.status, headers: { ...Object.fromEntries(hit.headers), ...cors(env?.ALLOWED_ORIGIN), 'x-cache': 'HIT' } });
      const sources = await Promise.all([searchBdpm(v.q, fetchImpl), searchDailyMed(v.q, fetchImpl), searchOpenFda(v.q, fetchImpl)]);
      const anyOk = sources.some((s) => s.ok);
      const body = {
        status: 'needs_review',
        query: v.q,
        warning: 'Candidats documentaires uniquement : bases française et américaines, non validées pour un produit algérien. Aucune équivalence n’est établie automatiquement.',
        sources,
      };
      if (!anyOk) return json({ ...body, error: 'toutes les sources sont indisponibles' }, 502, env, { 'cache-control': 'no-store' });
      const res = json(body, 200, env, { 'cache-control': 'public, max-age=3600' });
      if (cache && ctx?.waitUntil) ctx.waitUntil(cache.put(cacheKey, res.clone()));
      return res;
    }

    if (url.pathname === '/api/clinical') {
      const dci = url.searchParams.get('dci') || '';
      const strength = url.searchParams.get('strength') || '';
      const form = url.searchParams.get('form') || '';
      if (!dci || !strength || !form) return json({ error: 'dci, strength et form sont obligatoires' }, 400, env);
      return json(
        {
          status: 'not_found',
          message: 'Les fiches cliniques vérifiées sont servies par le site (clinical-db.json) ; ce service ne produit aucune information clinique.',
          requested_match: { dci, strength, form, route: url.searchParams.get('route') || '', release: url.searchParams.get('release') || '' },
          next_step: 'Utiliser /api/source-search pour trouver des documents candidats, puis créer une fiche FR/AR vérifiée.',
        },
        404,
        env,
      );
    }
    return json({ error: 'not_found' }, 404, env);
  },
};
