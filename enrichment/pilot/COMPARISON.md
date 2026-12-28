
## Comparaison avec la fiche MAXILASE rédigée à la main (même document source)

Nombres (doses, fréquences, durées, âges, poids) comparés rubrique par rubrique :

| Rubrique | Moteur | Fiche manuelle | Nombres |
|---|---|---|---|
| timing | 4 puces | 1 puces | identiques |
| how | 1 puces | 1 puces | moteur seul:  / manuelle seule: 10.0,25.0,5.0 |
| contraindications | 1 puces | 1 puces | identiques |
| precautions | 9 puces | 6 puces | moteur seul: 15.0,5.0 / manuelle seule:  |
| sideEffects | 4 puces | 1 puces | identiques |
| indications | 2 puces | 1 puces | identiques |
| type | 1 puces | 1 puces | identiques |

Écarts qualitatifs relevés (lecture humaine) :
- Le moteur extrait la rubrique « Grossesse / allaitement / conduite » dans *Précautions* (ajouté après le premier essai, qui l'avait omise) ; la fiche manuelle y ajoutait « éthanol négligeable » et « sodium » que la transcription de ce pilote n'inclut pas (sections 4.4 tronquées volontairement dans le cache de test).
- Le moteur ne produit pas de phrase de synthèse « conseil » : tout ce qui est affiché provient d'une rubrique du document (aucun ajout).
- Rubrique « repas » : indisponible dans les deux cas (RCP et notice : « sans objet ») — correct, non inventé.
- Le texte français est une reformulation courte ; l'arabe a été rédigé en mode **assisté** (par Claude, pas par l'API) puis validé par le même garde-fou que l'API (chiffres, unités, parité FR/AR : 8/8 rubriques acceptées).

## Ce que ce pilote ne prouve pas
- 1 seule identité sur 20 a été traitée avec une vraie source, parce que cet environnement ne peut pas appeler BDPM, DailyMed ni openFDA. Les 19 autres sont **en attente** (aucune fiche créée, aucune conclusion tirée).
- Le document source de MAXILASE a été transcrit dans le cache du moteur à partir de la page officielle (sections 2 à 4.9 du RCP et 1 à 4 de la notice), pas téléchargé par le moteur : la récupération réseau réelle reste à valider au premier lancement du workflow.
- L'extraction a été vérifiée sur 1 RCP réel, 1 PDF synthétique, et des fixtures SPL/openFDA au format documenté ; les vrais SPL DailyMed et JSON openFDA n'ont pas encore été traités.
