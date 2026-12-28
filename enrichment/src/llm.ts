import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Translated, Translator } from './compose';
import { SECTION_KEYS } from './types';

const SYSTEM = `Tu es un rédacteur pharmaceutique rigoureux. Tu reçois des extraits de documents officiels (RCP, notices, étiquetages) sur un médicament.
Pour chaque rubrique fournie, produis une version courte et claire pour un non-spécialiste : "fr" (français) et "ar" (arabe moderne standard, terminologie médicale compréhensible).
RÈGLES ABSOLUES :
- N'ajoute AUCUNE information absente de l'extrait. Si l'extrait ne contient pas l'information, renvoie des listes vides pour cette rubrique.
- Conserve EXACTEMENT tous les nombres, dosages, unités, fréquences, durées et conditions (adulte/enfant, grossesse…). Ne convertis rien, n'arrondis rien.
- Chaque nombre du français doit se retrouver à l'identique dans l'arabe, et inversement.
- Ne traduis pas les noms commerciaux ni les DCI : écris-les en lettres latines. Garde les unités usuelles (mg, ml, UI).
- Si un extrait est en anglais, traduis-le fidèlement vers le français et l'arabe.
- Une rubrique = une liste de phrases courtes (puces). Pas de recommandation personnelle, pas de conseil non présent dans l'extrait.
Réponds UNIQUEMENT par un objet JSON : {"sections": {"<clé>": {"fr": ["…"], "ar": ["…"]}}} avec les clés reçues.`;

export interface LlmOpts {
  apiKey: string;
  model?: string; // variable ENRICH_MODEL
  fetchImpl?: typeof fetch;
  maxTokens?: number;
}

/** Traducteur via l'API Anthropic. Clé lue côté serveur/CI uniquement (ANTHROPIC_API_KEY) — jamais dans le navigateur. */
export function anthropicTranslator(o: LlmOpts): Translator {
  const f = o.fetchImpl ?? fetch;
  return async ({ identity, excerpts }) => {
    const body = {
      model: o.model ?? 'claude-haiku-5-5',
      max_tokens: o.maxTokens ?? 4000,
      system: SYSTEM,
      messages: [{ role: 'user', content: JSON.stringify({ medicament: { dci: identity.dci, dosage: identity.doseRaw, forme: identity.form }, extraits: excerpts }) }],
    };
    const res = await f('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': o.apiKey, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error(`API Anthropic HTTP ${res.status}`);
    const j = (await res.json()) as { content?: Array<{ type: string; text?: string }> };
    const text = j.content?.filter((c) => c.type === 'text').map((c) => c.text).join('') ?? '';
    const m = /\{[\s\S]*\}/.exec(text);
    if (!m) throw new Error('réponse du modèle sans JSON');
    const parsed = JSON.parse(m[0]) as { sections?: Translated };
    const out: Translated = {};
    for (const k of SECTION_KEYS) {
      const s = parsed.sections?.[k];
      if (s && Array.isArray(s.fr) && Array.isArray(s.ar)) out[k] = { fr: s.fr.map(String), ar: s.ar.map(String) };
    }
    return out;
  };
}

/** Mode « assisté » : lit les versions FR/AR déjà rédigées (dossier de fichiers <clé>.json). Le garde-fou s'applique de la même façon. */
export function fileTranslator(dir: string): Translator {
  return async ({ identity }) => {
    const f = join(dir, `${createHash('sha1').update(identity.key).digest('hex').slice(0, 16)}.json`);
    return existsSync(f) ? ((JSON.parse(readFileSync(f, 'utf8')) as { sections: Translated }).sections ?? null) : null;
  };
}
