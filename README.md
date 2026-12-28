# PharmaDZ Finder

Outil de référence **personnel** pour l'officine algérienne : recherche instantanée dans le catalogue algérien, fiches produit (français / arabe),
produits de même DCI classés avec prudence, et **Scanner Capture** (OCR local de captures XpertPharm, quantités comprises). PWA installable, 100 % statique.

> Outil non officiel. Une entrée du catalogue n'est pas une preuve de commercialisation. Ne remplace ni le RCP ni le jugement du pharmacien.
> Détails de la dernière intégration (fichiers modifiés, tests, étapes manuelles, limites) : **`docs/INTEGRATION.md`**.

## Architecture hybride JSON + API
- **Catalogue** `public/data/meds.json` (15 988 entrées, ≈ 560 Ko gzip) : toutes les lignes de `catalogue.dz.json` + 13 lignes de l'ancienne nomenclature. Aucune ligne supprimée ;
  2 142 quasi-doublons sont rattachés (champ `dup`), conservés et exclus de la recherche. Régénération : `npm run data:import` (depuis `data-source/`).
- **Recherche** locale instantanée (< 15 ms), accents/casse/espaces, mots incomplets, repli tolérant aux fautes.
- **Fiches cliniques** `public/data/clinical-db.json` (format du kit, schéma étendu), séparées du catalogue ; 4 statuts : Vérifié / Partiellement vérifié / Non vérifié / Indisponible.
- **API** `worker/worker.js` (Cloudflare Worker, **non déployé**) : candidats documentaires BDPM + DailyMed + openFDA, jamais « vérifiés ». Le site l'appelle seulement sur action de l'utilisateur
  et seulement si `VITE_API_BASE` est défini au build.
- **Langues** : français (LTR) / arabe (RTL), noms commerciaux, DCI et dosages jamais traduits.

## Enrichissement clinique automatique
Un moteur hors navigateur (`enrichment/`, commandes `npm run enrich…`, workflow Actions) cherche des documents officiels pour chaque identité pharmaceutique, extrait les rubriques, rédige FR/AR sous garde-fous, et publie des fiches par fragments (`public/data/clinical/`). **Aucune fiche n'est validée par un humain tant que vous ne l'avez pas verrouillée.** Voir `docs/ENRICHMENT.md` et le pilote `enrichment/pilot/REPORT.md`.

## Développement
```bash
npm install            # copie aussi le moteur OCR local dans public/ocr
npm run dev
npm test               # 114 tests (catalogue, recherche, fiches FR/AR, statuts, photos, OCR, worker)
npm run build && npm run preview
```
Déploiement : Cloudflare (dépôt privé) — `VITE_BASE=/` (défaut). GitHub Pages : `VITE_BASE=/pharma-dz-finder/` (workflow `deploy.yml`).
Sources et licences : `ATTRIBUTION.md`. Fiches cliniques : `docs/CLINICAL_DATA.md`. Photos : `docs/IMAGES.md`.
