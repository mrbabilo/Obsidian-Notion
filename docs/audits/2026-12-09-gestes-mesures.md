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
| Titre de la page (h1) | Survol + caret dans le texte | **Aucune poignée ni « + »** (0 bouton monté) | élément survolé : h1, bloc 4319fa09 ; caret à l'offset 7 |
| Titre de la page (h1) | Saisie du titre | L'adresse de la page change : le titre devient un segment du chemin | `…/p/babilosapiens/Titre-de-la-page-4319fa09…` (avant : sans titre) |

## Mesures de mise en forme associées (même page, thème clair)

Voir `2026-12-09-mise-en-forme-notion.md` (échelle des titres corrigée). Le titre dépliant
porte un contrôle `aria-expanded` (replié = `false`, bouton 24×24) ; typographie identique au
titre normal (30px/39px/600).

## À mesurer ensuite (famille 1)

Survol Titre 1 à 4, titre dépliant (clic flèche, ⌘Entrée, Entrée en fin de titre, Tab d'un
bloc dessous), citation, encadré, séparateur ; puis clavier (Entrée, Retour arrière, Tab,
raccourcis) et menu de bloc par type.
