import type { Med } from '../../src/lib/types';
import { candidateKey, parseAlgerianDose } from '../../src/lib/bdpm';
import { baseKey } from '../../src/lib/substance';
import type { Identity } from './types';

/** Clé d'identité : substances (toutes), dosage canonique, voie, famille de forme, libération. La marque n'en fait PAS partie. */
export const identityKey = (m: Med) => candidateKey(m);

export function buildIdentity(m: Med): Identity {
  const strengths = parseAlgerianDose(m.g);
  const flags: string[] = [];
  if (!m.g) flags.push('dosage absent du catalogue');
  else if (!strengths) flags.push('dosage non lisible automatiquement');
  if (m.route === 'unknown') flags.push('voie non déterminée');
  if (m.route === 'multiple') flags.push('plusieurs voies');
  if (/\*\*|\(|\bOU\b/i.test(m.g ?? '')) flags.push('dosage avec alternatives/annotations : seul le dosage principal est utilisé');
  if (m.k.split('-').length > 2 && strengths?.length === 1) flags.push('association possible mais un seul dosage lisible : composition à confirmer');
  return {
    id: m.i,
    key: identityKey(m),
    brand: m.b,
    dci: m.d,
    activeKey: baseKey(m.d),
    strengths,
    doseRaw: m.g ?? '',
    form: m.f ?? '',
    family: m.family,
    route: m.route,
    release: m.release,
    lab: m.lab ?? '',
    packaging: m.c ?? '',
    rn: m.rn ?? '',
    flags,
  };
}
