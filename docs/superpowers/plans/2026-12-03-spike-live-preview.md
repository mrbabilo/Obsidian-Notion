# Spike live preview : rendu natif ou StateField ? (tâche 6a)

Date : 2026-12-04 · Branche `feat/v1-experience-edition` · Question : en live preview, Obsidian rend-il déjà nos cinq blocs (`button`, `card`, `label`, `progress`, `rating`) avec leurs interactions, ou faut-il une extension CodeMirror 6 à nous ?

## Décision

**Route NATIVE.** Aucune extension CM6 (ni StateField ni ViewPlugin) pour afficher les blocs : Obsidian les rend déjà, en widget de bloc, avec les processeurs enregistrés par `registerMarkdownCodeBlockProcessor`, laisse passer les événements du widget, et réaffiche la source dès que le curseur entre dans la fence. La tâche 6b se réduit à du **styling de coexistence, du durcissement des interactions, une bascule « éditer la source » et le prélude de Minors** (détail plus bas).

**Confiance : élevée (≈ 85 %) pour la route, parce que l'analyse statique est précise et univoque sur les trois points décisifs** (le widget est créé, ses événements ne sont pas interceptés, la source se réaffiche au curseur). Elle est **moyenne à basse sur quatre détails** (fences `~~~`, citation simple `>` hors callout, clic droit sur le widget, rendu sous 20 caractères), listés dans « À confirmer par l'auteur » avec une procédure de 5 étapes. **Critère de bascule vers StateField** : si l'étape 2 ou 3 de la procédure échoue (widget absent, clic avalé, source jamais réaffichée), on rouvre la décision avant d'écrire du code d'extension — voir « Si la procédure infirme ».

## Méthode

- **Pas d'Obsidian lancé** : le step 4 du brief (« coffre de test ») étant impossible sans lancer l'application, il est remplacé par une analyse statique du code installé.
- Cible : `/Applications/Obsidian.app/Contents/Resources/obsidian.asar`, **Obsidian 1.15.1** (`CFBundleShortVersionString` de l'app et `package.json` de l'archive). Le plan citait app.js 1.13.7 : la structure décrite par le plan est inchangée en 1.15.1.
- Extraction : `npx @electron/asar extract …/obsidian.asar <dossier neuf hors dépôt>` (dossier scratch, jamais dans le dépôt, rien n'a été exécuté, lecture seule avec Python en mode isolé). Fichiers lus : `app.js` (3,3 Mo, minifié sur 670 lignes, noms de variables illisibles) et `app.css`. Aucun code d'Obsidian n'est recopié dans le dépôt ; ce compte rendu paraphrase.
- Les identifiants minifiés (`YI`, `Zp`, `vxe`…) **changent à chaque version** : pour retrouver un passage, chercher les **chaînes littérales** ci-dessous dans `app.js` (elles, ne bougent pas).

## Constats (avec motif de recherche)

### 1. Obsidian crée bien un widget de bloc pour nos langages

- **Motif :** `registerMarkdownCodeBlockProcessor` → la méthode enregistre le processeur de lecture, **enregistre aussi le gestionnaire dans un registre `codeBlockPostProcessors` indexé par langage**, puis déclenche l'événement de workspace `post-processor-change`.
- **Motif :** `cm-preview-code-block cm-embed-block markdown-rendered cm-lang-` → classe du widget live preview ; **motif :** `canRenderLang` → un langage est rendu s'il vaut `mermaid`, `query`, ou s'il a une entrée dans `codeBlockPostProcessors`. Nos cinq langages y sont donc.
- Le constructeur du widget : crée `div.cm-preview-code-block.cm-embed-block.markdown-rendered.cm-lang-<langage>` (`tabIndex = -1`) ; **à l'intérieur**, `div.block-language-<langage>` ; appelle **directement et de façon synchrone** notre gestionnaire `(source, el, ctx)` avec `el` = ce `div.block-language-…`. Si le gestionnaire lève, Obsidian affiche un message d'erreur et retombe sur du code brut.
- **Le `ctx` en live preview** : `sourcePath` = chemin de la note (bon) ; `frontmatter` = objet **vide** (on lit déjà par `metadataCache`, sans conséquence) ; `getSectionInfo(el)` renvoie `{lineStart, lineEnd, text}` avec **`text` = tout le document** et des numéros de ligne 0-based ; `addChild` rattache le composant à **l'éditeur** (donc `MarkdownRenderChild` de `main.ts` fonctionne) ; `replaceCode` / `replace` existent.
- Les widgets sont créés dans un **StateField** (pas un ViewPlugin) qui fournit les décorations ; chaque fence devient une **décoration `replace` de bloc** (`block: true`) couvrant toute la fence. C'est exactement la contrainte que le plan imposait à la route custom : Obsidian la satisfait déjà.
- **Reconstruction** : le StateField se reconstruit à chaque transaction (document, sélection, focus) tant que l'arbre syntaxique est analysé jusqu'à la zone visible + 2000 caractères ; il se reconstruit aussi sur `post-processor-change` (≈ 10 ms de délai) — **un plugin qui s'enregistre/désenregistre fait donc re-rendre les blocs ouverts**, sans rien faire de notre côté.

### 2. Détection de la fence par Obsidian (ce que 6b doit connaître)

- **Motif :** `HyperMD-codeblock-begin` / `HyperMD-codeblock-end` (classes de ligne de l'arbre « hypermd » d'Obsidian). L'info-string est lue avec une expression : fence « ` » ou `~~~` d'au moins 3 caractères, blancs facultatifs, puis un mot de caractères `[\w/+#-]`, puis le reste sans backtick (les fences en liste sont décalées après le marqueur de liste).
- **Casse exacte** : le langage lu est comparé **tel quel** à la clé du registre (`Object.hasOwn`) → ` ```Button ` **n'est pas rendu** en live preview (et en lecture : le sélecteur de lecture est `code.language-button`, sensible à la casse). ` ``` button ` (espace avant le mot) l'est. `detecterFences` normalise en minuscules (le brief le demande) : pour ` ```Button ` elle détecte un bloc qu'Obsidian laisse en code brut — sans conséquence pour la bascule source, mais **à ne pas utiliser pour décider quoi rendre**.
- **Fence dans une liste** : traitée (on retire le préfixe de liste avant d'évaluer la fence) → native.
- **Fence dans un callout** : **le callout entier devient un seul widget** (`cm-callout`), rendu par le pipeline de **lecture** (post-processeurs inclus : nos blocs y passent bien) ; `getSectionInfo` y renvoie `null`. Le traitement de la fence est volontairement ignoré tant qu'on est dans un callout (ou un tableau).
- **Fence non fermée / dans une citation simple `>` hors callout** : non déterminé statiquement (voir « À confirmer »).

### 3. Les événements du widget ne sont pas interceptés

- La classe de base des widgets (`WidgetType` d'Obsidian) a `ignoreEvent() → true` ; **le widget de bloc de code ne le redéfinit pas** → CodeMirror **ignore les événements** dont la cible est dans le widget (`eventBelongsToEditor` faux) : les `click`, `keydown`, focus de nos boutons et étoiles arrivent à nos écouteurs normalement.
- **Motif :** `get noReuse` + `compare(t){return this==t||…eq(t)}` : `eq` par défaut = faux, **mais** Obsidian **réutilise l'instance** : il cherche dans les widgets de la passe précédente un widget de même langage et même source (`lang` + `code`) avant d'en créer un neuf → le DOM (et nos écouteurs, notre cycle) **survit** aux reconstructions. Conséquence directe pour la tâche 5 : une étoile cliquée qui réécrit le frontmatter ne reconstruit pas le widget (le texte de la fence n'a pas changé) ; la mise à jour de l'affichage repose bien sur `liaison.ts` (écho `changed`), pas sur un re-rendu. Un widget **non reconduit** (source modifiée, fence réouverte en source) voit ses enfants déchargés (`removeChild` de l'éditeur) → **notre `MarkdownRenderChild` est déchargé** et ses écouteurs libérés : c'est le cas « Templater/Obsidian réécrit le fichier » du brief 6b, déjà couvert par le cycle.
- **Clic en dehors d'un contrôle** (marge d'un `card`, `label`) : rien ne se passe (aucun `hookClickHandler` sur ce widget, contrairement aux callouts et transclusions) → le widget ne s'ouvre pas en source au clic. **L'accès à la source est assuré par** : (a) un bouton natif **« Modifier ce bloc »** (icône `lucide-code-2`, classe `edit-block-button`, dans `div.embed-actions` positionné en haut à droite, visible au survol) qui place la sélection sur le **contenu** de la fence (la source se réaffiche) ; (b) le déplacement du curseur (flèches, clic dans le texte voisin) ; (c) la perte de focus de l'éditeur remet tous les widgets en mode rendu.
- **Réaffichage de la source au curseur** : la règle est « si une plage de la sélection **chevauche** la plage de la fence (`from ≤ fin && to ≥ début`, bornes incluses) **et que l'éditeur a le focus**, pas de widget ; sinon widget ». Sélection multiple (Alt) : chaque plage est testée.
- Pendant un appui de souris (`mousedown` à `mouseup`), la reconstruction est suspendue ; un `dispatch` de rattrapage suit le `mouseup` si la sélection ou le défilement a changé.

### 4. Bug `minPointSize = 20` : réel, mais ne touche pas le rendu

- **Motif :** `spans(` avec un cinquième argument littéral `20` dans `computeVisibleRanges` (viewState) et dans le calcul du « scaler » de hauteur. Le paramètre ignore les décorations *points* (replace) plus courtes que 20 caractères **pour le calcul de `view.visibleRanges`**.
- **La construction du DOM** (`DocView.emit`, qui dessine les widgets) appelle `RangeSet.spans(...)` **sans** ce paramètre (défaut −1) : un bloc de moins de 20 caractères est **rendu normalement**. L'effet se limite à `view.visibleRanges` : une extension qui décore `view.visibleRanges` (nos futurs masquages de marqueurs, ou le menu slash) verrait le texte d'une fence courte comme « visible » alors qu'il est remplacé.
- **Le cas du plan ne se présente presque pas** : la plage remplacée va de l'ouverture à la fermeture de la fence, et le plus petit ` ```label ` valide (` ```label\ntexte: A\n``` `) fait déjà **21 caractères** ; un `button`, une `card` ou un `rating` valides sont plus longs. Seuls les blocs **invalides ou vides** (` ```label\n``` ` = 12 caractères, qui s'affiche en carte d'erreur) passent sous le seuil.
- **Conclusion :** pas de contournement à écrire pour le rendu. **Règle pour 6b/T12/T15 :** une extension qui parcourt `view.visibleRanges` ne doit pas supposer que du texte remplacé par un widget de moins de 20 caractères en est exclu.

### 5. Élément à styler

| Mode | Wrapper | Notre élément |
|---|---|---|
| Live preview | `div.cm-preview-code-block.cm-embed-block.markdown-rendered.cm-lang-button` (+ `tabindex=-1`, + `div.embed-actions > div.embed-action.edit-block-button`) | `div.block-language-button` > notre racine `.nf-button` |
| Lecture | `div.el-pre` ou équivalent | `div.block-language-button` > `.nf-button` |

Aucun sélecteur de notre `styles.css` n'est lié au wrapper : tout est en `.nf-*`, donc **le styling d'origine s'applique déjà en live preview**. Pour 6b, les sélecteurs de coexistence : `.markdown-source-view.mod-cm6 .cm-embed-block.cm-lang-button`, etc. Trois effets du CSS d'Obsidian à traiter :

1. **Survol** : `.cm-embed-block:not(.cm-table-widget, .cm-lang-base):hover` ajoute un contour (`--embed-block-shadow-hover`), un `border-radius`, **`overflow: hidden`** et **`cursor: text`** sur tout le widget. → l'anneau de focus d'un bouton/étoile collé au bord est **rogné** au survol (accessibilité) et le curseur redevient « texte » autour du bouton. Prévoir un padding intérieur de 2 px ou un `outline-offset` négatif, et `cursor: default` sur nos wrappers (spécificité à égaler avec le `:not(...)`).
2. **Bouton natif d'édition** : superposé en haut à droite au survol (`position: absolute`, `inset-inline-end`). Garder une marge à droite de nos blocs pleine largeur (carte avec titre long) pour ne pas masquer du contenu.
3. `.cm-preview-code-block pre { margin: 0 }` est sans effet sur nous.

### 6. Autres constats utiles pour 6b / T18

- **`registerCodeBlockPostProcessor` lève une erreur** (« already registered ») si un autre plugin a déjà pris le langage. `enregistrerBlocsStyles` (main.ts) boucle sans `try/catch` : un seul conflit (par ex. le plugin communautaire *Buttons*, qui utilise ` ```button `) **fait échouer le chargement du plugin entier**. Les trois plugins du coffre de travail (editing-toolbar, obsidian-auto-link-title, obsidian-sortable) n'enregistrent aucun de nos langages ; **les autres coffres de l'auteur ne sont pas vérifiés** (T18 step 4, relecture I9). Correctif à faire en 6b (voir ci-dessous).
- **Clic sur un contrôle dans un callout** : le widget callout bascule en source au clic via un gestionnaire (`hookClickHandler`) qui **ne fait rien si** : le clic est `defaultPrevented`, double clic, `shift`, du texte est sélectionné dans le widget, **ou un élément focalisé se trouve dans le widget** ; la bascule a lieu après 10 à 150 ms. Un bouton ou une étoile (`tabindex`) prend le focus au clic sous Chromium → protégés *a priori* ; **ceinture et bretelles : `preventDefault()` dans nos gestionnaires de clic**. À confirmer (procédure, étape 4).
- **Perte de focus** : cliquer dans un widget fait perdre le focus à l'éditeur (le wrapper est focalisable) → rebuild avec « focus faux » → plus aucune fence n'est en source. Pas de problème fonctionnel, mais c'est pourquoi **un bloc ne reste pas en source après un clic ailleurs dans un widget**.

## Ce que l'analyse statique ne tranche pas (« à confirmer par l'auteur »)

| # | Question | Pourquoi statique insuffisant | Si l'observation diffère |
|---|---|---|---|
| A | Les cinq blocs s'affichent-ils réellement en live preview, boutons et étoiles cliquables ? | Le code est univoque, mais le rendu réel dépend de notre `styles.css`, du thème et des autres plugins | **Bloquant** : rouvrir la décision |
| B | Fences `~~~` | L'expression de détection les accepte ; le nom des classes de ligne pour une fence `~~~` dépend de l'arbre syntaxique, non lu | Documenter ; `~~~` non rendu en LP, `detecterFences` les détecte quand même |
| C | Fence dans une citation simple `> ```button` (hors callout) | L'expression exige un début de ligne sans `>` ; le traitement de ces lignes n'est pas lu | Idem B ; ne pas promettre le rendu |
| D | Clic droit sur le widget : menu éditeur normal ? rien ? | `editor-menu` est déclenché par le gestionnaire du menu contextuel de l'éditeur, mais sa condition d'activation sur un widget n'est pas lue | Décide si 6b ajoute son propre menu (voir plus bas) |
| E | Blocs < 20 caractères (seuls les blocs vides ou invalides le sont) | Le DOM ignore `minPointSize` (statique solide) ; l'effet visuel reste à constater | Aucun contournement attendu |
| F | Obsidian 1.15.1 est-il la version du coffre de l'auteur ? | Version lue sur l'app installée, pas sur le coffre | Refaire le constat si la version diffère de plus d'un cran |

### Procédure (5 étapes, ≈ 10 minutes)

1. **Coffre de test et note type.** Créer un coffre vide, y copier le plugin (`main.js`, `manifest.json`, `styles.css`), l'activer. Créer `essai.md` avec : propriété `note: 3` ; un bloc de chaque type, **dont un `label` le plus court possible** (` ```label\ntexte: A\n``` `, 21 caractères) **et un bloc vide ` ```label\n``` ` (12 caractères, carte d'erreur attendue)** ; un bloc ` ```button ` (action `url`) ; un bloc `rating` ; deux blocs `card` collés sans ligne vide ; un bloc en `~~~` ; un bloc dans une liste (`- ` puis fence indentée) ; un bloc dans un callout `> [!note]` ; un bloc dans une citation simple `> `. Ouvrir en **Édition → mode Live preview**. (Version : Réglages → À propos, noter le numéro.)
2. **Affichage (A, B, C, E).** Observer, curseur hors des fences et éditeur focalisé ailleurs : les blocs 1 à 5 sont rendus ? le `label` court et la carte d'erreur du bloc vide aussi ? les `~~~`, liste, callout, citation simple ? Noter ceux qui restent en code brut.
3. **Interactions (A).** Cliquer le bouton (l'action se déclenche, la source ne s'ouvre pas) ; cliquer une étoile (la propriété `note` change dans le panneau Propriétés, l'étoile se met à jour sans que le bloc passe en source) ; au clavier (Tab jusqu'à une étoile, flèches, Entrée) ; mêmes essais pour le bouton et l'étoile **dans le callout** (le callout bascule-t-il en source ?).
4. **Source au curseur (A, callout).** Flèche bas depuis la ligne au-dessus d'un bloc : la source se réaffiche-t-elle, caret sans saut ? Sortir par flèche bas : le widget revient ? Survoler un bloc : le bouton natif en haut à droite apparaît-il et ouvre-t-il la source ? Sélection multiple (Alt+clic) traversant un widget : pas d'erreur dans la console (`Cmd+Alt+I`) ? Éditer le YAML d'un bloc : le widget se met-il à jour en sortie, sans doublon ?
5. **Clic droit (D) et survol.** Clic droit sur un widget : noter le menu obtenu (menu éditeur complet, menu navigateur, rien). Survoler un bouton : le curseur est-il « texte » ou « main » ? Navigation au clavier sur un bouton collé au bord : l'anneau de focus est-il rogné au survol ?

**Résultat attendu pour confirmer la route :** A vrai (étapes 2 à 4 sans anomalie sur les cinq blocs hors callout). B, C, D, E ne changent pas la route, seulement le périmètre de 6b.

### Si la procédure infirme

Seuls trois échecs rouvrent la décision : **(i)** nos blocs n'apparaissent pas du tout en live preview (alors que la lecture les rend) — vérifier d'abord un conflit de plugin sur le langage ou une erreur console ; **(ii)** les clics sont avalés par l'éditeur ; **(iii)** la source n'est jamais réaffichée. Dans ce cas : **StateField** selon le schéma Kanban du plan (StateField avec `block: true`, `eq()` comparant la config, état par chemin de fichier — jamais une `Map<RangeSet>` —, test de coexistence « un seul widget par bloc » avec le rendu natif, masquage des widgets propres des fences qu'Obsidian rend déjà). Avec la route native confirmée, **on n'écrit pas ce code**.

## Implications concrètes pour la tâche 6b (route native)

**Périmètre recommandé (à re-découper par le coordinateur si besoin) :**

1. **Prélude : fix de la liaison** (Minors de la relecture T5, `src/blocs/liaison.ts`) :
   - **(a)** ne relire dans le `finally` qu'après un **échec** d'écriture (`processFrontMatter` relit le fichier frais, l'écho de la dernière écriture suit toujours) → supprime le clignotement transitoire au double clic / `changed` externe pendant une écriture réussie (liaison.ts:330, 380-383) ; test double clic avec `echoDiffere` observé par `MutationObserver` ; renommer le test `liaison.test.ts:804`.
   - **(b)** M7 — `avertis` jamais purgé ; M9 — `keydown` des étoiles : `stopPropagation` des touches traitées (Obsidian a des raccourcis globaux au niveau document) et **ignorer les événements avec `ctrl`/`meta`/`alt`** (les raccourcis d'Obsidian doivent rester disponibles pendant que l'étoile a le focus) ; `preventDefault()` aussi dans les gestionnaires de **clic** (bouton et étoiles), qui protège les callouts (constat 6).
   - **(c)** notice « note «  » introuvable » avec chemin vide : message peu parlant (utiliser le nom du bloc ou « cette note »).
   - Reporté de la T4 : `activeDocument` → `ownerDocument` du conteneur dans `rendu.ts` (fenêtres popout et widgets de live preview rendus dans un autre document).
2. **Conflit de langage** (constat 6) : `enregistrerBlocsStyles` entoure chaque `registerMarkdownCodeBlockProcessor` d'un `try/catch` qui produit une `Notice` française indiquant le langage en conflit et continue avec les autres. Test : mock qui lève sur `button`, vérifier que les quatre autres sont enregistrés et que `onload` ne rejette pas.
3. **Styles de coexistence** dans `styles.css` : `cursor: default` et marge intérieure sur `.cm-preview-code-block.cm-lang-<type>` (anneau de focus non rogné), marge à droite pour le bouton natif d'édition ; variables Obsidian, pas de couleurs en dur. Vérification visuelle manuelle.
4. **Bascule « éditer la source » par clic droit** (si D montre que le clic droit natif n'offre rien d'utile) : un écouteur `contextmenu` sur le document (`registerDomEvent`, phase de capture), filtré sur `.cm-preview-code-block[class*="cm-lang-"]` d'un de nos langages, qui ouvre un `Menu` « Éditer la source » ; l'action retrouve la vue (`workspace.getActiveViewOfType(MarkdownView)`), la position du widget (`EditorView.posAtDOM(wrapper)`, via l'interop dans `src/interop-obsidian.ts` puisque `editor.cm` n'est pas typé), la fence qui la contient (`detecterFences` — **c'est son usage** — en cherchant `de ≤ pos ≤ a`) et place la sélection sur le début du contenu (`de` + longueur de la ligne d'ouverture + 1). Sinon (D montre un menu éditeur utile), s'en tenir au bouton natif **et** ajouter l'entrée au menu `editor-menu` quand le curseur est dans une fence de nos langages.
5. **Pas de `src/blocs/live-preview.ts` StateField.** Si une fonction d'aide pure est utile pour (4), la placer dans un module testable (`src/blocs/source-bloc.ts` ou en bas de `fences.ts` : `fenceAPosition(fences, position)`).

**Fichiers :** `src/main.ts`, `src/blocs/liaison.ts`, `src/blocs/rendu.ts`, `src/interop-obsidian.ts`, `styles.css`, éventuellement `src/blocs/source-bloc.ts` ; tests `tests/blocs/liaison.test.ts`, `tests/plugin.test.ts`, `tests/blocs/source-bloc.test.ts`. **Les tests du brief 6b sont à réinterpréter** :
- « bascule source/widget par clic droit » → test de la fonction pure `fenceAPosition` + du calcul de sélection (position dans une fence → plage cible ; hors fence → `null` ; fences adjacentes) ; le geste lui-même est dans la procédure manuelle.
- « sélection multiple (Alt+sélection) traversant un widget sans erreur » → s'applique à la route StateField ; en natif c'est Obsidian qui gère. Le remplacer par : `fenceAPosition` appelée sur plusieurs positions (une par plage de sélection) ne lève pas et renvoie la plage de la fence de la plage **principale**.
- « rewrite externe → widget détruit proprement » → déjà garanti par `MarkdownRenderChild.unload` (cycle de la liaison) ; ajouter un test qui décharge le cycle puis déclenche `changed` et vérifie qu'aucun écouteur ne répond.

**Risques :**
- Tout le périmètre repose sur A/D de la procédure. Faire exécuter la procédure **avant** de déclarer 6b terminée (elle sert aussi de recette).
- Le gestionnaire `contextmenu` global doit rester **léger et filtré** (l'événement part à chaque clic droit de l'application) ; ne rien faire si la cible n'est pas dans nos widgets ; ne pas empêcher le menu par défaut ailleurs.
- La structure interne d'Obsidian (`.cm-preview-code-block`, `.edit-block-button`) n'est **pas une API publique** : le styling et l'écouteur de clic droit doivent se dégrader sans erreur si elle change (aucune exception si le sélecteur ne trouve rien).
- `ctx.getSectionInfo` n'est pas utilisé par nos blocs aujourd'hui : **ne pas commencer à le faire** (renvoie `null` en callout ; en live preview `text` = document entier).

## `detecterFences` (livré dans cette tâche)

`src/blocs/fences.ts` — pure, linéaire, sans exception. `{ langage, de, a, ligneDebut, ligneFin, contenu, fermee }`, positions absolues dans le texte brut du document (début de la ligne d'ouverture, fin de la dernière ligne du bloc), numéros de ligne 0-based comme `getSectionInfo`. Couvre : casse et espaces du langage, `~~~`, fence non fermée (jusqu'à la fin du document ou du callout), blocs adjacents, callout, liste (y compris fence sur la ligne du marqueur), fences imbriquées (4 backticks autour de 3), langages non demandés (leur contenu n'est jamais pris pour une fence), CRLF. 32 tests dans `tests/blocs/fences.test.ts`, dont un de performance (document de plus de 1 Mo, lignes pathologiques : ≈ 15 ms). Limites documentées dans le fichier : les blocs de code indentés de 4 espaces ne sont pas distingués, un conteneur de liste n'est pas suivi d'une ligne à l'autre.
