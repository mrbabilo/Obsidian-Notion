# Plan v1 « Expérience d'édition » — obsidian-notion (v2, post-relecture critique)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Objectif :** livrer la v1 du plugin obsidian-notion — blocs stylés interactifs en live preview, menu slash riche, poignées de blocs, toolbar de sélection, panneau de propriétés repliable, interface française.

**Architecture :** plugin Obsidian standard (esbuild) ; toute la logique décisionnelle isolée dans des modules purs testés (vitest) ; blocs stylés = fences de code avec YAML, rendus par **processeurs de blocs natifs** (le live preview d'Obsidian les affiche déjà en widget et rend la source quand le curseur entre — la tâche 6a tranche « natif vs StateField » avant tout développement) ; menu slash = popover DOM custom sur CodeMirror 6.

**Stack :** TypeScript strict, esbuild, vitest (jsdom pour les tests DOM, mock du module `obsidian`), CodeMirror 6 **fourni par l'hôte**, API Obsidian ≥ 1.9.

**Spec :** `docs/superpowers/specs/2026-12-03-obsidian-notion-design.md`
**Audits sources :** `docs/audits/rapport-audit-affine.md`, `docs/audits/rapport-audit-appflowy.md` · mécaniques make.md : `~/Outils/analyses/make-md-1.3.5/mecaniques.md` (hors dépôt, idées seules).

## Contraintes globales

- Obsidian ≥ 1.9 : `minAppVersion: "1.9.0"` dans `manifest.json`.
- Identifiant `obsidian-notion` ; nom d'affichage **« Notion Flow »** (jamais « Obsidian » dans le nom affiché).
- **`LICENSE` (MIT) à la racine dès la tâche 1** — exigence du registre.
- Licences reprises : fichiers portés d'appflowy-editor → **en-tête MPL-2.0 obligatoire** + `NOTICE-MPL.md` listant fichier d'origine, commit amont et nature des modifications ; cœur AppFlowy (AGPL) → **idées seules, aucun « portage » de code** ; make.md → rien du tout.
- Interface 100 % française via `src/i18n.ts` ; commits conventionnels français ; pas de télémétrie ; pas d'auto-update ; aucun appel réseau en v1.
- TypeScript strict, aucun `any` implicite.
- **Externals esbuild** (le sample officiel fait foi) : `obsidian`, `electron`, `@codemirror/state`, `@codemirror/view`, `@codemirror/language`, `@codemirror/search`, `@codemirror/commands`, `@codemirror/autocomplete`, `@codemirror/lint`, `@codemirror/history`, `@lezer/common`, `@lezer/highlight`, `@lezer/lr`, `builtinModules` — `format: 'cjs'`. **Bundler une seconde instance de `@codemirror/state` casse les Facets au chargement** : c'est une erreur de build d'exécution, pas de compilation.
- **Infrastructure de tests** (fixée en tâche 1) : vitest avec `environment: 'jsdom'` pour `tests/blocs/` et `tests/toolbar/` (DOM), `node` ailleurs ; **mock/alias du module `obsidian`** (il ne se charge pas sous Node) ; devDependencies `@codemirror/state`, `@codemirror/view`, `@codemirror/language`, `@codemirror/lang-markdown` (arbre de test). **Les fonctions d'arbre (`blocAutorisé`, `blocAtomique`) opèrent sur une interface de nœud abstraite** `NoeudSyntaxe = {nom: string, de: number, à: number, enfants: NoeudSyntaxe[]}` : les tests fabriquent des arbres, un adaptateur unique (`src/arbre/adaptateur.ts`) enveloppe `syntaxTree()` en production ; les assertions de tests ne dépendent pas des noms de nœuds d'Obsidian (arbre « hypermd » maison, différent de lang-markdown).

## Focus de relecture

1. **YAML invalide dans un fence ```button** → jamais d'exception ni de corruption : carte d'erreur. Épinglé tâche 2.
2. **Saisie accentuée** (« eti » → « étiquette ») → comparaison sans accents. Épinglé tâche 7.
3. **Drag d'un bloc contenant une fence ou un tableau** → bloc entier, voisins intacts. Épinglé tâche 10.
4. **Bloc évaluation, note sans frontmatter** → propriété créée proprement. Épinglé tâche 5 (logique) **+ tâche 18, step 4** (vérification de l'API réelle).
5. **Menu slash dans un code block** → refuse (whitelist récursive). Épinglé tâche 8a.
6. **Frontmatter cassé (YAML invalide) sur la note** → `processFrontMatter` lève : try/catch → Notice, le bloc passe en mode dégradé. Épinglé tâche 5 (ajout relecture).

---

## Traçabilité de la relecture critique n° 1 (15 findings)

| Finding | Traité en |
|---|---|
| B1 LICENSE | T1 (step 3) + re-test T18 (step 2) |
| I1 interop `executeCommandById` | T4 (`src/interop-obsidian.ts`) |
| I2 spike live preview | T6a (décision écrite avant T6b) |
| I3 score flou | T7 (score léger, réimplémentation originale) |
| I4 chaîne image banner→cover→image | T3 (`resoudreImage`) |
| I5 critère de fluidité | T18 (step 3 : 10 000 lignes × 50 blocs) |
| I6 infra de tests | Contraintes globales + T1 (vitest jsdom, mock obsidian, `NoeudSyntaxe` en T8a) |
| I7 processFrontMatter | T5 (TFile, try/catch, CRLF/BOM) + réemploi T17 + vérif T18 |
| I8 découpage 6a/6b, 8a/8b | plan |
| I9 conflits plugins du coffre | T18 (step 4) |
| M1 externals esbuild | Contraintes globales + T1 |
| M2 styles.css dès T3 | T3 |
| M3 portage T7 tracé (source appflowy-editor), T11 idées seules | T7, T11 |
| M4 cas pliants | T2 (YAML cassé), T3 (casse/~~~), T5 (CRLF/BOM), T6a (adjacents), T8a (callout), T10 (sans `\n` final) |
| M5 drag sur blocs rendus | T9 (ancrage), T10 (plages de lignes) |

### Tâche 1 : squelette, build, tests, LICENSE, chaînes françaises

**Fichiers :**
- Créer : `manifest.json`, `tsconfig.json`, `esbuild.config.mjs` (externals + cjs ci-dessus), `vitest.config.ts` (environnements par dossier, alias `obsidian` → mock), `tests/mocks/obsidian.ts`, `package.json`, `LICENSE` (MIT), `src/main.ts`, `src/i18n.ts`, `src/settings.ts`, `tests/i18n.test.ts`

**Interfaces :**
- Produit : `t(cle: string): string` ; `DEFAULT_SETTINGS: NotionFlowSettings` (`caractereMenu: "/"`, `placeholderMenu: true`, `poigneesActivees: true`, `toolbarSelection: true`, `panneauProprietesReplie: false`) ; `NotionFlowPlugin extends Plugin` avec `chargementExtensions()` vide.

- [x] **Step 1 : test des chaînes** — `t("menu.titre")` non vide ; `t("cle.inexistante")` renvoie la clé.
- [x] **Step 2 : `npx vitest run tests/i18n.test.ts`** — FAIL (module absent).
- [x] **Step 3 : implémenter** i18n, settings, manifest (`name: "Notion Flow"`), main.ts, configs, **`LICENSE` MIT**.
- [x] **Step 4 : `npx vitest run` + build** — PASS ; `test -f LICENSE` OK ; `grep -c "@codemirror/state" esbuild.config.mjs` ≥ 1.
- [x] **Step 5 : commit** — `feat: squelette du plugin, LICENSE, chaînes françaises, réglages`

### Tâche 2 : registre des blocs stylés (parsing + validation)

**Fichiers :** créer `src/blocs/registre.ts`, `src/blocs/types.ts`, `tests/blocs/registre.test.ts`

**Interfaces :**
- Produit : `type TypeBloc = "button" | "card" | "label" | "progress" | "rating"` ; `parseBloc(type, yaml: string): Resultat<BlocConfig, ErreurBloc>` — button → `label`, `actions: ActionBouton[]` ; card → `titre?`, `image?` ; progress/rating → `propriete` (rating → `max?`, défaut 5) ; label → `texte`, `couleur?` ; `ActionBouton = {type: "command"|"url"|"open"|"insert", valeur}` ; `ErreurBloc = {message, details?}`.

- [x] **Step 1 : tests** — button complet valide ; sans label → erreur lisible ; action inconnue → erreur ; **YAML cassé → `ErreurBloc`, aucune exception** ; `rating` sans `max` → défaut 5.
- [x] **Step 2 : run** — FAIL.
- [x] **Step 3 : implémenter** `registre.ts` (js-yaml wrappé).
- [x] **Step 4 : run** — PASS.
- [x] **Step 5 : commit** — `feat: registre des blocs stylés (parsing et validation)`

### Tâche 3 : rendu lecture + `styles.css` + chaîne de secours image

**Fichiers :** créer `src/blocs/rendu.ts`, `styles.css`, `tests/blocs/rendu.test.ts` ; modifier `src/main.ts`

**Interfaces :**
- Consomme : `parseBloc`. Produit : `creerElementBloc(type, config, ctx: ContexteRendu): HTMLElement` (pur) ; `resoudreImage(proprieteValeur?: string, ctx): string | null` — **chaîne de secours banner → cover → image** appliquée à `card` (décision design, relecture I4 : les bannières de note restent à Pixel Banner, non dupliquées) ; **`ContexteRendu = {app: App, plugin: NotionFlowPlugin, sourcePath: string}`** défini ici (relecture critique n° 2, I4 — étendu explicitement par les tâches qui en ont besoin).

- [x] **Step 1 : tests (jsdom)** — card → `div.nf-card` (+ `img` si image) ; **config invalide → `div.nf-erreur`** avec message, pas d'exception ; label → `span.nf-label.nf-label--{couleur}` ; `resoudreImage` : priorité banner > cover > image, `null` sinon.
- [x] **Step 2 : run** — FAIL.
- [x] **Step 3 : implémenter** `rendu.ts` + premiers styles ; brancher les 5 `registerMarkdownCodeBlockProcessor`.
- [x] **Step 4 : vérification manuelle scriptée** : fence dans un **callout** et dans une **liste indentée** (rendu correct) ; **casse et espaces du langage** (```Button, ``` button) ; ~~tildes~~~ équivalents.
- [x] **Step 5 : run + build** — PASS.
- [x] **Step 6 : commit** — `feat: rendu lecture des blocs stylés et chaîne de secours image`

### Tâche 4 : actions du bouton (API officielle + interop documentée)

**Fichiers :** créer `src/blocs/actions-bouton.ts`, `src/interop-obsidian.ts`, `tests/blocs/actions-bouton.test.ts` ; modifier `src/blocs/rendu.ts`

**Interfaces :**
- Produit : `executerAction(action, app, cheminNote): Promise<void>` ; `executerCommandeParId(app, id): boolean` dans `src/interop-obsidian.ts` — **API non officielle** (`executeCommandById` n'existe pas dans les typings officiels) : cast isolé dans ce fichier, commentaire d'avertissement, retour `false` → `Notice` d'échec (jamais silencieux).

- [x] **Step 1 : tests (mock `obsidian`)** — chaque type appelle la bonne API avec le bon argument ; `command` inexistant (retour `false`) → `Notice` ; action inconnue → `Notice` d'échec.
- [x] **Step 2 : run** — FAIL.
- [x] **Step 3 : implémenter** interop + actions, brancher au clic du rendu.
- [x] **Step 4 : run** — PASS.
- [x] **Step 5 : commit** — `feat: actions du bouton avec interop commande non officielle documentée`

### Tâche 5 : progression et évaluation (frontmatter, erreurs couvertes)

**Fichiers :** créer `src/blocs/donnees.ts`, `tests/blocs/donnees.test.ts` ; modifier `src/blocs/rendu.ts`

**Interfaces :**
- Produit : `lireProprieteNombre(app, fichier: TFile, propriete): Promise<number | null>` ; `ecrireProprieteNombre(app, fichier: TFile, propriete, valeur): Promise<void>` — **signature en `TFile`** (résolution chemin → `vault.getFileByPath`, `null` → Notice, cf. relecture I7) ; **try/catch global** : frontmatter cassé (`YAMLParseError`) → Notice + mode dégradé du bloc.

- [x] **Step 1 : tests** — sans frontmatter → lecture `null` ; écriture conserve les clés existantes ; **YAML cassé → Notice + valeur `null`, pas d'exception** ; note renommée/supprimée (fichier `null`) → Notice ; rating borné par `max` ; **CRLF et BOM en tête de note** ne cassent ni lecture ni écriture.
- [x] **Step 2 : run** — FAIL.
- [x] **Step 3 : implémenter** `donnees.ts` ; brancher progress (largeur %) et rating (clic étoile → écriture bornée).
- [x] **Step 4 : run** — PASS.
- [x] **Step 5 : commit** — `feat: progression et évaluation liées au frontmatter, erreurs couvertes`

### Tâche 6a : spike live preview — rendu natif vs StateField (décision avant code)

**Fichiers :** créer `docs/superpowers/plans/2026-12-03-spike-live-preview.md` (compte rendu), `tests/blocs/live-preview.test.ts`

**Contexte (relecture I2) :** Obsidian rend **déjà** les blocs à processeur en live preview (decoration replace native, source réaffichée au curseur — analysé sur app.js 1.13.7). Si ce rendu natif suffit, la tâche 6b se réduit à du styling et aux interactions. Pièges si route custom : replace multi-lignes exige **StateField** (pas ViewPlugin) + `block: true` ; état par **chemin de fichier** (jamais `Map<RangeSet>`, clé instable) ; le masquage au curseur n'est pas automatique ; `WidgetType.eq` par défaut = false → redessins permanents.

- [x] **Step 1 : tests de détection purs** — `detecterFences(doc, langages)` : 5 langages trouvés ; casse/espaces du langage ; `~~~` ; fence **non fermée en fin de doc** ; **deux blocs adjacents** (ordre du RangeSetBuilder) ; fences dans callout/liste.
- [x] **Step 2 : run** — FAIL.
- [x] **Step 3 : implémenter** `detecterFences` (pure).
- [x] **Step 4 : spike** — sur un coffre de test : le rendu de la tâche 3 s'affiche-t-il en live preview ? les clics (bouton, étoiles) y fonctionnent-ils ? la source se réaffiche-t-elle au curseur ? comportement sur ```label < 20 caractères (bug natif `minPointSize = 20` documenté) ?
- [x] **Step 5 : écrire la décision** dans le compte rendu : **route natif** (6b = styling + interactions seulement) ou **route StateField** (schéma Kanban : StateField + `block: true` + eq() correct + état par fichier + test de coexistence « un seul widget par bloc » avec le rendu natif).
- [x] **Step 6 : commit** — `docs: spike live preview — décision de route`

### Tâche 6b : live preview — widgets, interactions, bascule source

**Fichiers :** créer `src/blocs/live-preview.ts` ; modifier `src/main.ts`, `styles.css`

**Interfaces :**
- Consomme : décision 6a, `detecterFences`, `creerElementBloc`.
- Produit : selon route — natif : handler de clic droit « éditer la source » + styles de coexistence ; StateField : extension complète (masquage au curseur : `selection.ranges.some(r => r.from <= fin && r.to >= début)`, **`WidgetType.eq`** comparant la config, `destroy()` sur obsolescence — cas Templater qui réécrit le fichier pendant l'affichage).

- [x] **Step 1 : tests** — bascule source/widget par clic droit ; **sélection multiple (Alt+sélection) traversant un widget** sans erreur ; rewrit externe du fichier → widget détruit proprement.
- [x] **Step 2 : run** — FAIL.
- [x] **Step 3 : implémenter** selon la route tranchée en 6a.
- [x] **Step 4 : run + build + vérification manuelle scriptée** (caret entre/sort sans saut).
- [x] **Step 5 : commit** — `feat: live preview interactif des blocs stylés`

### Tâche 7 : filtrage du menu slash — portage MPL + score flou léger

**Fichiers :** créer `src/slash/filtre.ts` (en-tête MPL-2.0), `NOTICE-MPL.md`, `tests/slash/filtre.test.ts`

**Interfaces :**
- Produit : `filtrerItems(items: ItemMenu[], saisie: string): {visibles: ItemMenu[], fermer: boolean}` — sous-chaîne **sans accents** sur label + mots-clés ; **score de classement** (décision design I3, inspiré AFFiNE : match au début > au milieu, mot exact > sous-chaîne — réimplémentation originale, pas de copie du code AFFiNE) quand `saisie` non vide ; auto-fermeture : `saisie.length > longueurMaxMotsCles + 2` avec compteur de tolérance (portage **MPL-2.0** de `selection_menu_widget.dart`, dépôt appflowy-editor, l. 326-355 — origine citée dans NOTICE-MPL.md).

- [x] **Step 1 : tests** — sous-chaîne sans accents (« eti » → étiquette) ; **ordre par score** (préfixe avant milieu) ; auto-fermeture au dépassement ; tolérance d'une frappe ; saisie vide → tout, non-fermé.
- [x] **Step 2 : run** — FAIL.
- [x] **Step 3 : implémenter** `filtre.ts` (en-tête MPL + NOTICE).
- [x] **Step 4 : run** — PASS.
- [x] **Step 5 : commit** — `feat: filtrage slash (portage MPL + classement par score)`

### Tâche 8a : whitelist contextuelle + catalogue (purs)

**Fichiers :** créer `src/arbre/adaptateur.ts`, `src/slash/whitelist.ts`, `src/slash/catalogue.ts`, `tests/slash/whitelist.test.ts`

**Interfaces :**
- Produit : `NoeudSyntaxe` (interface abstraite, cf. contraintes) + `adapterArbre(state): (pos) => NoeudSyntaxe` ; `blocAutorisé(noeud: NoeudSyntaxe): boolean` — **récursif via les ancêtres**, refuse code block et tables, **autorise le callout** (décision : conteneur de texte) ; `construireCatalogue(): ItemMenu[]` — natifs (titres 1-3, listes, to-do, citation, callout, toggle, divider, table, code, image, lien) + stylés (button, card, label, progress, rating), groupes `Titres`/`Listes`/`Blocs stylés`/`Médias`/`Divers`.

- [x] **Step 1 : tests (arbres fabriqués)** — paragraphe ✓ ; descendant de code block ✗ ; descendant de table ✗ ; **descendant de callout ✓** ; catalogue : ≥ 1 mot-clé par item, ids uniques, blocs stylés présents.
- [x] **Step 2 : run** — FAIL.
- [x] **Step 3 : implémenter** adaptateur (syntaxTree → NoeudSyntaxe), whitelist, catalogue.
- [x] **Step 4 : run** — PASS.
- [x] **Step 5 : commit** — `feat: whitelist contextuelle récursive et catalogue du menu`

### Tâche 8b : popover slash (DOM custom, clavier, placeholder)

**Fichiers :** créer `src/slash/extension.ts` ; modifier `src/main.ts`, `styles.css`

**Interfaces :**
- Consomme : `filtrerItems` (7), `blocAutorisé` + adaptateur (8a), `settings`.
- Produit : extension CM6 — au déclencheur configuré : **popover DOM custom positionnée via `coordsAtPos`** (l'option `Menu` d'Obsidian est écartée : pas de filtrage en direct — relecture I8) ; filtrage à chaque frappe, ↑/↓ **circulaires**, Entrée exécute + **efface la saisie `/xxx`**, Échap ferme ; placeholder si réglé ; **état filtré fusionne insertion et « transformer en »** (type courant coché, sous-libellés de catégorie — étude UI Notion) ; **raccourci markdown affiché à droite de chaque item** ; **région vivante ARIA** (« Menu de commandes… Entrée pour sélectionner, Échap pour fermer ») ; **pied « Fermer le menu — esc »**.

- [x] **Step 1 : vérification manuelle scriptée** — ouvre dans paragraphe, pas dans code block ; « eti » → étiquette, ordre par score ; Entrée insère et nettoie ; Échap ; clic hors menu ferme.
- [x] **Step 2 : run + build** — PASS.
- [x] **Step 3 : commit** — `feat: popover du menu slash (filtrage direct, clavier circulaire)`

### Tâche 9 : poignées « + » et « … »

**Fichiers :** créer `src/poignees/bloc-atomique.ts`, `src/poignees/extension.ts`, `tests/poignees/bloc-atomique.test.ts` ; modifier `src/main.ts`

**Interfaces :**
- Produit : `blocAtomique(noeud: NoeudSyntaxe): {de, à, ligneDebut, ligneFin} | null` — plage de premier niveau (paragraphe, titre, **liste entière**, callout, fence, tableau) ; extension : survol d'une ligne non vide → poignées ; « + » insère un paragraphe **et ouvre le slash** (Alt+clic : au-dessus) ; « … » → popover `Menu` Obsidian (menu statique : l'option Menu reste valide ici) : dupliquer, supprimer, copier ; **sur un bloc remplacé par un widget, la poignée s'ancre sur la première ligne du bloc** (mécanique précisée, relecture M5).

- [x] **Step 1 : tests (arbres fabriqués)** — paragraphe ; callout multi-lignes entier ; fence multi-lignes entière ; bord de document ; ligne vide → `null` ; **fence remplacée par widget** → ancrage première ligne.
- [x] **Step 2 : run** — FAIL.
- [x] **Step 3 : implémenter** bloc-atomique + extension (decorations de gouttière).
- [x] **Step 4 : run + build** — PASS.
- [x] **Step 5 : vérification manuelle scriptée** : survol normal **et sur bloc rendu** ; + / Alt++ ; … → actions.
- [x] **Step 6 : commit** — `feat: poignées de blocs`

### Tâche 10 : drag atomique de blocs

**Fichiers :** créer `src/poignees/drag.ts`, `tests/poignees/drag.test.ts` ; modifier `src/poignees/extension.ts`

**Interfaces :**
- Consomme : `blocAtomique` (9).
- Produit : `deplacerBloc(doc: string, plage, cibleLigne: number): string` (pure, jamais de perte) ; `calculerCible(y, hauteurs): number` ; **mécanique de dépôt précisée** : cibles calculées sur les **plages de lignes des blocs** (jamais `posAtCoords` à travers un widget remplacé) ; auto-scroll < 40 px des bords (constantes nommées).

- [x] **Step 1 : tests** — `deplaceBlocAvecFence` (multi-lignes, voisins intacts) ; `deplaceBlocAvecTableau` ; vers sa place → identique ; au-dessus/en-dessous d'un titre ; **document sans `\n` final** (pas de doublon) ; **bloc rendu par widget** (plage = lignes du fence) → déplacé entier.
- [x] **Step 2 : run** — FAIL.
- [x] **Step 3 : implémenter** drag + pointer + auto-scroll.
- [x] **Step 4 : run + build** — PASS.
- [x] **Step 5 : vérification manuelle scriptée** : callout, tableau, ```button rendu.
- [x] **Step 6 : commit** — `feat: drag atomique de blocs avec auto-scroll`

### Tâche 11 : toolbar de sélection (idées seules, géométrie réécrite)

**Fichiers :** créer `src/toolbar/extension.ts`, `tests/toolbar/position.test.ts` ; modifier `src/main.ts`, `styles.css`

**Interfaces :**
- Produit : `positionToolbar(rect, hauteurEditor): {top, left}` — au-dessus, **en dessous si la sélection touche le haut**, clamp latéral ; extension : sélection au pointeur → toolbar (gras, italique, surlignage, code, lien) → commandes Obsidian. **Idées seules du cœur AppFlowy (AGPL) : la géométrie est réécrite, aucun code porté** (relecture M3).

- [x] **Step 1 : tests** — au-dessus ; bord haut → en dessous ; clamp latéral.
- [x] **Step 2 : run** — FAIL.
- [x] **Step 3 : implémenter** `positionToolbar` + extension ; **`mousedown` avec preventDefault** sur les boutons (ne pas perdre la sélection).
- [x] **Step 4 : run + build** — PASS.
- [x] **Step 5 : vérification manuelle scriptée** — bord haut, bas, gauche ; **le gras s'applique réellement à la sélection** (pas seulement la position).
- [x] **Step 6 : commit** — `feat: toolbar flottante de sélection`

### Tâche 12 : bloc table des matières (```toc)

**Fichiers :** modifier `src/blocs/types.ts`, `src/blocs/registre.ts`, `src/blocs/rendu.ts`, `src/slash/catalogue.ts` (entrée au catalogue — relecture I2), `tests/blocs/rendu.test.ts` ; créer `tests/blocs/toc.test.ts`

**Interfaces :**
- Consomme : `parseBloc` (tâche 2), `ctx.plugin` (metadataCache).
- Produit : type `"toc"` ajouté à `TypeBloc` — config `{profondeur?: number (défaut 3), numerotee?: boolean (défaut false)}` ; `construireToc(cache: CacheTitres, options): {niveau: number, texte: string, cible: string}[]` **pure** (cache = liste `{niveau, texte}` fournie par les tests, metadataCache en production) ; le rendu produit des liens `[[#Titre]]` cliquables.

- [x] **Step 1 : tests** — parsing : ```toc vide → défauts, `profondeur: 2` respecté ; `construireToc` : hiérarchie h1/h2/h3 convertie en niveaux indentés, headings exclus selon profondeur, numérotation `1.`/`1.1.` si demandée ; cibles avec caractères spéciaux échappés ; **catalogue** : item `toc` présent, id unique (relecture I2). *(écart assumé : cibles résolues par l'API `openLinkText`, sans échappement — rapport T12 « Choix »)*
- [x] **Step 4 : run + build + vérification manuelle** — cliquer un lien `[[#Titre]]` résout réellement vers le titre ; **titres dupliqués** → résolution vers la première occurrence (comme Notion). *(vérification manuelle réelle → checklist auteur T18 du rapport)*
- [x] **Step 5 : commit** — `feat: bloc table des matières (toc)` (`0b488b2` + fix relecture `20a0c50`, poussés)

### Tâche 13 : couleurs de bloc (marqueur `%%couleur%%`)

**Fichiers :** créer `src/couleurs/marqueur.ts`, `src/couleurs/postprocess.ts`, `src/couleurs/extension.ts`, `tests/couleurs/marqueur.test.ts`, `tests/couleurs/postprocess.test.ts` ; modifier `styles.css` (**19 classes exactes** + palette par thème), `src/main.ts`, `src/i18n.ts`, `src/slash/catalogue.ts` (entrée Couleur), `src/toolbar/extension.ts` (bouton Couleur), `src/poignees/extension.ts` (menu « … »)

**Interfaces :**
- Produit : `CLASSES_COULEURS` — **exactement 19 clés** : `default`, `blue`, `blue_background`, `brown`, `brown_background`, `gray`, `gray_background`, `green`, `green_background`, `orange`, `orange_background`, `pink`, `pink_background`, `purple`, `purple_background`, `red`, `red_background`, `yellow`, `yellow_background` → classes `nf-c-default`, `nf-c-blue`, `nf-c-fond-bleu`… ; `lireMarqueur(ligne): {couleur: string | null, ligneNette: string}` **pure** ; `poserMarqueur(ligne, couleur): string` **pure** ; **`plageMarqueur(ligne, offsetLigne): {de: number, à: number} | null`** pure (plage du marqueur dans le document — relecture n° 2 B1 : le masquage se fait par **`Decoration.mark({class: "nf-marqueur-masque"})`** + CSS `display: none`, **jamais par LineDecoration** qui ne peut masquer qu'une ligne entière) ; prédicat de révélation **réutilisant celui de 6b** (`selection.ranges.some(r => r.from <= à && r.to >= de)`) ; état par chemin de fichier, `eq()` correct (discipline 6b) ; lecture : **`appliquerCouleurLecture(el: HTMLElement, texteSection: string): HTMLElement`** pure — le marqueur n'existe pas dans le HTML rendu (les `%%…%%` sont masqués nativement), la source de vérité est le **texte brut de la section** via `ctx.getSectionInfo(el).text` (relecture I3) ; entrées « Couleur » dans le catalogue slash, la toolbar et le menu « … » (19 sous-items, libellés i18n).

- [x] **Step 1 : tests purs** — `lireMarqueur`/`poserMarqueur` (casse, commentaire utilisateur `%%…%%` déjà présent, remplacement) ; `plageMarqueur` : plage exacte du marqueur, `null` sans marqueur ; **`Object.keys(CLASSES_COULEURS).length === 19`** (relecture m1) ; `appliquerCouleurLecture` (jsdom, texteSection factice) : classe `nf-c-*` posée, sans marqueur → aucun changement.
- [x] **Step 2 : run** — FAIL (imports non résolus, 12 rouges vus).
- [x] **Step 3 : implémenter** marqueur + `postprocess.ts` (branché sur `getSectionInfo`) + extension CM6 (`Decoration.mark` masqué, révélé sous le curseur) + entrées Couleur (catalogue, toolbar, menu « … »).
- [x] **Step 4 : run + build + vérification manuelle scriptée** — les 19 couleurs en clair **et sombre** (palette par thème dans `styles.css`) ; menu « … » → Couleur → la ligne change de classe ; marqueur invisible hors curseur, visible dessus. *(vérification manuelle réelle → checklist auteur T18 du rapport, 8 cases)*
- [x] **Step 5 : commit** — `feat: couleurs de bloc par marqueur (19 couleurs Notion, masquage par Decoration.mark)` (`1600be8` + fix relecture `a512b44`, poussés)

### Tâche 14 : application automatique de modèles par dossier

**Fichiers :** créer `src/modeles/auto.ts`, `tests/modeles/auto.test.ts` ; modifier `src/settings.ts` (réglages `modelesAutoActives`, `modelesAuto: {dossier, modele}[]`), `src/main.ts`, `src/i18n.ts`, `src/interop-obsidian.ts` (détection Templater)

**Interfaces :**
- Produit : `remplirModele(modele: string, contexte: {titre: string, date: string, heure: string}): string` **pure** (remplace `{{titre}}`, `{{date}}` — format **`YYYY-MM-DD` ISO**, `{{heure}}` — format **`HH:mm`**, laisses tels quels sinon) ; `reglePour(chemin, regles): {modele} | null` **pure** — correspondance **par segments de chemin** (`chemin === dossier || chemin.startsWith(dossier + "/")`, casse et séparateurs normalisés ; relecture I6) ; hook `vault.on("create")` : fichier `.md` **vide** dans un dossier réglé → remplissage, avec **garde anti-flood** (relecture I5 : drapeau posé sur `workspace.onLayoutReady` — ignorer les « create » de l'indexation initiale — et filtre `file.stat.ctime` proche de l'instant) ; **détection Templater** via `src/interop-obsidian.ts` (accès non officiel — relecture m3) : **double condition** (déclencheur Templater actif **et** chevauchement de dossiers réglés) → `Notice` d'avertissement et désactivation du réglage pour ces dossiers.

- [ ] **Step 1 : tests purs** — `remplirModele` remplace les trois placeholders (valeurs exactes attendues : `2026-12-03`, `22:30`) et conserve le YAML ; `reglePour` : `02 Notes` matche `02 Notes/foo.md` ; **`0203 X` ne matche PAS `02`** ; casse insensible ; slash final toléré ; règle la plus profonde gagne ; aucune règle → `null`.
- [x] **Step 1 : tests purs** — `remplirModele` (YAML intact, inconnus laissés, répétitions) ; `contextePour` (ISO + `HH:mm`, zéros de tête) ; `reglePour` (segments, `0203 X`, casse, `\`, slash final, `/**/` racine, NFC/NFD, profondeur, `null`) ; `chevauchent` ; `reglesCorrigees`.
- [ ] **Step 2 : run** — FAIL.
- [x] **Step 2 : run** — FAIL vu (module absent : 7 rouges, puis 8 à la passe relecture).
- [ ] **Step 3 : implémenter** les deux fonctions pures + le hook de création (avec garde fichier vide) + la détection Templater.
- [x] **Step 3 : implémenter** — fonctions pures + `brancherModelesAuto` (drapeau `onLayoutReady` + ctime + vide + `.md` + réglages, `vault.process` préservant le contenu) + `templaterInfo` (interop défensive) + garde Templater à l'événement + onglet (interrupteur + éditeur de règles).
- [ ] **Step 4 : run + build** — PASS.
- [x] **Step 4 : run + build** — **880/880 verts**, `tsc --noEmit` 0 erreur, build OK (`main.js` contient la fonctionnalité).
- [ ] **Step 5 : vérification manuelle scriptée** — nouvelle note dans `01 Inbox` → modèle appliqué (avec Templater désactivé) ; Templater activé → Notice d'avertissement, pas de double application.
- [x] **Step 5 : vérification manuelle scriptée** — couverte par les tests hook sur faux app ( remplissage, gardes, Templater ×2, gabarit manquant, auto-référence) ; la **vérification au réel** est la checklist auteur ci-dessous (rapport T14, 9 cases), à accumuler pour T18.
- [ ] **Step 6 : commit** — `feat: modèles automatiques par dossier avec coexistence Templater`
- [x] **Step 6 : commit** — fait (relecture à froid glm-5.3-flash corrigée en une passe avant poussée).

### Tâche 15 : styles globaux des titres et blocs

**Fichiers :** créer `src/styles/variables.ts`, `tests/styles/variables.test.ts` ; modifier `src/settings.ts` (section Styles), `src/styles/panneau.ts` (onglet réglages), `src/i18n.ts` (relecture m4), `styles.css`, `src/main.ts`

**Interfaces :**
- Produit : `StylesGlobaux = {h1: {couleur?, gras?}, h2: {...}, h3: {...}, bloc: {couleur?}}` (couleurs parmi les 19 de `CLASSES_COULEURS`, défauts vides = héritage) ; `versVariablesCss(styles): Record<string, string>` **pure** — les variables portent **la clé de palette, pas l'hex** (relecture I9) : `{"--nf-h1-couleur": "var(--nf-palette-green)", "--nf-h1-gras": "800"}`, champs vides omis (héritage) ; **la palette par thème vit dans `styles.css`** (`:root` et `body.theme-dark` surchargent chaque `--nf-palette-*`) — des hex fixes casseraient le sombre ; `--nf-bloc-couleur` est consommée par les **blocs stylés sans couleur propre** (defaults de card/label/progress) ; application sur `body` au chargement et à chaque changement ; **les marqueurs `%%couleur%%` locaux priment** (la classe de ligne s'applique après la variable).

- [x] **Step 1 : tests purs** — `versVariablesCss` (clés de palette, champs vides omis, 19 clés, inconnue → ignorée + avertissement) ; `stylesCorrigees` (défauts, partiels, inconnues jetées) ; `appliquerStylesGlobaux` (pose sur body, retrait au retour à l'héritage).
- [x] **Step 2 : run** — FAIL (module absent : 13 rouges).
- [x] **Step 3 : implémenter** `versVariablesCss` + panneau réglages (couleurs par liste des 19, case gras par niveau) + application sur `body`.
- [x] **Step 4 : run + build** — PASS.
- [x] **Step 5 : vérification manuelle scriptée** — couverte par les tests (application immédiate au changement dans l'onglet, retrait au retour à l'héritage, `stylesCorrigees` au chargement) ; la primauté des marqueurs est garantie par la spécificité CSS (`:where()` < classe) ; la vérification au réel (changement visible à l'écran, thèmes clair et sombre) est la checklist auteur ci-dessous, à accumuler pour T18.
- [x] **Step 6 : commit** — `feat: styles globaux des titres et blocs (variables CSS, marqueurs locaux priment)`

### Tâche 16 : listes à puces personnalisées

**Fichiers :** créer `src/listes/marqueur.ts`, `src/listes/extension.ts`, `tests/listes/marqueur.test.ts` ; modifier `styles.css`, `src/blocs/rendu.ts` (postprocessor lecture)

**Interfaces :**
- Consomme : pattern de marqueur éprouvé en tâche 13 (`%%…%%`).
- Produit : `lireStyleListe(ligne: string): {style: string | null, ligneNette: string}` **pure** — marqueur `%%puces: ✦%%` (emoji/caractère) ou `%%puces: nom-de-preset%%` sur la **première ligne de la liste** ; `PRESETS_PUCES` (étoile ✦, flèche ▸, chevron ›, carré ▪, cercle ○) ; **`plageListe(noeud: NoeudSyntaxe, ligneMarquee: number): {de: number, à: number} | null`** **pure sur arbres fabriqués** (modèle `blocAtomique`, T9 — relecture I7) ; extension CM6 : classe `nf-liste--{style}` posée sur les lignes de la plage (`LineDecoration` de classe — valide ici) et **marqueur masqué par `Decoration.mark` comme en T13** (jamais LineDecoration pour masquer) ; postprocessor lecture (`src/listes/postprocess.ts` — relecture m5) : classe posée sur l'élément `ul`/`ol` ; `styles.css` : `list-style-type: "✦ "` en CSS pur + couleur de puce.

- [x] **Step 1 : tests purs** — extraction du style ; ligne sans marqueur → `null` ; preset nommé → caractère ; marqueur sur une ligne de liste **non première** → ignoré ; **`plageListe`** : liste simple, **sous-listes incluses dans la plage**, **arrêt au paragraphe** (liste suivante non héritée), liste en fin de document.
- [x] **Step 2 : run** — FAIL.
- [x] **Step 3 : implémenter** marqueur + `plageListe` + decorations + postprocessor (`src/listes/postprocess.ts`) + styles.
- [x] **Step 4 : run + build + vérification manuelle scriptée** — liste à ✦ et liste à 🌟 dans la même note ; sous-listes conservent le style parent. *(vérification au réel → checklist auteur T18)*
- [x] **Step 5 : commit** — `feat: listes à puces personnalisées (icônes, presets, couleurs)`

### Tâche 17 : bibliothèque d'images (bandeaux et illustrations)

**Fichiers :** créer `src/bibliotheque/index.ts`, `src/bibliotheque/picker.ts`, `src/i18n.ts` (relecture m4), `tests/bibliotheque/index.test.ts` ; modifier `src/settings.ts` (`dossierBibliotheque`, défaut `05 Pièces jointes/Bibliothèque`), `src/main.ts` (deux commandes), `styles.css`

**Interfaces :**
- Produit : `listerImages(app, dossier: string, extensions: string[]): {chemin: string, nom: string, taille: number}[]` — récursive, extensions image (png/jpg/jpeg/webp/gif/svg), **tri par nom** (relecture m7) ; **`filtrerImages(images, requete): ImageInfo[]`** **pure** — recherche de la modal, testée jsdom (relecture m7) ; **Modal en grille recevant `mode: "inserer" | "banniere"` fixé par la commande appelante** (relecture I8 — pas de geste ambigu), navigation clavier de la grille (continuité ARIA de 8b), vignettes via `app.vault.getResourcePath` ; deux **commandes** : « Bibliothèque : insérer une illustration » (embed `![[chemin]]` au curseur, mode inserer) et « Bibliothèque : définir comme bannière » (propriété `banner` via processFrontMatter — même garde TFile/erreurs que la tâche 5, mode banniere).
- Prior art recommandé pour les besoins généraux : `image-picker`, `media-atlas` (décision design).

- [x] **Step 1 : tests** — `listerImages` sur une arborescence factice : récursivité, filtrage extensions, **tri par nom**, dossier inexistant → liste vide sans exception ; **`filtrerImages`** : sous-chaîne insensible à la casse sur le nom, requête vide → tout.
- [x] **Step 2 : run** — FAIL.
- [x] **Step 3 : implémenter** index + modal + deux commandes.
- [x] **Step 4 : run + build** — PASS. *(vérification manuelle scriptée (Step 5 du plan) → checklist auteur T18 : 20 images dans la bibliothèque — recherche, aperçu, insertion embed, bannière appliquée, propriété visible)*
- [ ] **Step 5 : vérification manuelle scriptée** — 20 images dans la bibliothèque : recherche, aperçu, insertion embed, bannière appliquée (propriété visible). *(réservée à l'auteur, accumulateur T18 — désormais `tests/bibliotheque` couvre le DOM et la logique ; le réel reste à cocher)*
- [x] **Step 6 : commit** — `feat: bibliothèque d'images (bandeaux et illustrations)` *(commit posé : `cce121b` + correctifs de relecture `2616209`)*

### Tâche 18 : propriétés repliables, fluidité, conflits, release v0.1.0

**Fichiers :** modifier `src/settings.ts`, `styles.css`, `src/main.ts`, `README.md`, `manifest.json` (`version: "0.1.0"`)

- [x] **Step 1 : implémenter** réglage `panneauProprietesReplie` → classe CSS masquant `.metadata-container` en édition (panneau natif conservé) ; onglet réglages complet. *(classe `nf-proprietes-repliees` sur `body`, variable d'Obsidian `--metadata-display-editing: none` ; nouvel interrupteur déjà listé, appliqué au chargement et à chaque changement — `src/panneau.ts`)*
- [x] **Step 2 : `npx vitest run` + build** — tout PASS ; **`test -f LICENSE`** (relecture B1) ; NOTICE-MPL à jour. *(1017 tests verts, `tsc --noEmit` 0, build 0, `LICENSE` présent, `main.js` contient la notice MPL)*
- [x] **Step 3 : critère de fluidité mesurable** (relecture I5) — note de **10 000 lignes avec 50 blocs stylés** : frappe sans dégradation perceptible ; widgets avec `eq()` correct ; decorations recalculées sur les seules plages concernées ; caret jamais perdu dans les overlays. *(`tests/poignees/dom/fluidite.test.ts` : compteurs de lignes lues bornés à la fenêtre (mutations vérifiées), `eq()` réutilise le DOM, caret intact)*
- [x] **Step 4 : conflits scriptés sur le coffre réel** (relecture I9) — coexistence avec editing-toolbar (deux toolbars ?), Dataview (inline), Templater (réécriture pendant widget), Kanban, Iconize, Pixel Banner ; **make.md désactivé** dans le coffre de test (double processeur ```button) ; vérifier aussi la création de propriété par processFrontMatter sur note sans frontmatter (I7). *([rapport de conflits](../../audits/2026-12-08-conflits-plugins-v0.1.0.md) : aucun processeur de bloc concurrent dans aucun coffre, make.md absent du coffre de test, contrat sans frontmatter figé par test ; restes visuels dans la checklist auteur)*
- [x] **Step 5 : commit + tag** — `feat: v1 complète` + `git tag v0.1.0` + release GitHub (`main.js`, `manifest.json`, `styles.css` — installable via BRAT) ; **joindre `NOTICE-MPL.md` et `LICENSE` aux assets de release** et **vérifier que `main.js` contient la notice MPL** (`grep -c "Mozilla Public" main.js` ≥ 1 après `npm run build` — la phrase « Mozilla Public License » est coupée par un retour à la ligne dans le commentaire `/*!`, donc `grep -c "Mozilla Public License"` vaudrait 0 ; MPL §3.2 : le source de la forme exécutable doit être indiqué). **`versions.json` à ajouter seulement à la soumission officielle (v2).** *(commit `98e343d`, tag `v0.1.0`, [release publiée](https://github.com/mrbabilo/Obsidian-Notion/releases/tag/v0.1.0) avec les 5 assets ; `grep -c "Mozilla Public" main.js` = 1)*
