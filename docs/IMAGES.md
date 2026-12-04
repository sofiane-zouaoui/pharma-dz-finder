# Photos produit (`public/data/images.json`)

**État actuel : aucune photo livrée.** Aucune source ne fournit, avec une URL stable et vérifiable, la photo de la boîte exacte
(marque + dosage + forme) des produits algériens ; la recherche d'images web n'identifie pas le dosage/forme de façon fiable. Plutôt qu'afficher
une boîte potentiellement fausse, la fiche montre un placeholder compact « Photo non disponible ».

## Fonctionnement
- Une photo s'affiche uniquement si une entrée vise **l'id exact** du produit **et** si `verifiedFor` (marque, dosage, forme lus sur la boîte
  photographiée) coïncide avec la nomenclature. Autre dosage, autre forme ou autre médicament de même DCI → refusé (testé).
- Chargement à la demande (`loading="lazy"`, manifeste chargé seulement à l'ouverture d'une fiche) ; cache du service worker (CacheFirst, 150 images, 90 jours).
- Fichiers locaux recommandés : `public/images/<id>.webp` (≤ 60 Ko), puis entrée :
```json
{ "medId": "<id de la fiche>", "src": "images/<id>.webp",
  "verifiedFor": { "brand": "VASTAREL", "dosage": "35MG", "form": "COMPRIME PELLICULE A LIBERATION MODIFIEE" },
  "source": { "label": "photo personnelle", "url": "https://…" }, "verifiedBy": "nom", "verifiedOn": "2026-12-04" }
```
`npm run clinical:validate` vérifie aussi ce fichier. N'utiliser que des photos dont vous avez le droit (vos propres photos de boîtes).
