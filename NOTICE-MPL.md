# Notice — code sous licence MPL-2.0

Le plugin Notion Flow est publié sous licence **MIT** (fichier `LICENSE`). Un seul fichier fait exception : il
reprend, par portage, un algorithme publié sous **Mozilla Public License 2.0** et reste donc sous MPL-2.0.

## Fichiers du plugin sous MPL-2.0

| Fichier | Licence |
|---|---|
| `src/slash/filtre.ts` | MPL-2.0 (en-tête dans le fichier) |

Tous les autres fichiers du dépôt sont sous MIT. Aucun code sous AGPL-3.0 n'est repris.

## Origine

- **Projet** : appflowy-editor, © AppFlowy-IO — <https://github.com/AppFlowy-IO/appflowy-editor>
- **Fichier d'origine** : `lib/src/editor/selection_menu/selection_menu_widget.dart` — <https://github.com/AppFlowy-IO/appflowy-editor/blob/main/lib/src/editor/selection_menu/selection_menu_widget.dart>
- **Passage porté** : le *setter* `keyword` de la classe `_SelectionMenuWidgetState` (lignes 326 à 359 à la date de la vérification), avec le champ `_searchCounter` (l. 320) et sa décrémentation dans le gestionnaire de la touche retour arrière (l. 557-559). Les mots-clés d'un item viennent de `allKeywords` (l. 165).
- **Version consultée** : branche `main`, dernier commit `ed77189547534c7cf0dbc55bc7424bfdd41e6550` ; dernière modification du fichier : commit `41335c54aea1ecc61e0bee107757ab3c0a98ce43` (27 juillet 2026).
- **Date de la vérification** : 4 décembre 2026.

Le chemin donné au départ de ce chantier (`…/editor_component/service/selection_menu/selection_menu_widget.dart`)
n'existe pas dans le dépôt actuel (réponse 404) : le chemin ci-dessus est le chemin réel.

## Licence choisie : MPL-2.0

Le fichier `LICENSE` du dépôt appflowy-editor commence ainsi :

> All code contributed to the AppFlowy Editor project is dual-licensed, and released under both of the following licenses:
> 1. The GNU Affero General Public License Version 3
> 2. The Mozilla Public License, Version 2.0 (the “MPL”)

Le fichier `selection_menu_widget.dart` ne porte pas d'en-tête de licence propre : c'est donc la double licence du
dépôt qui s'applique. Parmi les deux, **nous choisissons la MPL-2.0**, fichier par fichier : elle permet de joindre
ce fichier à un plugin MIT, à condition de garder ce fichier sous MPL-2.0, de conserver l'en-tête, d'indiquer les
modifications et de publier le fichier modifié (ce dépôt est public).

Texte de la licence : <https://www.mozilla.org/MPL/2.0/>

## Ce qui a été modifié

C'est un **portage** (TypeScript au lieu de Dart) : la logique est reprise, pas la syntaxe. En résumé :

- comparaison sans accents ni casse des deux côtés (l'original ne met que la saisie en minuscules) ; « œ » et « æ » développés ;
- saisie rognée de ses espaces autour ;
- compteur de tolérance (`_searchCounter`) rendu explicite (état passé et renvoyé, fonction pure) au lieu d'un champ du widget ;
- décrémentation du compteur au retour arrière déduite d'une saisie plus courte que la précédente ;
- `deleteSlashByDefault` devient l'option `tolerance` ; `onExit()` et `setState` deviennent un résultat `{visibles, fermer}` ;
- **ajout** sans équivalent dans l'original : classement des résultats par score (début du label, début d'un
  mot-clé, mot exact, sous-chaîne), écrit pour ce plugin ; l'idée d'un score de recherche approchée vient d'AFFiNE
  (MIT), dont aucun code n'est repris.

La liste détaillée des écarts est dans l'en-tête de `src/slash/filtre.ts`.
