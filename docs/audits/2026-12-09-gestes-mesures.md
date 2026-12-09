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
| Titre 3 (h4) | Survol | Mêmes deux boutons, opacité 1, stable, aucun menu flottant | « + » x=44, y=459, 24×24 ; poignée x=68, y=459, 18×24 ; bloc x=96, y=434, 550×58 (20px/26px) ; décalage y = +25 |
| Titre 4 (h5) | Survol (relevé 2 : survol réel, élément survolé `H5`) | Mêmes deux boutons, opacité 1, stable | « + » x=44, y=512, 24×24 ; poignée x=68, y=512, 18×24 ; bloc x=96, y=492, 550×51 (18px/23,4px) ; décalage y = +20. **Prédit par la règle avant la mesure** : 18 + 2 + (23,4 − 24)/2 = 19,7 → mesuré 20 ✓. **Deux relevés, mêmes valeurs** : au premier, aucun élément n'avait `:hover` alors que les boutons restaient montés ; au second (survol réel confirmé) les valeurs sont identiques. Ce que le premier relevé suggère — les boutons restent montés après la sortie du pointeur — **reste à confirmer par un geste dédié** |
| Titre 1 dépliant (h2, replié) | Survol | Mêmes deux boutons à gauche (x=44 et x=68), opacité 1, relevé stable ; **flèche de dépliage toujours présente, même sans survol** (vue au repos sur la capture) | bloc x=96, y=544, 550×79 ; « + » y=583 (+39) ; poignée y=583 (+39, règle de position respectée) ; **flèche** : `div role=button`, aria-label « **Ouvrir** », `aria-expanded=false`, x=104, y=583, 24×24 (alignée sur les boutons, **8px à l'intérieur du bloc**) ; **texte du titre décalé à droite** : h2 à x=128 (largeur 512) contre x=102 (largeur 538) pour un Titre 1 normal, soit +26px ; même hauteur de texte (30px de haut du bloc au h2) et même typographie 30px/39px/600. La poignée porte elle-même `aria-expanded=false` (elle ouvre un menu) |
| Titre 1 dépliant | **Clic sur la flèche** (déplier) | La flèche passe de « Ouvrir » à « **Fermer** » (`aria-expanded` : `false` → `true`) et garde le focus (élément actif : le bouton). Le bloc **grandit de 40px** (79 → 119) et affiche un message de menu vide ; **tous les blocs en dessous descendent de 40px** (la citation passe de y=623 à y=663, l'encadré et le reste suivent) ; un bloc de plus dans le DOM (57 → 58) | message : « Menu dépliant vide. Cliquez, ou déposez des blocs dedans. » (curseur `text`, texte rgb(44,44,43)) ; flèche inchangée de position (x=104, y=583, 24×24) ; titre h2 inchangé (x=128, y=574) ; « + » et poignée toujours à y=583 ; la rotation de l'icône n'a pas pu être lue (transform identité sur l'élément testé : à relever sur l'icône interne) |
| Titre 1 dépliant (déplié) | Gestes non annoncés de l'auteur entre deux relevés (déduits du diff, **à confirmer**) | Le message de menu vide a été remplacé par un **bloc enfant** contenant du texte saisi (« dsmlfkdfmslkd », caret à l'offset 13) : le clic dans le message vide crée donc un enfant éditable. Le bloc reste à 119px de haut, la flèche reste « Fermer » (`aria-expanded=true`). Le focus n'est plus sur la flèche. Un bouton **« Ajouter un commentaire »** (aria, 24×24, opacité 1) apparaît à droite du bloc | bouton commentaire x=650, y=583 (juste à droite du bloc, dont le bord droit est à x=646) ; **ce relevé n'est pas un ⌘Entrée** : l'état de la flèche n'a pas changé |
| Titre 1 dépliant (déplié, caret dans le texte du titre à l'offset 2) | **⌘Entrée** | **Replie** le titre : la flèche repasse à « Ouvrir » (`aria-expanded=false`), le bloc retombe de 119px à 79px, l'enfant (« dsmlfkdfmslkd ») disparaît du DOM (58 → 57 → 56 blocs), tous les blocs en dessous remontent de 40px (citation : y=663 → 623). Le caret **reste dans le titre** (offset 2). Le bouton « Ajouter un commentaire » à droite disparaît | titre h2 inchangé (x=128, y=574, 512 de large) ; flèche x=104, y=583 ; **la remontée de 40px est la même valeur que la descente au clic sur la flèche** (symétrie) ; déplier au clavier : voir ligne suivante si mesuré |
| Tous les blocs de texte (capture de l'auteur, Titre 4) | Pointeur **dans la gouttière à gauche des boutons**, à la hauteur du bloc | « + » et poignée **restent affichés** : la zone de survol couvre toute la largeur de la rangée du bloc, gouttière comprise, pas seulement le texte | capture : curseur en I à gauche du « + », boutons visibles ; observation de l'auteur « les boutons restent affichés sur toute la largeur du bloc ». **Résout la réserve du relevé Titre 4** : ce relevé sans `:hover` correspondait à un pointeur dans la gouttière, hors de la boîte du bloc |
| Page (capture) | Au repos, à droite du contenu | Mini-sommaire de traits horizontaux (un par titre, le titre courant plus foncé), x≈1365-1395 sur la capture | **vu sur capture seulement**, aucun élément DOM nommé « table des matières » retrouvé : à relever |
| Titre de la page (h1) | Saisie du titre | L'adresse de la page change : le titre devient un segment du chemin | `…/p/babilosapiens/Titre-de-la-page-4319fa09…` (avant : sans titre) |

## Règle de position des boutons « + » et poignée (vérifiée sur 4 blocs)

x fixes quel que soit le bloc : « + » x=44, poignée x=68 (bloc à x=96). Verticalement, les
boutons de 24px sont **centrés sur la première ligne de texte** : y = haut du bloc + haut de
l'élément de texte dans le bloc + 2px (padding du texte) + (interligne − 24px) / 2.

| Bloc | Interligne | Haut du texte dans le bloc | Calcul | y mesuré (relatif) |
|---|---|---|---|---|
| Texte | 24px | 6 | 6 + 2 + 0 | +8 |
| Titre 1 | 39px | 30 | 30 + 2 + 7,5 = 39,5 | +40 |
| Titre 2 | 31,2px | 26 | 26 + 2 + 3,6 = 31,6 | +32 |
| Titre 3 | 26px | 22 | 22 + 2 + 1 = 25 | +25 |

Les quatre valeurs calculées retombent sur les mesures (à l'arrondi près). Les marges propres
du bloc et de l'élément de titre sont nulles (0px) : le décalage vient de la structure
interne du bloc (haut du texte à 22-30px), pas d'une marge.

## Survol automatisé (`scripts/etude-gestes/auto.mjs survol`) — validé contre les relevés manuels

L'auteur a autorisé l'envoi de **déplacements de souris** (jamais de clic ni de frappe). Le
script ramène la souris au repos, la place au centre de chaque bloc visible, attend
l'apparition des boutons (relevé toutes les 30 ms) puis mesure. **Validation** : sur les 6
blocs déjà relevés à la main (texte, Titres 1 à 4, Titre 1 dépliant) les positions et décalages
sont **identiques** (« + » x=44, poignée x=68 ; décalages +8, +40, +32, +25, +20, +39). La
méthode automatique est donc fiable pour le survol.

| Bloc | Bloc (x, y, l×h) | « + » (y) | Décalage y | Délai d'apparition |
|---|---|---|---|---|
| Titre de la page | 96, 184, 550×48 | aucun | — | aucun bouton (confirmé) |
| Texte | 96, 248, 550×40 | 256 | +8 | ≤ 34 ms |
| Titre 1 | 96, 288, 550×79 | 328 | +40 | ≤ 33 ms |
| Titre 2 | 96, 367, 550×67 | 399 | +32 | ≤ 31 ms |
| Titre 3 | 96, 434, 550×58 | 459 | +25 | ≤ 33 ms |
| Titre 4 | 96, 492, 550×51 | 512 | +20 | ≤ 34 ms |
| Titre 1 dépliant | 96, 544, 550×79 | 583 | +39 | ≤ 31 ms |
| **Citation** | 96, 623, 550×40 | 631 | +8 | ≤ 40 ms |
| **Encadré** | 96, 663, 550×82 | 671 | +8 (haut du bloc, pas centré sur l'encadré) | ≤ 38 ms |
| **Séparateur** | 96, 745, 550×13 | 740 | **−5** (boutons centrés sur le séparateur de 13px) | ≤ 34 ms |
| Bloc vide | 96, 758, 550×40 | 766 | +8 | ≤ 40 ms |

- **Délai d'apparition** : montés d'un coup, sans fondu, **sans délai perceptible**. Premier
  passage : ≈ 31-40 ms. **Correction (second passage, 2e relevé complet)** : 2 à 4 ms, les
  boutons sont présents dès la première lecture suivant le déplacement. Le premier passage
  était **perturbé par mon point de repos (5, 5)** : le coin haut-gauche ouvrait la barre
  latérale de Notion (le pointeur au bord gauche la fait apparaître). Le point de repos est
  maintenant au centre de la page, sous le dernier bloc ; la barre n'est plus ouverte (0
  fois sur 11 vérifications) et les positions mesurées sont **identiques** aux deux passages.
  Écarter les ≈ 33 ms ; retenir « quelques ms ».
- **Règle de position confirmée sur 3 nouveaux blocs** : la citation (+8) suit le texte ;
  le séparateur (13px) montre que les boutons de 24px sont **centrés sur la ligne du bloc**
  même quand celui-ci est plus petit qu'eux (13 − 24)/2 = −5,5 → −5 ✓.
- **Encadré** : boutons à +8 du haut (y=671), alors que le texte de l'encadré est à y=684 :
  ils s'alignent sur le bloc entier (82px, padding du cadre), pas sur le texte intérieur —
  **différent des titres** ; à garder pour les poignées du plugin.

## Clic automatisé (`scripts/etude-gestes/auto.mjs clic`) — validé sur la flèche du titre dépliant

Accord de l'auteur pour **un clic gauche sur un bouton nommé** (le script refuse s'il y a 0 ou
plusieurs correspondances). Test sur la flèche du Titre 1 dépliant, **résultat identique au clic
manuel** de l'auteur :

| Clic | Flèche avant → après | Bloc | Blocs en dessous | Délai | Élément actif |
|---|---|---|---|---|---|
| « Ouvrir » (x=116, y=595) | « Ouvrir »/`false` → « Fermer »/`true` | +40px de haut (message de menu vide) | +40px | 2 ms | le bouton (« Fermer ») |
| « Fermer » | « Fermer »/`true` → « Ouvrir »/`false` | −40px | −40px | 9 ms | le bouton (« Ouvrir ») |

Le clic aller-retour laisse la page dans son état de départ. Le changement d'état est
**quasi instantané** (2 à 9 ms à partir de l'événement, sans animation mesurable sur la
hauteur : le bloc passe d'une valeur à l'autre sans intermédiaire relevé). Le clic automatique
est donc fiable pour les boutons ; le clavier (⌘Entrée, Tab, Entrée) reste à valider.

## Clavier automatisé (`scripts/etude-gestes/auto.mjs touche`) — ⌘Entrée validé

Accord de l'auteur pour un clic dans le texte du titre puis **une frappe avec modificateur**
(CDP `rawKeyDown` + `keyUp`, `modifiers` = 4 pour ⌘). Test sur le titre dépliant : **même
résultat que la frappe manuelle**.

| Départ | Geste | Résultat | Délai |
|---|---|---|---|
| Déplié (« Fermer »/`true`), caret dans le texte du titre | ⌘Entrée | **Replie** : « Ouvrir »/`false`, bloc −40px, blocs dessous −40px | 2 ms |
| Replié (« Ouvrir »/`false`), caret dans le texte du titre | ⌘Entrée | **Déplie** : « Fermer »/`true`, bloc +40px, message de menu vide, blocs dessous +40px | 2 ms |

⌘Entrée est donc une **bascule symétrique** (la question « déplie-t-il et replie-t-il ? » est
tranchée : les deux). La frappe d'une touche non imprimable avec modificateur fonctionne par CDP.

**Un faux départ à ne pas refaire** : un premier essai a échoué parce que le script cliquait
**sur la flèche** (le sélecteur prenait le premier élément éditable du bloc, avant le titre) et
non dans le texte ; le clic a replié le titre et la frappe est partie sur le bouton, sans
effet. Ce n'était pas une limite du clavier CDP ; le script cible maintenant d'abord la balise
de titre. Pour tout geste clavier, **vérifier que le caret est dans le bon élément** avant la
frappe (le script l'enregistre : `caretAvantFrappe`, `actifAvantFrappe`).

## Clavier automatisé, famille texte (`scripts/etude-gestes/scenarios.mjs`)

Gestes envoyés par CDP sur la page jetable, un par un : clic dans le texte, positionnement du
caret (Début/Fin/3 caractères), relevé, **une** frappe, relevé, puis ⌘Z si le contenu a changé et
contrôle du retour à l'état initial. Cibles : « Bloc test » (texte), « Titre 2 » (`h3`),
« Citation ». Bruts : `checks/notion-web-app/gestes/scenarios-{2,3}/`. **Non couverts** : encadré,
séparateur, Titres 1/3/4, titre dépliant (hors ⌘Entrée), glisser, copier/coller, saisie de
caractères, clic droit, double-clic, sélection de plusieurs blocs.

| Geste | Texte | Titre 2 (h3) | Citation |
|---|---|---|---|
| **Entrée en fin de bloc** | nouveau bloc **texte** vide dessous, caret au début (offset 0) | idem : le nouveau bloc est du **texte**, pas un titre | idem : du **texte**, pas une citation |
| **Entrée au milieu** (après 3 car.) | coupe : « Blo » + « c test » (texte) | « Tit » (h3) + « re 2 » (**texte**) | « Cit » (quote) + « ation » (**texte**) |
| **Retour arrière au début** | fusionne avec le **titre de la page** (caret à la fin de l'ancien titre) | fusionne avec le titre précédent : « Titre 1Titre 2 » en **h2** (garde le type du précédent) | **devient du texte** (pas de fusion), caret au début |
| **Tab** | aucun effet | aucun effet | devient **enfant du titre dépliant qui précède** : le titre se déplie (bloc 79 → 119px), la citation passe à x=128 (**+32px**) |
| **Maj+Tab** | aucun effet | aucun effet | aucun effet (déjà à la racine) |
| **⌘D** | duplique **sous** le bloc (+1 bloc) ; le caret disparaît (probable sélection de bloc, non détectée par le relevé) | idem (h3 dupliqué dessous) | idem |
| **⌘⇧↑** | aucun effet (premier bloc sous le titre) | **monte** au-dessus du Titre 1 | **monte** au-dessus du titre dépliant |
| **⌘⇧↓** | **descend** sous le Titre 1 | aucun effet observé (**non expliqué**) | **entre dans l'encadré** qui suit (devient son premier enfant, x=141, l'encadré passe à 122px) |
| **Échap** | le caret disparaît (édition quittée) ; contenu inchangé | idem | idem |
| **⌘/** | ouvre le menu de bloc (voir ci-dessous) | idem | idem (+ « Taille de la citation ») |

Le menu de bloc (⌘/) fait **265px de large** et 478px de haut (507px pour la citation, qui a une
ligne de plus). Contenu, dans l'ordre : le **type du bloc** (« Texte », « Titre 2 », « Citation »),
Transformer en, Couleur, [Taille de la citation — citation seulement], Copier le lien du bloc
`⌘⌃L`, Dupliquer `⌘D`, Déplacer `⌘⇧P`, Supprimer `Del`, Commenter `⌘⇧M`, Suggérer des
modifications `⌘⇧⌥X`, Demander à l'IA `⌘J`, Skills ; pied : « Date de modification », auteur
(« babilOsapiens »), « Aujourd'hui à 20:36 ». Son placement dépend de la place disponible (la
citation, plus bas dans la fenêtre, voit son menu remonté).

**Fiabilité et limites**
- Sur les 27 scénarios, l'annulation a **restauré le contenu** à chaque fois ; l'un a stoppé le
  script (Tab sur la citation) : après ⌘Z le contenu était identique mais le **titre dépliant
  restait déplié** (l'état ouvert/fermé n'est pas annulé par ⌘Z) et la page avait défilé ; remis
  en ordre par un clic « Fermer ». Le script distingue désormais contenu et état d'interface.
- Les valeurs « aucun effet » sont des **absences d'effet visibles dans mon relevé** (blocs,
  caret, menu), pas une preuve que rien ne s'est passé ailleurs.
- **⌘⇧↓ sur Titre 2** : résultat non expliqué (aucun effet alors que ⌘⇧↑ marche) ; à refaire à la main.

## Menu de la poignée, par type de bloc (`etats.mjs --par-bloc`, portage de Craft Anything)

Le script survole chaque bloc, puis clique sur les contrôles de **sa** rangée (poignée, flèche),
relève le menu, le referme (Échap ou second clic). 12 contrôles ouverts sur 10 blocs. Après la
remise en état, aucun menu ni contrôle de la page ne restait ouvert (les 8 `aria-expanded="true"`
signalés étaient des boutons de la barre latérale, hors page : la vérification est désormais
limitée à la page). Le menu de la poignée est une `listbox` de **265px de large**, ouverte
**sous la poignée** (x=91).

| Bloc | Hauteur | Entrées, dans l'ordre (raccourci affiché) |
|---|---|---|
| Texte (« Bloc test ») | 351 | Texte · Transformer en · Couleur · Copier le lien du bloc `⌘⌃L` · Dupliquer `⌘D` · Déplacer `⌘⇧P` · Supprimer `Del` · Commenter `⌘⇧M` · Suggérer des modifications `⌘⇧⌥X` · Demander à l'IA `⌘J` · Skills |
| Titre 1, 2, 3, 4, Titre 1 dépliant | 351 | **identique au texte**, le type affiché en tête (« Titre 1 »…) |
| Citation | 380 | identique + **Taille de la citation** (après Couleur) |
| Encadré | 380 | identique + **Modifier l'icône** (après Couleur) |
| Séparateur | 190 | Séparateur · Copier le lien du bloc · Dupliquer · Déplacer · Supprimer · Demander à l'IA — **ni Transformer en, ni Couleur, ni Commenter, ni Suggérer, ni Skills** |
| Texte **vide** | 293 | comme le texte, **sans Commenter ni Skills** |

- **Règle** : un tronc commun (Copier le lien, Dupliquer, Déplacer, Supprimer, Demander à l'IA),
  plus Transformer en et Couleur pour les blocs de texte, plus une entrée propre au type
  (taille de citation, icône d'encadré) insérée **juste après Couleur**. Commenter et Suggérer
  disparaissent quand il n'y a pas de texte (bloc vide, séparateur).
- Le menu ouvert par ⌘/ (mesuré plus haut, 478px) ajoute un **pied** (date de modification,
  auteur) que la `listbox` de la poignée ne contient pas : soit le pied est hors de la liste,
  soit il n'est pas affiché à la poignée — **non tranché**.
- La flèche du titre dépliant : « Ouvrir » → « Fermer », sans menu (refermée par second clic).

## Fin de la famille texte : encadré, séparateur, glisser, saisie, « Transformer en »

### Clavier sur l'encadré (`scenarios.mjs "💡"`)

L'encadré est un **conteneur** : son texte est un **bloc enfant** (texte, x=141). Les gestes
portent sur cet enfant. Un premier essai a cliqué sur l'**icône** 💡 : le sélecteur d'émojis
s'est ouvert et Entrée a changé l'icône (annulé) ; le script vise désormais la zone éditable la
plus large.

| Geste (caret dans « Encadré ») | Résultat |
|---|---|
| Entrée en fin | nouveau bloc texte **dans** l'encadré (82 → 122px) |
| Entrée au milieu | coupe en deux blocs texte, **tous deux dans** l'encadré |
| Retour arrière au début | le texte **sort et fusionne avec la citation précédente** (« CitationEncadré ») ; l'encadré vidé disparaît (12 → 10 blocs) |
| Tab / Maj+Tab | aucun effet |
| ⌘D | duplique l'enfant **dans** l'encadré |
| ⌘⇧↑ / ⌘⇧↓ | l'enfant **sort** de l'encadré (au-dessus / au-dessous) ; l'encadré reste, vide (74px, icône seule) |
| ⌘/ | menu de bloc de l'**enfant** (« Texte »), ouvert à x=141 |
| Échap | quitte l'édition |

### Clavier sur le séparateur (`scenarios.mjs "@separateur"`)

Pas de caret possible : le clic **sélectionne** le séparateur.
Entrée → nouveau bloc texte dessous (caret dedans) ; Retour arrière → **supprime** le séparateur ;
Tab → devient **enfant de l'encadré** qui précède ; ⌘D → duplique ; ⌘⇧↑ → entre dans l'encadré
précédent ; ⌘⇧↓ → passe sous le bloc vide ; ⌘/ → menu réduit (Séparateur, Copier le lien,
Dupliquer, Déplacer, Supprimer, Demander à l'IA + pied « Date de modification ») ; Maj+Tab, Échap :
aucun effet.

**Incident corrigé** : ⌘⇧↓ a échangé le séparateur et le bloc vide ; mon relevé ne distinguait pas
ces deux blocs sans texte, donc rien n'a été annulé. Remis en ordre par un ⌘Z unique vérifié ; le
script distingue maintenant le séparateur.

### Glisser-déposer de la poignée (`suite.mjs glisser "Bloc test" "Titre 2"`)

Fonctionne par souris CDP (appui, 14 déplacements, relâchement) ; annulé par un ⌘Z.

- **Curseur** pendant le glisser : `grabbing`.
- **Fantôme** : copie du bloc (550×40) à **opacité 0,4**, qui suit le pointeur avec un décalage
  **constant** (+19px en x, −20px en y) aux deux relevés.
- **Indicateur de dépôt** : trait **bleu de 4px** sur toute la largeur du bloc (550px),
  `rgba(35, 131, 226, 0.43)`, posé à la **frontière entre deux blocs** (bas du bloc survolé) ; en
  changeant de cible, l'ancien trait s'efface pendant que le nouveau apparaît (opacités 0,42 et
  0,50 relevées au même instant : **fondu croisé**).
- **Dépôt** : « Bloc test » passe sous « Titre 2 ».

### Saisie de caractères sur une ligne vide (`suite.mjs saisie`)

Frappes CDP `keyDown` avec texte, sur le **bloc texte vide** de fin de page, puis annulation
(⌘Z ; repli : effacement des caractères restants). **Le `/` ouvre bien le menu** cette fois (sur
un bloc neuf et vide) : l'échec du début de session venait de blocs déjà remplis de résidus.

| Saisie | Résultat (type déclaré par Notion dans la classe du bloc) |
|---|---|
| `# ` / `## ` / `### ` / `#### ` | `header` 79px / `sub_header` 67px / `sub_sub_header` 58px / titre 4 (`h5`) 51px |
| `- ` | `bulleted_list` |
| `1. ` | `numbered_list` |
| `[] ` | `to_do` |
| `> ` | menu dépliant (message « Menu dépliant vide… », 80px) |
| `" ` | `quote` |
| `---` | `divider` (13px) **et** un nouveau bloc texte dessous, sans espace nécessaire |
| ```` ``` ```` | `code` (108px), sans espace nécessaire |
| `/` | **menu de commandes** (375px de large) : Suggestions, puis les types avec raccourci (Titre 1 `#`…) |
| `@` | **menu Mention** (330px) : Date (Aujourd'hui, Me le rappeler, Demain à 9 h), Personnes (noms du compte, non reproduits ici) |
| `:` seul | aucun menu (le sélecteur d'émojis demande sans doute des lettres après `:` — non testé) |

Le premier passage de la saisie s'est arrêté (sécurité) : mon relevé ne reconnaissait pas les
puces et les cases, donc trois conversions n'ont pas été annulées ; le bloc a été remis à l'état
de texte vide par deux frappes vérifiées. Le relevé lit désormais le **type déclaré par Notion**
(`notion-<type>-block`), fiable pour tous ces blocs.

### « Transformer en » : non obtenu

Le sous-menu n'apparaît ni au **survol** de l'entrée, ni au **clic** (le clic referme le menu).
Un essai au **clavier** (↓ puis Entrée) a validé une autre entrée (**Dupliquer**) : le doublon a été
annulé par un ⌘Z vérifié. Je n'insiste pas : à observer à la main (une capture du sous-menu
ouvert suffit). Au passage, la `dialog` de la poignée contient bien le **pied** du menu (date de
modification, auteur, « 2 mots, 9 caractères ») : la question laissée ouverte plus haut est
tranchée (le pied est hors de la `listbox`, dans la même fenêtre).

## Tous les types de blocs insérables, créés par le menu slash (`tous-blocs.mjs`)

Chaque type de la liste de 60 (110 types du registre moins 50 exclus ; doublon de libellé retiré → **59 essais**) est
créé dans le dernier bloc (texte vide) : « / » + libellé tapé mot par mot jusqu'à l'option exacte, clic sur l'option,
relevé du bloc (classe Notion, taille, texte, enfants, `iframe`, boutons), capture, puis annulation (⌘Z) avec contrôle
de la structure. **54 types créés, 5 non créés, 59 restaurés.** Bruts : `checks/notion-web-app/gestes/tous-blocs/`.

**Exclus d'emblée (50)** — voir `scripts/etude-gestes/tous-blocs-exclus.json` : 15 imports, 24 types qui créent une
page ou une base dans l'espace (pages, vues de base, graphiques, formulaire), 4 blocs IA (crédits), 2 connexions de
compte (e-mail, Google Drive), 5 types internes.

| Type interne | Libellé | Bloc Notion créé | Taille | Texte ou état initial | Fenêtre à l'insertion |
|---|---|---|---|---|---|
| `abstract` | Abstract | `abstract` | 550×65 | Intégration Abstract | Intégrer un lien Abstract / Fonctionne avec les liens Abstra |
| `alias` | Lien vers une page | `link_to_page` | 550×37 | — | Sélectionner une page / 🤖 |
| `audio` | Audio | `audio` | 550×65 | Ajouter un fichier audio | Charger / Lien |
| `bookmark` | Aperçu de lien Web | `bookmark` | 550×65 | Ajouter un lien avec un aperçu visuel du site  | Créer un aperçu du lien / Créer un aperçu visuel à partir du |
| `breadcrumb` | Fil d’Ariane | `breadcrumb` | 550×44 | Titre de la page Privée | — |
| `bulletedList` | Liste à puces | `bulleted_list` | 550×40 | — | — |
| `button` | Bouton | `button` | 550×448 | Nouveau bouton Quand Clic d’un bouton Faire No | — |
| `callout` | Encadré | `callout` | 550×82 | ☝ | — |
| `code` | Code | `code` | 550×108 | ​ | — |
| `codepen` | CodePen | `codepen` | 550×65 | Intégration CodePen | Intégrer un lien / Fonctionne avec n’importe quel lien publi |
| `column2` | 2 colonnes | `column_list` | 550×88 | — | — |
| `column3` | 3 colonnes | `column_list` | 550×112 | — | — |
| `column4` | 4 colonnes | `column_list` | 550×136 | — | — |
| `column5` | 5 colonnes | `column_list` | 550×184 | — | — |
| `columnList` | Colonnes | **non créé** | — | — | option « Colonnes » absente du menu à la requête tapée (les variantes 2 à 5 colonnes existent) |
| `deepnote` | Deepnote | `deepnote` | 550×65 | Intégrer Deepnote | Intégrer Deepnote / Fonctionne avec les blocs Deepnote dispo |
| `divider` | Séparateur | `séparateur 13px (+ bloc texte vide créé dessous)` | — | — | — |
| `drawing` | Dessin | **non créé** | — | — | option « Dessin » absente du menu |
| `embed` | Intégration | `embed` | 550×65 | Intégrer tous types de contenus (PDF, Google D | Lien / Charger |
| `equation` | Équation - Bloc entier | `equation` | 550×65 | Ajouter une équation TeX | Terminé |
| `excalidraw` | Excalidraw | `excalidraw` | 550×65 | Intégrer Excalidraw | Intégrer Excalidraw / Fonctionne avec les tableaux blancs Ex |
| `factory` | Bouton de modèle | **non créé** | — | — | menu fermé pendant la frappe (« Bouton de modèle ») |
| `figma` | Figma | `external_object_instance` | 550×72 | Intégrer Figma | Créer un lien |
| `file` | Fichier | `file` | 550×65 | Charger ou intégrer un fichier | Charger / Lien |
| `framer` | Framer | `framer` | 550×65 | Intégrer un prototype Framer | Intégrer Framer / Fonctionne avec les prototypes Framer. |
| `gist` | Gist GitHub | `gist` | 550×65 | Intégrer un GitHub Gist | Intégrer un GitHub Gist / Fonctionne avec des liens vers des |
| `header` | Titre 1 | `header` | 550×79 | — | — |
| `header4` | Titre 4 | `h5` | 550×51 | — | — |
| `hex` | Hex | `external_object_instance` | 550×72 | Intégrer Hex | Créer un lien |
| `image` | Image | `image` | 550×65 | Ajouter une image | Charger / Lien |
| `invision` | InVision | `invision` | 550×65 | Intégrer un projet InVision | Intégrer InVision / Fonctionne avec les projets InVision. |
| `loom` | Loom | `loom` | 550×65 | Intégrer Loom | Intégrer un lien / Fonctionne avec n’importe quel lien Loom  |
| `maps` | Google Maps | `maps` | 550×65 | Intégrez une carte Google Maps | Intégrer une carte / Fonctionne avec des lieux figurant sur  |
| `mermaidCode` | Code - Mermaid | `code` | 550×293 | graph TD Mermaid --> Diagram Mermaid Diagram ​ | — |
| `miro` | Miro | `miro` | 550×65 | Intégrer Miro | Intégrer Miro / Fonctionne avec les liens Miro pour lesquels |
| `mixpanel` | Mixpanel | `mixpanel` | 550×65 | Intégrez un projet Mixpanel | Intégrer Mixpanel / Fonctionne avec les projets Mixpanel |
| `numberedList` | Liste numérotée | `numbered_list` | 550×40 | — | — |
| `pdf` | PDF | `pdf` | 550×65 | Intégrer un PDF | Charger / Lien |
| `quote` | Citation | `quote` | 550×40 | — | — |
| `replit` | Replit | `replit` | 550×65 | Intégrez un bloc Replit | Intégrer un bloc Replit / Fonctionne avec Replit. |
| `simple_table` | Tableau | `tableau ≈ 534×138 à x=104 (+ lecture faite sur le bloc suivant)` | — | — | — |
| `sketch` | Sketch | `sketch` | 550×65 | Intégrer Sketch | Intégrer Sketch / Fonctionne avec les liens Sketch pour lesq |
| `slide` | Diapositive | **non créé** | — | — | menu fermé pendant la frappe (« Diapositive ») |
| `subHeader` | Titre 2 | `sub_header` | 550×67 | — | — |
| `subSubHeader` | Titre 3 | `sub_sub_header` | 550×58 | — | — |
| `tab` | Onglets | `tab` | 550×128 | Onglet 1 Onglet 2 Onglet 3 Onglet vide. Clique | — |
| `tableOfContents` | Table des matières | `table_of_contents` | 550×167 | Titre 1 Titre 2 Titre 3 Titre 4 Titre 1 | — |
| `text` | Texte | `text` | 550×40 | — | — |
| `toDo` | Liste de tâches | `to_do` | 550×40 | — | — |
| `toggle` | Menu dépliant | **non créé** | — | — | option « Menu dépliant » absente à la requête tapée (le menu dépliant se crée par `> `, voir plus haut) |
| `toggleFormatHeader` | Titre dépliant 1 | `header` | 550×79 | — | — |
| `toggleFormatHeader4` | Titre dépliant 4 | `h5` | 550×91 | Menu dépliant vide. Cliquez, ou déposez des bl | — |
| `toggleFormatSubHeader` | Titre 2 dépliant | `sub_header` | 550×67 | — | — |
| `toggleFormatSubSubHeader` | Titre dépliant 3 | `sub_sub_header` | 550×58 | — | — |
| `transclusionContainer` | Bloc synchronisé | `transclusion_container` | 550×40 | Modification de l’original | — |
| `tweet` | Tweet | `tweet` | 550×65 | Intégrer un tweet depuis X | Intégrer un tweet / Fonctionne avec des liens vers des tweet |
| `typeform` | Typeform | `typeform` | 550×65 | Intégrer un Typeform | Intégrer un lien / Fonctionne avec n’importe quel lien publi |
| `video` | Vidéo | `video` | 550×65 | Intégrer ou charger une vidéo | Charger / Lien |
| `whimsical` | Whimsical | `external_object_instance` | 550×72 | Intégrer Whimsical | Créer un lien |

**Lecture**
- **Intégrations** (Abstract, CodePen, Deepnote, Excalidraw, Framer, Gist, InVision, Loom, Maps, Miro, Mixpanel,
  Replit, Sketch, Tweet, Typeform…) : même gabarit, un bloc de **65px** avec une icône, le libellé « Intégration X »
  et une fenêtre « Intégrer un lien » dont le texte d'aide dit de quels liens elle est capable. Figma, Hex et
  Whimsical (`external_object_instance`) sont plus hauts (72px) et portent une image.
- **Médias** (audio, vidéo, image, fichier, PDF, intégration) : fenêtre à trois entrées **Charger / Lien / Choisir un
  fichier** ; le sélecteur de fichier natif n'est jamais ouvert.
- **Colonnes** : 2 à 5 colonnes créent un `column_list` de **88 / 112 / 136 / 184px** (soit 24px par colonne
  ajoutée), avec 2 enfants par colonne.
- **Mise en page** : l'onglet (`tab`) fait 128px avec trois onglets ; la table des matières 167px (liste des titres) ;
  l'équation vide 65px (« Ajouter une équation TeX ») ; le bloc de code 108px ; **Mermaid 293px**, déjà rempli d'un
  exemple (« graph TD… ») ; le bouton 448px (panneau « Quand / Faire ») ; le bloc synchronisé 40px
  (« Modification de l'original »).
- **Titres dépliants** : `toggleFormatHeader`, `…SubHeader`, `…SubSubHeader` donnent les mêmes types de titre que les
  titres simples ; le **Titre dépliant 4** (`h5`) fait 91px car il porte tout de suite le message de menu vide.
- **Non créés** : Colonnes (le libellé générique), Dessin, Bouton de modèle, Diapositive, Menu dépliant (par ce
  libellé : il se crée par `> `, voir plus haut). Ce sont des limites de ma méthode de frappe, pas des types
  absents.

**Un défaut de méthode corrigé en route** : la création d'un **tableau** (`simple_table`) laissait le tableau en place,
parce que mon contrôle de structure ne regardait que les blocs à x = 90-100 alors qu'un tableau est à x = 104 :
**le tableau est resté sur la page de test** jusqu'à ce que je le supprime (poignée → « Supprimer »). Le contrôle
couvre désormais x ≤ 110 dans tous les scripts.

## Combien de blocs peut-on créer ? (`menu-slash.mjs`)

Réponse mesurée sur le compte de test : **109 blocs distincts proposés par le menu slash, plus 1 par conversion
(« Titre dépliant 4 ») = 110 types de blocs**. Le script ouvre le menu sur une ligne neuve, **fait défiler toute la
liste** (6 545px de contenu, 303px visibles) et relève chaque option avec sa section ; la page est restaurée ensuite
(2 annulations). Bruts : `checks/notion-web-app/gestes/menu-slash/` (`menu-slash.json`, `blocs-creables.json`).

**Le menu liste 172 entrées, qui ne sont pas toutes des blocs** :

| Section du menu | Entrées | Nature |
|---|---|---|
| Suggestions | 3 | HTML, Audio, Abstract — **doublons** de leurs sections |
| Blocs de base | 15 | texte, titres 1-4, listes, tâches, menu dépliant, page, encadré, citation, tableau, séparateur, lien vers une page |
| Média | 6 | audio, image, vidéo, code, fichier, aperçu de lien |
| Base de données | 19 | 10 vues, 5 graphiques, formulaire, base intégrée / pleine page, vue liée |
| Blocs avancés | 17 | sommaire, équation bloc, bouton, page personnalisée, bloc personnalisé, fil d'Ariane, onglets, bloc synchronisé, 3 titres dépliants, 4 colonnes (2 à 5), Mermaid, bloc IA |
| Intégrations | 52 | « Intégration » générique + 51 services (Google Drive, Figma, Slack, Trello, GitHub, Jira, Zoom…) |
| À l'intérieur d'un bloc | 5 | **pas des blocs** : mentions (personne, page), date/rappel, émoji, équation en ligne |
| Importation | 14 | **pas des blocs** : flux d'import (CSV, Markdown, Confluence, Word, Notion…) |
| Transformer en | 24 | 22 doublons de noms déjà vus, + « Page dans » (conversion) et **« Titre dépliant 4 »** (seul vrai ajout) |
| Actions | 17 | **pas des blocs** : copier le lien, dupliquer, déplacer, supprimer, IA, 11 couleurs de texte et de fond, un raccourci utilisateur |

Calcul : 15 + 6 + 19 + 17 + 52 = **109** noms distincts dans les cinq sections de création, + « Titre dépliant 4 » = **110**.
Les 62 autres entrées sont des doublons (25), des insertions en ligne (5), des imports (14) et des actions (17), plus
« Page dans ».

**Rapport avec le registre du code** : le registre de la localisation compte aussi **110** types (`newBlock.*`), mais
c'est une coïncidence de total, pas la même liste : il contient 16 types sans libellé de menu (15 imports + formulaire)
et seulement une vingtaine d'intégrations, alors que le menu en affiche **52** (le registre les regroupe sous
« Intégration » générique, `externalObjectInstance`). **Le menu rendu est la mesure de référence** pour « ce que l'on
peut créer » ; le registre sert aux libellés et aux descriptions.

**Couverture (mise à jour)** : les 55 noms qui restaient ont été traités.
- **23 exclus exprès** (19 vues, graphiques et bases de données, « Page », « Page personnalisée », « Bloc personnalisé »,
  « Bloc IA ») : ils créent des pages, des bases ou consomment des crédits dans l'espace.
- **32 intégrations essayées (`integrations-liste.json`) : 32 créées, 32 restaurées, aucune fenêtre de connexion ouverte**
  (le script aurait refermé toute fenêtre sans y cliquer). Deux gabarits :
  - **HTML** : bloc `embed` de 65px, fenêtre **« Ajouter / Charger un fichier HTML »** ;
  - **les 31 autres** (Google Drive, Slack, Trello, Pitch, OneDrive, Dropbox, Amplitude, Claap, Box, Linear,
    Lucidchart, Lucidspark, Eraser, ClickUp, Plus, Dovetail, Streak Share, Shortcut, SendOwl, Amplitude - EU, Zendesk,
    Google Contacts, Discord, Microsoft Contacts, PagerDuty, Asana, GitLab, Zoom, Adobe XD, Jira, GitHub) : bloc
    `external_object_instance` de **72px** avec une **image** (logo) et le texte **« Intégrer X »**, fenêtre **« Créer
    un lien »** ; **Google Drive et Box** ajoutent **« Lien / Parcourir Google Drive »** (resp. Box), seul cas où un
    parcours de compte est proposé (non suivi) ; **Adobe XD** porte en plus la mention **« Ne se met plus à jour »**.

**Bilan** : sur les **109 blocs du menu slash, 86 sont créés et mesurés** (54 + 32) et **23 exclus exprès** ; aucun
n'est resté sans traitement. Avec « Titre dépliant 4 » (mesuré), les 110 types sont traités.

## Menu de navigation à droite de la page (`nav-toolbar.mjs nav`)

Le mini-sommaire que l'on voit à droite de la page n'est pas décoratif.

- **Au repos** : cinq rangées de 14px d'écart, à x = 706, hauteur de barre 2px : **Titre 1 → barre de 16px**,
  **Titre 2 → 12px** (décalée de 4px), **Titre 3 → 8px** (décalée de 8px), **Titre 4 → rangée sans barre visible**,
  Titre 1 dépliant → 16px. Les barres sont d'un gris très pâle (`rgba(28,19,1,0.11)`) ; la rangée du titre
  **courant** est opaque et foncée (`rgb(50,48,44)`). Le conteneur fait 48px de large, curseur `text` au survol.
- **Au survol** : s'ouvre un panneau (`dialog`) à gauche des barres, **258px de large** (x = 484), qui liste les
  titres en **liens** (`role=link`, curseur `pointer`) : 181-196px de large sur 25px de haut, pas vertical de 25px,
  **décalage de 12px par niveau** (x = 518, 530…). Ligne du dépliant : 37px de haut.
- **Au clic sur un lien** : la page défile vers le titre (fenêtre émulée de 320px de haut ; défilement 211 → 288,
  titre visé placé en bas de la fenêtre : défilement minimal pour l'amener en vue — **déduit d'un seul essai**).
- **À la molette** : la barre courante suit le défilement — rang 1 en haut de page, rang 5 en bas ; en position
  intermédiaire (400 sur 590) **aucune barre n'était opaque** au moment du relevé.
- Seuls les titres (`h2` à `h5`) y figurent ; ni le texte ni les autres blocs.
- Pour rendre la page défilable, la fenêtre a été **émulée à 320px de haut** pendant le test, puis rétablie ; rien
  n'a été modifié dans la page.

## Menu de mise en forme du texte, sur sélection (`nav-toolbar.mjs toolbar`)

Sélection du texte d'un bloc (clic, Début, Maj+Fin). **Ce n'est pas une barre horizontale** : une fenêtre
verticale s'ouvre **sous** la sélection.

- **Fenêtre** : 192px de large sur 317px de haut, fond blanc, **rayon 14px**, ombre portée à plusieurs couches
  (`0 20px 24px rgba(25,25,25,0.05)`…), posée à (184, 294) pour une sélection à (104, 259, 64×19) — soit **35px sous
  la sélection**, décalée vers la droite.
- **Contenu, de haut en bas** :
  1. **« Texte normal ›»** (le type du bloc, ouvre « Transformer en »)
  2. **grille de 10 boutons de 20px, 2 rangées de 5, pas de 36px** : couleur (« A ») · gras · italique · souligné ·
     effacer le format / lien · barré · code · équation · « … »
  3. **« Commenter »** + un bouton de réaction (émoji) + un bouton « suggérer des modifications »
  4. **« Skills »** (actions IA, liste défilante : Améliorer le style, Relire, Expliquer, Reformater…)
  5. **« Modifier avec l'IA »**
- **Bulles au survol des boutons** (avec leur raccourci) : Mettre en gras `⌘B` · Mettre en italique `⌘I` · Souligner
  `⌘U` · Effacer le format `⌘⌥\` · Ajouter un lien `⌘K` · Barrer `⌘⇧X` ou `⌘⇧S` · Mettre au format code (chasse
  fixe) `⌘E` · Marquer comme équation `⌘⇧E`. **Couleur et « … » n'ont pas de bulle.** (Concorde avec le registre des
  raccourcis du code de Notion.)
- **Menus ouverts par clic** :

| Bouton | Ce qui s'ouvre |
|---|---|
| Texte normal | liste de **conversion** (220×603) : Texte, Titre 1 à 4, Page, Page dans, Liste à puces, Liste numérotée, Liste de tâches, Menu dépliant, Code, Citation, Encadré… |
| Couleur « A » | menu (190×277) : « Récemment utilisé », **« Couleur du texte »** (10 pastilles), **« Couleur d'arrière-plan »** |
| « … » | **le menu de bloc complet** (265×496 : Texte, Transformer en, Couleur, Copier le lien `⌘⌃L`, Dupliquer `⌘D`, Déplacer `⌘⇧P`, Supprimer, Commenter `⌘⇧M`, Suggérer `⌘⇧⌥X`…) — le même que la poignée |
| Lien | sélecteur de page (330×191) : « Récentes » puis les pages ; champ de saisie d'adresse |
| Réaction (émoji) | sélecteur d'émojis (408×356) : « Récents », « Personnes »… |
| Commenter | aucune fenêtre repérée par mon relevé (champ de commentaire non capté) |
| Suggérer des modifications | **n'ouvre pas de menu : active le mode suggestion de la page** (« Suggestions activées » en haut, bouton « Désactiver les suggestions »). Cliqué par erreur pendant ce test ; désactivé ensuite ; **plus cliqué par le script**. |

- **Bascules** (un clic, puis annulation par ⌘Z avec contrôle) :

| Bouton | Effet sur « Bloc test » |
|---|---|
| Gras | bascule : le texte était **déjà en gras** (reliquat de mon premier essai interrompu), le clic l'a retiré |
| Italique | applique l'italique |
| Souligné | applique le souligné |
| Barré | applique le barré |
| Code | applique la chasse fixe |
| Équation | **convertit le texte en équation en ligne** (« 𝐵 𝑙 𝑜 𝑐 𝑡 𝑒 𝑠 𝑡 » en italique mathématique) et **la fenêtre de mise en forme disparaît** (remplacée par la bulle d'édition « Terminé ») |
| Effacer le format | sans effet visible : le texte n'avait plus de format |

  La fenêtre **reste affichée après chaque bascule** (sauf l'équation) : on peut enchaîner les formats sur la même
  sélection. Après les annulations, la structure et le texte (« Bloc test », sans format) sont ceux de départ.

## Comment les boutons sont montés (structure DOM relevée, fenêtre de 757 px de large)

La poignée n'est **pas dans l'arbre du bloc** : c'est un calque `position: absolute` (zéro
taille aux niveaux intermédiaires) rattaché au conteneur principal (757×818, `position:
relative`, seul ancêtre en `:hover`). Aucun ancêtre de la poignée n'occupe la largeur de la
rangée. Avec l'observation de l'auteur (boutons visibles pointeur dans la gouttière) et le
constat Craft du jour (survol délégué à la racine `#notion-app`, pas d'écouteur par bloc),
cela indique que **l'affichage suit la position verticale du pointeur sur toute la largeur**,
et non l'entrée dans la boîte du bloc. **Déduction, non prouvée par le code** : à confirmer en
sortant le pointeur par le haut, le bas et le côté droit du bloc.

Pour le plugin : une zone de survol limitée à la boîte du texte donnerait des boutons qui
disparaissent quand le pointeur va vers eux (la gouttière est à gauche du bloc) ; il faut
étendre la zone à la rangée entière, gouttière comprise.

## Mesures de mise en forme associées (même page, thème clair)

Voir `2026-12-09-mise-en-forme-notion.md` (échelle des titres corrigée). Le titre dépliant
porte un contrôle `aria-expanded` (replié = `false`, bouton 24×24) ; typographie identique au
titre normal (30px/39px/600).

## À mesurer ensuite (famille 1)

Survol Titre 1 à 4, titre dépliant (clic flèche, ⌘Entrée, Entrée en fin de titre, Tab d'un
bloc dessous), citation, encadré, séparateur ; puis clavier (Entrée, Retour arrière, Tab,
raccourcis) et menu de bloc par type.
