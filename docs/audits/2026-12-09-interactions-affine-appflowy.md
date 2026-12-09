# Interactions utilisateur dans AFFiNE et AppFlowy — ce qu'on peut reprendre (2026-12-09)

Demande de l'auteur : regarder comment AFFiNE et AppFlowy gèrent les interactions utilisateur et
ce que l'on peut reprendre de leur code. Complète les audits du 2026-12-03
(`rapport-audit-affine.md`, `rapport-audit-appflowy.md` : menu slash, toolbar, « Turn into »,
licences) en se concentrant sur les **gestes** mesurés dans Notion
(`2026-12-09-gestes-mesures.md`, `2026-12-09-catalogue-gestes.md`).

**Sources** (lecture du code, rien n'a été exécuté ni installé ; clones dans le scratchpad, hors dépôt) :

- AFFiNE, dossier `blocksuite/`, commit `753aae7` (2026-12-08). **Licences vérifiées** : 72
  `package.json` déclarent **MIT**, 2 déclarent MPL-2.0 (`docs/` et `docs-site/`, hors éditeur).
  Les paquets lus ici (`@blocksuite/affine-widget-drag-handle`, `@blocksuite/affine-block-paragraph`…)
  sont **MIT** : reprise possible avec la mention de copyright.
- `appflowy-editor`, commit `cabdd28` (2026-12-07), **Dart/Flutter**, double licence
  **AGPL-3.0 ou MPL-2.0** (`LICENSE`). Reprise possible seulement par portage dans un fichier qui
  reste sous MPL-2.0, comme `NOTICE-MPL.md` le fait déjà pour un algorithme.

## 1. Comparaison geste par geste

| Geste | Notion (mesuré) | AFFiNE (code) | AppFlowy (code) | Notion Flow aujourd'hui |
|---|---|---|---|---|
| **Zone de survol des poignées** | Toute la largeur de la rangée, gouttière comprise | `getClosestBlockByPoint` : bloc le plus proche **du point** dans la note ; rectangle de survol élargi à gauche de la largeur de la poignée (16px) et de 4px en haut, en bas et à droite (`rect-helper.ts`, `DRAG_HOVER_RECT_PADDING = 4`) | Poignées de survol dans l'application (voir audit du 03/12, § 4.1) | `mousemove` sur l'éditeur → `posAtCoords` → bloc ; poignées cachées au `mouseleave` de l'éditeur. **À vérifier** : la gouttière entre poignées et texte garde-t-elle les poignées ? |
| **Fréquence** | Apparition en quelques ms | `pointermove` **limité** (`lodash throttle`) | — | Chaque `mousemove` |
| **Hauteur de la poignée** (alignement sur la 1re ligne) | Centrée sur la 1re ligne : y = haut du texte + 2 + (interligne − 24)/2 | Table de hauteurs par type (`heightMap` : texte 23, h1 40, h2 36, h3/h4 32, h5 28, h6 26, citation 46, liste 24, séparateur 36…) | — | à comparer |
| **Indicateur de dépôt** | Trait bleu 4px, `rgba(35,131,226,0.43)`, fondu croisé | Composant `DropIndicator` : `position: absolute`, couleur primaire, **transition 100 ms** sur hauteur et transformation, `cubic-bezier(0.4, 0, 0.2, 1)`, `pointer-events: none` | — | indicateur du plugin (v1) |
| **Retour arrière au début d'un titre** | **Fusionne** avec le bloc précédent (garde son type) | **Convertit d'abord en texte**, puis fusion au second appui (`paragraph-keymap.ts`) | — | natif Obsidian (Markdown) |
| **Retour arrière au début d'une citation** | Devient du texte | Idem AFFiNE (convertit en texte) | — | natif |
| **Entrée dans une citation** | Nouveau bloc de **texte** | Reste dans la citation ; deux lignes vides en fin → sortie en texte | — | natif |
| **⌘Entrée** | Bascule le dépliant | Citation : saut de ligne ; ailleurs : nouveau paragraphe | `alt+enter` / `alt+shift+enter` | — |
| **Tab / Maj+Tab** | Imbrique sous un conteneur qui précède (sinon rien) | `Tab` / `Shift-Tab` sur paragraphes et listes | — | natif |
| **Raccourcis markdown de bloc** | `#`→Titre, `-`, `1.`, `[]`, **`>` = dépliant**, **`"` = citation**, `---`, ```` ``` ```` | `^#{1,6}\s` titres ; **`>` = citation** ; listes `\d+.`, `-`, `*`, `[ ]`, `[x]` ; séparateur `---`, `***`, `___` ; code ```` ```lang ```` | `- `, `* `, `[] `, `-[] `, `[x]`, `> ` (citation), `---`/`***`/`___` | natif Obsidian |
| **Markdown en ligne** | non étudié | `***x***`, `**x**`, `*x*`, `~~x~~`, `~x~`, `` `x` ``, `[t](url)` (+ espace) | idem + **`--` → tiret cadratin**, **`->` → →**, **`=>` → ⇒** | Markdown natif (rien à convertir) |
| **Échap** | Sélectionne le bloc courant | (non lu) | `escape` (commande dédiée) | — |

## 2. Ce que l'on peut reprendre

Par ordre d'utilité pour Notion Flow (plugin MIT, éditeur CodeMirror 6 d'Obsidian, contenu Markdown) :

1. **Zone de survol étendue** (AFFiNE, MIT) : le rectangle de survol englobe la poignée (élargi à
   gauche de sa largeur) avec une marge de 4px. C'est le comportement mesuré dans Notion.
   **Action** : vérifier d'abord si nos poignées disparaissent quand le pointeur traverse la
   gouttière vers elles. Si oui, reprendre l'idée (quelques lignes ; pas de copie nécessaire).
2. **Limiter `mousemove`** (AFFiNE) : nos poignées recalculent à chaque événement. Une limitation
   (une fois par image, `requestAnimationFrame`) coûte peu et suit la pratique d'AFFiNE.
3. **Transition de l'indicateur de dépôt** (AFFiNE, MIT) : 100 ms, `cubic-bezier(0.4, 0, 0.2, 1)`
   sur la position. Notion fait un fondu croisé : les deux sont des valeurs de style, sans code à
   reprendre.
4. **Alignement vertical** : notre règle mesurée sur Notion (centrage calculé depuis l'interligne)
   est plus générale que la table fixe d'AFFiNE ; **ne pas reprendre** la table.
5. **Raccourcis typographiques d'AppFlowy** (`--` → —, `->` → →, `=>` → ⇒) : utile et absent
   d'Obsidian, mais sous **MPL-2.0** (portage dans un fichier séparé marqué MPL, à ajouter à
   `NOTICE-MPL.md`). À trancher par l'auteur.

**À ne pas reprendre** : le modèle de blocs d'AFFiNE (Yjs + composants Lit) et tout le code Flutter
d'AppFlowy ne s'appliquent pas à CodeMirror ; les raccourcis markdown de bloc et en ligne sont déjà
natifs dans Obsidian ; et sur `>`, Notion (dépliant) et les deux autres (citation) divergent : le
plugin suit Notion.

## 3. Cas limites joués sur Notion (`scripts/etude-gestes/cas.mjs`)

41 cas tirés des tests d'appflowy-editor (65 fichiers, 328 tests lus : seuls les intitulés et
les situations sont repris), des gestionnaires clavier d'AFFiNE et du registre de Notion.
Chaque cas prépare un contexte par frappes dans le dernier bloc de la page, joue **un** geste,
relève, puis annule (⌘Z, contrôle après chaque annulation). **41 cas joués, 41 restaurés,
structure finale identique** à l'initiale. Bruts : `checks/notion-web-app/gestes/cas-1/cas.json`.

### 3.1 Listes, texte, titres

| Cas (source) | Résultat Notion |
|---|---|
| Entrée sur une puce vide (AF) | **sort de la liste** : bloc texte |
| Entrée sur une puce imbriquée vide (AF) | **remonte d'un niveau** (puce à la racine), ne sort pas de la liste |
| Entrée sur une tâche vide (AF) | sort de la liste : texte |
| Tab sur la 2e puce (AF) | devient **enfant** de la 1re, **+32px** (x=128) |
| Maj+Tab sur la puce imbriquée (AF) | revient à la racine |
| Retour arrière au début d'une puce imbriquée (AF) | devient du **texte**, **reste imbriquée** (x=128) |
| Retour arrière au début d'une puce (AF) | devient du texte |
| Tab sur un texte sous un texte (AF) | **imbrique le texte** (+30px, x=126) : Notion autorise les enfants sous un texte |
| Maj+Tab sur ce texte | revient à la racine |
| `1. a` Entrée puis `b` (AF) | l'élément 2 reste numéroté |
| `- a` + Début + `[] ` (AF) | la puce **devient une tâche** |
| `- a` + Début + `# ` (AF) | la puce **devient un Titre 1** |
| `# ` au milieu d'un texte (AF) | **aucune conversion** (« a# bc ») |
| Retour arrière au début d'un Titre 1 (AFF) | le texte **fusionne avec le bloc de texte précédent en sautant le séparateur** (ici, l'enfant de l'encadré) — ni conversion en texte (AFFiNE), ni fusion avec le séparateur |
| Maj+Entrée dans un texte / une citation | saut de ligne **dans** le bloc |
| ⌘Entrée dans une citation (AFF) | **aucun effet** visible |
| ⌘Entrée dans une tâche (N) | **coche** la tâche |
| `a` + Échap + Retour arrière (N, AF) | Échap sélectionne le bloc, Retour arrière le **supprime** |
| ⌘A dans un bloc (N) | le caret disparaît (sélection du bloc, non détectée par le relevé) |

### 3.2 Saisie : ce que Notion fait et ne fait pas

| Saisie | AFFiNE / AppFlowy | Notion |
|---|---|---|
| `* ` | puce | **puce** ✓ |
| `[x] ` | tâche cochée | **tâche cochée** ✓ |
| `--` | — (AppFlowy) | **—** ✓ |
| `->` / `=>` | → / ⇒ (AppFlowy) | **→ / ⇒** ✓ |
| `**gras** `, `*it* `, `` `co` `` + espace | gras, italique, code | **gras, italique, code** ✓ |
| Sélection + ⌘B / ⌘E / ⌘⇧S / ⌘⇧H | — | gras / code / barré / surligné ✓ |
| Sélection + ⌘K | — | menu de lien (« Récentes », pages) ✓ |
| Sélection + ⌘⇧E | — | **équation en ligne** (𝑎𝑏𝑐) + bulle d'édition « Terminé » ✓ |

### 3.3 Fonctions présentes dans AFFiNE ou AppFlowy, **absentes de Notion** (mesuré)

| Fonction | Chez | Notion |
|---|---|---|
| Séparateur par `***` ou `___` | AFFiNE, AppFlowy | reste du texte (seul `---` marche) |
| Tâche par `-[] ` | AppFlowy | reste du texte |
| Langage du bloc de code par ```` ```js ```` | AFFiNE | crée le bloc de code, mais **« js » devient du contenu**, pas le langage |
| Barré par `~~ba~~ ` | AFFiNE | reste du texte |
| Lien par `[t](url) ` | AFFiNE | reste du texte |
| Liste numérotée commençant à 3 par `3. ` | AppFlowy | reste du texte (`1. ` marche) — **à confirmer** sur un bloc vide hors liste |
| ⌘Entrée dans une citation = saut de ligne | AFFiNE | aucun effet (Maj+Entrée le fait) |
| Retour arrière au début d'un titre = conversion en texte | AFFiNE | fusion avec le bloc de texte précédent |

**Pour Notion Flow** : la plupart de ces écritures sont du **Markdown standard** (`***`, `___`,
`~~barré~~`, `[t](url)`, ```` ```js ````, `3.`) qu'Obsidian comprend déjà. Le plugin les a donc sans
rien faire, et fait mieux que Notion sur ces points. Le seul vrai sujet est la **cohérence** : notre
menu slash et nos poignées ne doivent pas les casser.

## 4. Limites

- Lecture statique : les comportements d'AFFiNE et d'AppFlowy n'ont pas été exécutés ni mesurés.
- La table de hauteurs d'AFFiNE et ses marges sont des constantes lues, pas des mesures à l'écran.
- La ligne « Notion Flow aujourd'hui » repose sur une lecture rapide de `src/poignees/extension.ts` ;
  le comportement dans la gouttière reste à vérifier dans Obsidian.
