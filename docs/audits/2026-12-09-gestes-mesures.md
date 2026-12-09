# Gestes utilisateur mesurés sur les blocs Notion (relevés en cours)

Protocole : `docs/superpowers/plans/2026-12-09-protocole-gestes-blocs.md`. Méthode : l'auteur
exécute un geste, `scripts/etude-gestes/gestes.mjs` relève le DOM avant/après (lecture seule).
Thème clair, FR, un compte, une page jetable. Bruts dans `checks/notion-web-app/gestes/` (hors Git).
Seuls les gestes **réellement observés** figurent ici ; ce qui n'est pas listé n'est pas mesuré.

## Famille 1 — texte (en cours)

| Bloc | Geste | Résultat observé | Valeurs mesurées |
|---|---|---|---|
| Texte | Survol | Deux boutons montés à gauche du bloc, absents du DOM au repos | « + » (aria « Cliquez pour ajouter un bloc en dessous… ») x=44, 24×24 ; poignée (aria « Faites glisser pour déplacer, cliquez pour ouvrir le menu ») x=68, 18×24 ; opacité 1 ; bloc x=96, 550×40 |
| Texte | Saisie dans une page vide | Le menu de suggestions de page vide (« Premiers pas… », 565×243) disparaît | caret offset 9 après « Bloc test » |
| Titre de la page (h1) | Survol + caret dans le texte | **Aucune poignée ni « + »** (0 bouton monté) ; mais une rangée d'actions s'affiche **au-dessus du titre** (capture + relevé, voir ligne suivante) | élément survolé : h1, bloc 4319fa09 ; caret à l'offset 7 |
| Titre de la page (h1) | Survol de la zone au-dessus du titre | Trois boutons de texte apparaissent : « Ajouter une icône », « Ajouter une image de couverture » (même ligne), « Ajouter un commentaire » (ligne dessous, fond gris au survol). **Présents dans le DOM au repos avec `opacity: 0`** (fondu, contrairement aux poignées des blocs qui sont montées au survol) | `role=button`, `tabindex=0`, curseur `pointer`, texte rgb(161,158,153) ; icône x=95 y=124 149×28 ; couverture x=244 y=124 247×28 ; commentaire x=95 y=152 191×28 ; titre y=184 |
| Titre 1 (h2) | Survol | Mêmes deux boutons à gauche, montés au survol, opacité 1 ; relevé stable à 0,5 s | « + » x=44, y=328, 24×24 ; poignée x=68, y=328, 18×24 ; bloc x=96, y=288, 550×79 (texte 30px/39px). **x identiques à ceux du bloc texte** (44 et 68) ; **y = haut du bloc + 40** (le bloc texte : + 8) : les boutons suivent la **ligne de texte** (hauteur de ligne 39px + marge haute du titre), pas le centre du bloc |
| Titre 2 (h3) | Survol | Mêmes deux boutons à gauche, opacité 1, relevé stable à 0,4 s ; aucun menu flottant | « + » x=44, y=399, 24×24 ; poignée x=68, y=399, 18×24 ; bloc x=96, y=367, 550×67 (24px/31,2px) ; **décalage y = +32** |
| Page (capture) | Au repos, à droite du contenu | Mini-sommaire de traits horizontaux (un par titre, le titre courant plus foncé), x≈1365-1395 sur la capture | **vu sur capture seulement**, aucun élément DOM nommé « table des matières » retrouvé : à relever |
| Titre de la page (h1) | Saisie du titre | L'adresse de la page change : le titre devient un segment du chemin | `…/p/babilosapiens/Titre-de-la-page-4319fa09…` (avant : sans titre) |

## Mesures de mise en forme associées (même page, thème clair)

Voir `2026-12-09-mise-en-forme-notion.md` (échelle des titres corrigée). Le titre dépliant
porte un contrôle `aria-expanded` (replié = `false`, bouton 24×24) ; typographie identique au
titre normal (30px/39px/600).

## À mesurer ensuite (famille 1)

Survol Titre 1 à 4, titre dépliant (clic flèche, ⌘Entrée, Entrée en fin de titre, Tab d'un
bloc dessous), citation, encadré, séparateur ; puis clavier (Entrée, Retour arrière, Tab,
raccourcis) et menu de bloc par type.
