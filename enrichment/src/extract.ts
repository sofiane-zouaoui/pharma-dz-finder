import { norm } from '../../src/lib/normalize';
import type { Excerpt, SectionKey } from './types';
import { sentences } from './text';

/** Extraction DÉTERMINISTE des rubriques depuis le texte d'un RCP ou d'une notice française. Rien n'est inventé : absent = absent. */
const RCP_TITLES: Array<[string, string]> = [
  ['indications therapeutiques', '4.1'],
  ['posologie et mode d administration', '4.2'],
  ['contre indications', '4.3'],
  ['mises en garde speciales et precautions d emploi', '4.4'],
  ['interactions avec d autres medicaments', '4.5'],
  ['fertilite grossesse et allaitement', '4.6'],
  ['grossesse et allaitement', '4.6'],
  ['effets sur l aptitude a conduire', '4.7'],
  ['effets indesirables', '4.8'],
  ['surdosage', '4.9'],
  ['proprietes pharmacodynamiques', '5.1'],
  ['proprietes pharmacocinetiques', '5.2'],
  ['donnees de securite preclinique', '5.3'],
  ['liste des excipients', '6.1'],
  ['incompatibilites', '6.2'],
  ['duree de conservation', '6.3'],
  ['precautions particulieres de conservation', '6.4'],
  ['nature et contenu', '6.5'],
  ['precautions particulieres d elimination', '6.6'],
  ['titulaire de l autorisation', '7'],
  ['numero s d autorisation', '8'],
  ['numero d autorisation', '8'],
  ['date de premiere autorisation', '9'],
  ['date de mise a jour', '10'],
  ['dosimetrie', '11'],
  ['instructions pour la preparation', '12'],
];

const headingNum = (line: string) => /^\W*(\d{1,2}(?:\.\d{1,2})?)\s*[.)]?\s+(.{3,160})$/.exec(line.trim());

export function splitRcp(text: string): Map<string, string> {
  const lines = text.split('\n').map((l) => l.replace(/^[#*\s]+|[*\s]+$/g, ''));
  const out = new Map<string, string[]>();
  let cur: string | null = null;
  for (const line of lines) {
    // titres de chapitre en majuscules (« 6. DONNEES PHARMACEUTIQUES ») : ferment la rubrique en cours (sinon leur texte fuit dans la précédente)
    if (/^\d{1,2}\.\s+[A-ZÀ-Ý][A-ZÀ-Ý0-9 ’'\-\/(),°]+$/.test(line)) {
      cur = null;
      continue;
    }
    const h = headingNum(line);
    if (h) {
      const title = norm(h[2]);
      const hit = RCP_TITLES.find(([t]) => title.startsWith(t));
      if (hit) {
        cur = hit[1];
        if (!out.has(cur)) out.set(cur, []);
        continue;
      }
    }
    if (cur) out.get(cur)!.push(line);
  }
  return new Map([...out].map(([k, v]) => [k, v.join('\n').trim()]).filter(([, v]) => v) as Array<[string, string]>);
}

const MEAL = /\b(repas|à jeun|a jeun|aliment\w*|nourriture|petit[- ]déjeuner|boissons?|lait\b|produits laitiers|jus de pamplemousse)\b/i;
const ADMIN = /\b(voie orale|voie sous-cutan|voie intra|par voie|avaler|croquer|dissoudre|dilu\w+|reconstitu\w+|agiter|appliquer|instiller|injecter|perfusion|comprimé à|à avaler|avec un verre|sans (?:les )?croquer|ne pas (?:écraser|croquer|couper))\b/i;

/** RCP (français) → rubriques. */
export function extractRcp(text: string): Excerpt[] {
  const s = splitRcp(text);
  const out: Excerpt[] = [];
  const add = (key: SectionKey, body: string | undefined, ref: string) => {
    if (body && body.trim().length > 3) out.push({ key, text: body.trim(), ref });
  };
  add('indications', s.get('4.1'), 'RCP 4.1');
  const pos = s.get('4.2');
  if (pos) {
    const m = /(?:^|\n)\s*mode d[’']administration\s*:?\s*\n?/i.exec(pos);
    if (m) {
      add('timing', pos.slice(0, m.index), 'RCP 4.2 (posologie)');
      add('how', pos.slice(m.index + m[0].length), "RCP 4.2 (mode d'administration)");
    } else {
      // les mentions de voie seules (« Voie orale. ») relèvent du mode d'administration, pas de la posologie
      add('timing', pos.split('\n').filter((l) => !/^\s*voie [\p{L}\- ]+\.?\s*$/iu.test(l)).join('\n'), 'RCP 4.2');
      const adm = sentences(pos).filter((x) => ADMIN.test(x));
      if (adm.length) add('how', adm.join('\n'), 'RCP 4.2 (phrases relatives à l’administration)');
    }
    const meal = sentences(pos).filter((x) => MEAL.test(x));
    if (meal.length) add('meals', meal.join('\n'), 'RCP 4.2 (phrases relatives aux repas)');
  }
  // manipulation/préparation (ouverture, reconstitution, dilution) = mode d'emploi ; les phrases d'élimination/réglementation sont écartées
  const handling = (s.get('6.6') ?? '').split('\n').filter((l) => l.trim() && !/[ée]limin|r[ée]glementation|d[ée]chet|sans objet/i.test(l)).join('\n');
  if (handling) {
    const ex = out.find((e) => e.key === 'how');
    if (ex) {
      ex.text += '\n' + handling.trim();
      ex.ref += ' et 6.6 (manipulation)';
    } else add('how', handling, 'RCP 6.6 (manipulation)');
  }
  const pk = s.get('5.2');
  if (pk && !out.some((e) => e.key === 'meals')) {
    const meal = sentences(pk).filter((x) => MEAL.test(x) && /absorption|biodisponibilit|pharmacocin|influenc/i.test(x));
    if (meal.length) add('meals', meal.join('\n'), 'RCP 5.2 (pharmacocinétique)');
  }
  add('contraindications', s.get('4.3'), 'RCP 4.3');
  add('interactions', s.get('4.5'), 'RCP 4.5');
  // précautions = mises en garde (4.4) + grossesse/allaitement (4.6) + conduite (4.7) : informations de sécurité pratiques en officine
  {
    const extra: string[] = [];
    const preg = s.get('4.6');
    if (preg) extra.push('Grossesse et allaitement :\n' + preg.replace(/^\s*(Grossesse|Allaitement|Fertilité)\s*$/gim, '$1 :'));
    const drive = s.get('4.7');
    if (drive) extra.push('Conduite et machines : ' + drive.replace(/\n+/g, ' '));
    add('precautions', [s.get('4.4') ?? '', ...extra].filter(Boolean).join('\n'), extra.length ? 'RCP 4.4, 4.6 et 4.7' : 'RCP 4.4');
  }
  add('sideEffects', s.get('4.8'), 'RCP 4.8');
  const pd = s.get('5.1');
  if (pd) {
    const m = /classe pharmaco[- ]?th[ée]rapeutique\s*:?\s*([^\n]{3,200})/i.exec(pd);
    if (m) add('type', m[1].replace(/\s*(?:[,;-]\s*)?code\s*ATC.*$/i, (x) => ` (${x.replace(/^[\s,;-]+/, '').replace(/^code\s*/i, '')})`).trim(), 'RCP 5.1');
  }
  return out;
}

/** Notice patient (français) → rubriques. */
export function extractNotice(text: string): Excerpt[] {
  const lines = text.split('\n').map((l) => l.replace(/^[#*\s]+|[*\s]+$/g, ''));
  const NOTICE: Array<[RegExp, string]> = [
    [/^qu.?est[- ]ce que .* dans quels cas/i, 'usage'],
    [/^quelles sont les informations .*(avant|connaître)/i, 'avant'],
    [/^comment (prendre|utiliser)/i, 'comment'],
    [/^quels sont les effets ind[ée]sirables/i, 'effets'],
  ];
  const parts = new Map<string, string[]>();
  let cur: string | null = null;
  for (const line of lines) {
    const h = headingNum(line);
    const hit = h ? NOTICE.find(([re]) => re.test(h[2])) : undefined;
    if (hit) {
      cur = hit[1];
      parts.set(cur, []);
      continue;
    }
    if (h && /^(5|6)\b/.test(h[1]) && cur) cur = null;
    if (cur) parts.get(cur)!.push(line);
  }
  const g = (k: string) => parts.get(k)?.join('\n').trim() || undefined;
  const out: Excerpt[] = [];
  const add = (key: SectionKey, body: string | undefined, ref: string) => body && body.length > 3 && out.push({ key, text: body, ref });
  add('indications', g('usage'), 'Notice rubrique 1');
  const avant = g('avant');
  if (avant) {
    const ci = /ne (?:prenez|utilisez) jamais[\s\S]*?(?=\n(?:avertissements|faites attention|adressez-vous|enfants|autres médicaments)|$)/i.exec(avant);
    add('contraindications', ci?.[0], 'Notice rubrique 2 (Ne prenez jamais)');
    add('precautions', avant, 'Notice rubrique 2');
  }
  const comment = g('comment');
  if (comment) {
    add('timing', comment, 'Notice rubrique 3');
    const meal = sentences(comment).filter((x) => MEAL.test(x));
    if (meal.length) add('meals', meal.join('\n'), 'Notice rubrique 3 (repas)');
  }
  add('sideEffects', g('effets'), 'Notice rubrique 4');
  return out;
}
