# Couche clinique vérifiée (`public/data/clinical.json`)

**État actuel : vide (0 entrée).** C'est volontaire : aucune information clinique n'a pu être vérifiée dans une référence
pour une présentation algérienne exacte. Les fiches affichent donc « non vérifié pour cette formulation exacte » plutôt
que d'inventer une indication, un horaire ou un rapport aux repas.

## Format d'une entrée
```json
{
  "id": "dci-dosage-forme",
  "match": {
    "dciSlug": "slug-de-la-nomenclature",
    "dosages": ["m:500000"],
    "families": ["comprime"],
    "routes": ["oral"],
    "releases": ["STD"]
  },
  "typeFr": "…", "typeAr": "…",
  "indicationsAr": "…", "timingAr": "…", "mealsAr": "…", "howAr": "…",
  "precautionsAr": ["…"],
  "sources": [{ "label": "BDPM — RCP …", "url": "https://…", "docType": "RCP", "retrievedOn": "2026-11-30" }],
  "verifiedBy": "Nom du pharmacien", "verifiedOn": "2026-11-30"
}
```
- `dosages` : valeurs **canoniques** (voir `src/lib/dosage.ts` ; 500 mg → `m:500000`, `10MG/ML` → `m:10000/ml`).
  Les valeurs `family`, `route`, `release` d'un produit sont visibles dans l'application (« Voie / Libération déduites ») et dans `src/lib/forms.ts`.
- Une entrée ne s'affiche que si **DCI + dosage + famille + voie + libération** correspondent tous au produit ouvert.
- Un champ absent (`timingAr`, `mealsAr`…) affiche « aucun élément précis établi dans la référence disponible ».
- Le texte arabe doit être une traduction/simplification fidèle du RCP/notice cité, pas une recommandation nouvelle.
- `npm run clinical:validate` refuse toute entrée sans source, sans vérificateur, ou avec un dosage joker.

## Conditions d'usage des sources (à vérifier avant d'ajouter du contenu)
- **BDPM** (France) : données ouvertes, mais lire les conditions de réutilisation sur le site avant tout import automatisé.
- **VIDAL** : contenu protégé ; lien sortant uniquement sauf licence.
- **DailyMed** (NLM) : étiquetage américain, produits potentiellement différents des produits algériens.
Une correspondance sur le seul nom commercial ou la seule DCI est **insuffisante** (cf. cahier des charges).
