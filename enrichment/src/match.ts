import { classifyForm } from '../../src/lib/forms';
import { baseKey } from '../../src/lib/substance';
import { fmt, sameGroup, sameMultiset, type Amount } from '../../src/lib/bdpm';
import type { DocMatch, Identity, SourceDoc } from './types';
import { looseSet } from './usan';

/**
 * Rapprochement strict produit ↔ document, avec motifs documentés.
 *  compatible : mêmes substances (TOUTES), mêmes dosages, même famille de forme, même voie, même libération
 *  close      : idem mais forme voisine (comprimé pelliculé/enrobé/nu ; sirop/solution buvable)
 *  substance  : mêmes substances et même voie, mais dosage/forme/libération différent ou non comparable → information générale seulement
 *  none       : substances différentes ou voie différente
 */
export function matchDoc(id: Identity, doc: SourceDoc): DocMatch {
  const reasons: string[] = [];
  const differences: string[] = [];
  const docKey = looseSet([...new Set(doc.composition.flatMap((c) => c.base.split(' ')))].sort().join(' '));
  const idKey = looseSet(id.activeKey);
  if (!docKey || docKey !== idKey) {
    reasons.push(`substances actives différentes ou composition incomplète (produit : ${id.activeKey} ; document : ${doc.composition.map((c) => c.base).join(' + ') || 'inconnue'})`);
    return { docId: doc.docId, level: 'none', reasons, differences };
  }
  if (id.route !== 'unknown' && id.route !== 'multiple' && doc.routes.length && !doc.routes.includes(id.route)) {
    reasons.push(`voie différente (produit : ${id.route} ; document : ${doc.routes.join('/')})`);
    return { docId: doc.docId, level: 'none', reasons, differences };
  }
  if (id.route === 'unknown' || id.route === 'multiple') differences.push('voie du produit non déterminée');
  let level: 'compatible' | 'close' | 'substance' = 'compatible';
  if (doc.release !== id.release) {
    level = 'substance';
    differences.push(`libération différente (produit : ${id.release} ; document : ${doc.release})`);
  }
  if (doc.family !== id.family) {
    if (sameGroup(doc.family, id.family) && level === 'compatible') {
      level = 'close';
      differences.push(`forme « ${doc.form} » ≠ « ${id.form} »`);
    } else {
      level = 'substance';
      differences.push(`forme différente (« ${doc.form} » ≠ « ${id.form} »)`);
    }
  }
  const docAmts = doc.composition.map((c) => c.amount);
  if (!id.strengths || docAmts.some((a) => !a)) {
    level = 'substance';
    differences.push('dosage non comparable automatiquement');
  } else if (!sameMultiset(id.strengths, docAmts as Amount[])) {
    level = 'substance';
    differences.push(`dosage différent (produit : ${fmt(id.strengths)} ; document : ${fmt(docAmts as Amount[])})`);
  }
  if (id.flags.some((f) => /association possible/.test(f)) && level !== 'substance') {
    level = 'substance';
    differences.push('composition du produit à confirmer (association possible)');
  }
  return { docId: doc.docId, level, reasons: level === 'substance' ? ['mêmes substances, correspondance produit insuffisante'] : ['substances, dosage, forme, voie et libération concordent'], differences };
}

export const familyOf = (form: string) => classifyForm(form);
export { baseKey };
