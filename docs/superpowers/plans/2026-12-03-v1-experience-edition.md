# Plan v1 « Expérience d'édition » — obsidian-notion

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Objectif :** livrer la v1 du plugin obsidian-notion — blocs stylés interactifs en live preview, menu slash riche, poignées de blocs, toolbar de sélection, panneau de propriétés repliable, interface française.

**Architecture :** plugin Obsidian standard (esbuild, pas de bundler exotique) ; **toute la logique décisionnelle est isolée dans des modules purs testés** (vitest) ; l'expérience d'édition est une couche d'extensions CodeMirror 6 ; les blocs stylés sont des fences de code avec YAML, rendus en widgets interactifs (pattern Kanban : decoration de remplacement, source rééditable à la demande).

**Stack :** TypeScript strict, esbuild, vitest, CodeMirror 6 (fourni par Obsidian), API Obsidian ≥ 1.9.

**Spec :** `docs/superpowers/specs/2026-12-03-obsidian-notion-design.md` (lire en premier : décisions, cartographies, licences).

## Contraintes globales

- Obsidian ≥ 1.9 : `minAppVersion: "1.9.0"` dans `manifest.json`.
- Identifiant `obsidian-notion` ; nom d'affichage **« Notion Flow »** (jamais « Obsidian » dans le nom affiché — politique du registre).
- Licence MIT (`LICENSE` à la racine) ; les fichiers portés d'appflowy-editor gardent leur **en-tête MPL-2.0** et sont listés dans le README (section déjà présente) ; aucun code AGPL (cœur AppFlowy) ni make.md ; pas de télémétrie ; pas d'auto-update.
- Interface 100 % française via `src/i18n.ts` (chaînes centralisées, `t(cle)`).
- Commits conventionnels en français (`feat:`, `test:`, `fix:`, `docs:`).
- Aucun appel réseau en v1 (hors manipulation de fichiers du coffre).
- TypeScript strict (`strict: true` dans tsconfig), aucun `any` implicite.

## Focus de relecture

Les cinq entrées qui plient un utilisateur réel, et la tâche qui les épingle :

1. **YAML invalide dans un fence ```button** → jamais d'exception ni de corruption : carte d'erreur lisible dans le rendu. Épinglé tâche 2 (test `parseBlocInvalide`).
2. **Saisie accentuée au menu slash** (« eta » doit trouver « étiquette ») → comparaison sans accents. Épinglé tâche 7 (test `sansAccents`).
3. **Drag d'un bloc contenant une fence ou un tableau** → les lignes voisines ne fusionnent jamais ; le bloc se déplace entier. Épinglé tâche 10 (tests `deplaceBlocAvecFence`, `deplaceBlocAvecTableau`).
4. **Bloc évaluation sur une note sans frontmatter** → la propriété est créée proprement, le reste du document intact. Épinglé tâche 5 (test `ecritProprieteSansFrontmatter`).
5. **Menu slash dans un bloc de code** → ne s'ouvre pas (whitelist récursive). Épinglé tâche 8 (test `blocCodeRefuse`).

---

### Tâche 1 : squelette du plugin, build, tests, chaînes françaises

**Fichiers :**
- Créer : `manifest.json`, `tsconfig.json`, `esbuild.config.mjs`, `vitest.config.ts`, `package.json`, `src/main.ts`, `src/i18n.ts`, `src/settings.ts`, `tests/i18n.test.ts`

**Interfaces :**
- Produit : `t(cle: string): string` (i18n), `DEFAULT_SETTINGS: NotionFlowSettings` (décisions v1 : `caractereMenu: "/"`, `placeholderMenu: true`, `poigneesActivees: true`, `toolbarSelection: true`, `panneauProprietesReplie: false`), classe `NotionFlowPlugin extends Plugin` avec `chargementExtensions()` vide (point d'accroche des tâches suivantes).

- [ ] **Step 1 : test des chaînes** — `tests/i18n.test.ts` : `t("menu.titre")` renvoie une chaîne française non vide ; `t("cle.inexistante")` renvoie la clé elle-même (jamais `undefined`).
- [ ] **Step 2 : `npx vitest run tests/i18n.test.ts`** — attendu : FAIL (module `src/i18n.ts` absent).
- [ ] **Step 3 : implémenter** `src/i18n.ts` (dictionnaire fr + `t()`), `src/settings.ts` (interface + défauts ci-dessus), `manifest.json` (`id: "obsidian-notion"`, `name: "Notion Flow"`, `minAppVersion: "1.9.0"`, `isDesktopOnly: true`), `src/main.ts` (chargement settings, onglet réglages minimal), configs esbuild + vitest + tsconfig strict.
- [ ] **Step 4 : `npx vitest run` et `node esbuild.config.mjs`** — attendu : tests PASS, build produit `main.js` sans erreur.
- [ ] **Step 5 : commit** — `feat: squelette du plugin, chaînes françaises, réglages par défaut`

### Tâche 2 : registre des blocs stylés (parsing + validation)

**Fichiers :**
- Créer : `src/blocs/registre.ts`, `src/blocs/types.ts`, `tests/blocs/registre.test.ts`
- Modifier : `README.md` (si un type de bloc documenté change)

**Interfaces :**
- Produit : `type TypeBloc = "button" | "card" | "label" | "progress" | "rating"` ; `parseBloc(type: TypeBloc, yaml: string): Resultat<BlocConfig, ErreurBloc>` où `BlocConfig` est une union discriminée par `type` (champs obligatoires : button → `label: string`, `actions: ActionBouton[]` ; card → `titre?: string`, `image?: string` ; progress/rating → `propriete: string`, rating → `max?: number` (défaut 5) ; label → `texte: string`, `couleur?: string`) ; `ActionBouton = {type: "command"|"url"|"open"|"insert", valeur: string}` ; `ErreurBloc = {message: string, details?: string}`.
- Consomme : rien. Est consommé par tâches 3, 4, 5, 6.

- [ ] **Step 1 : tests** — `parseBloc` valide un ```button complet ; `parseBloc` refuse un button sans label (erreur lisible) ; `parseBloc` refuse une action de type inconnu ; YAML cassé → `ErreurBloc` (jamais d'exception lancée).
- [ ] **Step 2 : run** — FAIL (module absent).
- [ ] **Step 3 : implémenter** `registre.ts` (parser YAML : utiliser la lib `js-yaml` déjà compatible Obsidian, wrapper try/catch → `ErreurBloc`).
- [ ] **Step 4 : run** — PASS.
- [ ] **Step 5 : commit** — `feat: registre des blocs stylés (parsing et validation)`

### Tâche 3 : rendu lecture des blocs stylés

**Fichiers :**
- Créer : `src/blocs/rendu.ts`, `tests/blocs/rendu.test.ts`
- Modifier : `src/main.ts` (enregistrer `registerMarkdownCodeBlockProcessor` pour les 5 langages)

**Interfaces :**
- Consomme : `parseBloc` (tâche 2).
- Produit : `creerElementBloc(type: TypeBloc, config: BlocConfig, ctx: ContexteRendu): HTMLElement` — pur (DOM obsidien), réutilisé tel quel par le live preview (tâche 6) ; `ContexteRendu = {plugin: NotionFlowPlugin, cheminNote: string}`.

- [ ] **Step 1 : tests** — card avec titre/image produit une `<div class="nf-card">` avec `<img>` ; config invalide produit une carte d'erreur (`nf-erreur`, message affiché, pas d'exception) ; label produit un `<span class="nf-label nf-label--{couleur}">`.
- [ ] **Step 2 : run** — FAIL.
- [ ] **Step 3 : implémenter** `rendu.ts` (DOM pur, classes préfixées `nf-`), brancher les 5 processeurs dans `main.ts`.
- [ ] **Step 4 : run + build** — PASS.
- [ ] **Step 5 : commit** — `feat: rendu lecture des blocs stylés (button, card, label, progress, rating)`

### Tâche 4 : actions du bouton

**Fichiers :**
- Créer : `src/blocs/actions-bouton.ts`, `tests/blocs/actions-bouton.test.ts`
- Modifier : `src/blocs/rendu.ts` (le bouton rendu écoute le clic)

**Interfaces :**
- Consomme : `ActionBouton` (tâche 2), `app` (API Obsidian).
- Produit : `executerAction(action: ActionBouton, app: App, cheminNote: string): Promise<void>` — `command` → `app.commands.executeCommandById` ; `url` → `window.open` ; `open` → `app.workspace.openLinkText` ; `insert` → insertion au curseur de la note active. Testée via un `app` factice.

- [ ] **Step 1 : tests** — chaque type d'action appelle la bonne API Obsidian avec le bon argument ; action inconnue → message `t("bouton.actionInconnue")` dans un Notice, jamais d'exception.
- [ ] **Step 2 : run** — FAIL.
- [ ] **Step 3 : implémenter** `actions-bouton.ts`, brancher au clic du bouton rendu (tâche 3).
- [ ] **Step 4 : run** — PASS.
- [ ] **Step 5 : commit** — `feat: actions du bouton (commande, url, ouverture, insertion)`

### Tâche 5 : progression et évaluation liées au frontmatter

**Fichiers :**
- Créer : `src/blocs/donnees.ts`, `tests/blocs/donnees.test.ts`
- Modifier : `src/blocs/rendu.ts` (progress/rating lisent la propriété), `src/blocs/actions-bouton.ts` non concerné

**Interfaces :**
- Consomme : `BlocConfig` (tâche 2), `app.fileManager.processFrontMatter` (API Obsidian).
- Produit : `lireProprieteNombre(app, cheminNote, propriete): Promise<number | null>` ; `ecrireProprieteNombre(app, cheminNote, propriete, valeur): Promise<void>` — création du frontmatter si absent, aucune perte des clés existantes (processFrontMatter le garantit ; le test l'épingle avec un fichier factice).

- [ ] **Step 1 : tests** — lecture sur note sans frontmatter → `null` ; écriture crée la propriété et **conserve** les clés existantes (cas `ecritProprieteSansFrontmatter` du Focus) ; note hors bornes (rating > 5 configuré) → borné, pas d'exception.
- [ ] **Step 2 : run** — FAIL.
- [ ] **Step 3 : implémenter** `donnees.ts` ; brancher progress (largeur = pourcentage) et rating (clic sur étoile n → écriture).
- [ ] **Step 4 : run** — PASS.
- [ ] **Step 5 : commit** — `feat: progression et évaluation branchées au frontmatter`

### Tâche 6 : live preview des blocs stylés (widgets CM6)

**Fichiers :**
- Créer : `src/blocs/live-preview.ts`, `tests/blocs/live-preview.test.ts`
- Modifier : `src/main.ts` (enregistrer l'extension éditeur)

**Interfaces :**
- Consomme : `parseBloc` (2), `creerElementBloc` (3), actions bouton (4), données (5).
- Produit : extension CM6 `blocsStylésLivePreview(plugin)` : `ViewPlugin` + `Decoration.replace()` sur les fences des 5 langages ; état par fichier `Map<RangeSet, boolean>` « source visible » ; clic droit sur le widget → commande `t("bloc.editerSource")` qui bascule en source ; ressaisie hors du bloc → retour au widget.
- Testable purement : `detecterFences(doc: Text, langages: TypeBloc[]): {debut: number, fin: number, type: TypeBloc}[]` exportée et testée.

- [ ] **Step 1 : tests** — `detecterFences` trouve les 5 langages, ignore les fences non gérés, ignore les fences dans fences (imbrication), tolère les onglets d'indentation.
- [ ] **Step 2 : run** — FAIL.
- [ ] **Step 3 : implémenter** `detecterFences` puis le ViewPlugin (decoration replace par le widget de `creerElementBloc` ; le curseur DANS la plage du bloc force l'affichage source — pattern Kanban).
- [ ] **Step 4 : run + build** — PASS.
- [ ] **Step 5 : vérification manuelle scriptée** (checklist dans le commit ou le PR) : bloc button cliquable en live preview ; éditer la source au clic droit ; caret qui entre/sort sans saut visuel.
- [ ] **Step 6 : commit** — `feat: live preview interactif des blocs stylés`

### Tâche 7 : filtrage du menu slash (portage MPL-2.0)

**Fichiers :**
- Créer : `src/slash/filtre.ts` (avec en-tête MPL-2.0), `tests/slash/filtre.test.ts`, `NOTICE-MPL.md` (liste des fichiers MPL et origine)

**Interfaces :**
- Consomme : rien (algorithme).
- Produit : `filtrerItems(items: ItemMenu[], saisie: string): {visibles: ItemMenu[], fermer: boolean}` — `ItemMenu = {id: string, label: string, motsCles: string[], groupe: string}` ; comparaison **sans accents** ; `fermer` vrai quand `saisie.length > longueurMaxMotsCles + 2` (tolérance : 2 re-filtrages avant fermeture effective, portage de la logique `maxKeywordLength + 2` / compteur d'AppFlowy — en-tête MPL requis sur ce fichier).

- [ ] **Step 1 : tests** — sous-chaîne sur label et mots-clés ; **`sansAccents`** (« eta » → « étiquette », cas du Focus) ; `fermer` après dépassement ; tolérance : une frappe de trop ne ferme pas immédiatement ; saisie vide → tout visible, `fermer` faux.
- [ ] **Step 2 : run** — FAIL.
- [ ] **Step 3 : implémenter** `filtre.ts` (en-tête MPL-2.0, mention d'origine appflowy-editor, portage TS).
- [ ] **Step 4 : run** — PASS.
- [ ] **Step 5 : commit** — `feat: filtrage du menu slash (portage MPL-2.0 d'appflowy-editor)`

### Tâche 8 : extension slash CM6 (déclencheur, whitelist, popover)

**Fichiers :**
- Créer : `src/slash/catalogue.ts`, `src/slash/extension.ts`, `tests/slash/whitelist.test.ts`
- Modifier : `src/main.ts`, `src/i18n.ts`

**Interfaces :**
- Consomme : `filtrerItems` (7), `settings.caractereMenu`, `settings.placeholderMenu`.
- Produit : `blocAutorisé(state: EditorState, pos: number): boolean` (whitelist **récursive via les ancêtres** : refuse code block, tables, éditeurs embarqués — cas `blocCodeRefuse` du Focus) ; `construireCatalogue(): ItemMenu[]` — blocs natifs (titres 1-3, listes, to-do, citation, callout, toggle, divider, table, code, image, lien) **+ blocs stylés** (button, card, label, progress, rating) avec groupes : `Titres`, `Listes`, `Blocs stylés`, `Médias`, `Divers` ; extension : au caractère déclencheur, popover (Obsidian `Menu` ou popup CM6) filtré en direct, navigation ↑/↓ circulaire, Entrée exécute et **efface la saisie `/xxx`**, Échap ferme ; placeholder affiché si réglé.

- [ ] **Step 1 : tests (purs)** — whitelist : paragraphe ✓, liste ✓, descendant d'un code block ✗ (`blocCodeRefuse`) ; catalogue : chaque item a groupe + ≥ 1 mot-clé, aucun doublon d'id ; les blocs stylés y figurent.
- [ ] **Step 2 : run** — FAIL.
- [ ] **Step 3 : implémenter** `whitelist` (syntaxTree + remontée ancêtres), `catalogue`, `extension` (popover + clavier + effacement).
- [ ] **Step 4 : run + build** — PASS.
- [ ] **Step 5 : vérification manuelle scriptée** : `/` ouvre dans un paragraphe, pas dans un code block ; « eta » trouve « étiquette » ; Entrée insère et nettoie ; Échap ferme.
- [ ] **Step 6 : commit** — `feat: menu slash (déclencheur, whitelist contextuelle, popover à groupes)`

### Tâche 9 : poignées « + » et « … »

**Fichiers :**
- Créer : `src/poignees/bloc-atomique.ts`, `src/poignees/extension.ts`, `tests/poignees/bloc-atomique.test.ts`
- Modifier : `src/main.ts`

**Interfaces :**
- Produit : `blocAtomique(state: EditorState, pos: number): {debut: number, fin: number, ligneDebut: number, ligneFin: number} | null` — plage de premier niveau englobant `pos` (paragraphe, titre, liste entière, callout, fence, tableau) ; extension : au survol d'une ligne non vide, affichage des poignées dans la gouttière ; « + » insère un paragraphe **et ouvre le menu slash** (Alt+clic : au-dessus) ; « … » ouvre un popover Obsidian `Menu` : dupliquer, supprimer, copier (le « transformer en » est v1.x — décision design).

- [ ] **Step 1 : tests (purs)** — paragraphe simple ; callout multi-lignes englobé entier ; fence avec contenu multi-lignes englobée entière ; début/fin de document ; ligne vide → `null`.
- [ ] **Step 2 : run** — FAIL.
- [ ] **Step 3 : implémenter** `blocAtomique` (syntaxTree top-level), puis l'extension (decorations de gouttière, handlers).
- [ ] **Step 4 : run + build** — PASS.
- [ ] **Step 5 : vérification manuelle scriptée** : survol, +, Alt++ (au-dessus), … → dupliquer/supprimer.
- [ ] **Step 6 : commit** — `feat: poignées de blocs (+ insère avec slash, Alt+clic au-dessus, … actions)`

### Tâche 10 : drag atomique de blocs

**Fichiers :**
- Créer : `src/poignees/drag.ts`, `tests/poignees/drag.test.ts`
- Modifier : `src/poignees/extension.ts` (la poignée « … » devient draggable)

**Interfaces :**
- Consomme : `blocAtomique` (9).
- Produit : `deplacerBloc(doc: string, plage: {debut: number, fin: number}, cible: number): string` — **pure** : renvoie le document déplacé, jamais de perte ; `calculerCible(y: number, hauteursLignes): number` (index de ligne de dépôt, auto-scroll déclenché à < 40 px des bords — constantes nommées).

- [ ] **Step 1 : tests** — **`deplaceBlocAvecFence`** : fence multi-lignes déplacée entière, lignes voisines intactes ; **`deplaceBlocAvecTableau`** : idem ; déplacement vers sa propre place → document identique ; déplacement au-dessus/en-dessous d'un titre → ordre correct ; source **sans retour à la ligne final** gérée (pas de doublon de `\n`).
- [ ] **Step 2 : run** — FAIL.
- [ ] **Step 3 : implémenter** `deplacerBloc` + `calculerCible`, brancher le pointer-drag sur la poignée « … » (feedback visuel, auto-scroll).
- [ ] **Step 4 : run + build** — PASS.
- [ ] **Step 5 : vérification manuelle scriptée** : drag d'un callout, d'un tableau, d'un bloc ```button (tâche 6) — rien ne se corrompt.
- [ ] **Step 6 : commit** — `feat: drag atomique de blocs avec auto-scroll`

### Tâche 11 : toolbar de sélection

**Fichiers :**
- Créer : `src/toolbar/extension.ts`, `tests/toolbar/position.test.ts`
- Modifier : `src/main.ts`, `src/i18n.ts`

**Interfaces :**
- Produit : `positionToolbar(rectSelection: {top: number, bottom: number, left: number, right: number}, hauteurEditor: number): {top: number, left: number}` — au-dessus de la sélection, **en dessous si elle touche le haut**, bornée latéralement (portage de la géométrie AppFlowy, réécrite) ; extension : sélection non vide au pointer → toolbar flottante (gras, italique, surlignage, code inline, lien) exécutant les commandes d'Obsidian.

- [ ] **Step 1 : tests** — position au-dessus ; sélection au bord haut → en dessous ; clamp gauche/droite aux bornes.
- [ ] **Step 2 : run** — FAIL.
- [ ] **Step 3 : implémenter** `positionToolbar` + l'extension (apparition/disparition, boutons → commandes).
- [ ] **Step 4 : run + build** — PASS.
- [ ] **Step 5 : vérification manuelle scriptée** : sélection en haut de note, en bas, tout à gauche.
- [ ] **Step 6 : commit** — `feat: toolbar flottante de sélection`

### Tâche 12 : panneau propriétés repliable, fin de v1

**Fichiers :**
- Modifier : `src/settings.ts` (onglet complet : tous les réglages v1), `styles.css` (classe `nf-proprietes-repliees`), `src/main.ts` (appliquer/retirer la classe), `README.md` (usage + captures), `manifest.json` (`version: "0.1.0"`)

**Interfaces :**
- Consomme : tout.

- [ ] **Step 1 : implémenter** le réglage `panneauProprietesReplie` → classe CSS sur `body` masquant `.metadata-container` en vue édition (pas de reconstruction : le panneau natif reste, decision design) ; onglet réglages complet en français.
- [ ] **Step 2 : vérification manuelle scriptée** — parcours complet : installer dans un coffre de test, créer une note avec un ```button, cliquer, `/eta` → étiquette, drag d'un callout, sélection → toolbar, propriétés repliées.
- [ ] **Step 3 : `npx vitest run` + `node esbuild.config.mjs`** — tout PASS, build propre.
- [ ] **Step 4 : commit + tag** — `feat: v1 complète` puis `git tag v0.1.0`.
- [ ] **Step 5 : release de test** — release GitHub avec `main.js`, `manifest.json`, `styles.css` (installable via BRAT pour l'auteur).
