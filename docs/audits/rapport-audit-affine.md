# Audit technique et UX d'AFFiNE — pour un plugin Obsidian « façon Notion »

Audit en lecture seule du dépôt https://github.com/toeverything/AFFiNE (clone superficiel, commit du jour), réalisé le 2026-12-03 dans `/private/var/folders/dx/bh_1blrx49zgv_p5t1ldr_7h0000gn/T/opencode/audit-affine`. Aucun fichier modifié, aucun commit, aucune installation globale. Constat structurant : le framework d'éditeur **BlockSuite est embarqué dans le dépôt AFFiNE lui-même** (dossier `blocksuite/`), donc tout l'éditeur — y compris le menu slash — est auditable et citable directement ici, sans clone séparé.

---

## 2. Licences

### 2.1 Code applicatif AFFiNE

- **`LICENSE`** (racine) : licence « hybride » type FSF-approved-per-directory. Le texte dit précisément : tout ce qui est sous `packages/backend/` et `packages/common/native/` suit `packages/backend/server/LICENSE` ; **tout le reste du dépôt est sous MIT** via **`LICENSE-MIT`** (texte MIT intégral, copyright « TOEVERYTHING PTE. LTD. », 2022-present).
- **`packages/backend/server/LICENSE`** : **AFFiNE Enterprise Edition (EE)** — usage production interdit sans souscription ; droit de modifier/publier des patches seulement avec abonnement EE. Le backend (serveur de synchro self-host, paiements, licences) est donc **propriétaire conditionnel**. Vérifié aussi par la présence de modules de licences/payments (`packages/backend/native/src/license_v2.rs`, `packages/backend/server/src/plugins/payment/license-controller.ts`).
- `package.json` racine déclare `"license": "MIT"` (cohérent : le champ couvre le contenu MIT du monorepo).

### 2.2 BlockSuite (`@blocksuite/*`)

Le dossier `blocksuite/` embarque tous les paquets ; chaque `package.json` de paquet déclare `"license": "MIT"` :
- **`blocksuite/framework/std/package.json`** → `"license": "MIT"` (ligne 11) — le cœur du framework d'éditeur (widgets, sélection, commandes).
- **`blocksuite/framework/store/package.json`** → `"license": "MIT"` (ligne 11) — le store de données (modèles de blocs, transaction, Yjs).
- **`blocksuite/affine/foundation/package.json`** → `"license": "MIT"` (ligne 11) — fondation des blocs AFFiNE.

Tout le menu slash, le drag handle et la toolbar vivent sous `blocksuite/` : **MIT, réutilisable librement.** Les licences vendées par l'app (« upload-license-modal » sous `packages/frontend/core/src/desktop/dialogs/setting/workspace-setting/license/`) concernent le produit self-host, pas le code de l'éditeur.

### 2.3 Dépendances clés de l'éditeur

- **Yjs : MIT** (vérifié sur le LICENSE officiel du dépôt upstream yjs/yjs). AFFiNE le **patche** : **`.yarn/patches/yjs-npm-13.6.21-c9f1f3397c.patch`** remplace `generateNewClientId = uint32` par `uint53` (réduction des collisions d'ID de client CRDT) — le patch lui-même est dans le dépôt MIT et reste appliqué au fork.
- Licences vérifiées via le registre npm (version `latest`) : `lit` **BSD-3-Clause**, `@preact/signals-core` **MIT**, `@floating-ui/dom` **MIT**, `lodash-es` **MIT**, `@blocksuite/icons` **MIT**.
- Licences tierces embarquées dans le code (vendored, chacune avec son LICENSE) : perfect-freehand (`blocksuite/framework/global/src/gfx/perfect-freehand/LICENSE`), roughjs et parseurs de path (`blocksuite/affine/blocks/surface/src/utils/rough/LICENSE`, `.../path-data-parser/LICENSE`, `.../points-on-curve/LICENSE`, `.../points-on-path/LICENSE`) — tous MIT/BSD type permissif (dessin vectoriel edgeless).

**Synthèse : tout ce qui intéresse un plugin d'édition (BlockSuite, menu slash, Yjs, icônes) est MIT ou permissif. Seul le backend serveur est EE (et sans intérêt pour un plugin Obsidian).**

---

## 3. Menu slash (cœur de l'audit)

Implémentation dans le widget dédié **`blocksuite/affine/widgets/slash-menu/`** (widget Lit attaché au bloc racine `affine:page`), avec configs par type de bloc dispersées dans chaque bloc (ex. `blocksuite/affine/blocks/note/src/configs/slash-menu.ts`).

### 3.1 Déclenchement

- Touche déclencheuse = `/` (`AFFINE_SLASH_MENU_TRIGGER_KEY`, **`blocksuite/affine/widgets/slash-menu/src/consts.ts`**), qui fixe aussi : tooltip delay **800 ms**, hauteur max du menu **390 px**.
- Écoute sur `beforeInput` **et** `compositionEnd` (compatibilité IME CJK : le `/` tapé via IME passe par composition, cas « Process + code Slash » géré) — **`blocksuite/affine/widgets/slash-menu/src/widget.ts`**. Le déclenchement vérifie que le texte avant le curseur **se termine par `/`**, puis affiche le menu via `showSlashMenu` **debounce lodash 100 ms `{ leading: true }`** (affichage immédiat, anti double-trigger).
- Annulation centralisée par un `AbortController` global : chaque ouverture remplace le contrôleur, l'ancien menu est disposé (pattern réutilisable tel quel).
- `disableWhen` optionnel dans la config empêche l'ouverture (ex. blocs non textuels).

### 3.2 Modèle déclaratif des entrées

- **`blocksuite/affine/widgets/slash-menu/src/types.ts`** : une entrée = `{ name, description?, icon?, group?, searchAlias?, when?, action | subMenu, tooltip? }`. Le champ **`group` est une string type `"6_Date@0"`** : « numéro de groupe `_` nom `@` index dans le groupe », **modèle de contribution calqué sur VSCode** (commentaire du code renvoyant à la doc contribution-points de VSCode). Type littéral TS `` `${number}_${string}@${number}` `` — vérifié à la compile.
- Items statiques **ou fonction dynamique** `items: (ctx) => items` (ex. dates calculées au moment de l'ouverture : Today/Tomorrow/Yesterday/Now dans **`blocksuite/affine/widgets/slash-menu/src/config.ts`**, qui fournit aussi Move Up/Down, Copy, Duplicate, Delete avec `searchAlias: ['remove']`).
- Filtrage contextuel par item : `when: (ctx) => boolean` (ex. ne montrer « Divider » que si le schéma contient le flavour et qu'on n'est pas dans l'edgeless).
- Chaque type de bloc contribue **sa propre config enregistrée par DI** : **`blocksuite/affine/widgets/slash-menu/src/extensions.ts`** définit `SlashMenuConfigExtension(id, config)` qui enregistre la config sous un identifiant DI ; le widget agrège **toutes** les configs avec `mergeSlashMenuConfigs` (union + fusion des `disableWhen`). Le bloc note ajoute conversions/alignements/formats groupés `0_Basic`, `1_List`, `2_Align`, `2_Style` (**`blocksuite/affine/blocks/note/src/configs/slash-menu.ts`**) ; le menu IA ajoute un groupe `1_AFFiNE AI` avec sous-menu « Action with above » (**`packages/frontend/core/src/blocksuite/ai/extensions/ai-slash-menu.ts`**) — preuve qu'une app hôte étend le menu sans toucher au widget.
- Tri et construction : **`blocksuite/affine/widgets/slash-menu/src/utils.ts`** — `buildSlashMenuItems` filtre les `when`, trie par `itemCompareFn` (index de groupe, puis nom, puis index d'item), récursion sur les sous-menus.

### 3.3 Recherche

- **`blocksuite/affine/shared/src/utils/string.ts`** : `isFuzzyMatch(name, query)` = sous-séquence floue (chaque caractère de la query doit apparaître dans l'ordre, regex construite à la volée, insensible à la casse, espaces ignorés) ; `substringMatchScore(name, query)` = score 0→1 pondéré (sous-chaîne exacte = `1 + query.length/name.length`, sinon plus long suffixe commun) **pour le tri des résultats**. Recherche aussi sur les `searchAlias`.
- Parcours en largeur limité à **2 niveaux** de sous-menus (`slash-menu-popover.ts`, boucle `while` avec `depth`) ; dès qu'un niveau produit des résultats on s'arrête ; les items de sous-menu sont retirés du résultat de leur niveau parent.
- État `no_result` : le menu se cache mais **réapparaît si l'utilisateur revient en arrière (Backspace)** ; taper une **espace termine la recherche** ; les touches non-texte ferment le menu (`isTextInputKey`). La query est relue **en direct depuis le texte de l'éditeur** (`getTextContentFromInlineRange` depuis la position du `/` initial, figée dans `_startRange`) — pas d'état dupliqué.
- Avant d'exécuter une action, `cleanSpecifiedTail` efface le `/query` résiduel du texte (sinon l'action verrait le texte pollué) — `_handleClickItem` dans **`blocksuite/affine/widgets/slash-menu/src/slash-menu-popover.ts`**.

### 3.4 Navigation clavier

Dans `slash-menu-popover.ts` (classe `InnerSlashMenu`, écouteur `keydown` capture sur l'event source de l'éditeur) :
- **Flèches haut/bas**, mais aussi **Tab / Shift+Tab** et **Ctrl+N / Ctrl+P** (style emacs) ; déplacement circulaire modulo ; `scrollIntoView({ block: 'nearest' })` pour suivre l'item actif.
- **ArrowRight** ouvre le sous-menu de l'item actif ; **ArrowLeft** ferme le sous-menu courant (récursif par depth) ; **Enter** exécute (ou ouvre un sous-menu) ; **Échap** ferme tout.
- Les flèches gauche/droite au niveau du texte (déplacement caret) sont explicitement *laisser passer* pour ne pas casser l'édition pendant la recherche.
- L'item actif est mis à jour au survol souris (`mousemove` → `_activeItem`), cohérence souris/clavier garantie par un seul state.

### 3.5 Sous-menus

- Sous-menu = `InnerSlashMenu` récusif rendu via **`createLitPortal`** avec **floating-ui** (`offset(12)`, `autoPlacement` limité à `right-start`/`right-end`), z-index incrémenté par profondeur (`calc(var(--affine-z-index-popover) + depth)`).
- Ouverture au survol (`mousemove`) avec anti-rebond (« si déjà ouvert, ne rien faire ») ; sur tactile, `touchstart` **bascule** ouvert/fermé. Molette bloquée tant qu'un sous-menu est ouvert (évite les scrolls désynchronisés).
- « Turn into » du menu slash : le sous-menu `Other Headings` (h4–h6) du config note ; les conversions principales (h1–h3, texte, code, liste, quote, divider) sont des items de premier niveau groupés `0_Basic`.

### 3.6 Positionnement, rendu, détails UX

- Position calculée via `getPopperPosition` **throttle 10 ms** sur `window resize` ; largeur fixe **280 px**, `maxHeight` min(hauteur dispo, 390 px), radius 8 px, ombre `overlayPanelShadow` (**`blocksuite/affine/widgets/slash-menu/src/styles.ts`**).
- Un **overlay-mask plein écran** invisible capte le clic extérieur pour fermer, et `mousedown` sur le menu fait `preventDefault` pour **ne pas perdre le focus de l'éditeur** (le caret reste visible).
- **Icônes + tooltips riches** : chaque item peut avoir un `tooltip { figure, caption }` rendu à droite du menu après **800 ms** de survol, avec mini-figures SVG dédiées (`blocksuite/affine/widgets/slash-menu/src/tooltips/*.ts` — today, copy, delete, etc.) : le tooltip montre *le résultat* de l'action, pas juste son nom.
- Télémétrie discrète `OpenSlashMenu` / `SelectSlashMenuItem` (segment, contrôle) — utile pour prioriser les entrées utilisées.

---

## 4. Édition et UX bloc

### 4.1 Poignée de drag (« ⋮⋮ ») et bouton « + »

- Widget dédié **`blocksuite/affine/widgets/drag-handle/src/drag-handle.ts`** (311 lignes, architecture découpée en **watchers** : `pointer-event-watcher.ts`, `drag-event-watcher.ts`, `keyboard-event-watcher.ts`, `page-watcher.ts`, `edgeless-watcher.ts` + helpers `rect-helper.ts` / `selection-helper.ts` / `preview-helper.ts`).
- Suivi de survol : `getClosestBlockByPoint` au `pointermove` → `anchorBlockId` (un **signal** `@preact/signals-core`), la poignée apparaît **immédiatement** au changement de bloc ancré (`showDragHandleOnHoverBlock()`), avec zone masquée sur tables de base de données et docs en lecture seule ; click sur la poignée sélectionne le bloc (et le désélectionne s'il est déjà le premier sélectionné) — **`blocksuite/affine/widgets/drag-handle/src/watchers/pointer-event-watcher.ts`**.
- Géométrie précise et constantes explicites : **`blocksuite/affine/widgets/drag-handle/src/config.ts`** — conteneur 16×24 px, « grabber » de 12×4 px qui **s'affine au survol** (`GRABBER_WIDTH_HOVERED = 2`), offsets spécifiques pour listes imbriquées (`OFFSET_LEFT_LIST = 18`), padding de zone de survol, etc. C'est ce niveau de détail qui rend l'UX « Notion-like » crédible.
- **Bouton « + »** : composant séparé `affine-add-block-widget` (**`blocksuite/affine/widgets/drag-handle/src/components/add-block-widget.ts`**, 78 lignes) insère un paragraphe vide sous le bloc survolé ; visible seulement en mode page, état `showAddBlockWidget` piloté par le drag handle.
- **Animations** (styles.ts du drag handle) : `transition: width 0.25s ease` et `@keyframes expand 0.25s forwards` sur le rect de survol (`affine-drag-hover-rect`, padding 4 px) ; indicateur de dépôt via `blocksuite/affine/components/src/drop-indicator`.
- Pendant le drag : preview du bloc (y compris previews canvas pour edgeless, `helpers/preview-helper.ts`), middlewares de réordonnancement (`middleware/reorder-list.ts`, `blocks-filter.ts`).

### 4.2 Barre de format / toolbar unifiée

AFFiNE a **unifié** format bar (sélection de texte), toolbar de bloc et toolbar de survol dans un seul widget : **`blocksuite/affine/widgets/toolbar/src/toolbar.ts`** (`AffineToolbarWidget`, 818 lignes).

- Cinq **flags** exclusifs pilotent l'affichage : `Text` (sélection inline), `Native` (sélection native dans cellule de database/table), `Block` (sélection multi-blocs), `Hovering` (survol de liens/embeds), `Surface` (éléments whiteboard), plus `Hiding` pendant un drag. Souscriptions réactives (`std.selection.find$(TextSelection).subscribe`, `filter$(BlockSelection)`) + `batch()` de signaux → zéro re-render inutile.
- **Positionnement multi-référents** : la toolbar peut se positionner sur un **Range natif** (`setReferenceElementWithRange` — `getClientRects` filtré des rects de largeur nulle), sur **plusieurs blocs** (`setReferenceElementWithBlocks` — bounding commune via `getCommonBound`, cache des clientRects invalidé au `requestAnimationFrame`), sur des éléments canvas, ou sur un simple élément HTML.
- **Placement adaptatif** : `top` / `top-start` / `inner` (la toolbar « intérieure » sans fond, boutons flottants en fin de bloc, ex. pour images/code) ; le placement par type de bloc vient d'un registre : **`blocksuite/affine/shared/src/services/toolbar-service/registry.ts`**.
- **Animations soignées** : fade 120 ms `ease-out`, **CSS `@starting-style`** + `transition-behavior: allow-discrete` (affichage/disparition animée propre en display:none↔flex, API très récente), `will-change` explicite. Pendant un drag la toolbar se cache (`Flag.Hiding`), dragleave throttlé **144 ms**.
- **Mobile** : toolbar fixée en bas, **repositionnée au-dessus du clavier virtuel** via l'API `visualViewport` ; sync de la sélection long-press avec des timeouts 50/100 ms car certains navigateurs mobiles sautent des événements de sélection.
- Contenu de la barre : **config déclarative par type de bloc**, même philosophy que le slash menu — `ToolbarModuleConfig` avec `actions: [{ id, when, content|generate, placement, score }]` ; l'app hôte ajoute le bouton « Ask AI » en tête (`placement: ActionPlacement.Start`, **`packages/frontend/core/src/blocksuite/ai/entries/format-bar/setup-format-bar.ts`**).

### 4.3 Menu « Turn into »

- Dans la toolbar de sélection : **`blocksuite/affine/blocks/root/src/configs/toolbar.ts`** (groupe `a.conversions`) — bouton affichant **l'icône du type courant** + chevron (on voit d'un coup d'œil ce qu'on édite), liste `textConversionConfigs` avec l'entrée courante marquée `data-selected`, conversions interdites filtrées (pas de divider, pas de callout dans un callout).
- Même mécanique pour l'alignement (groupe `b.align`) : valeur affichée = **la plus commune** parmi les blocs sélectionnés (`getMostCommonValue`), pas la première.
- Les commandes sous-jacentes (`updateBlockType`, `updateBlockAlign`, `formatBlockCommand`) passent par une chaîne de commandes composable (`std.command.chain().pipe(...)`), découpée en étapes réutilisables (récupération sélection texte, récupération modèles, application) — **`blocksuite/affine/blocks/note/src/configs/toolbar.ts`** et `configs/slash-menu.ts` montrent les deux usages.

### 4.4 Sélection multi-blocs

- Sélection `BlockSelection` nativement multi-blocs ; la toolbar s'aligne sur le **rectangle englobant commun** des blocs sélectionnés (voir 4.2) ; le drag handle participe à la sélection au clic ; réordonnancement multi-blocs par drag avec indicateur de dépôt.

### 4.5 Les détails qui rendent fluide (récapitulatif chiffré)

| Détail | Valeur | Source |
|---|---|---|
| Anti-rebond d'ouverture du menu slash | 100 ms, leading | `widgets/slash-menu/src/widget.ts` |
| Delay tooltip d'item | 800 ms | `widgets/slash-menu/src/consts.ts` |
| Recalcul de position menu | throttle 10 ms | `slash-menu-popover.ts` |
| Fade toolbar | 120 ms + `@starting-style` | `widgets/toolbar/src/toolbar.ts` |
| Animation rect de survol drag | 0.25 s keyframes | `widgets/drag-handle/src/styles.ts` |
| Anti-rebond dragleave toolbar | 144 ms trailing | `widgets/toolbar/src/toolbar.ts` |
| Détection clavier virtuel mobile | visualViewport + timeouts 50/100 ms | `widgets/toolbar/src/toolbar.ts` |

---

## 5. Réactivité / optimisation

1. **Rendu « turbo » hors viewport dans un Web Worker** : **`packages/frontend/core/src/blocksuite/view-extensions/turbo-renderer/turbo-renderer.ts`** — `new Worker(getWorkerUrl('turbo-painter'))`, handlers de layout par type de bloc (paragraphe, liste, note, code, image) et `TurboRendererConfigFactory({ zoomThreshold: 1, debounceTime: 1000 })` : pendant le zoom/défilement, les blocs hors écran sont peints en bitmap par un worker puis remplacés par le vrai rendu Lit. Une ligne : `const worker = new Worker(getWorkerUrl('turbo-painter'));`
2. **Virtualisation de la vue table** : **`blocksuite/affine/data-view/src/view-presets/table/pc-virtual/virtual/virtual-scroll.ts`** — `GridNode` à données **lazy** (`initData` appelé au premier accès), `CacheManager` par clé, `BatchTaskManager` pour étaler le travail, signaux `@preact/signals-core` ; déclinaisons `virtual-cell.ts`, `pc-virtual/effect.ts`.
3. **Padding virtuel pour blocs pleine largeur** : **`blocksuite/affine/shared/src/utils/virtual-padding.ts`** — `VirtualPaddingController` (ReactiveController Lit) calcule par `autoUpdate` (floating-ui) le padding nécessaire quand un bloc s'étend au-delà du conteneur.
4. **CRDT Yjs + persistance incrémentale** : **`blocksuite/framework/sync/src/doc/impl/indexeddb.ts`** — stocke les **updates bruts Yjs** en append, puis `mergeUpdates(updates.map(({ update }) => update))` et **`diffUpdate` + `encodeStateVectorFromUpdate`** pour ne synchroniser que le delta avec un pair ; la réplication passe par un bus de messages (`blocksuite/framework/sync/src/doc/impl/broadcast.ts`). Coté app, Yjs est patché pour des IDs de client plus sûrs (`.yarn/patches/yjs-npm-13.6.21-c9f1f3397c.patch`).
5. **Code splitting par page** : **`packages/frontend/core/src/desktop/router.tsx`** — chaque route est `lazy: () => import('./pages/...')` (une vingtaine de chunks) ; même approche dans `packages/frontend/core/src/mobile/router.tsx`.
6. **Réactivité fine-grained généralisée** : `@preact/signals-core` (`signal`, `computed`, `effect`, `batch`) partout dans toolbar et drag handle — pas de re-render de composants entiers, seuls les effets ciblés réagissent.

---

## 6. Réutilisabilité pour un plugin Obsidian

Contexte Obsidian : TypeScript, éditeur **CodeMirror 6**, plugins souvent en React (mais React n'est pas fourni nativement), API de plugins publique, distribution via community plugins.

| Composant AFFiNE | Verdict | Justification |
|---|---|---|
| **Modules purs du menu slash** : `types.ts`, `utils.ts` (groupes façon VSCode, `mergeSlashMenuConfigs`), `string.ts` (`isFuzzyMatch`, `substringMatchScore`) | **Code directement réutilisable** | MIT, zéro dépendance UI (uniquement types + lodash). Ces ~200 lignes se copient telles quelles dans un plugin TS : la grammaire de groupes `"2_Align@0"`, le filtre `when(ctx)`, le tri et le fuzzy match s'appliquent à n'importe quelle liste d'items. |
| **Widget slash-menu Lit** (popover, keydown observer, sous-menus, tooltips) | **Idée transposable** (haute fidélité) | MIT donc copiable, mais c'est un Web Component Lit branché sur l'inline editor BlockSuite — pas intégrable dans CodeMirror sans réécriture. Tout **l'algorithme est transposable** : détection « texte avant caret se termine par / », query lue depuis le buffer CM6 (`state.sliceDoc`), `cleanSpecifiedTail` = `dispatch` d'une suppression de range, keymap CM6 pour flèches/Enter/Échap, rendu en `EditorView` tooltip (package `@codemirror/view` tooltips) ou popover Obsidian. Les constantes (100 ms leading, 800 ms tooltip, 390 px) et l'overlay-mask anti-perte-de-focus se transposent à l'identique. |
| **Architecture d'extension déclarative** (`SlashMenuConfigExtension` par DI + `mergeSlashMenuConfigs`) | **Idée transposable** | Le pattern « chaque contributeur enregistre une config idempotente, le widget fusionne » est pile ce qu'il faut pour un plugin Obsidian extensible (commandes tierces ajoutant leurs entrées au menu slash). Transposer en simple registre Map + fonction de merge (le code d'`extensions.ts`/`utils.ts` sert de spec). |
| **Drag handle + « + »** | **Idée transposable** | La découpe en watchers (pointer/drag/keyboard) et le signal `anchorBlockId` sont portables ; en CM6 l'équivalent se fait avec des **decorations/widgets** posés sur la ligne active + un plugin de view. Les constantes de géométrie et les animations 0.25 s sont réutilisables telles quelles. Attention : CM6 n'a pas de notion native de « bloc » multi-lignes — il faut définir les blocs (headings, listes, callouts) côté plugin. |
| **Toolbar unifiée** (flags Text/Block/Hovering, référents multiples, `@starting-style`) | **Idée transposable** | Les concepts se portent très bien en React/CM6 : un registre de modules `when/generate` par type de bloc, positionnement sur `range.getBoundingClientRect()` (identique en DOM CM6), bounding commune pour multi-blocs. `@starting-style`/`allow-discrete` est du CSS pur, utilisable dans Obsidian tel quel (navigateur Electron récent). |
| **Turbo renderer worker** | **Idée transposable** (facultatif) | Utile seulement si le plugin rend des aperçus lourds (canvas, previews) ; la technique (peindre hors écran en worker, remplacer au repos après 1 s de debounce) est applicable mais c'est un investissement, pas un besoin du MVP. |
| **Virtualisation pc-virtual** | **Idée transposable** | Si le plugin liste beaucoup d'items/blocs (ex. base de données Notion-like), réutiliser la stratégie lazy + batch ; sinon React fournit déjà react-window/virtuoso. |
| **Yjs** | **Code directement réutilisable** (comme dépendance) | MIT ; fonctionne parfaitement dans un plugin Obsidian pour l'historique/la synchro. Mais ce n'est pas requis pour « façon Notion » : Obsidian a déjà son modèle de fichiers ; n'embarquer Yjs que si synchro CRDT réellement voulue. |
| **Backend AFFiNE** (`packages/backend/**`) | **Bloqué** | Licence EE propriétaire conditionnelle (`packages/backend/server/LICENSE`) — et hors sujet pour un plugin d'édition de toute façon. |
| **`@blocksuite/icons`** | **Code directement réutilisable** | MIT, SVG Lit/React exportés ; les glyphes (slash menu, drag handle, toolbar) peuvent alimenter un set d'icônes du plugin (en copiant les SVG). |

---

## À retenir pour le plugin Obsidian-Notion

- **Copier les modules purs du menu slash** (grammaire de groupes `"6_Date@0"` façon VSCode, `isFuzzyMatch` + `substringMatchScore`, filtre `when`, merge de configs) : MIT, ~200 lignes sans dépendance UI, ils définissent 80 % de la qualité du menu.
- **Reproduire les timings d'AFFiNE** : ouverture instantanée (debounce 100 ms *leading*), tooltip 800 ms, reposition 10 ms, fade 120 ms avec `@starting-style`, menus à 280 px / 390 px max — ces valeurs sont le vrai « feeling » Notion-like.
- **Lire la query depuis le texte, ne jamais la dupliquer en état** (démarrer le range au `/`, relire le buffer à chaque frappe, effacer le `/query` avant d'exécuter l'action) : c'est ce qui rend la recherche insensible aux IME, au collage et au Backspace.
- **Un seul système d'entrées déclaratives** (`{name, icon, group, when, action|subMenu, searchAlias}`) partagé entre menu slash, toolbar de sélection et menus contextuels, avec extension par registre : les trois surfaces d'AFFiNE le prouvent, une seule source d'items suffit.
- **Les détails qui font « fluide » sont des gardes-fous, pas des animations** : `mousedown` preventDefault pour garder le caret, overlay-mask pour fermer au clic extérieur, flèches circulaire + `scrollIntoView(nearest)`, toolbar cachée pendant le drag, position sur bounding commune des blocs multi-sélection.

---

*Fin du rapport.*
