import { condense, condenseLines } from './text';
import { numbersOf, guardTranslation, guardUnits, guardGrounding } from './guard';
import { PRODUCT_ONLY, SECTION_KEYS, STATUS_RANK, type DocMatch, type Identity, type RecordV2, type SectionKey, type SectionOut, type SourceDoc, type SourceRef, type Status } from './types';

export type Translated = Partial<Record<SectionKey, { fr: string[]; ar: string[] }>>;
/** Reformulation/traduction (LLM ou fichier) : reçoit les extraits, rend FR + AR. Toujours contrôlée par le garde-fou. */
export type Translator = (input: { identity: Identity; excerpts: Partial<Record<SectionKey, { text: string; ref: string; lang: 'fr' | 'en'; level: 'product' | 'substance' }>> }) => Promise<Translated | null>;

const MEAL_CLASSES: Array<[string, RegExp]> = [
  ['avant', /avant (?:le |les |chaque )?repas|before meals?/i],
  ['pendant', /(?:pendant|au cours d[ue]s?|au moment d[ue]s?|lors d[ue]s?) (?:le |les |un |l’|l')?(?:repas|petit|déjeuner|diner|dîner)|with (?:a )?meals?|with food/i],
  ['apres', /apr[eè]s (?:le |les |chaque )?repas|after meals?/i],
  ['jeun', /à jeun|a jeun|empty stomach/i],
  ['indep', /indépendamment des repas|independamment des repas|with or without food|without regard to (?:meals|food)|quel que soit le moment/i],
];
export const mealClasses = (t: string) => MEAL_CLASSES.filter(([, re]) => re.test(t)).map(([k]) => k).sort().join('+');

interface Cand {
  doc: SourceDoc;
  match: DocMatch;
  excerpt: { text: string; ref: string };
  level: 'product' | 'substance';
  rank: number; // plus petit = meilleur
}

const rankOf = (d: SourceDoc, level: 'product' | 'substance') => (level === 'product' ? 0 : 10) + (d.language === 'fr' ? 0 : 2) + (d.kind === 'rcp' || d.kind === 'spl' ? 0 : 1);

export interface ComposeInput {
  identity: Identity;
  catalogueIds: string[];
  docs: Array<{ doc: SourceDoc; match: DocMatch }>;
  translator?: Translator | null;
  engine: string;
  now: string;
}

/**
 * Construit la fiche : une source par rubrique, statut par rubrique, conflits conservés, jamais de contenu hors source.
 *  - rubriques propres au produit (posologie, repas, mode d'administration) : uniquement documents compatibles/proches ;
 *  - rubriques générales (type, indications, contre-indications, interactions, précautions, effets) : documents de même substance admis, étiquetés « substance ».
 */
/** Budget de caractères par rubrique (extraits fidèles) ; toute coupure est signalée dans la fiche. */
const BUDGET: Record<SectionKey, number> = { type: 300, indications: 1200, timing: 1600, meals: 600, how: 900, contraindications: 1600, interactions: 1600, precautions: 3400, sideEffects: 2400 };

const NOTE = {
  mealsUnspecified: { fr: 'Non précisé dans la documentation consultée', ar: 'غير محدد في الوثائق التي تمت مراجعتها' },
  noInfo: { fr: 'Aucune information dans les documents retrouvés', ar: 'لا توجد معلومة في الوثائق التي تم العثور عليها' },
  truncated: { fr: 'Extrait abrégé : la suite figure dans le document source (lien ci-dessous)', ar: 'مقتطف مختصر: تتمة النص في الوثيقة المصدر (الرابط أدناه)' },
  substance: { fr: 'Information générale sur la substance active — pas propre à ce produit', ar: 'معلومة عامة عن المادة الفعالة — ليست خاصة بهذا المنتج' },
  excipients: {
    fr: 'Les mises en garde liées aux excipients (sucres, conservateurs, alcool…) sont celles du produit de référence : vérifier la composition du produit algérien',
    ar: 'التحذيرات المتعلقة بالسواغات (السكريات، المواد الحافظة، الكحول…) خاصة بالمنتج المرجعي: يجب التحقق من تركيب المنتج الجزائري',
  },
};
const addNote = (sec: SectionOut, n: { fr: string; ar: string }) => {
  sec.note = [sec.note, n.fr].filter(Boolean).join(' — ');
  sec.noteAr = [sec.noteAr, n.ar].filter(Boolean).join(' — ');
};

export async function composeRecord(inp: ComposeInput): Promise<RecordV2> {
  const { identity, docs } = inp;
  const review: string[] = [];
  const cands = new Map<SectionKey, Cand[]>();
  const usable = docs.filter((d) => d.match.level !== 'none');
  for (const { doc, match } of usable) {
    const level: 'product' | 'substance' = match.level === 'compatible' || match.level === 'close' || match.level === 'exact' ? 'product' : 'substance';
    for (const ex of doc.sections) {
      if (level === 'substance' && PRODUCT_ONLY.includes(ex.key)) continue;
      (cands.get(ex.key) ?? cands.set(ex.key, []).get(ex.key)!).push({ doc, match, excerpt: ex, level, rank: rankOf(doc, level) });
    }
  }
  const sections: RecordV2['sections'] = {};
  const excerptsForLlm: Parameters<Translator>[0]['excerpts'] = {};
  for (const key of SECTION_KEYS) {
    const list = (cands.get(key) ?? []).sort((a, b) => a.rank - b.rank);
    if (!list.length) {
      const examinedProduct = usable.some((u) => u.match.level === 'compatible' || u.match.level === 'close');
      sections[key] = {
        key, status: 'unavailable', level: PRODUCT_ONLY.includes(key) ? 'product' : 'substance', sources: [], origin: 'verbatim',
        note: (key === 'meals' && examinedProduct ? NOTE.mealsUnspecified : NOTE.noInfo).fr,
        noteAr: (key === 'meals' && examinedProduct ? NOTE.mealsUnspecified : NOTE.noInfo).ar,
      };
      continue;
    }
    const best = list[0];
    const sec: SectionOut = {
      key, level: best.level, status: 'partially_verified', origin: 'verbatim',
      sources: [{ docId: best.doc.docId, url: best.doc.url, ref: best.excerpt.ref }],
    };
    if (best.doc.language === 'fr') {
      const { items, truncated } = condenseLines(best.excerpt.text, BUDGET[key], { prefixHeadings: key === 'sideEffects' });
      sec.fr = items;
      if (truncated) addNote(sec, NOTE.truncated);
    }
    // conflits : autres documents de même niveau « produit » qui divergent sur les nombres (posologie) ou la relation aux repas
    if (best.level === 'product' && (key === 'timing' || key === 'meals')) {
      for (const o of list.slice(1).filter((x) => x.level === 'product')) {
        const differs = key === 'timing' ? numbersOf(o.excerpt.text).sort().join() !== numbersOf(best.excerpt.text).sort().join() : mealClasses(o.excerpt.text) !== mealClasses(best.excerpt.text) && !!mealClasses(o.excerpt.text);
        if (differs) {
          (sec.conflicts ??= []).push({ docId: o.doc.docId, ref: o.excerpt.ref, text: condense(o.excerpt.text, 400).join(' ') });
        }
      }
      if (sec.conflicts?.length) review.push(`conflit entre sources sur « ${key} »`);
    }
    if (best.match.differences.length && best.level === 'product') addNote(sec, { fr: `Référence proche : ${best.match.differences.join(' ; ')}`, ar: `مرجع قريب: ${best.match.differences.join(' ; ')}` });
    if (key === 'precautions' && best.level === 'product') addNote(sec, NOTE.excipients);
    if (best.level === 'substance') addNote(sec, NOTE.substance);
    sections[key] = sec;
    excerptsForLlm[key] = { text: best.excerpt.text, ref: best.excerpt.ref, lang: best.doc.language, level: best.level };
  }
  // reformulation / traduction contrôlées
  const tr = inp.translator && Object.keys(excerptsForLlm).length ? await inp.translator({ identity, excerpts: excerptsForLlm }) : null;
  if (tr) {
    for (const key of SECTION_KEYS) {
      const t = tr[key];
      const sec = sections[key];
      const ex = excerptsForLlm[key];
      if (!t || !sec || !ex) continue;
      const src = ex.text;
      const frJ = t.fr.join(' ');
      const arJ = t.ar.join(' ');
      const g = guardTranslation(src, frJ, arJ);
      const u = guardUnits(frJ, arJ);
      const gr = ex.lang === 'fr' ? guardGrounding(src, t.fr) : { ok: true, issues: [] as string[] };
      if (g.ok && u.ok && gr.ok && t.fr.length && t.ar.length) {
        sec.fr = t.fr;
        sec.ar = t.ar;
        sec.origin = 'llm';
      } else {
        review.push(`traduction rejetée (${key}) : ${[...g.issues, ...u.issues, ...gr.issues].join(' ; ') || 'texte vide'}`);
      }
    }
  }
  // statut de fiche
  const have = SECTION_KEYS.filter((k) => sections[k] && sections[k]!.status !== 'unavailable' && (sections[k]!.fr?.length || sections[k]!.ar?.length));
  const status: Status = !docs.length ? 'unavailable' : have.length ? 'partially_verified' : 'unverified';
  if (status === 'partially_verified' && have.some((k) => !sections[k]!.ar?.length)) review.push('version arabe absente ou rejetée pour certaines rubriques');
  if (identity.flags.length) review.push(...identity.flags.map((f) => `identité : ${f}`));
  const sources: SourceRef[] = docs
    .filter((d) => d.match.level !== 'none')
    .map(({ doc, match }) => ({ docId: doc.docId, source: doc.source, kind: doc.kind, url: doc.url, title: doc.title, retrievedAt: doc.retrievedAt, level: match.level, sourceId: doc.sourceId, differences: match.differences }));
  return {
    v: 2, identityKey: identity.key, catalogueIds: inp.catalogueIds,
    identity: { brand: identity.brand, dci: identity.dci, doseRaw: identity.doseRaw, form: identity.form, route: identity.route, release: identity.release, family: identity.family, flags: identity.flags },
    status, sections, sources, humanReview: { needed: status !== 'unavailable', reasons: [...new Set(['validation pharmaceutique humaine requise avant tout usage clinique', ...review])] },
    createdAt: inp.now, checkedAt: inp.now, engine: inp.engine, history: [{ at: inp.now, action: 'created', by: inp.engine, summary: `${have.length} rubrique(s) renseignée(s) ; statut ${status}` }],
  };
}

export const qualityScore = (r: RecordV2) =>
  STATUS_RANK[r.status] * 1000 + Object.values(r.sections).reduce((a, s) => a + (s && s.status !== 'unavailable' ? (s.level === 'product' ? 10 : 6) + (s.ar?.length ? 3 : 0) + (s.fr?.length ? 2 : 0) : 0), 0);
