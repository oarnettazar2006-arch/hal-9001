# J24 · « Peut-être périmé » : l'idée, et pourquoi elle compte

Pour Oscar, de la part de Josué. Deux PR prêtes, aucune ouverte. Tu choisis, tu fusionnes une seule des deux, après le oui de l'équipe.

## L'idée en une phrase

Quand une note récente du terrain contredit la procédure d'un expert, Écho le dit sous la réponse : « Peut-être périmé : Marc a constaté autre chose le 01/12 », avec la note de Marc en source.

## Exemple de la démo

- Question : « Que faire quand la climatisation d'une voiture ne refroidit plus ? »
- Michel (interview écrite, page 2) : vérifier d'abord le disjoncteur dans l'armoire électrique.
- Marc (note de réparation du 01.12, rame 62B) : sur la 62B, le disjoncteur n'est plus dans l'armoire, il a été déplacé en toiture.
- Écho garde la réponse de Michel, et ajoute un encadré bleu discret avec la note de Marc.

## Pourquoi c'est pertinent

1. **Le jury va poser la question.** « Et si le savoir du senior est périmé ? » est l'objection naturelle à un company brain bâti sur les anciens. On y répond à l'écran, pas seulement à l'oral.
2. **C'est notre pont, dans l'autre sens.** Écho relie déjà le terrain au savoir des experts (le pont de la Relève, la boucle). Ici, le terrain corrige l'expert. Le savoir n'est plus figé : il vit avec les réparations.
3. **IA honnête.** Écho dit déjà « Je ne sais pas. » sans source fiable. Il dit maintenant « peut-être périmé » quand deux sources se contredisent. Il ne tranche pas à la place du technicien : il montre les deux, avec leurs sources.
4. **Frugal.** Sans note proche, aucun appel au modèle. Avec une note proche, un seul appel au modèle local. Aucune IA externe.
5. **Sans risque pour la démo principale.** La question des portes ne change pas. Le bleu n'est ni le rouge (gravité haute) ni le sarcelle (le pont).

## Les deux versions

| | A : préparée | B : calculée par Ministral |
|---|---|---|
| Branche | `claude/project-thread-hktx17` | `claude/project-thread-hktx17-ia` |
| Ce que voit le jury en battle (site rejoué) | L'encadré sur la question clim | Identique |
| Back | Champ facultatif `peut_etre_perime`, absent du JSON quand il est vide | A, plus `hal/formation/perime.py`, un réglage, 6 lignes dans la route |
| En direct | Jamais d'alerte | Alerte calculée si `HAL_FORMATION_PERIME=1` (éteint par défaut) |
| Coût | Aucun | Environ 10 s de plus par question, seulement si une note proche existe |
| À vérifier sur ton Mac | Rien | Distances bge-m3 et justesse du juge Ministral, avant d'allumer |

Garde-fous de B : la phrase affichée doit être mot pour mot dans la note, sinon rien. Une erreur du modèle ne casse jamais la réponse.

## Ce qui ne change pas

- Toutes les autres réponses restent identiques, octet pour octet.
- Aucun compteur de la Relève ni de la vue Semaine ne bouge : la note de Marc gagne une phrase, rien d'autre.
- L'alerte de la démo est ajoutée à la main dans l'enregistrement rejoué de la clim, et `docs/API.md` le dit. Au jury : « démo préparée ; la détection par le modèle local est codée » (avec B) ou « est la prochaine étape » (avec A).

## Preuves

- A : 426 tests du back verts, 38 tests du front verts (dont 6 nouveaux), lint et build verts. Les 6 scènes de démo : alerte sur la clim seulement. Relecture d'interface à 1280 et 375 px, défaut corrigé.
- B : 437 tests du back verts (dont 11 nouveaux), `ruff@0.14.6` propre. Le front est celui de A.
- Sous Windows, 2 tests (`test_plafonds_o24`, `test_thresholds`) échouent dans la suite complète et passent seuls, comme sur `main`.

## Ce qu'on te demande

1. Lire les deux PR (textes : `j24-pr.md` et `j24-pr-b.md`).
2. Choisir A ou B, ou aucune.
3. Fusionner avant le gel de 07h00, sinon on garde pour la finale.
