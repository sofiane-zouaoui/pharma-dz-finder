# PharmaDZ Finder

Outil de référence **personnel** pour l'officine algérienne : recherche instantanée dans la Nomenclature Nationale des
médicaments, fiches produit, produits de même DCI classés avec prudence, et **Scanner Capture** (OCR local de captures
XpertPharm). PWA installable (Windows / Android), 100 % statique — hébergeable gratuitement sur GitHub Pages.

> Outil non officiel. L'inscription à la nomenclature n'implique pas la disponibilité en officine. Ne remplace ni le RCP,
> ni le jugement du pharmacien.

## Ce qui est réellement implémenté
- **Données** : import de la seule source autorisée (<https://allaouayoucef.github.io/dz-pharma-nomenclature/>, édition juin 2026,
  5 381 produits) → `public/data/meds.json` (1,6 Mo, ≈ 240 Ko gzip). `npm run data:update` ré-importe (API publique, CORS ouvert).
- **Recherche** locale instantanée (≈ 4 ms/requête mesurés) : nom, DCI, dosage (`10 mg` ≠ conditionnement `B/10`), forme, laboratoire,
  texte partiel, sans accents/casse, repli tolérant aux fautes ; ↑↓ Entrée Échap.
- **Fiche** : identité du produit (nomenclature), voie/libération *déduites de la forme* (étiquetées comme telles), sources.
- **Même DCI** (nomenclature uniquement) en 4 niveaux : même dosage+forme+voie+libération / dosage différent / forme ou libération
  différente / autre voie. Jamais présenté comme équivalence.
- **Scanner Capture** : Tesseract.js local (fra+eng, arabe optionnel), segmentation en colonnes, correspondance avec scores, éléments incertains
  jamais substitués silencieusement, correction manuelle, suppression, affichage multi-fiches. Rien n'est envoyé ni stocké.
- **PWA** : manifest, service worker (précache app + nomenclature ; OCR mis en cache à la 1re utilisation), mode standalone.
- **Routage par `#`** : un rechargement d'une fiche (`#/m/<id>`) ne casse jamais sur GitHub Pages.

## Limites assumées (volontaires)
1. **Informations cliniques en arabe (indications, moment de prise, repas, mode d'emploi, précautions) : aucune livrée.** La nomenclature
   n'en contient pas et aucune correspondance exacte (DCI + dosage + forme + voie + libération) avec un RCP n'a été vérifiée.
   Les fiches l'indiquent explicitement et proposent des liens de recherche (BDPM, DailyMed, VIDAL). Le mécanisme de saisie vérifiée est prêt :
   voir `docs/CLINICAL_DATA.md`.
2. **Images produit** : aucune source fiable de photos exactes (dosage + forme) → emplacement neutre « Image non disponible ».
3. Les noms de la nomenclature sont latins : la saisie arabe est normalisée mais ne trouve rien ; l'OCR arabe est optionnel.
4. La classification voie/forme/libération est déduite par règles de libellés bruts (671 variantes, fautes de frappe) ; 15 produits restent
   « voie non déterminée » et sont traités prudemment.

## Développement
```bash
npm install            # copie aussi le moteur OCR local dans public/ocr (prédev/prébuild)
npm run dev            # http://localhost:5173/pharma-dz-finder/
npm test               # 23 tests (recherche, formes, regroupement, OCR de bout en bout)
npm run build && npm run preview
```
## Déploiement GitHub Pages
```bash
git init && git add . && git commit -m "PharmaDZ Finder"
git branch -M main
git remote add origin https://github.com/<vous>/pharma-dz-finder.git
git push -u origin main
```
Puis sur GitHub : **Settings → Pages → Source : GitHub Actions**. Le workflow `.github/workflows/deploy.yml` teste, construit et publie
sur `https://<vous>.github.io/pharma-dz-finder/`. (Autre nom de dépôt : changer `VITE_BASE` dans le workflow et `base` dans `vite.config.ts`.)
Le workflow `update-data.yml` (manuel + mensuel) ré-importe la nomenclature.

## Installation (PWA)
Chrome/Edge (Windows) : icône « Installer » dans la barre d'adresse. Android/Chrome : menu ⋮ → « Installer l'application ».

Sources et licences : `ATTRIBUTION.md`.
