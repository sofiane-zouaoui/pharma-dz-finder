import type { Route } from './types';
import { norm } from './normalize';

/**
 * Classification DÉDUITE du libellé de forme galénique de la nomenclature (voie, famille de forme, libération).
 * Sert uniquement à séparer prudemment les produits de même DCI ; ce n'est PAS une donnée de la nomenclature.
 */
export interface FormInfo {
  route: Route;
  family: string;
  release: string; // "STD" ou drapeaux triés joints par "+"
}

const R = {
  ophth: /\b(collyre|colly|ophtalm\w*|ophtal\w*|opht|oculaire\w*)\b/,
  otic: /\b(auric\w*|auri|aurc|otique)\b/,
  nasal: /\b(nasal\w*|nasale|nas|aero nas|spray nasal\w*)\b|pulv\w* nas|susp\w* nas/,
  inhal: /\b(inhal\w*|inha|aero\w*|aerosol|nebul\w*|neb|gaz|vapeur)\b/,
  rectal: /\b(supposit\w*|suppo\w*|supp0\w*|rectal\w*|rect|rec)\b/,
  vaginal: /\b(ovule\w*|vaginal\w*|vagin\w*|gynec\w*)\b/,
  parenteral:
    /\b(inj\w*|perf\w*|perfusion|lyoph\w*|lyophi\w*|solvants?|solv|solvt|seringue|sering\w*|stylo|cartouche\w*|carpule\w*|implant|dialyse\w*|hemodialyse|hemofiltration|intrathecale|intravitre\w*|iv|im|sc|plr)\b|\bi v\b|\bi m\b|\bs c\b|\bpdre\b.*\bsol\b.*\bp\b.*\bper\w*/,
  dermalStrong:
    /\b(transdermi\w*|pde|collu\w*|tampon|bandelette|creme\w*|pommade\w*|lotion|derm\w*|cutan\w*|shampo\w*|shampoing|mousse|mousant|vernis|baume|patch|externe|locale|local|loc|applic\w*|appli|appl|gingival\w*|collutoire|bain de bouche|bouche)\b/,
  gel: /\bgel\b/,
  oralStrong: /\b(solbuv|buv\w*|buvale|buvabe|orale?|oral|sublingual\w*|croquer|sucer|gastro enterale|gouttes?|gttes?|amp buv)\b|\bsol\s*or\b|\bor\b/,
  oralWeak:
    /\b(cp|com\w*|copr\w*|gelule\w*|gellule\w*|gelulle|gle|capsule\w*|dragee\w*|drg|caps|gls|grles|micgr|micrgles|gles?|granule\w*|sachet\w*|microgranule\w*|micro granule\w*|sirop\w*|poudre|pdre)\b/,
};

function detectRoute(input: string): Route {
  if (!input) return 'unknown';
  // « sous cutané » = injection (et non voie cutanée)
  const n = input.replace(/sous cutan\w*/g, ' sc ');
  const hits = new Set<Route>();
  if (R.ophth.test(n) && !/intravitre/.test(n)) hits.add('ophthalmic');
  if (R.otic.test(n)) hits.add('otic');
  if (R.nasal.test(n)) hits.add('nasal');
  if (R.inhal.test(n) && !/\bsol\b.*\bbuv/.test(n)) hits.add('inhalation');
  const vaginal = R.vaginal.test(n);
  if (R.rectal.test(n) && !(vaginal && !/\b(rectal\w*|rect)\b/.test(n))) hits.add('rectal');
  if (vaginal) hits.add('vaginal');
  if (R.parenteral.test(n)) {
    // « lyophilisat oral sublingual » : oral, pas injectable
    if (!(/\b(oral\w*|sublingual\w*)\b/.test(n) && !/\b(inj\w*|perf\w*)\b/.test(n))) hits.add('parenteral');
  }
  // crème / pommade / gel / lotion sont des supports génériques : ils ne définissent une voie
  // « cutanée » que si aucune voie plus spécifique n'est indiquée.
  if (R.dermalStrong.test(n)) {
    const specific = ['ophthalmic', 'otic', 'nasal', 'inhalation', 'rectal', 'vaginal', 'parenteral'].some((r) =>
      hits.has(r as Route),
    );
    if (!specific || /\b(creme|pommade|lotion|derm\w*)\b/.test(n) === false) {
      if (!specific) hits.add('dermal');
    }
  }
  const oralStrong = R.oralStrong.test(n);
  const oralWeak = R.oralWeak.test(n);

  if (R.gel.test(n) && hits.size === 0 && !oralStrong) hits.add('dermal');

  // « sol. A DILUER P. PERF » etc. : "gouttes" auriculaires/oculaires ne sont pas oraux
  const nonOral = [...hits].filter((h) => h !== 'oral');
  if (oralStrong && !(hits.has('ophthalmic') || hits.has('otic') || hits.has('nasal') || hits.has('dermal'))) {
    if (nonOral.length === 0) return 'oral';
    // oral explicite + autre voie explicite (ex. « injectable et buvable ») → plusieurs voies
    if (!(nonOral.length === 1 && nonOral[0] === 'inhalation')) return 'multiple';
  }
  if (nonOral.length === 1) return nonOral[0];
  if (nonOral.length > 1) {
    // gélules/comprimés + voie spécifique : la voie spécifique l'emporte ; combinaison de voies → multiple
    if (hits.has('inhalation') && nonOral.length === 2 && hits.has('nasal')) return 'nasal';
    return 'multiple';
  }
  if (oralWeak) return 'oral';
  return 'unknown';
}

function detectRelease(n: string): string {
  const f = new Set<string>();
  if (/prolong\w*|retard\w*|\blp\b|\blib\w*\.? ?pro\b|\bpro\b/.test(n)) f.add('LP');
  if (/modifi\w*|double liberation|bicouche|\blib\w*\.? ?mod\b|\blib mod\b/.test(n)) f.add('LM');
  if (/gast\w*\s?resist\w*|gastrorsist\w*|gastroresist\w*|enteri\w*/.test(n)) f.add('GR');
  if (/orodispers\w*/.test(n)) f.add('OD');
  else if (/dispers\w*/.test(n)) f.add('DISP');
  if (/efferv\w*/.test(n)) f.add('EFF');
  if (/croquer|sucer/.test(n)) f.add('CHEW');
  if (/sublingual\w*/.test(n)) f.add('SL');
  return f.size ? [...f].sort().join('+') : 'STD';
}

const FAMILIES: Array<[RegExp, string, Route[]?]> = [
  [/suppos?it|\bsuppo\w*|\bsupp0\w*/, 'suppositoire'],
  [/ovule|capsule molle vag|capsule vag/, 'ovule'],
  [/pommade\w* (ophtalm|opht)/, 'pommade ophtalmique'],
  [/gel\w* (ophtalm|opht)/, 'gel ophtalmique'],
  [/collyre|colly/, 'collyre'],
  [/implant/, 'implant'],
  [/lyoph|(poudre|pdre).*(inj|perf)|(inj|perf).*(poudre|pdre)|solvant|solv/, 'poudre injectable'],
  [/emulsion.*(perf|inj)|(perf|inj).*emulsion/, 'emulsion injectable'],
  [/susp\w*.*inj|inj.*susp\w*/, 'suspension injectable'],
  [/inj|perf|dialyse|hemo|seringue|stylo|cartouche|carpule|implant|concentre/, 'solution injectable/perfusion'],
  [/\b(cp|com\w*|copr\w*|comprim\w*)\b/, 'comprime', ['oral', 'vaginal', 'multiple', 'unknown']],
  [/dragee|\bdrg\b/, 'dragee'],
  [/capsule molle|capsule\w*(?! dure)|\bcaps\b/, 'capsule', ['oral', 'multiple', 'unknown']],
  [/gelule\w*|gellule\w*|gelulle|\bgles?\b|capsule dure|microgranule\w* .*gelule|gastro ?resist\w* .*gles/, 'gelule', ['oral', 'multiple', 'unknown']],
  [/sirop/, 'sirop'],
  [/(poudre|pdre|granule\w*|microgranule\w*|micro granule\w*|lait).*(buv|orale|or|sachet|susp|sol|enfant|nourrisson)|(sachet|poudre|pdre|granule\w*)/, 'poudre/granule oral', ['oral', 'multiple', 'unknown']],
  [/susp\w* (buv|or)\w*|suspension buvable|susp or/, 'suspension buvable'],
  [/solution\w* (buv|or)\w*|sol\w*\.? ?(buv|or)\w*|buvable|buvale|buvabe|gouttes?|gttes?|amp buv/, 'solution buvable', ['oral', 'multiple']],
  [/creme/, 'creme', ['dermal', 'vaginal', 'multiple', 'unknown']],
  [/pommade|baume/, 'pommade'],
  [/\bgel\b/, 'gel'],
  [/lotion|sol\w* derm|derm\w*|cutan\w*|appl\w*|\bapp\b|locale|externe|emulsion|bain|bouche|collutoire|gingival\w*|usage externe/, 'solution/lotion locale', ['dermal', 'unknown']],
  [/shampo/, 'shampooing'],
  [/patch|transdermi/, 'patch'],
  [/mousse/, 'mousse'],
  [/vernis/, 'vernis'],
  [/nasal|nas\b|pulv/, 'spray/solution nasale'],
  [/inhal|aerosol|nebul|gaz|vapeur|gles/, 'inhalation'],
  [/auric/, 'solution auriculaire'],
];

const cache = new Map<string, FormInfo>();

export function classifyForm(form: string | undefined | null): FormInfo {
  const key = form ?? '';
  const hit = cache.get(key);
  if (hit) return hit;
  const n = norm(form);
  const route = detectRoute(n);
  let family = n || 'inconnue';
  for (const [re, label, routes] of FAMILIES) {
    if (routes && !routes.includes(route)) continue;
    if (re.test(n)) {
      family = label;
      break;
    }
  }
  const info: FormInfo = { route, family, release: detectRelease(n) };
  cache.set(key, info);
  return info;
}

export const ROUTE_LABEL: Record<Route, string> = {
  oral: 'Voie orale',
  parenteral: 'Voie injectable / perfusion',
  ophthalmic: 'Voie ophtalmique',
  otic: 'Voie auriculaire',
  nasal: 'Voie nasale',
  inhalation: 'Inhalation',
  rectal: 'Voie rectale',
  vaginal: 'Voie vaginale',
  dermal: 'Voie cutanée / locale',
  multiple: 'Plusieurs voies',
  unknown: 'Voie non déterminée',
};

const FLAG_LABEL: Record<string, string> = {
  LP: 'libération prolongée',
  LM: 'libération modifiée',
  GR: 'gastro-résistant',
  OD: 'orodispersible',
  DISP: 'dispersible',
  EFF: 'effervescent',
  CHEW: 'à croquer/sucer',
  SL: 'sublingual',
};

export function releaseLabel(key: string): string {
  if (key === 'STD') return 'libération standard (non précisée)';
  return key
    .split('+')
    .map((f) => FLAG_LABEL[f] ?? f)
    .join(' + ');
}

/** Forme comparable : normalisée, pluriels courants ramenés au singulier (COMPRIMES = COMPRIME). */
export function canonForm(f: string | undefined | null): string {
  return norm(f).replace(/\b(comprime|gelule|capsule|dragee|sachet|suppositoire|ovule|granule|ampoule|flacon|implant)s\b/g, '$1');
}
