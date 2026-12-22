# Base clinique (`public/data/clinical-db.json`) — format du kit hybride

La base clinique est **séparée du catalogue** : un médicament est toujours trouvable même sans fiche. Le fichier suit le schéma du kit
(`public/data/clinical-record.schema.json`, modèle : `docs/clinical-record-template.json`), étendu de façon additive (voir ci-dessous).
`npm run clinical:validate` contrôle le fichier (champs obligatoires, statuts, sources https, FR/AR symétriques).

## Statuts
| Statut du fichier | Affiché | Signification | Contenu clinique affiché ? |
|---|---|---|---|
| `verified` | Vérifié | informations de la notice **du produit algérien lui-même** | oui |
| `partially_verified` | Partiellement vérifié | référence officielle étrangère dont substance, dosage, forme, voie et libération coïncident (ou forme proche, ou champs manquants) | oui, avec la source et les écarts |
| `needs_review` | Non vérifié | correspondance insuffisante | **jamais** |
| `unavailable` | Indisponible | aucune information fiable | **jamais** |
| `rejected` | — | écartée | **jamais** |

Côté fiche, « Non vérifié » = des références ont été examinées/trouvées mais écartées ; « Indisponible » = aucune information disponible dans l'application.
Les 5 fiches livrées sont toutes `partially_verified` : aucune ne provient d'une notice algérienne.

## Une fiche
`match` : `dci[]` (toutes les substances), `strength`, `form` (+ `forms[]` si plusieurs libellés acceptés), `route`, `release`.
Correspondance : substance de base (sels/hydrates ignorés, associations = toutes les substances) + dosage canonique + forme + voie + libération.
Un seul écart de dosage, de voie ou de libération = pas d'information. Un écart de forme au sein d'un groupe proche
(comprimé pelliculé/enrobé/nu ; sirop/solution buvable) donne « Référence proche », écart affiché.
`content.fr` / `content.ar` : `type`, `uses[]`, `how_to_take`, `timing`, `with_food`, `precautions[]`, `side_effects[]`, + extension `contraindications[]`.
Un champ absent = « aucun élément précis établi dans la référence disponible ». `provenance` : source, URL, identifiant du produit source (`source_id` = CIS),
date de consultation, caractéristiques ayant permis la correspondance (`matched_on`), `prepared_by`, `reviewed_by`.

## Ajouter une fiche
1. Relever dans l'application la substance, le dosage, la forme, la voie et la libération du produit algérien.
2. Trouver un RCP/notice officiel **de même substance, dosage, forme, voie, libération** (BDPM : <https://base-donnees-publique.medicaments.gouv.fr/>).
3. Copier `docs/clinical-record-template.json`, remplir FR + AR fidèlement (rien d'ajouté), puis `npm run clinical:validate` et `npm test`.
Les sources étrangères servent à **trouver** des candidats, jamais à prouver une équivalence.

## Fiches livrées (RCP consultés le 2026-12-04, BDPM, licence Etalab 2.0 ; extraites/traduites par IA, non relues par un pharmacien)
CIPROFLOXACINE 500 mg cp pelliculé (CIS 61378274) · VASTAREL 35 mg (62611660) · ZOLADEX 3,6 mg (67037162) · DIOSMINE 300 mg comprimé (66849292, RCP 2012) ·
MAXILASE sirop 200 U.CEIP/ml (64871233).

## Références candidates BDPM (couverture du catalogue)
`npm run bdpm:candidates` (workflow « Références BDPM candidates ») télécharge `CIS_bdpm.txt` + `CIS_COMPO_bdpm.txt`, relie chaque présentation du catalogue aux RCP
plausibles (substance, dosage normalisé, forme, voie, libération) et écrit `public/data/bdpm-candidates.json`. Ce sont des **liens vers des RCP**, pas du texte clinique.
**Non exécuté sur les vrais fichiers BDPM** (hors de portée du bac à sable) : tests sur fixtures au format réel ; le journal du premier lancement affiche des statistiques de contrôle.
