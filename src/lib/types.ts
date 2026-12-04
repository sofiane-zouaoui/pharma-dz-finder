export interface RawMed {
  i: string; // identifiant (n° d'enregistrement normalisé)
  b: string; // dénomination commerciale
  d: string; // DCI
  k: string; // slug DCI
  g?: string; // dosage
  f?: string; // forme
  c?: string; // conditionnement
  l?: string; // liste (I / II / stupéfiant…)
  lab?: string; // laboratoire titulaire
  co?: string; // pays du laboratoire
  t?: string; // GE / RE / BIO
  o?: string; // F (fabriqué localement) / I (importé)
  r: number; // 1 = circuit officine
  h: number; // 1 = circuit hospitalier
  ob?: string; // observation
  rn?: string; // n° d'enregistrement
  rd?: string; // date d'enregistrement final (ISO)
}

export type Route =
  | 'oral'
  | 'parenteral'
  | 'ophthalmic'
  | 'otic'
  | 'nasal'
  | 'inhalation'
  | 'rectal'
  | 'vaginal'
  | 'dermal'
  | 'multiple'
  | 'unknown';

export interface Med extends RawMed {
  // champs normalisés pour la recherche
  nb: string;
  nd: string;
  ng: string;
  nf: string;
  nl: string;
  nc: string;
  bw: string[];
  dw: string[];
  gw: string[];
  fw: string[];
  lw: string[];
  cw: string[];
  // classification déduite de la forme (voir forms.ts)
  route: Route;
  family: string;
  release: string; // clé de libération : "STD" ou drapeaux triés ("GR+LP")
  dose: string; // dosage canonique
}

export interface MetaInfo {
  source: string;
  sourceUrl: string;
  edition: string;
  editionDate: string;
  editionStatement: string;
  sourceChecksumSha256?: string;
  publisher?: string;
  counts?: { medications: number; dci: number; laboratories: number };
  importedAt: string;
}
