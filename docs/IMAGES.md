# Photos produit (`public/data/images.json`)

**État actuel : aucune photo livrée.** Aucune source fournie ne contient la photo de la boîte exacte de ces produits, et une recherche d'images web ne permet pas de
vérifier marque, forme et dosage. Plutôt qu'une photo approximative, la fiche affiche « Photo non disponible ».

## Règle de correspondance (obligatoire)
**Nom commercial + forme pharmaceutique + dosage — et rien d'autre.** La DCI, le conditionnement et le laboratoire ne sont **pas** utilisés. Une photo ne s'affiche que si
`verifiedFor` (marque, forme, dosage relevés sur la boîte photographiée) coïncide avec la fiche ; `medId` est facultatif (s'il est présent, il doit aussi coïncider).
Aucune photo générique n'est partagée entre produits différents. Chargement à la demande (`loading="lazy"`), manifeste chargé à l'ouverture d'une fiche, cache du service worker.

```json
{ "src": "images/vastarel-35.webp",
  "verifiedFor": { "brand": "VASTAREL", "dosage": "35MG", "form": "COMPRIME PELLICULE A LIBERATION MODIFIEE" },
  "source": { "label": "photo personnelle", "url": "https://…" }, "verifiedBy": "nom", "verifiedOn": "2026-12-21" }
```
Fichiers locaux : `public/images/<nom>.webp`. N'utiliser que des photos dont vous avez le droit. `npm run clinical:validate` contrôle aussi ce fichier.
