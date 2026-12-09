# Mise en forme et positionnement des blocs Notion, mesurés en session connectée (2026-12-09)

Suite de l'étude connectée du jour : l'auteur a demandé la mise en forme exacte des
blocs et leur positionnement. Cette fois avec **pilotage CDP annoncé par l'auteur** :
batterie de blocs de test créée dans une page jetable par les raccourcis markdown
réels de Notion (`#`+espace, `##`, `###`, `####`, `-`, `1.`, `[]`, `>`, `"`, `---`,
` ``` `, `/callout` par le slash), puis mesure `getComputedStyle` par type et dump du
CSSOM. Lecture et insertion d'usage normal uniquement — aucun code du site exécuté
par nous, aucun code recopié dans le dépôt ; mesures brutes dans
`checks/notion-web-app/2026-12-09-editeur-connecte-css/`.

## Échelle typographique mesurée (thème clair)

> **Correction (relevé du 2026-12-09, soir, `typo.mjs` sur des blocs créés à la main)** : la
> première version de ce tableau décalait les niveaux d'un cran. Le 40px/48px/700 est le
> **titre de la page** (balise `h1`), pas le bloc « Titre 1 ». Les blocs de titre commencent
> à 30px. Valeurs mesurées ci-dessous.

| Niveau | Balise | Taille / interligne | Poids | Couleur |
|---|---|---|---|---|
| Titre de la page | h1 | 40px / 48px | 700 | rgb(44, 44, 43) |
| Titre 1 (`#`) | h2 | 30px / 39px | 600 | rgb(44, 44, 43) |
| Titre 2 (`##`) | h3 | 24px / 31.2px | 600 | rgb(44, 44, 43) |
| Titre 3 (`###`) | h4 | 20px / 26px | 600 | rgb(44, 44, 43) |
| Titre 4 (`####`) | h5 (relevé avec survol réel ; ma première détection ne cherchait que h1-h4) | 18px / 23.4px | 600 | rgb(44, 44, 43) |
| Texte (tâche, citation…) | 16px / 24px | 400 | rgb(44, 44, 43) |
| Placeholder / hint | 16px / 24px | 500 | rgb(95, 94, 89) |

## Positionnement

- Chaque bloc se pose en **`display: flex`**, marges nulles (`margin-top/bottom: 0`) :
  les espacements verticaux viennent de la hauteur de ligne et du contenu, pas de
  marges de blocs.
- **Indentation d'imbrication : +8px de `padding-left` par niveau** (mesuré aux
  profondeurs 0 → 1 ; les niveaux suivants suivent le même pas).
- Fonds transparents par défaut (`rgba(0, 0, 0, 0)`) : les couleurs de bloc/texte
  sont posées **en style inline sur le nœud**, pas par classes de feuille.

## Le système de couleurs : 379 variables, pas les hex historiques

Les feuilles servies (14 liens, `main-*.css` 106 Ko / 515 règles en tête) ne portent
**aucune règle `data-block-*`** et presque aucun hex historique des 19 couleurs de
bloc (1 occurrence combinée). La mise en forme par type est donc **injectée en
runtime** par le JS (styles inline par nœud + petites feuilles `<style>` dynamiques —
le CSSOM est resté stable à 32/0/81/2 règles avant/après création des blocs). Le
thème global est un système **`--c-*` de 379 variables uniques** en paires
sombre/clair (`--c-bacPri: #191919 / #fff`, `--c-bacSec`, `--c-bacEle`, `--c-bluBac*`,
`--c-ca-bor/--c-ca-bac` pour les encadrés…) — les 19 couleurs de bloc historiques du
plugin v1 devront être **re-mappées sur ce nouveau système** (mesure par bloc rendu
avec couleur appliquée, à faire dans une passe suivante).

## La palette des couleurs de bloc, mesurée (thème clair, 2026-12-09)

Ouverte par la palette de bloc (⌘/ → « Couleur » ; raccourci global « Fond jaune
⌘⇧H » visible sur l'item). Valeurs **mesurées en computed style** :

| Couleur | Texte (`color`) | Fond (`background`) |
|---|---|---|
| gris | rgb(125, 122, 117) | rgb(240, 239, 237) |
| marron | rgb(159, 118, 90) | rgb(245, 237, 233) |
| orange | rgb(210, 123, 45) | rgb(251, 235, 222) |
| jaune | rgb(203, 148, 52) | rgb(249, 243, 220) |
| vert | rgb(80, 148, 110) | rgb(232, 241, 236) |
| bleu | rgb(56, 125, 201) | rgb(229, 242, 252) |
| violet | rgb(154, 107, 180) | rgb(243, 235, 249) |
| rose | rgb(193, 76, 138) | rgb(250, 233, 241) |
| rouge | rgb(207, 81, 72) | rgb(252, 233, 231) |

Deux découvertes :

- **La palette a changé depuis l'implémentation v1** : le rose seul est identique
  (#C14C8A) ; le gris est passé de #787774 à rgb(125,122,117), le bleu de #337EA9 à
  rgb(56,125,201), l'orange de #D9730D à rgb(210,123,45), etc. Nos 19 classes CSS
  `nf-*` portent encore les hex historiques — **écart mesuré, à trancher** (mettre à
  jour les valeurs pour coller au thème 2026, ou rester sur l'historique).
- **Les fonds sont dérivés du texte** : le fond « gris » est `color-mix(in srgb,
  rgb(33,27,23) 5%, transparent)`-style — le fond = la couleur de texte à ~5 % sur
  blanc. Notion ne maintient qu'une valeur par couleur et dérive le fond.

## Types exotiques mesurés (pose à la main par l'auteur, même jour)

Blocs posés à la main dans la page de test et mesurés en computed style (80 blocs,
`tous-blocs-mesures-2026-12-09.json`, capture `page-complete-2026-12-09.png`) :

- **Titres 1→4 imbriqués** : chaque titre enfant est indenté d'un cran d'imbrication
  (8px), l'échelle des titres (30/24/20/18px) se maintient à chaque profondeur.
- **Bloc Onglets (Tab)** : conteneur `width: 100%; max-width: 723px; padding-top/bottom
  8px; padding-inline 8px`, bordure visible (frame) ; chaque onglet est un enfant de
  profondeur 1 ; corps par défaut : « Onglet vide. Cliquez ou déposez des blocs à
  l'intérieur. » — le candidat callout `[!onglets]` de l'inventaire v2 est confirmé
  comme porteur possible (structure conteneur + enfants).
- **Équation (bloc entier)** : bloc `width: 100%; max-width: 723px`, rendu KaTeX
  (`𝑥²`) ; l'équation vide affiche l'appel « Ajouter une équation TeX ».
- **Citation** : `padding: 8px` (top/bottom + inline), `max-width: 723px`, texte 16/24.
- **Bouton** : rendu « Nouveau bouton » avec badge d'avertissement (⚠️) — non
  importable (API dépréciée), documenté visuellement.

La règle transversale qui sort de ces mesures : **`max-width: 723px`** borne le
contenu de tous les blocs riches (cite, équation, onglets, table) — c'est la gouttière
de lecture de Notion ; et les paddings de bloc sont systématiquement 8px (top/bottom +
inline pour les blocs « cadres »).

## Limites

- La correspondance type↔mesure reste approximative sur les blocs englobants
  (l'imbrication fait porter un `querySelector` sur le mauvais niveau) — l'échelle
  typographique et le pas d'indentation sont fiables, les valeurs fines par type
  riche (encadré, tableau, colonnes) restent à mesurer sur des blocs créés dans une
  passe suivante.
- Un compte, un thème clair, un instant.

## Preuves

- `checks/notion-web-app/2026-12-09-editeur-connecte-css/mise-en-forme-mesuree-2026-12-09.json`
- `checks/notion-web-app/2026-12-09-editeur-connecte-css/palette-couleurs-2026-12-09.json`
- `checks/notion-web-app/2026-12-09-editeur-connecte-css/blocs-tous-mesures-2026-12-09.json`
- `checks/notion-web-app/2026-12-09-editeur-connecte-css/` — `main-*.css` (515 règles),
  secondaire, KaTeX, inline runtime, `liens-css.txt` (14 liens)
- `checks/notion-web-app/mise-en-forme-connecte-2026-12-09.json` — mesure initiale sur
  la page vide
- Scripts CDP jetables hors dépôt (connexion, lecture, pilotage annoncé, capture)
