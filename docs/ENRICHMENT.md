# Système d'enrichissement clinique automatique

Objectif : tenter, pour chaque médicament du catalogue (15 988 entrées), de produire une fiche à partir de **documents officiels réellement récupérés**, de façon vérifiable et sans jamais inventer.
Tout tourne **hors du navigateur** (poste ou GitHub Actions) ; le site ne fait que **lire** les fiches déjà enregistrées.

## Principe
1. **Identité** (`identity.ts`) : substances actives, dosages, forme, voie, libération. Une identité = une file d'attente (les 13 846 entrées principales se regroupent en **5 895 identités** ; les présentations identiques partagent une fiche, 15 988 entrées restent toutes couvertes).
2. **Documents** : BDPM (candidats par substance + dosage + forme + voie + libération, puis RCP), DailyMed (SPL XML), openFDA (JSON), PDF/HTML déposés (`pdf.ts`). Cache disque, relances, limite de débit (`http.ts`).
3. **Rapprochement strict** (`match.ts`) : `compatible` (tout concorde) · `close` (forme voisine, écart affiché) · `substance` (même molécule seulement) · `none`. Une association exige TOUS les principes actifs ; TYRA 5 mg ne reçoit jamais la posologie d'un 20 mg.
4. **Extraction déterministe** (`extract.ts`) : RCP numérotés, notices, SPL (codes LOINC), étiquettes openFDA → 9 rubriques séparées, chacune reliée à sa source. Une source « substance » ne remplit **jamais** posologie, repas, mode d'emploi.
5. **Rédaction FR/AR** (`llm.ts`, facultative) : reformulation/traduction **contrôlées** par le garde-fou (`guard.ts`) : nombres, unités et fréquences identiques en FR et AR, aucun nombre absent de la source ; sinon la rubrique reste en extrait verbatim et passe en « validation humaine ». Un second contrôle (ancrage lexical, source française) rejette toute phrase dont les mots ne figurent pas dans l'extrait. **Ces contrôles détectent les chiffres/unités altérés et les ajouts manifestes ; ils ne prouvent pas la justesse médicale de chaque phrase** (d'où la relecture humaine).
6. **Fusion sans régression** (`store.ts`) : une fiche vérifiée ou verrouillée n'est jamais remplacée par moins bien ; rubrique par rubrique ; historique conservé ; sources en désaccord conservées et signalées.
7. **Publication** : `npm run enrich:build` → fragments `public/data/clinical/s0…s127.json` (une fiche = un fragment, chargé à l'ouverture de la fiche, mis en cache à la demande, **jamais** précaché au démarrage). Le catalogue reste séparé.

## Statuts
Fiche : `verified` (notice du produit exact, jamais attribué automatiquement) · `partially_verified` · `unverified` · `unavailable`. Chaque rubrique a son statut, son niveau (**produit** / **substance**) et sa source. « Générée automatiquement — non validée par un pharmacien » reste affiché tant qu'un humain n'a pas verrouillé la fiche (`lock`).

## Commandes (`npm run enrich -- <commande>`)
`init` · `run [--limit N] [--pilot] [--only dz-xxxxx] [--refresh] [--retry-errors] [--offline] [--assist DIR] [--no-llm] [--sources bdpm,dailymed,openfda] [--bdpm-dir DIR]` · `status` · `stop` / `resume` · `retry` · `review [N]` · `lock|unlock <clé>` · `build` · `pilot-report`.
Reprise : l'état est enregistré après chaque identité (`enrichment/state/queue.json`) ; un arrêt (Ctrl-C ou fichier `STOP`) est propre ; un plantage laisse un élément « running » repris au lancement suivant ; les éléments terminés ne sont pas retraités.
Suivi : `status` écrit `enrichment/state/report.md` (total, traités, complètes, partielles, non vérifiées, indisponibles, en attente, erreurs, validation humaine). Journal : `enrichment/state/log.ndjson`.

## Installation et lancement
```bash
npm ci
npm run enrich:init                      # file d'attente (5 895 identités)
export ANTHROPIC_API_KEY=...             # facultatif (voir coûts) ; jamais dans le navigateur ni dans le dépôt
export OPENFDA_API_KEY=...               # facultatif
npm run enrich:pilot                     # 1) PILOTE : 20 médicaments — à relire avant tout le reste
npm run enrich -- pilot-report           #    rapport enrichment/pilot/REPORT.md : comparer chaque fiche au document d'origine
npm run enrich -- run --limit 200        # 2) ensuite seulement : lots progressifs
npm run enrich:status && npm run enrich:build
```
GitHub : **Actions → Enrichissement clinique (lot)** (secrets `ANTHROPIC_API_KEY`, `OPENFDA_API_KEY`). Ne pas lancer le catalogue complet avant d'avoir validé le pilote.

## Variables d'environnement
| Variable | Rôle | Obligatoire |
|---|---|---|
| `ANTHROPIC_API_KEY` | reformulation + traduction arabe (API Anthropic) | non — sans elle : extraits français verbatim, aucune version arabe |
| `ENRICH_MODEL` | modèle utilisé pour la rédaction | non |
| `OPENFDA_API_KEY` | quota openFDA plus élevé | non |
| `VITE_API_BASE` | (site) URL du Worker pour le bouton « documents candidats » | non |

## Coûts et limites (à ne pas minimiser)
- **Réseau** : ≈ 5–10 requêtes par identité (RCP BDPM, DailyMed, openFDA) → de l'ordre de dizaines de milliers de requêtes pour le catalogue. Limite de débit intégrée ; **quotas à vérifier** auprès de DailyMed/openFDA/BDPM avant un lancement massif. Le cache évite tout rechargement.
- **IA** : appelée une fois par identité **ayant des extraits**, jamais à la consultation. Ordre de grandeur : quelques milliers de jetons en entrée et en sortie par identité ; le coût total dépend du modèle et du tarif en vigueur — le calculer avec le tarif actuel avant le lot complet. Sans clé API : coût nul mais pas d'arabe.
- Beaucoup de médicaments locaux n'ont **aucun document** BDPM/DailyMed/openFDA : leur fiche restera « indisponible » (c'est le résultat correct, pas un échec).
- Une fiche fondée sur un RCP étranger n'est **pas** la notice du produit algérien : jamais « vérifiée » automatiquement.
- La validation automatique ne remplace pas la relecture d'un pharmacien.

## Pilote de 20 médicaments (`enrichment/pilot/`)
`pilot.ts` définit les 20 présentations et le motif de chaque choix ; `npm run enrich -- pilot-report` écrit `enrichment/pilot/REPORT.md` (identité, sources, rubriques FR/AR, statut, contrôle automatique des nombres, comparaison à la fiche manuelle).
**État livré : 1 identité sur 20 traitée avec une vraie source (MAXILASE sirop)**, car l'environnement de développement n'avait pas accès à BDPM/DailyMed/openFDA. Les 19 autres sont en attente — à lancer avec `npm run enrich:pilot` (ou le workflow) puis à relire avant tout lot plus large.
Mode assisté (`--assist`, `--offline`, `--bdpm-dir`) : utilisé pour ce cas ; le document source a été transcrit dans le cache à partir de la page officielle, l'arabe rédigé à la main puis passé dans les mêmes garde-fous que l'API.
