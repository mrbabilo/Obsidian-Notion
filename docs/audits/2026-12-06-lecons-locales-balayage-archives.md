# Leçons locales du balayage d'archives — 2026-12-06

Balayage des 19 conversations obsidian-notion d'Archives-IA (2026-12-03 → 2026-12-05, boucle
T1-T8a du plan v1) : 16 leçons universelles promues dans `SavoirIA/` du coffre babilObrain
(15 notes après fusion), 17 déjà-notées. Ce fichier porte les leçons **locales** au dépôt —
elles ne montent pas en savoir partagé, elles restent la mémoire du projet.

## Sémantique exacte des fences d'Obsidian

La regex de l'hôte refuse un backtick dans l'info-string même pour `~~~` (une telle fence est
détectée mais jamais renvoyée) ; `minPointSize = 20` ; détection alignée au code de l'hôte ;
positions en coordonnées du **document vivant** (`doc.line().from`), jamais d'une lecture brute
du fichier (CRLF). Les divergences résiduelles de `detecterFences` sont mesurées et consignées.

## Registre de blocs — bornes produit et interpolation

`rating.max` ≤ 20, `1e308` refusé, non-entiers refusés **avant** le plafond ; i18n français ;
interpolation par `replace` à callback (une seule passe : `$&` et `{x}` ne sont pas
réinterprétés — à pincer par un test) ; filet try/catch prouvé en mockant js-yaml avec un
Proxy dont les pièges lèvent.

## Filtrage du menu slash (portage AppFlowy)

Sous-chaîne **sans accents** + auto-fermeture tolérante (`>= maxKeywordLength + 2`, deux
saisies sans résultat tolérées, `creerFiltre` porte l'état) ; score léger (préfixe > mot exact
> sous-chaîne) ; cas Unicode testés (NFC/NFD, `ß`, `İ`, ligatures).

## Rulings UX v1 (assumés, ne pas « corriger » sans décision)

`progress` lu en 0-100 ; `rating` : re-clic = 0, comme dans Notion ; `ecrireProprieteNombre`
bornée par contrat testé ; écritures **uniquement** par `processFrontMatter` (jamais de
réécriture de fichier).

## Écarts assumés et consignés (CHANGELOG)

`open` crée la note absente (comportement lien non résolu) ; `../` refusé y compris dans les
wikilinks (chemins légitimes `v1..2` épargnés) ; `insert` refuse non-md et > 1 Mo ;
enchaînement séquentiel des actions avec Notice par échec.

## Nommage du plugin

« Obsidian » ne va pas dans le nom affiché (marque, Developer policies) ; `obsidian-notion`
comme id = nom du dépôt, convention répandue.

## Le mock `obsidian` ne se charge pas sous Node

Mock fidèle dès le squelette (`tests/mocks/obsidian.ts`), étendu au fil des tâches avec les
signatures réelles (`processFrontMatter`, `Notice(message, duration?)`,
`Component`/`Events`/`MarkdownRenderChild`).
