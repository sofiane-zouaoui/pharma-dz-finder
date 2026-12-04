# Couche clinique (`public/data/clinical.json`, version 2)

Chaque entrée associe **un document officiel** (RCP/notice) à **toutes les présentations de la nomenclature compatibles** :

| Critère | Champ | Règle |
|---|---|---|
| Substance | `match.dciSlugs` | slug(s) de DCI de la nomenclature |
| Dosage | `match.dosages` | valeurs canoniques (`500MG` → `m:500000`, `3,6MG` → `m:3600`) |
| Forme | `match.forms` | libellés exacts de la nomenclature (ex. `COMPRIME PELLICULE` ≠ `COMPRIME ENROBE`) |
| Voie | `match.routes` | `oral`, `parenteral`… (déduite, visible sur la fiche) |
| Libération | `match.releases` | `STD`, `LP`, `LM`, `GR`… |

Si **un seul** critère diffère, la fiche garde l'avertissement « non vérifié ». Une entrée sans source https n'est jamais affichée.

- `level: "compatible"` = RCP d'un produit de référence (même substance/dosage/forme/voie/libération), **pas** la notice du produit algérien.
  `"exact"` est réservé à la notice du produit algérien lui-même.
- `reference` : produit, titulaire, pays, date du document, note éventuelle (ex. « RCP ancien »).
- `fr` / `ar` : mêmes champs dans les deux langues (`type`, `indications`, `timing`, `meals`, `how`, `contraindications`, `precautions`).
  Omettre un champ non établi par le document : la fiche affiche « aucun élément précis établi dans la référence disponible ».
- `preparedBy` indique qui a extrait/traduit ; `reviewedBy` (facultatif) le pharmacien relecteur. **Les 4 entrées livrées sont extraites et
  traduites par IA depuis les RCP cités et n'ont pas été relues par un pharmacien.**

## Entrées livrées (RCP consultés le 2026-12-04, BDPM, licence Etalab 2.0)
| Entrée | Référence | Produits algériens couverts |
|---|---|---|
| `ciprofloxacine-500-cp-pellicule` | CIPROFLOXACINE EG 500 mg cp pelliculé (CIS 61378274) | 10 produits (comprimé pelliculé / pelliculé sécable) — OZAFLOX (comprimé *enrobé*) exclu |
| `trimetazidine-35-cp-lm` | VASTAREL 35 mg (CIS 62611660) | VASTAREL et autres trimétazidine 35 mg LM |
| `gosereline-3-6-implant` | ZOLADEX 3,6 mg (CIS 67037162) | ZOLADEX 3,6 mg uniquement (10,8 mg non couvert) |
| `diosmine-300-comprime` | MEDIVEINE 300 mg cp (CIS 66849292, RCP 2012) | diosmine 300 mg « comprimé » (pas les pelliculés) |

## Ajouter une molécule
1. Dans la nomenclature, relever DCI/slug, dosage, forme, voie, libération (fiche → « déduites »).
2. Trouver sur la BDPM (<https://base-donnees-publique.medicaments.gouv.fr/>) un RCP **de même substance, dosage, forme, voie et libération**.
3. Rédiger FR + AR fidèlement (sans ajout), renseigner source + date, puis `npm run clinical:validate` et `npm test`.
Le moment de prise, le rapport aux repas et le mode d'emploi ne sont renseignés que s'ils figurent dans le document.
