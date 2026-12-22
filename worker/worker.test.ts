import { describe, it, expect } from 'vitest';
// @ts-expect-error worker JS sans types
import worker, { validateQuery } from './worker.js';

const get = (path: string, fetchMock: (u: string) => Response | Promise<Response>, cache?: Map<string, Response>, method = 'GET') => {
  const c = cache
    ? { match: async (r: Request) => cache.get(r.url)?.clone(), put: async (r: Request, res: Response) => void cache.set(r.url, res) }
    : null;
  const waits: Promise<unknown>[] = [];
  return worker
    .fetch(new Request(`https://api.test${path}`, { method }), { ALLOWED_ORIGIN: '' }, { waitUntil: (p: Promise<unknown>) => waits.push(p) }, { fetch: async (u: string) => fetchMock(u), cache: c })
    .then(async (res: Response) => {
      await Promise.all(waits);
      return res;
    }) as Promise<Response>;
};
const ok = (data: unknown, status = 200, headers: Record<string, string> = {}) => new Response(JSON.stringify(data), { status, headers });
const upstream = (u: string): Response => {
  if (u.includes('medicaments-api.giygas.dev')) {
    expect(u).not.toContain('pageSize'); // l'API BDPM refuse pageSize sans page / search combiné
    return ok([{ cis: 62611660, elementPharmaceutique: 'VASTAREL 35 mg', formePharmaceutique: 'comprimé pelliculé à libération modifiée', voiesAdministration: ['orale'], etatComercialisation: 'Commercialisée', titulaire: 'SERVIER', composition: [{ denominationSubstance: 'DICHLORHYDRATE DE TRIMETAZIDINE', dosage: '35 mg', referenceDosage: 'un comprimé', natureComposant: 'SA' }] }]);
  }
  if (u.includes('dailymed')) return ok({ data: [{ setid: 'abc', title: 'TRIMETAZIDINE', spl_version: 2, published_date: 'Jan 1, 2025' }], metadata: { total_elements: 1 } });
  return ok({ error: { code: 'NOT_FOUND' } }, 404); // openFDA : aucun résultat
};

describe('validation de la requête (contraintes réelles de l’API BDPM)', () => {
  it('3–50 caractères, ≤ 6 mots, caractères autorisés', () => {
    expect(validateQuery('ab').error).toMatch(/3 caractères/);
    expect(validateQuery('x'.repeat(51)).error).toMatch(/50/);
    expect(validateQuery('a b c d e f g').error).toMatch(/6 mots/);
    expect(validateQuery('para<script>').error).toMatch(/non autorisés/);
    expect(validateQuery('  paracetamol   500 ').q).toBe('paracetamol 500');
  });
});

describe('routes', () => {
  it('health + CORS + OPTIONS', async () => {
    const r = await get('/api/health', () => ok({}));
    expect(r.status).toBe(200);
    expect(r.headers.get('access-control-allow-origin')).toBe('*');
    expect((await get('/api/source-search', () => ok({}), undefined, 'OPTIONS')).status).toBe(204);
    expect((await get('/api/source-search?q=abc', () => ok({}), undefined, 'POST')).status).toBe(405);
  });
  it('source-search : agrège les 3 sources, statut needs_review, openFDA 404 = vide', async () => {
    const r = await get('/api/source-search?q=trimetazidine', upstream);
    const b = await r.json();
    expect(r.status).toBe(200);
    expect(b.status).toBe('needs_review');
    expect(b.sources.map((s: { source: string }) => s.source)).toEqual(['bdpm', 'dailymed', 'openfda']);
    expect(b.sources[0].items[0]).toMatchObject({ id: '62611660', url: expect.stringContaining('/medicament/62611660/extrait'), marketed: true });
    expect(b.sources[0].items[0].composition[0].substance).toMatch(/TRIMETAZIDINE/);
    expect(b.sources[2]).toMatchObject({ ok: true, count: 0 });
    expect(b.warning).toMatch(/aucune équivalence/i);
  });
  it('requête invalide → 400 sans appel amont', async () => {
    let calls = 0;
    const r = await get('/api/source-search?q=ab', () => (calls++, ok({})));
    expect(r.status).toBe(400);
    expect(calls).toBe(0);
  });
  it('une source en panne n’annule pas les autres ; 429 et « too broad » explicites', async () => {
    const r = await get('/api/source-search?q=paracetamol', (u) => {
      if (u.includes('giygas')) return ok({ message: 'Search too broad' }, 400);
      if (u.includes('dailymed')) return ok({}, 429, { 'retry-after': '30' });
      return ok({ results: [{ set_id: 's1', openfda: { brand_name: ['X'], generic_name: ['ACETAMINOPHEN'] }, effective_time: '20250101' }], meta: { results: { total: 1 } } });
    });
    const b = await r.json();
    expect(r.status).toBe(200);
    expect(b.sources[0]).toMatchObject({ ok: false, too_broad: true });
    expect(b.sources[1]).toMatchObject({ ok: false, error: 'limite de débit atteinte', retry_after: '30' });
    expect(b.sources[2].ok).toBe(true);
  });
  it('USAN : paracetamol est cherché comme acetaminophen côté américain', async () => {
    const seen: string[] = [];
    await get('/api/source-search?q=paracetamol', (u) => (seen.push(u), upstream(u)));
    expect(seen.find((u) => u.includes('dailymed'))).toContain('acetaminophen');
    expect(seen.find((u) => u.includes('api.fda.gov'))).toContain('acetaminophen');
  });
  it('toutes sources en panne → 502 non mis en cache ; succès mis en cache (2ᵉ appel sans amont)', async () => {
    const cache = new Map<string, Response>();
    const down = await get('/api/source-search?q=paracetamol', () => ok({}, 500), cache);
    expect(down.status).toBe(502);
    expect(cache.size).toBe(0);
    let calls = 0;
    await get('/api/source-search?q=diosmine', (u) => (calls++, upstream(u)), cache);
    const first = calls;
    const r2 = await get('/api/source-search?q=diosmine', (u) => (calls++, upstream(u)), cache);
    expect(calls).toBe(first);
    expect(r2.headers.get('x-cache')).toBe('HIT');
  });
  it('délai dépassé → erreur de source, pas de blocage', async () => {
    const r = await get('/api/source-search?q=diosmine', (u) => {
      if (u.includes('giygas')) throw Object.assign(new Error('abort'), { name: 'AbortError' });
      return upstream(u);
    });
    const b = await r.json();
    expect(b.sources[0]).toMatchObject({ ok: false, error: 'délai dépassé' });
  });
  it('/api/clinical ne produit jamais d’information clinique', async () => {
    const r = await get('/api/clinical?dci=x&strength=1&form=cp', () => ok({}));
    expect(r.status).toBe(404);
    expect((await r.json()).status).toBe('not_found');
    expect((await get('/api/clinical?dci=x', () => ok({}))).status).toBe(400);
  });
});
