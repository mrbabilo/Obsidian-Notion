# Audit technique et UX d'AppFlowy — pour un plugin Obsidian « façon Notion »

Audit en lecture seule du dépôt cloné `https://github.com/AppFlowy-IO/AppFlowy` (clone superficiel, HEAD du 3 décembre 2026), complété par lecture directe des dépôts séparés `appflowy-editor` et `AppFlowy-plugins` (curl sur raw.githubusercontent.com). Aucun fichier du clone n'a été modifié, rien n'a été installé.

Chemins cités : relatifs à la racine du clone, sauf mention « dépôt appflowy-editor » ou « dépôt AppFlowy-plugins ».

---

## 2. Licences (preuves obligatoires)

### 2.1 Cœur AppFlowy (ce clone)

- **Racine : AGPL-3.0.** `LICENSE` (racine) commence par « GNU AFFERO GENERAL PUBLIC LICENSE, Version 3, 19 November 2007 ». Tout le code applicatif (`frontend/appflowy_flutter/lib/**`, `frontend/rust-lib/**`) est donc sous AGPL-3.0 par défaut.
- **Fichiers LICENSE internes = coquilles vides.** Les 8 fichiers `LICENSE` des paquets Flutter internes contiennent exactement « TODO: Add your license here. » — ce ne sont pas des licences. Ils sont vérifiés sur :
  - `frontend/appflowy_flutter/packages/appflowy_backend/LICENSE`
  - `frontend/appflowy_flutter/packages/flowy_infra_ui/LICENSE`
  - `frontend/appflowy_flutter/packages/flowy_infra_ui/flowy_infra_ui_platform_interface/LICENSE`
  - `frontend/appflowy_flutter/packages/flowy_infra_ui/flowy_infra_ui_web/LICENSE`
  - `frontend/appflowy_flutter/packages/flowy_infra/LICENSE`
  - `frontend/appflowy_flutter/packages/appflowy_result/LICENSE`
  - `frontend/appflowy_flutter/packages/appflowy_popover/LICENSE`
  - `frontend/appflowy_flutter/packages/appflowy_ui/LICENSE`
  - Conclusion : ces paquets restent couverts par la licence racine AGPL-3.0 (aucune licence propre ne les exempte).
- Le fichier `frontend/appflowy_flutter/assets/google_fonts/Roboto_Mono/LICENSE.txt` est la licence de la police Roboto Mono (assets, pas du code).

### 2.2 L'éditeur : dépôt séparé `appflowy-editor`

L'éditeur n'est **pas** dans le clone : `frontend/appflowy_flutter/pubspec.yaml` le déclare en dépendance git (`url: https://github.com/AppFlowy-IO/appflowy-editor.git`). Idem pour `appflowy_editor_plugins`, dépendance git sur `https://github.com/AppFlowy-IO/AppFlowy-plugins.git` (`frontend/appflowy_flutter/pubspec.yaml`).

Licences tranchées par curl sur les fichiers bruts (vérifié le 3 décembre 2026) :

- `https://raw.githubusercontent.com/AppFlowy-IO/appflowy-editor/main/LICENSE` : **dual-licence « AGPL-3.0 OU MPL-2.0 »** — « All code contributed to the AppFlowy Editor project is dual-licensed, and released under both of the following licenses: 1. The GNU Affero General Public License Version 3, 2. The Mozilla Public License, Version 2.0 ».
- `https://raw.githubusercontent.com/AppFlowy-IO/AppFlowy-plugins/main/LICENSE` (et `.../packages/appflowy_editor_plugins/LICENSE`) : même dual-licence **AGPL-3.0 OU MPL-2.0**.

C'est le point décisif de l'audit : ** MPL-2.0 est un copyleft par fichier**, compatible avec un projet MIT tant que les fichiers repris restent marqués MPL-2.0 et que les modifications de ces fichiers-là sont publiées. La branche MPL-2.0 du dual-licence est donc juridiquement réutilisable dans un plugin Obsidian MIT.

---

## 3. Menu slash (cœur de l'audit)

### 3.1 Déclenchement

- Le menu est un **événement de caractère** : `CharacterShortcutEvent(key: 'show the slash menu', character: '/', handler: ...)` dans `frontend/appflowy_flutter/lib/plugins/document/presentation/editor_plugins/slash_menu/slash_command.dart` (l.18-26). AppFlowy remplace le handler générique de l'éditeur par le sien : `character_shortcuts.dart` retire `slashCommand` de la liste standard et y substitue `customAppFlowySlashCommand` (`frontend/appflowy_flutter/lib/plugins/document/presentation/editor_plugins/shortcuts/character_shortcuts.dart`, l.40-44 et l.53-62).
- À la frappe du « / » : si une sélection est active elle est supprimée, le « / » est inséré au caret (`insertTextAtPosition`), puis le service clavier de l'éditeur est désactivé le temps que le menu tourne (`slash_command.dart`, l.62-129).
- **Filtrage contextuel par liste blanche** : le menu ne s'ouvre que si le type du nœud courant — et récursivement de ses ancêtres — figure dans `supportSlashMenuNodeTypes` : paragraphe, titres, listes (todo/puces/numérotée), citation, toggle, callout, cellules de simple table, colonnes (`frontend/appflowy_flutter/lib/plugins/document/presentation/editor_configuration.dart`, l.31-51 ; contrôle récursif `_isSupportSlashMenuNode` dans `slash_command.dart`, l.140-158). Dans une image, un code block ou une base de données embarquée, « / » tape un simple caractère.

### 3.2 Organisation des entrées

- **Liste plate, ordonnée, sans groupes visuels** : `slashMenuItemsBuilder` (`frontend/appflowy_flutter/lib/plugins/document/presentation/editor_plugins/slash_menu/slash_menu_items_builder.dart`, l.58-146) compose un ordre fixe : AI (continuer d'écrire, AI writer), paragraphe, titres 1-3, image, listes, séparateur, citation, simple table, lien vers page, colonnes 2-4, grilles/kanban/calendriers (intégrés + référencés), callout, outline, équation, code, toggle list et toggle headings, emoji, date/reminder, galerie photo, fichier, sous-page. L'ordre des entrées est la seule « hiérarchie » : pas de catégories ni d'en-têtes dans le menu desktop.
- **Variations contextuelles du même builder** :
  - Dans une **simple table** : liste restreinte qui exclut BDD et galerie (`slash_menu_items_builder.dart`, l.148-207).
  - Sur **mobile** : listes dédiées (`mobile_items.dart`, référencé l.28-33).
  - **Mode local (hors cloud)** : pas d'AI (`isLocalMode`, l.51, l.65).
  - **Document vide** : pas de « continue writing » (`isEmpty`, l.23-27, l.65).
  - **Sans `documentBloc`** : les entrées de bases de données liées sont omises (l.102-111).
- Chaque entrée est un objet `SelectionMenuItem` avec `getName` (fonction — le nom est résolu à l'affichage, donc i18n dynamique), icône, `keywords`, `handler`, et options `deleteSlash` / `deleteKeywords` (`selection_menu_widget.dart`, dépôt appflowy-editor, l.132-175 : « The keywords are used to quickly retrieve items », `allKeywords => keywords + [name.toLowerCase()]`).

### 3.3 Filtrage

- **Filtrage par mots-clés en sous-chaîne** : chaque frappe après le « / » met à jour `keyword`, qui filtre `widget.items` sur `item.allKeywords.any((k) => k.contains(newKeyword.toLowerCase()))` (`selection_menu_widget.dart`, dépôt appflowy-editor, l.326-344).
- **Auto-fermeture heuristique** : le setter calcule `maxKeywordLength` (le mot-clé le plus long encore compatible) ; si la saisie dépasse `maxKeywordLength + 2` caractères, plus aucun item ne peut matcher, le menu se ferme (`onExit`), avec une tolérance anti-fausse-sortie (`_searchCounter < 2`) (`selection_menu_widget.dart`, l.326-355).
- Les items déclarent des **keywords pluriels et tolérants** : p. ex. H1 = `['heading 1', 'h1', 'heading1']`, toggle H1 = 5 variantes (`frontend/appflowy_flutter/lib/plugins/document/presentation/editor_plugins/slash_menu/slash_menu_items/heading_items.dart`, l.7-38).
- À la validation d'un item, le « / » et le texte tapé sont supprimés par une transaction dédiée avant l'insertion du bloc (`_deleteSlash`, `selection_menu_widget.dart`, dépôt appflowy-editor, l.183-199 ; la suppression cherche le dernier « / » avant le caret).

### 3.4 Navigation clavier

- Le menu s'approprie un **Focus dédié** (`_focusNode.requestFocus()` dans `initState`) et capte les touches : flèches haut/bas (colonne unique) et gauche/droite (mode grille multi-colonnes), Entrée pour valider (`_onKeyEvent`, `selection_menu_widget.dart`, dépôt appflowy-editor, l.524-631).
- Le caret est préservé pendant la navigation via `keepEditorFocusNotifier.increase()/decrease()` (`slash_command.dart`, l.90, l.131-135 ; `selection_menu_widget.dart`, `initState`/`dispose`).
- Le suivi de l'item sélectionné utilise `AutoScrollController` + `AutoScrollTag` et `scrollToIndex(preferPosition: middle)` (`selection_menu_widget.dart`, l.437-457, l.490-497).

### 3.5 Sous-menus « turn into », éléments récents, affichage

- **Pas de sous-menu « turn into » dans le slash desktop** : chaque variante est une entrée distincte (Titre 1/2/3, Toggle titre 1/2/3 sont des items séparés, `slash_menu_items_builder.dart`, l.70-73 et l.126-129). Le « turn into » existe, mais comme **sous-menu du menu « … » du bloc** : `frontend/appflowy_flutter/lib/plugins/document/presentation/editor_plugins/actions/option/turn_into_option_action.dart` (convertit le bloc courant vers tout type disposant d'un builder, avec sous-groupes texte/avancé).
- **Pas d'« éléments récents »** dans ce menu (aucune occurrence de « recent » dans `slash_menu/` ni `toolbar_item/`). L'éditeur expose un paramètre `itemCountFilter` mais il ne sert qu'à limiter le nombre d'items affichés en mode grille (`selection_menu_widget.dart`, l.466-468).
- **Rendu** : le menu est un `OverlayEntry` positionné sur le premier rect de sélection (`selectionRects.first`), boîte 300×300 px max, radius 6, ombre `blurRadius: 5`, fond clair/sombre selon le thème (`selection_menu_service.dart` + `selection_menu_widget.dart`, dépôt appflowy-editor) ; deux modes d'affichage : colonne unique (desktop par défaut, `singleColumn: true` dans `slash_command.dart` l.32) ou grille de `maxItemInRow` colonnes.
- Le même composant sert au mobile avec une variante `MobileSelectionMenu` (`slash_command.dart`, l.100-112).

### 3.6 Fichiers clés (résumé)

| Chemin | Rôle |
|---|---|
| `frontend/.../editor_plugins/slash_menu/slash_command.dart` | Déclenchement « / », whitelist récursive, insertion du slash, choix desktop/mobile |
| `frontend/.../editor_plugins/slash_menu/slash_menu_items_builder.dart` | Composition contextuelle de la liste (table, mobile, local, doc vide, BDD) |
| `frontend/.../editor_plugins/slash_menu/slash_menu_items/heading_items.dart` | Exemple d'items avec keywords multiples (H1-3, toggle H1-3) |
| `frontend/.../editor_plugins/slash_menu/slash_menu_items/slash_menu_item_builder.dart` | Builders de nom/icône d'item (états normal/sélectionné, tailles desktop/mobile) |
| `frontend/.../editor_plugins/shortcuts/character_shortcuts.dart` | Câblage : remplace le slash par défaut, ajoute `[[`, `+`, `:`, formatage markdown |
| `frontend/.../presentation/editor_configuration.dart` | `supportSlashMenuNodeTypes` (l.31-51) + montage des builders de blocs |
| dépôt appflowy-editor : `lib/src/editor/selection_menu/selection_menu_service.dart` | Cycle de vie du menu (OverlayEntry, positionnement, dismiss, réactivation clavier/scroll) |
| dépôt appflowy-editor : `lib/src/editor/selection_menu/selection_menu_widget.dart` | Filtrage par keywords, auto-fermeture, navigation clavier, rendu liste/grille, `_deleteSlash` |

---

## 4. Édition et UX bloc

### 4.1 Poignées de bloc au survol (+ et …)

- Au survol d'un bloc, AppFlowy affiche une **rangée de deux boutons** à droite du bloc : `BlockAddButton` (« + ») puis `BlockOptionButton` (« … »), espacés de 2 px (`frontend/appflowy_flutter/lib/plugins/document/presentation/editor_plugins/actions/block_action_list.dart`, l.31-47).
- **Le « + » est intelligent** : clic simple → insère un paragraphe sous le bloc courant (sauf si le bloc est déjà un paragraphe vide, auquel cas il y place juste le caret) **et ouvre automatiquement le menu slash** ; **Alt+clic → insère au-dessus** (`block_action_add_button.dart`, l.51-79 ; tooltip documentant le raccourci, l.31-48).
- **Le « … » ouvre un popover d'actions** : couleur, alignement, profondeur (indent/outdent), turn into, duplicate, delete (`block_action_option_button.dart`, l.83-107). Un **mutex de popovers** (`PopoverMutex`) garantit qu'un seul sous-menu est ouvert à la fois, p. ex. la couleur ferme le turn into (l.33-36). L'animation d'ouverture est courte : `animationDuration: Durations.short3`, `slideDistance: 5`, `beginOpacity: 0.8` (l.53-56). Pendant l'ouverture, les poignées restent affichées (`alwaysShowActions = true`, l.109-112) et à la fermeture la sélection du bloc est nettoyée (l.114-122).
- **Drag handle** : le bouton « … » est aussi la poignée de drag (`DraggableOptionButton` enveloppe le bouton, l.65-70). Pendant le drag : feedback visuel dédié (`visual_drag_area.dart`), **auto-scroll de la page** quand le pointeur approche des bords (`editorState.scrollService?.startAutoScroll`, `actions/drag_to_reorder/draggable_option_button.dart`, l.130-131), et descente automatique vers le parent pour permettre de déposer dans/entre des colonnes (l.91, l.149). Les événements `EditorNotification.dragStart()/dragEnd()` désactivent au passage les tooltips (l.12, l.77, l.185).

### 4.2 Barre d'outils sur sélection de texte

- Déclenchée par la sélection non réduite ; positionnée **au-dessus du premier rect de sélection** (ou **en dessous** si la sélection touche le haut : `rect.top < topLimit ? rect.bottom + topLimit : rect.top - topLimit`), avec clamp latéral au bord droit de l'éditeur et marge de 50 px (`frontend/appflowy_flutter/lib/plugins/document/presentation/editor_plugins/desktop_toolbar/desktop_floating_toolbar.dart`, l.68-93).
- **Largeur adaptative au contenu** : 420 px par défaut, 660 px quand le menu long s'applique, 490 px en fenêtre étroite (`isNarrowWindow`) (l.72-77).
- **Animation d'apparition** via `ToolbarAnimationWidget` (`toolbar_animation.dart`, importé l.6 ; activée par `enableAnimation`, l.14, l.58-61).
- Un **contrôleur global** `FloatingToolbarController` (singleton getIt) coordonne l'affichage/dismiss entre instances et écouteurs (l.30, l.104-131) — utile pour fermer la toolbar quand un autre overlay s'ouvre.
- La liste des items est composée dans `frontend/appflowy_flutter/lib/plugins/document/presentation/editor_page.dart` (l.96 `final List<ToolbarItem> toolbarItems = [...]`, montage l.437-455 avec `FloatingToolbar` de l'éditeur + `DesktopFloatingToolbar` d'AppFlowy). Les items personnalisés (alignement, lien, plus d'options, suggestions de texte) vivent dans `frontend/appflowy_flutter/lib/plugins/document/presentation/editor_plugins/toolbar_item/` (p. ex. `custom_text_align_toolbar_item.dart`, `custom_link_toolbar_item.dart`, `more_option_toolbar_item.dart`).

### 4.3 Propriétés de page (métadonnées cliquables)

- La « page à propriétés » d'AppFlowy = **la page de détail d'une ligne de base de données** : `RowDetailPage` affiche un bandeau (icône/couverture), la liste des champs comme propriétés cliquables, puis un document complet : `frontend/appflowy_flutter/lib/plugins/database/widgets/row/row_detail.dart` et `row_document.dart` (le `RowDocument` embarque l'éditeur standard dans la page de ligne, `row_document.dart`, l.26-47).
- **Chaque propriété est une cellule éditable** : `RowPropertyList` rend les cellules visibles du bloc via `RowDetailBloc` (`frontend/appflowy_flutter/lib/plugins/database/widgets/row/row_property.dart`, l.25-66), **réordonnables par drag** (`ReorderableListView` + `onReorder → RowDetailEvent.reorderField`, avec poignée de drag dédiée et curseur grabbing, l.46-80).
- L'édition d'un champ ouvre l'éditeur de champ (`field_editor.dart`, import l.18) ; les champs masqués sont affichables (`showHiddenFields` dans le buildWhen, l.42-44). Côté mobile : `frontend/appflowy_flutter/lib/mobile/presentation/database/card/card_detail/widgets/mobile_row_property_list.dart`.

### 4.4 Sélecteur de vues de base de données (grille/kanban/calendrier/…)

- **Onglets en tête de la vue BDD** : `DatabaseTabBar` rend un onglet par vue (layout) ; le « + » propose les layouts et `DatabaseTabBarEvent.createView(layoutType, null)` crée la vue du type choisi (`frontend/appflowy_flutter/lib/plugins/database/tab_bar/desktop/tab_bar_header.dart`, l.82-137).
- Les boutons d'ajout de vue et le menu de sélection de layout : `tab_bar/desktop/tab_bar_add_button.dart` (même répertoire). Chaque layout a son implémentation : `frontend/appflowy_flutter/lib/plugins/database/grid/`, `board/`, `calendar/` (et timeline dans les plugins externes).

### 4.5 Détails d'UX fluides relevés

- Zéro délai artificiel : le slash apparaît à la frappe ; les animations d'overlay sont des durées Flutter standard courtes (`Durations.short3`).
- Tout overlay protège le caret (`keepEditorFocusNotifier`) et désactive proprement le service clavier/scroll de l'éditeur pendant sa vie, puis les réactive (`slash_command.dart` l.124-128 ; `selection_menu_service.dart` `dismiss()`).
- Tooltips riches multi-lignes sur les poignées (avec le raccourci Alt documenté inline, `block_action_add_button.dart` l.31-48).
- Mode grille vs colonne unique du menu slash selon la plateforme, avec auto-scroll centré sur l'item sélectionné.

---

## 5. Réactivité / optimisation

Architecture : **Flutter (UI) + Rust (logique métier) via FFI + protobuf**, document modélisé par les crates `collab-*`.

Preuves :

1. **Notifications push Rust→Dart, sans polling** : un unique `RawReceivePort` natif alimente un `StreamController.broadcast` de `SubscribeObject` protobuf désérialisés — `frontend/appflowy_flutter/packages/appflowy_backend/lib/rust_stream.dart`, l.1-45 (« `_ffiPort.handler = _streamController.add` », puis `SubscribeObject.fromBuffer(bytes)`).
2. **Dispatch asynchrone d'événements côté Rust** : `AFPluginDispatcher::async_send_with_callback` avec `tokio::task::spawn_local` (dispatch local, UI thread-safe) et `dispatch.runtime.spawn` (tâches longues) — `frontend/rust-lib/lib-dispatch/src/dispatcher.rs`, l.79-190.
3. **Modèle document incrémental (collab)** : le backend intègre les crates `collab`, `collab-document`, `collab-database`, `collab-folder` — `frontend/rust-lib/collab-integrate/Cargo.toml`, l.11-17. Les documents sont des structures collaboratives mises à jour par deltas (pas de re-sérialisation complète à chaque frappe).
4. **Back-end Rust modulaire par domaine** : `frontend/rust-lib/` contient un crate par domaine (`flowy-document`, `flowy-database2`, `flowy-user`, `flowy-search`, `flowy-sqlite-vec` pour recherche vectorielle…), ce qui isole les coûts et permet la parallélisation.
5. **Rendu éditeur virtualisé** : la page rend ses blocs enfants via une `ScrollablePositionedList` vendue dans le paquet éditeur (construction limitée aux items visibles) — dépôt appflowy-editor, `lib/src/editor/editor_component/entry/page_block_component.dart` (import l.3) et `lib/src/flutter/scrollable_positioned_list/scrollable_positioned_list.dart`. En contrepartie, le mode `shrinkWrap` retombe sur un `SingleChildScrollView` sans virtualisation (embarqués, en-têtes de page de ligne).

Point de vigilance relevé : une boucle d'attente de 120 s existe dans `frontend/rust-lib/flowy-document/src/manager.rs` (l.355) — pattern « background task » à intervalle fixe, pas de debounce fin repéré côté document dans ce clone.

---

## 6. Réutilisabilité pour un plugin Obsidian (TypeScript / CodeMirror / Electron)

Le filtre appliqué : (a) licence — l'AGPL-3.0 **contamine** un plugin MIT dès qu'on recopie du code ; le dual « AGPL **ou** MPL-2.0 » permet de choisir la branche MPL-2.0, réutilisable fichier par fichier ; (b) stack — Dart/Flutter n'est pas du TypeScript, tout code repris demandera un portage manuel ; les **idées et mécaniques** ne sont pas protégées par le droit d'auteur et restent transposables librement.

| Composant | Verdict | Justification |
|---|---|---|
| Menu slash — mécanique (déclenchement caractère, whitelist contextuelle par type de bloc, filtrage keywords, auto-fermeture heuristique, navigation clavier) | **Idée transposable** | Code réparti entre le clone (AGPL-3.0 : `slash_command.dart`, `slash_menu_items_builder.dart`) et l'éditeur dual AGPL/MPL (`selection_menu_widget.dart`). Même en MPL, il faudrait un portage Dart→TS complet ; les mécaniques (l.3.1-3.4) se réimplémentent proprement dans CodeMirror/CM6. |
| Menu slash — algorithme de filtrage et d'auto-fermeture (`keyword.contains`, `maxKeywordLength + 2`, tolérance `_searchCounter`) | **Code directement réutilisable (sous MPL-2.0)** | Fichier unique du dépôt appflowy-editor (`selection_menu_widget.dart`, l.326-355), dual-licencié : on choisit MPL-2.0, on garde l'en-tête et on publie les mods de ce fichier. Portage TS trivial (~30 lignes de logique). |
| Items du menu (catalogue de blocs + keywords) | **Idée transposable** | Les fichiers d'items (`slash_menu_items/*.dart`) sont dans le clone → AGPL-3.0. Mais ce sont des données déclaratives : recopier la *liste* (types, keywords, ordre) est un usage d'idée, pas de code protégé. |
| Barre d'outils flottante (positionnement au-dessus/dessous de la sélection, largeur adaptative 420/490/660, contrôleur global de dismiss) | **Idée transposable** | AGPL-3.0 (`desktop_floating_toolbar.dart`). Les règles de positionnement (l.68-93) sont quelques lignes de géométrie à re-écrire ; Obsidian/CM6 a déjà ses widgets `ViewPlugin` pour ça. |
| Poignées de bloc (+/…, Alt+clic, drag avec auto-scroll, mutex de popovers, animation courte) | **Idée transposable** | AGPL-3.0 (`actions/*.dart`). Comportements précieux et précisément décrits (4.1) ; l'implémentation CM6 passe par des `StateField`/decorations différentes. |
| Sous-menu « turn into » | **Idée transposable** | AGPL-3.0 (`option/turn_into_option_action.dart`). Le mécanisme « liste de conversions selon le bloc courant » est un pattern standard à réimplémenter. |
| Propriétés de page (champs cliquables, réordonnables, éditeur de champ) | **Idée transposable** | AGPL-3.0 (`row_property.dart`, `row_detail.dart`, `row_document.dart`). Le concept « métadonnées BDD rendues comme propriétés au-dessus d'un document » est la partie notional ; l'implémentation est fortement couplée aux Blocs/BDD AppFlowy. |
| Sélecteur de vues BDD (onglets + création par layout) | **Idée transposable** | AGPL-3.0 (`tab_bar_header.dart`). Motif UI banal (onglets) ; seul le mapping layout→vue est à reproduire. |
| Architecture Rust+FFI+protobuf, dispatch tokio, notifications push | **Bloqué (hors sujet stack)** | C/C++/Rust via FFI est possible dans Electron mais sans rapport avec un plugin Obsidian ; et tout ce code est AGPL-3.0. À retenir comme *inspiration d'architecture*, pas comme code. |
| Virtualisation du document (`ScrollablePositionedList` vendue) | **Bloqué (stack + déjà couvert)** | Dart/Flutter ; en CM6 la virtualisation est native (viewport → doc segments). Ne rien reprendre. |
| Modèle document incrémental « collab » (deltas, transactions, undo/redo) | **Idée transposable** | Crates Rust AGPL. Mais CM6 fournit déjà transactions + history ; le transférable est la *discipline* : toutes modifications d'un bloc = une transaction atomique avec `afterSelection` explicite (visible dans `slash_menu_widget.dart`, dépôt appflowy-editor, l.100-115). |

**Synthèse licence** : le clone racine est AGPL-3.0 intégral → **aucun fichier du clone ne peut être recopié** dans un plugin MIT. Seuls les deux dépôts séparés (`appflowy-editor`, `AppFlowy-plugins`) offrent une échappatoire : leur dual-licence permet de reprendre **certains fichiers** (menu de sélection, mécaniques d'éditeur) sous MPL-2.0, en conservant la mention de licence fichier par fichier et en publiant les modifications de ces fichiers. À vérifier au cas par cas avant toute reprise, car les fichiers dont AppFlowy a besoin (slash menu custom, toolbar custom) vivent précisément **dans le clone AGPL**, pas dans l'éditeur.

---

## À retenir pour le plugin Obsidian-Notion

- **Menu slash plat + filtrage par keywords** plutôt que catégories : une liste ordonnée d'items déclaratifs `{ nom, keywords[], icône, handler }`, filtrage par sous-chaîne insensible à la casse sur `keywords + nom`, auto-fermeture quand la saisie dépasse le mot-clé compatible le plus long (+2 de tolérance) — mécanique simple, prouvée en production, portable en TS.
- **Filtrage contextuel par whitelist de types de blocs** (et de leurs ancêtres) : décider dans quels blocs « / » ouvre le menu évite les faux positifs ; AppFlowy l'implémente en une liste blanche + remontée récursive au parent.
- **Les rituels d'UX qui font le « feel » Notion** : le « + » insère un paragraphe et ouvre le slash automatiquement, Alt+clic insère au-dessus ; le « … » est à la fois menu d'actions et poignée de drag avec auto-scroll aux bords ; un seul sous-popover à la fois ; animations courtes standardisées ; le caret survit à tous les overlays (`keepFocus`).
- **Pas de « turn into » dans le slash** : chaque variante est une entrée distincte ; le « turn into » vit dans le menu du bloc — split logique à reprendre tel quel.
- **Licence : zéro copie depuis le cœur AGPL-3.0** ; seuls les fichiers des dépôts `appflowy-editor` / `AppFlowy-plugins` (dual AGPL **ou** MPL-2.0) sont reprenables, sous MPL-2.0 et fichier par fichier — sinon, tout est à réimplémenter à partir des mécaniques décrites ici (usage libre des idées).

---

## Vérification de fin

- `wc -l` du rapport : voir commande exécutée après rédaction (résultat reporté dans la réponse de session).
- Chemins de fichiers cités : ≈ 40 (hors URLs de licences distantes), répartis sur toutes les sections ; chaque affirmation importante est adossée à au moins un chemin, et les négations (pas de « récents », pas de virtualisation hors `ScrollablePositionedList`, licences internes vides) à deux preuves indépendantes.
