# Noms de nœuds de l'arbre syntaxique d'Obsidian → noms abstraits (tâche 8a)

Date : 2026-12-04 · Branche `feat/v1-experience-edition` · Question : le menu slash (T8b), les poignées (T9), le drag (T10) et les listes (T16) ont besoin de savoir « où est-on ? » (code, tableau, callout, liste…). `syntaxTree(state)` d'Obsidian ne renvoie **pas** l'arbre de `@codemirror/lang-markdown`. Quels noms de nœuds trouve-t-on réellement, et comment les rendre stables pour le reste du plugin ?

**Réponse courte.** Obsidian utilise un parseur « hypermd » **de type flux, ligne par ligne** : pas de nœud « bloc de code », pas de nœud « paragraphe ». Chaque ligne reçoit au plus **un nœud de ligne** nommé par ses classes (`HyperMD-codeblock_…`) et ses jetons reçoivent des nœuds nommés par leurs classes de style. `src/arbre/adaptateur.ts` est **le seul module** qui connaît ces noms : il les traduit en noms abstraits stables (`NOMS_ABSTRAITS`).

**Confiance : élevée (≈ 85 %) sur le schéma de nommage et sur les classes de ligne** (code lu directement, et recoupé par une fonction d'Obsidian qui lit les mêmes classes pour savoir si un texte est dans du code). **Moyenne** sur le détail des jetons (vocabulaire ouvert) et sur le comportement réel de `syntaxTree` en cours d'analyse : voir « À confirmer par l'auteur ».

## Méthode

- Cible : `/Applications/Obsidian.app/Contents/Resources/obsidian.asar`, Obsidian **1.15.1** (même version que le spike 6a).
- Extraction : `npx @electron/asar extract <asar> <dossier neuf et vide du scratch de session, hors dépôt>` ; contenu traité comme non fiable, rien exécuté, lecture avec Python en mode isolé (`python3 -I`), extraction supprimée à la fin. Fichier lu : `app.js` (minifié, noms de variables illisibles et **instables d'une version à l'autre** : on cherche des **chaînes littérales**, pas des identifiants).
- Aucun code d'Obsidian n'est recopié dans le dépôt ; ce document paraphrase.

## Comment l'arbre est construit (constats et motifs de recherche)

| # | Constat | Motif de recherche dans `app.js` |
|---|---|---|
| 1 | Le parseur de ligne sépare, dans la chaîne de style rendue par le mode markdown, les classes préfixées `line-` (ou `line-background-`) des autres. Les premières deviennent des **classes de ligne**, les autres le **style du jeton**. | `^line-(background-)?(.*)$` (expression régulière appliquée à chaque classe) |
| 2 | Le nom d'un nœud est la liste de ses classes **triées**, jointes par un espace, puis les espaces remplacés par `_`. Un nœud de **ligne** reçoit une propriété « classes de ligne », un nœud de **jeton** une propriété « classe de style ». Le nœud racine s'appelle `Document`. | `replace(/ /g,"_")` juste avant un `Kr.define({id:…,name:` ; `name:"Document"` avec `top:!0` |
| 3 | Le nœud de ligne couvre **toute la ligne** et enveloppe les jetons de la ligne ; sur une **ligne vide** il est de **longueur nulle**. Une ligne **sans** classe de ligne n'a **pas de nœud de ligne** : ses jetons sont rattachés directement au `Document`, et une ligne sans jeton stylé n'a **aucun nœud**. | `delete("parse-next")` suivi d'un `emitToken` de taille `(c.length+1)*4` ; `blankLine` qui renvoie des classes `line-…` |
| 4 | Obsidian **exporte** de son module `@codemirror/language` deux propriétés non standard, `lineClassNodeProp` et `tokenClassNodeProp`, et les lit lui-même (une fonction teste « classes de ligne contient `HyperMD-codeblock` ou `HyperMD-math`, ou classe de style contient `hmd-indented-code` / `hmd-frontmatter` »). **Nous ne les utilisons pas** : la même information est dans le **nom** du nœud, sans dépendre d'un export non documenté. | `lineClassNodeProp:()=>`, `tokenClassNodeProp:()=>` ; `includes("HyperMD-codeblock")` |
| 5 | `syntaxTreeAvailable` est exporté par le module d'Obsidian (il sert à notre garde « arbre pas encore analysé »). | `syntaxTreeAvailable:()=>` |

## Classes de ligne produites (liste complète lue dans `app.js`)

Les classes de ligne **n'existent que dans cette liste** (recherche de toutes les chaînes `line-…` du fichier ; les autres occurrences sont du CSS ou du code sans rapport) :

| Classe de ligne | Quand | Motif de recherche |
|---|---|---|
| `HyperMD-codeblock`, `HyperMD-codeblock-bg` | toute ligne d'un bloc de code **à fence** (ouverture, contenu, fermeture, lignes vides) | `line-HyperMD-codeblock`, `line-background-HyperMD-codeblock-bg` |
| `HyperMD-codeblock-begin` (+ `-begin-bg`), `HyperMD-codeblock-end` (+ `-end-bg`) | ligne d'ouverture / de fermeture de la fence | `line-HyperMD-codeblock-begin`, `line-HyperMD-codeblock-end` |
| `HyperMD-header`, `HyperMD-header-N` | ligne de titre `#` (N = niveau) | `line-HyperMD-header` |
| `HyperMD-header-line`, `HyperMD-header-line-N` | soulignement d'un titre « setext » | `line-HyperMD-header-line` |
| `HyperMD-list-line`, `HyperMD-list-line-N`, `HyperMD-list-line-nobullet` | ligne de liste (N = profondeur), ligne de continuation sans puce | `line-HyperMD-list-line` |
| `HyperMD-task-line` | s'ajoute à `list-line` pour une tâche `- [ ]` | `line-HyperMD-task-line` |
| `HyperMD-quote`, `HyperMD-quote-N`, `HyperMD-quote-lazy` | ligne de citation (N = niveau ; `lazy` = continuation sans `>`) | `line-HyperMD-quote` |
| `HyperMD-callout` | **première ligne seulement** d'un callout (`> [!note]`), avec `HyperMD-quote` | `line-HyperMD-callout` |
| `HyperMD-table-1` / `-2`, `HyperMD-table-row`, `HyperMD-table-row-N`, `HyperMD-table-rtl` | ligne de tableau (1 = sans barre de début, 2 = avec) ; posées au premier jeton de la ligne | `line-HyperMD-table-`, `line-HyperMD-table-row` |
| `HyperMD-math` | ligne d'un bloc `$$` (y compris lignes vides intérieures) | `line-HyperMD-math` |
| `HyperMD-hr` (+ `-bg`) | ligne `---` (séparateur) | `line-HyperMD-hr` |
| `HyperMD-footnote` | définition de note de bas de page | `line-HyperMD-footnote` |

Classes de **jeton** utiles : `hmd-indented-code` (bloc de code indenté — **la seule trace**, aucune classe de ligne), `hmd-codeblock` (jetons d'une ligne de fence), `inline-code`, `hmd-frontmatter` (tous les jetons du frontmatter YAML), `math` / `formatting-math*` (formule, y compris en ligne), `header` / `header-N` / `formatting-header*`, `hmd-callout`, et un vocabulaire ouvert pour l'inline (`strong`, `em`, `comment`, `hashtag`, `hmd-internal-link`, `url`…). Motifs : `hmd-indented-code`, `hmd-frontmatter`, `style:"hmd-frontmatter"`, `formatting-math`.

## Table de traduction (celle de `normaliserNoeud`)

| Noms d'Obsidian (extraits de classes) | Nom abstrait | Remarques |
|---|---|---|
| nœud `Document` | `document` | racine de la chaîne |
| classe de ligne `HyperMD-codeblock*` ; jeton `hmd-codeblock`, `hmd-indented-code`, `inline-code` | `code` | fence **et** indenté ; `inline-code` : le code en ligne refuse aussi |
| `HyperMD-table*` | `tableau` | |
| `HyperMD-math` ; jeton `math`, `formatting-math*` | `math` | bloc `$$` et formule en ligne |
| jeton `hmd-frontmatter` | `frontmatter` | doublé d'un contrôle **textuel** (`positionDansFrontmatter`) |
| `HyperMD-header*` ; jeton `header`, `header-N`, `formatting-header*` | `titre` | |
| `HyperMD-list-line*`, `HyperMD-task-line` | `liste` | conteneur ; la tâche est une liste |
| `HyperMD-callout` / jeton `hmd-callout` | `callout` | conteneur ; le **corps** d'un callout est promu depuis `citation` par remontée textuelle (`debutCalloutAuDessus`) |
| `HyperMD-quote*` | `citation` | conteneur |
| `HyperMD-hr*` | `separateur` | refusé par la whitelist (pas du texte) |
| `HyperMD-footnote` | `paragraphe` | texte ordinaire |
| ligne **sans** nœud de bloc | `paragraphe` (synthétique) | c'est le cas d'un paragraphe ordinaire |
| jeton de style quelconque (`strong`, `em`…) | `inline` | neutre |
| toute classe `HyperMD-…` **inconnue** | `inconnu` | dérive d'Obsidian → la whitelist refuse |
| arbre non analysé à cette ligne (`syntaxTreeAvailable` faux) | `inconnu` | la whitelist refuse |

Un nœud de ligne produit **plusieurs** noms, du conteneur au bloc (`citation` puis `code` pour une fence dans une citation ; `liste` puis `paragraphe` pour une ligne de liste ordinaire) : c'est ce qui rend la whitelist récursive sur un arbre qui, chez Obsidian, est plat.

## Pièges pour T9 / T10 / T16

- **Pas de nœud de bloc.** Un bloc multi-lignes (fence, callout, tableau, liste) = une **suite de lignes** aux mêmes classes ; `blocAtomique` (T9) devra étendre vers le haut et vers le bas tant que les lignes voisines portent la même famille de classes (ou s'appuyer sur `detecterFences` pour les fences) — un `NoeudSyntaxe` de l'adaptateur ne couvre qu'**une ligne**.
- **Callout** : seule la première ligne porte `HyperMD-callout`. Les lignes suivantes sont des citations ; l'adaptateur les promeut en `callout` par texte, avec une remontée bornée à 2000 lignes.
- **Fences dans une citation, une liste ou un callout** : les classes de ligne se **cumulent** (citation + code) ; d'où les chaînes à plusieurs niveaux.
- **Ligne vide** : le nœud de ligne a une longueur nulle (début = fin). `resolve(pos, side)` de Lezer n'y entre pour aucun `side` : l'adaptateur n'utilise donc **pas** `resolve` mais `iterate` sur la ligne, en retenant les nœuds qui couvrent la ligne ou touchent la position.
- **Analyse incrémentale** : un document long n'est analysé que jusqu'à la zone visible (+ une marge). En dehors, `syntaxTreeAvailable` est faux et l'adaptateur répond `inconnu` → refus (jamais « paragraphe » par défaut).

## À confirmer par l'auteur (ce que l'analyse statique ne tranche pas)

Confiance du schéma : élevée ; ce qui suit dépend du **comportement à l'exécution**, impossible à constater sans lancer Obsidian.

| # | Question | Pourquoi statique insuffisant | Si l'observation diffère |
|---|---|---|---|
| A | Les noms réels d'une ligne de paragraphe, de fence, de callout (en-tête et corps), de tableau, de titre, de liste, de math, de frontmatter correspondent-ils à la table ci-dessus ? | Le code produit les noms ; seul l'arbre vivant montre ce que `syntaxTree` renvoie (et d'éventuels nœuds intermédiaires) | Ajuster `normaliserNoeud` : un seul fichier, une table de tests (`tests/arbre/adaptateur.test.ts`) |
| B | Une ligne de paragraphe ordinaire n'a-t-elle bien **aucun** nœud de ligne ? | Déduit de la condition d'émission, pas observé | Sans effet sur la sécurité (la whitelist refuse l'inconnu) ; le paragraphe synthétique reste correct |
| C | Ligne vide dans une fence : nœud de longueur nulle présent ? | idem | Sans effet : `positionDansFence` (textuel) refuse de toute façon |
| D | Bloc de code **indenté** : classe de jeton `hmd-indented-code` seule ? | Dépend du mode markdown, pas des classes de ligne | Si la classe diffère, un code indenté serait **autorisé** (aucun contrôle textuel ne le couvre) : à corriger avant la sortie |
| E | `syntaxTreeAvailable` répond-il faux quand le curseur est loin de la zone analysée (note de 10 000 lignes ouverte en bas) ? | dépend de l'ordonnanceur d'analyse | Si faux n'est jamais renvoyé : aucun risque, on perd seulement la garde |
| F | Version : 1.15.1 est-elle celle du coffre de l'auteur ? | version lue sur l'application installée | Refaire le constat si l'écart dépasse un cran |

### Procédure (≈ 5 minutes, 3 étapes)

1. **Note type.** Créer une note avec : un paragraphe, une ligne de titre `## T`, une liste `- a`, une tâche `- [ ] b`, une fence ` ```js ` (3 lignes, **dont une vide**), un bloc indenté de 4 espaces (précédé d'une ligne vide), un tableau 2×2, un callout `> [!note] T` + deux lignes `> corps`, une citation `> c`, un bloc `$$ … $$`, et un frontmatter. Passer en **Édition** (source ou live preview).
2. **Console.** `Cmd+Alt+I` → Console. Placer le curseur sur une ligne du bloc à tester, puis coller :
   ```js
   const v = app.workspace.activeEditor.editor.cm, L = require("@codemirror/language");
   const s = v.state, l = s.doc.lineAt(s.selection.main.head);
   L.syntaxTree(s).iterate({ from: l.from, to: l.to, enter: n => console.log(n.name, n.from, n.to) });
   console.log("analysé :", L.syntaxTreeAvailable(s, l.to));
   ```
   Si `require("@codemirror/language")` n'existe pas dans la console, ajouter temporairement ce code dans une commande du plugin (`import { syntaxTree, syntaxTreeAvailable } from "@codemirror/language"`), le retirer ensuite.
3. **Comparer** chaque ligne testée à la table (nom attendu contient `HyperMD-codeblock`, etc.) et noter tout écart (surtout D, et un nom jamais listé). Pour E : ouvrir une note de ≥ 5 000 lignes, aller à la fin d'un coup (`Cmd+↓`) et relancer la commande avant que la vue ne se stabilise.

Sortie attendue (exemples, à comparer) : ligne de fence → un nom du type `HyperMD-codeblock_HyperMD-codeblock-bg` (+ `…-begin…` en ouverture) ; en-tête de callout → un nom contenant `HyperMD-callout` et `HyperMD-quote` ; paragraphe ordinaire → rien d'autre que `Document` (et ses jetons éventuels).
