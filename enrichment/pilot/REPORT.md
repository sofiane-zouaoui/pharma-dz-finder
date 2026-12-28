# Pilote de 20 médicaments — état réel

Généré le 2026-12-25T21:39:48.226Z.

**Exécutés avec de vraies sources : 1/20.** Les autres sont `en attente` : aucun résultat n'est inventé.

| # | id | Médicament | Identité (substances · dosage · voie · forme · libération) | Entrées partageant l'identité | Noms de recherche DailyMed/openFDA | État |
|---|---|---|---|---|---|---|
| 1 | dz-08822 | TYRA 5MG | tadalafil · m:5000 · oral · comprime · STD | 9 | tadalafil | pending |
| 2 | dz-05251 | MAXILASE 200 U CEIP/ML | alpha amylase · 200uceip/ml · oral · sirop · STD | 4 | alpha, amylase | **partially_verified** (8/9 rubriques, 1 source(s)) |
| 3 | dz-05252 | MAXILASE 3000 U CEIP | alpha amylase · 3000uceip · oral · comprime · STD | 3 | alpha, amylase | pending |
| 4 | dz-01650 | CIPRO 500 500MG | ciprofloxacine · m:500000 · oral · comprime · STD | 18 | ciprofloxacin, ciprofloxacine | pending |
| 5 | dz-01651 | CIPRO 750 750MG | ciprofloxacine · m:750000 · oral · comprime · STD | 7 | ciprofloxacin, ciprofloxacine | pending |
| 6 | dz-01652 | CIPROCINE 250MG/5ML | ciprofloxacine · m:250000/5ml · oral · suspension buvable · STD | 1 | ciprofloxacin, ciprofloxacine | pending |
| 7 | dz-08984 | VASTAREL 35MG | trimetazidine · m:35000 · oral · comprime · LM | 4 | trimetazidine, trimetazidin | pending |
| 8 | dz-08983 | VASTAREL 20MG | trimetazidine · m:20000 · oral · comprime · STD | 13 | trimetazidine, trimetazidin | pending |
| 9 | dz-09511 | ZOLADEX 3,6MG | gosereline · m:3600 · parenteral · implant · STD | 1 | goserelin, gosereline | pending |
| 10 | dz-09510 | ZOLADEX 10,8MG | gosereline · m:10800 · parenteral · implant · STD | 2 | goserelin, gosereline | pending |
| 11 | dz-08817 | TYLENOL 3% (150MG/5ML) | paracetamol · 3% · oral · sirop · STD | 1 | acetaminophen, paracetamol | pending |
| 12 | dz-00983 | BETACROVIS 0,1% | betamethasone · 0.1% · dermal · creme · STD | 1 | betamethasone, betamethason | pending |
| 13 | dz-01512 | CEFTRIAXONA HIKMA 1G/FL. DE PDRE. | ceftriaxone · m:1000000 · parenteral · poudre injectable · STD | 9 | ceftriaxone, ceftriaxon | pending |
| 14 | dz-00385 | AMOCLAN 8:1 500MG/62,5MG | acide amoxicilline clavulanique · m:500000/m:62500 · oral · comprime · STD | 10 | amoxicillin, clavulanate potassium | pending |
| 15 | dz-01152 | BIPRETERAX 4MG/1,25MG | indapamide perindopril · m:4000/m:1250 · oral · comprime · STD | 9 | indapamide, perindopril | pending |
| 16 | dz-07601 | RIVOFED 1,25MG/25MG/125MG | paracetamol pseudoephedrine triprolidine · m:1250/m:25000/m:125000 · oral · sirop · STD | 1 | acetaminophen, pseudoephedrine, triprolidine | pending |
| 17 | dz-00120 | ADALAT RETARD 20MG | nifedipine · m:20000 · oral · comprime · LP | 13 | nifedipine, nifedipin | pending |
| 18 | dz-01101 | BIOLATAN 0,005% (OU 50µG/ML) | latanoprost · 0.005% · ophthalmic · collyre · STD | 13 | latanoprost | pending |
| 19 | dz-02241 | DARTELIN 400MG | pentoxifylline · m:400000 · oral · comprime · LP | 5 | pentoxifylline, pentoxifyllin | pending |
| 20 | dz-00608 | APONIL 100MG | nimesulide · m:100000 · oral · comprime · STD | 1 | nimesulide, nimesulid | pending |

## Pourquoi ces 20

1. `dz-08822` — TYRA 5 mg (tadalafil) — demandé ; plusieurs dosages existent pour la même DCI (CIALIS 20, CIAFAL 2,5/5/20…)
2. `dz-05251` — MAXILASE sirop 200 U CEIP/ml — demandé ; fiche manuelle de référence existante (comparaison)
3. `dz-05252` — MAXILASE comprimé enrobé 3 000 U CEIP — même marque, autre forme/dosage : ne doit pas hériter du sirop
4. `dz-01650` — CIPRO 500 mg comprimé pelliculé — fiche manuelle de référence existante
5. `dz-01651` — CIPRO 750 mg — même DCI, autre dosage (posologie à ne pas confondre)
6. `dz-01652` — CIPROCINE 250 mg/5 ml pellets pour suspension buvable — même DCI, autre forme (concentration par ml)
7. `dz-08984` — VASTAREL 35 mg libération modifiée — fiche manuelle de référence existante
8. `dz-08983` — VASTAREL 20 mg comprimé — même marque, libération standard (≠ LM)
9. `dz-09511` — ZOLADEX 3,6 mg implant — injectable, fiche manuelle de référence existante
10. `dz-09510` — ZOLADEX 10,8 mg implant — autre dosage, autre RCP (ne doit pas hériter de 3,6 mg)
11. `dz-08817` — TYLENOL sirop 3 % (150 mg/5 ml) — sirop, concentration, DCI à nom américain (acetaminophen)
12. `dz-00983` — BETACROVIS 0,1 % crème (bétaméthasone valérate) — crème, DCI « sous forme de »
13. `dz-01512` — CEFTRIAXONA HIKMA 1 g IV — injectable (poudre + solvant)
14. `dz-00385` — AMOCLAN 500 mg/62,5 mg comprimé — association amoxicilline + acide clavulanique
15. `dz-01152` — BIPRETERAX 4 mg/1,25 mg — association périndopril + indapamide
16. `dz-07601` — RIVOFED sirop — association de 3 principes actifs, documentation probablement limitée
17. `dz-00120` — ADALAT RETARD 20 mg — libération prolongée (≠ forme classique)
18. `dz-01101` — BIOLATAN collyre (latanoprost) — collyre, dosage « 0,005% (OU 50µG/ML) » annoté
19. `dz-02241` — DARTELIN 400 mg LP (pentoxifylline) — documents probablement disponibles à l'étranger seulement
20. `dz-00608` — APONIL 100 mg (nimésulide) — molécule peu/pas documentée par les sources prioritaires

## Détail : MAXILASE 200 U CEIP/ML (dz-05251)

Fiche partagée par 4 entrées du catalogue de même identité (marques : ALFALASE, LAMYLASE, MAXILASE, MEGAMYLASE).

Statut général : **partially_verified** · validation humaine requise : oui (validation pharmaceutique humaine requise avant tout usage clinique)

Sources :
- MAXILASE MAUX DE GORGE ALPHA-AMYLASE 200 U. CEIP/ml, sirop — bdpm/rcp, niveau **compatible**, https://base-donnees-publique.medicaments.gouv.fr/medicament/64871233/extrait (consulté le 2026-12-25)

### type — partially_verified · niveau product · origine llm
Sources : RCP 5.1 · contrôle automatique des nombres (FR ⊆ document) : ✅

**FR**
- Enzyme à visée anti-inflammatoire (alpha-amylase).

**AR**
- إنزيم ذو تأثير مضاد للالتهاب (ألفا أميلاز).

### indications — partially_verified · niveau product · origine llm
Sources : RCP 4.1 · contrôle automatique des nombres (FR ⊆ document) : ✅

**FR**
- Traitement d'appoint des états congestifs de l'oropharynx.
- En présence de signes généraux d'infection bactérienne, une antibiothérapie par voie générale doit être envisagée.

**AR**
- علاج مساعد لحالات احتقان البلعوم الفموي.
- عند وجود علامات عامة لعدوى بكتيرية يجب التفكير في مضاد حيوي بالطريق الجهازي.

### timing — partially_verified · niveau product · origine llm
Sources : RCP 4.2 · contrôle automatique des nombres (FR ⊆ document) : ✅

**FR**
- Adulte : 1 cuillère à soupe (15 ml), 3 fois par jour.
- Enfant de plus de 3 ans (plus de 15 kg) : 2 cuillerées à café (10 ml), 3 fois par jour.
- Nourrisson et enfant de 6 mois à 3 ans (7 kg à 15 kg) : 1 cuillère à café (5 ml), 3 fois par jour.
- Sans amélioration au bout de 5 jours de traitement : avis médical nécessaire.

**AR**
- البالغ: 1 ملعقة كبيرة (15 مل)، 3 مرات في اليوم.
- الطفل فوق 3 سنوات (أكثر من 15 كغ): 2 ملعقة صغيرة (10 مل)، 3 مرات في اليوم.
- الرضيع والطفل من 6 أشهر إلى 3 سنوات (من 7 كغ إلى 15 كغ): 1 ملعقة صغيرة (5 مل)، 3 مرات في اليوم.
- إن لم يحدث تحسن بعد 5 أيام من العلاج فيلزم استشارة الطبيب.

### meals — unavailable · niveau product · origine verbatim · Non précisé dans la documentation consultée
_Indisponible — Non précisé dans la documentation consultée_

### how — partially_verified · niveau product · origine llm · Extrait abrégé : la suite figure dans le document source (lien ci-dessous)
Sources : RCP 4.2 (phrases relatives à l’administration) et 6.6 (manipulation) · contrôle automatique des nombres (FR ⊆ document) : ✅

**FR**
- Voie orale.
- Pour ouvrir le flacon, tourner le bouchon sécurité-enfant en appuyant dessus.

**AR**
- عن طريق الفم.
- لفتح القارورة يُدار سداد الأمان الخاص بالأطفال مع الضغط عليه.

### contraindications — partially_verified · niveau product · origine llm
Sources : RCP 4.3 · contrôle automatique des nombres (FR ⊆ document) : ✅

**FR**
- Hypersensibilité à l'alpha-amylase ou à l'un des excipients, notamment les parabènes.

**AR**
- فرط الحساسية للألفا أميلاز أو لأحد السواغات، ولا سيما البارابين.

### interactions — partially_verified · niveau product · origine llm
Sources : RCP 4.5 · contrôle automatique des nombres (FR ⊆ document) : ✅

**FR**
- Les données disponibles ne laissent pas supposer d'interactions cliniquement significatives.

**AR**
- لا تدل المعطيات المتوفرة على وجود تداخلات دوائية ذات دلالة سريرية.

### precautions — partially_verified · niveau product · origine llm · Les mises en garde liées aux excipients (sucres, conservateurs, alcool…) sont celles du produit de référence : vérifier la composition du produit algérien
Sources : RCP 4.4, 4.6 et 4.7 · contrôle automatique des nombres (FR ⊆ document) : ✅

**FR**
- En cas de fièvre ou de nouveaux symptômes (maux de gorge importants, céphalées, nausées, vomissements), la conduite à tenir doit être réévaluée.
- Ne pas utiliser de façon prolongée sans avis médical.
- Des réactions d'hypersensibilité, y compris anaphylactiques, peuvent survenir dès la première prise et mettre la vie en danger : interrompre immédiatement le médicament et instaurer un traitement médical adapté.
- Contient du saccharose : déconseillé en cas d'intolérance au fructose, de malabsorption du glucose et du galactose ou de déficit en sucrase-isomaltase.
- Contient 3,2 g de saccharose par cuillère à café (5 ml) et 9,6 g par cuillère à soupe (15 ml) : à prendre en compte en cas de régime pauvre en sucre ou de diabète.
- Contient du parahydroxybenzoate de méthyle sodé (E219) et du parahydroxybenzoate de propyle sodé (E217) : réactions allergiques possibles, éventuellement retardées.
- Grossesse : le suivi des grossesses exposées est insuffisant pour exclure tout risque ; par précaution, il est préférable de ne pas utiliser ce médicament pendant la grossesse.
- Allaitement : en l'absence de données sur le passage dans le lait maternel, l'utilisation est à éviter.
- Aucun effet sur l'aptitude à conduire des véhicules et à utiliser des machines n'a été observé.

**AR**
- عند الحمى أو ظهور أعراض جديدة (ألم حلق شديد، صداع، غثيان، قيء) يجب إعادة تقييم الحالة.
- لا يُستعمل لمدة طويلة دون استشارة طبية.
- قد تحدث تفاعلات فرط حساسية، منها التأقية، منذ الجرعة الأولى وقد تهدد الحياة: يُوقف الدواء فورا ويُبدأ علاج طبي مناسب.
- يحتوي على السكروز: لا يُنصح به عند عدم تحمّل الفركتوز أو سوء امتصاص الغلوكوز والغالاكتوز أو نقص السكراز-إيزومالتاز.
- يحتوي على 3,2 غ من السكروز في الملعقة الصغيرة (5 مل) و9,6 غ في الملعقة الكبيرة (15 مل): يؤخذ في الحسبان عند اتباع نظام غذائي قليل السكر أو عند مرضى السكري.
- يحتوي على بارا-هيدروكسي بنزوات الميثيل الصودية (E219) وبارا-هيدروكسي بنزوات البروبيل الصودية (E217): قد تحدث تفاعلات تحسسية، أحيانا متأخرة.
- الحمل: المتابعة غير كافية لاستبعاد أي خطر؛ لذلك يُفضَّل عدم استعمال هذا الدواء أثناء الحمل.
- الرضاعة: لعدم توفر معطيات حول مروره إلى حليب الأم يُتجنَّب استعماله.
- لم يُلاحظ أي تأثير على القدرة على قيادة المركبات واستعمال الآلات.

### sideEffects — partially_verified · niveau product · origine llm
Sources : RCP 4.8 · contrôle automatique des nombres (FR ⊆ document) : ✅

**FR**
- Peau : angio-œdème, urticaire, prurit, éruption cutanée, éruption maculopapuleuse (fréquence indéterminée).
- Système immunitaire : hypersensibilité, réaction anaphylactique, choc anaphylactique (fréquence indéterminée).
- Voies respiratoires : bronchospasme (fréquence indéterminée).
- Digestif : nausées, vomissements (fréquence indéterminée).

**AR**
- الجلد: وذمة وعائية، شرى، حكة، طفح جلدي، طفح حطاطي بقعي (التكرار غير محدد).
- الجهاز المناعي: فرط الحساسية، تفاعل تأقي، صدمة تأقية (التكرار غير محدد).
- الجهاز التنفسي: تشنج قصبي (التكرار غير محدد).
- الجهاز الهضمي: غثيان، قيء (التكرار غير محدد).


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
