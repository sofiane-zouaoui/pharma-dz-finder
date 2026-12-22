# Intégration du kit hybride — compte rendu

## Stratégie
Projet existant conservé (React/Vite/Tailwind, PWA, design sombre, moteur de recherche, OCR). Modifications minimales et additives ; le catalogue du kit remplace les données
(migration, sans perte) ; la base clinique migre vers le format du kit ; le Worker du kit est corrigé et testé.
Changement structurel justifié : **`scripts/update-data.mjs` et le workflow mensuel `update-data.yml` supprimés**, car ils réécrivaient `meds.json` depuis l'ancienne nomenclature et
auraient écrasé le catalogue ; remplacés par `npm run data:import` (catalogue fourni).

## Fichiers du kit
| Fichier du kit | Intégration |
|---|---|
| `catalogue.dz.json` | copie intacte `data-source/catalogue.dz.json` ; converti par `scripts/import-catalogue.ts` en `public/data/meds.json` |
| `clinical-db.json` | `public/data/clinical-db.json` (+ 5 fiches migrées de l'ancien `clinical.json`, conservé dans `data-source/clinical-v2.legacy.json`) |
| `clinical-record.schema.json` | `public/data/clinical-record.schema.json`, étendu : statut `partially_verified`, `forms[]`, `contraindications[]`, champs de provenance (`source_id`…) |
| `clinical-record-template.json` | `docs/clinical-record-template.json` |
| `worker.js` | `worker/worker.js` (+ `worker.original.js` conservé, `wrangler.toml`, `worker.test.ts`) |
| `README.md` | fusionné dans `README.md` et ce document |

## Fichiers modifiés / ajoutés (rôle)
- **Données** : `public/data/meds.json` (15 988 entrées), `meta.json` (provenance), `clinical-db.json`, `clinical-record.schema.json`, `data-source/*` (sources conservées), `scripts/import-catalogue.ts` (import, rattachement des quasi-doublons, migration des 13 lignes absentes).
- **Cœur** : `src/lib/types.ts` (provenance `src`, `dup`, `li`, circuits tri-états), `data.ts` (index, clé de substance, doublons, anciens identifiants), `dosage.ts` (`primaryDose`), `forms.ts` (abréviations, formes canoniques), `substance.ts`, `clinical.ts` (adaptateur kit → résolution par paliers, statuts), `images.ts` (règle marque + forme + dosage), `api.ts` (client API).
- **Interface (même design)** : `App.tsx`, `Fiche.tsx`, `SameDci.tsx`, `SearchBox.tsx`, `MedRow.tsx`, `Scanner.tsx`, `ExternalCandidates.tsx`, `i18n.tsx` (français LTR / arabe RTL, sélecteur de langue).
- **OCR** : `match.ts`, `ocr.ts`, `useScanner.ts` (quantités lues, vérification/correction manuelle conservées).
- **API** : `worker/*`. **Config** : `package.json`, `vite.config.ts`, `scripts/validate-*.mjs`. **Docs** : `README.md`, `ATTRIBUTION.md`, `docs/*`.

## Défaut du Worker du kit (corrigé)
Le Worker envoyait `?search=…&pageSize=20`. L'API BDPM utilisée refuse `pageSize` sans `page` et refuse de combiner `search` avec un autre paramètre (code source de l'API lu) : `/api/source-search` aurait
échoué à chaque appel. Corrigé (`search` seul), plus : validation 3–50 caractères / ≤ 6 mots, CORS, délai d'attente, sources indépendantes, erreurs 429 et « trop large » explicites, DailyMed et openFDA ajoutés (noms USAN).

## Résultats
- **Tests : 79/79** (`npm test`) : catalogue intégral sans perte, recherche (nom commercial, DCI, dosage, mots incomplets, accents ; moyenne ≈ 14 ms sur 15 988 entrées), même DCI et associations,
  photos (marque + forme + dosage), statuts, fiches sans donnée clinique, français/arabe et RTL (rendu HTML serveur), OCR de bout en bout (10 médicaments par capture, thème clair et sombre, quantités),
  Worker (appels amont simulés), plus tous les tests existants.
- **Build de production : OK** ; précache PWA 3,6 Mo (catalogue ≈ 557 Ko gzip) ; JS principal 93 Ko gzip ; OCR chargé à la demande.
- Démarrage : index du catalogue construit en ≈ 0,35 s (Node) ; base clinique chargée à la 1re ouverture d'une fiche.
- Couverture clinique réelle : **34 produits sur 13 846 (0,25 %)**, 5 DCI sur 2 445 (matrice de 20 médicaments dans `clinical.staged.test.ts`).

## Étapes manuelles restantes
1. Remplacer le projet dans GitHub (Cloudflare redéploie) ; vérifier `vite.config.ts` : `base ?? '/'`. Vider le cache du service worker si l'ancienne version s'affiche.
2. **Worker (non déployé)** : `cd worker && npx wrangler deploy`, puis `GET /api/health` et `/api/source-search?q=paracetamol`. Renseigner `ALLOWED_ORIGIN`. Ajouter `VITE_API_BASE=https://…workers.dev` dans les variables de build Cloudflare du site, sinon le bouton API reste désactivé.
3. Lancer une fois **Actions → Références BDPM candidates** (couverture du catalogue) et relire les statistiques du journal.

## Limites connues
- **Non vérifié en conditions réelles** : l'affichage dans un navigateur (PWA, mobile), le Worker déployé et les API BDPM/DailyMed/openFDA réelles (tests avec réponses simulées d'après le code/la doc), le script de candidats BDPM sur les vrais fichiers.
- **Cliniques** : 5 fiches seulement, toutes « partiellement vérifiées » (référence étrangère compatible, aucune notice algérienne), extraites/traduites par IA et non relues par un pharmacien.
- **Photos** : aucune livrée (aucune source exacte) ; règle stricte prête.
- **Catalogue** : ~6 400 lignes n'ont ni n° d'enregistrement, ni type, ni statut (provenance non établie) ; certaines ont des formes/dosages abrégés ou annotés (`50MG/ML** (OU …)`) conservés tels quels ; 0,8 % des produits ont une voie non déterminée (traités prudemment) ; circuits hôpital/officine inconnus pour de nombreuses lignes (affichés comme inconnus, pas comme « non officine »).
- Fusion des quasi-doublons : conservatrice (même marque, forme, voie, libération, dosage, substance, conditionnement compatible, jamais deux n° d'enregistrement distincts) ; 99 groupes à n° distincts non fusionnés.
