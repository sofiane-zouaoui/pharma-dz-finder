import type { Med } from './types';
import { norm } from './normalize';
import { canonDosage, primaryDose } from './dosage';
import { canonForm, classifyForm, releaseLabel, ROUTE_LABEL } from './forms';
import { baseKey } from './substance';

/**
 * COUCHE CLINIQUE À CORRESPONDANCE STRICTE.
 * La nomenclature algérienne ne contient aucune donnée clinique. Les informations affichées proviennent
 * EXCLUSIVEMENT de public/data/clinical-db.json (format du kit hybride) : chaque entrée cite un document officiel (RCP/notice) et n'est montrée que si
 * DCI + dosage + forme + voie + libération du produit algérien sont tous compatibles avec le produit de référence.
 *
 *  - level "exact"      : le document est celui du produit algérien lui-même (notice du fabricant). Réservé.
 *  - level "compatible" : document d'un produit de référence étranger, même substance, même dosage, même forme, même voie, même libération.
 */
export interface ClinicalSource {
  label: string;
  url: string;
  docType: 'RCP' | 'notice' | 'label' | 'autre';
  retrievedOn: string; // AAAA-MM-JJ
}

export interface ClinicalText {
  type?: string; // classe pharmacologique
  indications?: string;
  timing?: string; // quand le prendre — uniquement si établi dans la source
  meals?: string; // rapport aux repas — uniquement si établi dans la source
  how?: string; // mode d'administration
  contraindications?: string[];
  precautions?: string[];
  sideEffects?: string[];
}

export type RecordStatus = 'verified' | 'partially_verified' | 'needs_review' | 'unavailable' | 'rejected';

export interface ClinicalEntry {
  id: string;
  level: 'exact' | 'compatible';
  match: {
    dciSlugs: string[];
    activeBase?: string; // clé de substance (voir substance.ts) : accepte les variantes d'orthographe/sels
    dosages: string[]; // dosages canoniques (voir canonDosage)
    forms: string[]; // libellés de forme de la nomenclature acceptés (comparés après normalisation)
    routes: string[];
    releases: string[];
  };
  reference: { product: string; holder: string; country: string; cis?: string; documentDate: string; note?: string };
  fr: ClinicalText;
  ar: ClinicalText;
  sources: ClinicalSource[];
  status: RecordStatus; // statut de vérification de la fiche (voir clinical-db.json)
  matchedOn?: string[]; // caractéristiques ayant permis la correspondance
  preparedBy: string; // qui a extrait/traduit
  preparedOn: string;
  reviewedBy?: string; // pharmacien relecteur (facultatif)
}

export interface ClinicalStore {
  version: number;
  entries: ClinicalEntry[];
}

export function matchClinical(store: ClinicalStore | null, med: Med): ClinicalEntry | null {
  if (!store) return null;
  for (const e of store.entries) {
    const m = e.match;
    if (!(m.dciSlugs.includes(med.k) || (!!m.activeBase && m.activeBase === baseKey(med.d)))) continue;
    if (!m.dosages.includes(med.dose)) continue;
    if (!m.forms.some((f) => canonForm(f) === canonForm(med.f))) continue;
    if (!m.routes.includes(med.route)) continue;
    if (!m.releases.includes(med.release)) continue;
    if (!e.sources?.length) continue; // jamais d'information sans source
    return e;
  }
  return null;
}

/* ───────────── Base clinique « clinical-db.json » (format du kit hybride) → moteur de correspondance ───────────── */

export interface ClinicalLang {
  type?: string;
  uses?: string[];
  how_to_take?: string;
  timing?: string;
  with_food?: string;
  contraindications?: string[];
  precautions?: string[];
  side_effects?: string[];
}
export interface ClinicalRecord {
  id: string;
  match: { dci: string[]; strength: string; form: string; forms?: string[]; route?: string; release?: string; brand_aliases?: string[] };
  content: { fr: ClinicalLang; ar: ClinicalLang };
  provenance: {
    source_name: string; source_url: string; document_type?: string; source_version?: string; checked_at: string; notes?: string;
    source_id?: string; source_product?: string; source_holder?: string; source_country?: string; matched_on?: string[];
    prepared_by?: string; prepared_on?: string; reviewed_by?: string;
  };
  status: RecordStatus;
}
export interface ClinicalDb {
  meta?: Record<string, unknown>;
  records: ClinicalRecord[];
}

/** Libellés français/arabes tolérés dans « route » et « release » (l'enum interne reste la référence). */
const ROUTE_ALIAS: Record<string, string> = {
  oral: 'oral', orale: 'oral', parenteral: 'parenteral', injectable: 'parenteral', 'sous-cutanée': 'parenteral', ophthalmic: 'ophthalmic', ophtalmique: 'ophthalmic',
  otic: 'otic', auriculaire: 'otic', nasal: 'nasal', nasale: 'nasal', inhalation: 'inhalation', inhalée: 'inhalation', rectal: 'rectal', rectale: 'rectal',
  vaginal: 'vaginal', vaginale: 'vaginal', dermal: 'dermal', cutanée: 'dermal',
};
const RELEASE_ALIAS: Record<string, string> = {
  std: 'STD', immédiate: 'STD', immediate: 'STD', standard: 'STD', lp: 'LP', prolongée: 'LP', prolongee: 'LP', lm: 'LM', modifiée: 'LM', modifiee: 'LM', gr: 'GR', 'gastro-résistante': 'GR',
};
const toRoute = (r?: string) => ROUTE_ALIAS[(r ?? 'oral').toLowerCase()] ?? (r ?? 'oral');
const toRelease = (r?: string) => RELEASE_ALIAS[(r ?? 'STD').toLowerCase()] ?? (r ?? 'STD');

/** Seules les fiches « verified » ou « partially_verified » peuvent afficher du contenu ; needs_review / unavailable / rejected jamais. */
export const DISPLAYABLE: RecordStatus[] = ['verified', 'partially_verified'];

function lang(l: ClinicalLang): ClinicalText {
  return {
    type: l.type,
    indications: l.uses?.length ? l.uses.join(' ') : undefined,
    timing: l.timing || undefined,
    meals: l.with_food || undefined,
    how: l.how_to_take || undefined,
    contraindications: l.contraindications?.length ? l.contraindications : undefined,
    precautions: l.precautions?.length ? l.precautions : undefined,
    sideEffects: l.side_effects?.length ? l.side_effects : undefined,
  };
}

export function recordsToStore(db: ClinicalDb | null): ClinicalStore | null {
  if (!db?.records) return null;
  const entries: ClinicalEntry[] = db.records
    .filter((r) => DISPLAYABLE.includes(r.status))
    .map((r) => {
      const p = r.provenance;
      return {
        id: r.id,
        level: r.status === 'verified' ? 'exact' : 'compatible',
        status: r.status,
        matchedOn: p.matched_on,
        match: {
          dciSlugs: [],
          activeBase: baseKey(r.match.dci.join(' ')),
          dosages: [canonDosage(primaryDose(r.match.strength))],
          forms: r.match.forms?.length ? r.match.forms : [r.match.form],
          routes: [toRoute(r.match.route)],
          releases: [toRelease(r.match.release)],
        },
        reference: {
          product: p.source_product ?? p.source_name,
          holder: p.source_holder ?? '',
          country: p.source_country ?? '',
          cis: p.source_id,
          documentDate: p.source_version ?? p.checked_at,
          note: p.notes || undefined,
        },
        fr: lang(r.content.fr),
        ar: lang(r.content.ar),
        sources: p.source_url ? [{ label: p.source_name, url: p.source_url, docType: (p.document_type as ClinicalSource['docType']) ?? 'autre', retrievedOn: p.checked_at }] : [],
        preparedBy: p.prepared_by ?? 'non précisé',
        preparedOn: p.prepared_on ?? p.checked_at,
        reviewedBy: p.reviewed_by,
      } satisfies ClinicalEntry;
    });
  return { version: 3, entries };
}

let cached: Promise<ClinicalStore | null> | null = null;
/** Chargé à l'ouverture d'une fiche (pas au démarrage) : le catalogue reste indépendant des fiches cliniques. */
export function loadClinical(base = import.meta.env.BASE_URL): Promise<ClinicalStore | null> {
  cached ??= fetch(`${base}data/clinical-db.json`)
    .then((r) => (r.ok ? (r.json() as Promise<ClinicalDb>) : null))
    .then(recordsToStore)
    .catch(() => null);
  return cached;
}

export type DisplayStatus = 'verified' | 'partially_verified' | 'unverified' | 'unavailable';
/**
 * Statut affiché : « Vérifié » seulement si la fiche vient du produit lui-même ; « Partiellement vérifié » pour une référence
 * compatible (ou proche) ; « Non vérifié » si des références ont été examinées/trouvées mais ne correspondent pas ;
 * « Indisponible » si aucune information fiable n'est disponible.
 */
export function displayStatus(res: Resolution, hasCandidates: boolean): DisplayStatus {
  if (res.tier !== 'none' && res.entry) {
    if (res.entry.level === 'exact' && res.tier === 'compatible') return 'verified';
    return 'partially_verified';
  }
  return res.examined.length > 0 || hasCandidates ? 'unverified' : 'unavailable';
}

/* ───────────── Résolution par paliers (séparée de la validation) ───────────── */

export type Tier = 'compatible' | 'close' | 'none';
export interface Examined {
  entryId: string;
  product: string; // produit de référence examiné
  ok: boolean;
  reasons: string[]; // motifs exacts de rejet, ou différences acceptées
}
export interface Resolution {
  tier: Tier;
  entry: ClinicalEntry | null;
  differences: string[]; // différences restantes à afficher (palier « close »)
  examined: Examined[];
}

/** Familles de formes jugées proches (même voie, même libération, mêmes usages) : écart toujours signalé. */
const FAMILY_GROUPS: string[][] = [['sirop', 'solution buvable']];
const sameGroup = (a: string, b: string) => a === b || FAMILY_GROUPS.some((g) => g.includes(a) && g.includes(b));

/**
 * 1) Récupère TOUTES les références plausibles (même substance, par slug OU par substance de base).
 * 2) Évalue chacune : dosage, voie et libération doivent être identiques ; la forme peut différer seulement
 *    au sein d'un groupe proche (écart affiché). Une différence de dosage/voie/libération rejette toujours.
 */
export function resolveClinical(store: ClinicalStore | null, med: Med): Resolution {
  const none: Resolution = { tier: 'none', entry: null, differences: [], examined: [] };
  if (!store) return none;
  const medBase = baseKey(med.d);
  const examined: Examined[] = [];
  let compat: ClinicalEntry | null = null;
  let close: { e: ClinicalEntry; diffs: string[] } | null = null;
  for (const e of store.entries) {
    const m = e.match;
    const sameSubstance = m.dciSlugs.includes(med.k) || (!!m.activeBase && m.activeBase === medBase);
    if (!sameSubstance) continue; // autre substance : pas un candidat
    const reasons: string[] = [];
    const diffs: string[] = [];
    if (!m.dosages.includes(med.dose)) reasons.push(`dosage différent (${med.g ?? '?'} ≠ référence ${e.reference.product})`);
    if (!m.routes.includes(med.route)) reasons.push(`voie différente (${ROUTE_LABEL[med.route]})`);
    if (!m.releases.includes(med.release)) reasons.push(`libération différente (${releaseLabel(med.release)})`);
    const exactForm = m.forms.some((f) => canonForm(f) === canonForm(med.f));
    if (!exactForm) {
      const refFamilies = m.forms.map((f) => classifyForm(f).family);
      if (refFamilies.some((f) => sameGroup(f, med.family))) {
        diffs.push(`Forme : « ${med.f ?? '?'} » (produit algérien) ≠ « ${m.forms[0]} » (référence) — même voie et même libération`);
      } else reasons.push(`forme différente (« ${med.f ?? '?'} » ≠ « ${m.forms[0]} »)`);
    }
    if (!e.sources?.length) reasons.push('aucune source');
    const ok = reasons.length === 0;
    examined.push({ entryId: e.id, product: e.reference.product, ok, reasons: ok ? diffs : reasons });
    if (!ok) continue;
    if (diffs.length === 0) compat ??= e;
    else close ??= { e, diffs };
  }
  if (compat) return { tier: 'compatible', entry: compat, differences: [], examined };
  if (close) return { tier: 'close', entry: close.e, differences: close.diffs, examined };
  return { ...none, examined };
}
