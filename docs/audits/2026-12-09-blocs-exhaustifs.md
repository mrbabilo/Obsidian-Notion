# Catalogue exhaustif des blocs Notion — session connectée (2026-12-09)

Étude demandée par l'auteur : chaque bloc Notion de manière exhaustive (fonctionnement /
interface utilisateur UX-UI). Source première : la localisation française servie à
l'éditeur **connecté** (`localeSetup-fr-FR-*.js`, parmi les 990 chunks de
`checks/notion-web-app/2026-12-09-editeur-connecte-sources/`, jamais versionné) —
analyse de chaînes statique : **aucun code Notion exécuté, aucun code recopié**, seuls
les libellés, descriptions et mots-clés officiels sont relevés (idées, pas de code),
conformément au cadre du dépôt public.

## Le catalogue : 112 types au registre

Chaque type porte sa **copy d'interface officielle** : libellé du menu slash,
description d'aide, et mots-clés de recherche floue (`fuzzySearchKeywords`) — la
matière exacte que le menu slash filtre. Les sections du menu (Suggestions / Blocs de
base / Média / Base de données, observées le même jour en DOM) sont codées hors
localisation ; 25 types étaient rendus dans le menu sur la page d'étude.

| Type interne | Libellé FR | Description FR (copy officielle) | Mots-clés de recherche |
|---|---|---|---|
| `abstract` | Abstract | Intégrer un projet Abstract | Abstract |
| `aiBlock` | IA | — | — |
| `aiFreePromptBlock` | Bloc IA | Générer du contenu à partir de n’importe quelle instruction | demander aide question instruction bloc d’IA contenu |
| `alias` | Lien vers une page | — | — |
| `asanaImport` | — | Importer des projets et tâches Asana dans Notion | Importation tâches projets Asana |
| `audio` | Audio | Intégrer depuis SoundCloud, Spotify… | Audio son musique |
| `boardView` | Vue Tableau | Créer une vue de base de données sous forme de tableau kanban | — |
| `bookmark` | Aperçu de lien Web | Enregistrer un lien comme aperçu visuel | Miniature lien Web aperçu |
| `breadcrumb` | Fil d’Ariane | Afficher l’emplacement actuel de la page | Fil d’Ariane |
| `bulletedList` | Liste à puces | Créer une liste à puces simple | Liste à puces |
| `button` | Bouton | Lancer des automatisations en un clic | Bouton automatisation modèle dupliquer btn |
| `calendarView` | Vue Calendrier | Créer une vue de base de données sous forme de calendrier | — |
| `callout` | Encadré | Mettre en valeur le texte | Encadré |
| `code` | Code | Capturer un extrait de code | Code |
| `codepen` | CodePen | Intégrer un CodePen | CodePen |
| `column2` | 2 colonnes | Créee deux colonnes de blocs | col c2 col2 colonnes bloc vertical 2col deux |
| `column3` | 3 colonnes | Créer trois colonnes de blocs | col c3 col3 3colonne colonnes 3col trois |
| `column4` | 4 colonnes | Créer quatre colonnes de blocs | col c4 col4 4colonne colonnes 4col quatre |
| `column5` | 5 colonnes | Créer cinq colonnes de blocs | col c5 col5 5colonne colonnes 5col cinq |
| `columnList` | Colonnes | Créer des colonnes composées de blocs. | col colonne colonnes bloc vertical |
| `confluenceApiImport` | — | Importer des documents Confluence dans Notion via l’API | Confluence |
| `csvImport` | — | Importer des données au format CSV dans Notion | Importation CSV |
| `custom` | Personnalisé | — | — |
| `customBlock` | Bloc personnalisé | Un bloc intégré personnalisé avec accès aux données Notion | widget de composant de bloc personnalisé |
| `customPage` | Page personnalisée | Une page plein écran personnalisée avec accès aux données Notion | — |
| `customView` | Vue personnalisée | Une vue de base de données personnalisée avec accès aux données Notion | widget de composant de vue personnalisée |
| `dashboardView` | Vue Dashboard | Créer une vue de base de données Dashboard | Créer une vue Dashboard |
| `database` | Base de données | — | — |
| `databaseFullPage` | Base de données – Pleine page | Ajouter une nouvelle base de données comme sous-page | Base de données pleine page BDD |
| `databaseInline` | Base de données – Intégrée | Ajouter une base de données intégrée à cette page | Base de données intégrée BDD |
| `deepnote` | Deepnote | Intégrer un bloc Deepnote | Deepnote |
| `divider` | Séparateur | Séparer visuellement les blocs | Ligne horizontale Séparateur ligne hr section —- |
| `donutChart` | Graphique en anneau | Créer un graphique en anneau à partir d’une base de données | — |
| `drawing` | Dessin | Dessiner et créer un diagramme sur un canevas infini | dessin diagramme toile illustration dessiner croquis tldraw griffonner carte mentale architecture peinture crayon |
| `drive` | Google Drive | Intégrer un document Google, une feuille de calcul Google… | Google Drive |
| `dropboxPaperImport` | — | Importer vos documents Dropbox Paper dans Notion | Importation Dropbox Paper |
| `embed` | Intégration | Pour des PDF, Google Maps et plus encore | Intégrer iFrame |
| `equation` | Équation - Bloc entier | Afficher une équation mathématique autonome | Équation formule mathématique LaTeX $$ |
| `evernoteImport` | — | Importer des notes Evernote dans Notion | Importation Evernote |
| `excalidraw` | Excalidraw | Intégrer un tableau blanc Excalidraw | Excalidraw |
| `externalObjectInstance` | Intégration | — | — |
| `factory` | Bouton de modèle | Dupliquer des blocs en un clic. | Bouton dupliquer modèle template |
| `feedView` | Vue Fil d’actualité | Créer une vue de base de données sous forme de fil d’actualité | — |
| `figma` | Figma | Intégrer un fichier Figma | Figma |
| `file` | Fichier | Charger ou intégrer avec un lien | Fichier joindre charger pièce jointe upload PJ téléverser |
| `folder` | Dossier | Organiser des fichiers dans un dossier | Fichiers du répertoire du dossier |
| `form` | — | Créer un formulaire de bout en bout | Formulaire |
| `framer` | Framer | Intégrer un prototype Framer | Framer |
| `galleryView` | Vue Galerie | Créer une vue de base de données sous forme de galerie | — |
| `genericImport` | — | Importer des données d’autres outils dans Notion | Importation générique universelle Zip |
| `gist` | Gist GitHub | Intégrer un Gist de GitHub | Gist GitHub |
| `googleDocsImport` | — | Importer des documents Google Docs dans Notion | Importation Google Docs |
| `header` | Titre 1 | Titre de grande section | Titre 1 # Titre 1 h1 |
| `header4` | Titre 4 | Titre de section plus petit | sous-sous-sous-titre 4 h4 quatre |
| `hex` | Hex | Intégrer une cellule Hex | Hex |
| `horizontalBarChart` | Graphique à barres horizontales | Créer un graphique à barres horizontales à partir d’une base de données | — |
| `htmlArtifact` | HTML | Charger ou lier un fichier HTML | page Web d’intégration d’artefact HTML |
| `htmlImport` | — | Importer des données au format HTML dans Notion | Importation HTML |
| `image` | Image | Charger ou intégrer avec un lien | Image Photo Gif Giphy img |
| `invision` | InVision | Intégrer un projet InVision | InVision |
| `lineChart` | Graphique en lignes | Créer un graphique linéaire à partir d’une base de données | — |
| `linkToPage` | Lien vers une page | Créer un lien vers une page existante | Lien vers page ltp |
| `linkedViewOfCollection` | Vue liée de la source de données | Ajouter une vue d’une source de données existante à cette page | Créer une vue liée de la source de données de la base de données db lv |
| `linkedViewOfCollectionMobile` | Vue liée | — | — |
| `listView` | Vue Liste | Créer une vue de base de données sous forme de liste | — |
| `loom` | Loom | Intégrer un enregistrement Loom | Loom |
| `mailBlock` | E-mail | Composer et envoyer des e-mails directement depuis Notion | mail e-mail rédiger envoyer message lettre communication boîte de réception |
| `mapView` | Vue Carte | Créer une vue de base de données sous forme de carte | — |
| `maps` | Google Maps | Intégrer une carte Google Maps | Google Maps |
| `markdownImport` | — | Importer des données au format texte ou markdown dans Notion | Importation texte et Markdown |
| `mermaidCode` | Code - Mermaid | Créer un diagramme en écrivant du code | mermaid diagramme graphviz logigramme code flowchart |
| `miro` | Miro | Intégrer un tableau Miro | Miro |
| `mixpanel` | Mixpanel | Intégrer un projet Mixpanel | Mixpanel |
| `mondayImport` | — | Importer des projets et tâches Monday dans Notion | Importation Monday |
| `numberChart` | Graphique numérique | Créer un graphique numérique à partir d’une base de données | — |
| `numberedList` | Liste numérotée | Créer une liste numérotée | Liste numérotée |
| `page` | Page | Intégrer une sous-page à l’intérieur de cette page | Page |
| `pdf` | PDF | Intégrer un PDF | PDF |
| `pdfImport` | — | Importer des données à partir d’un PDF dans Notion | PDF Importation Import |
| `quipImport` | — | Importer des documents Quip dans Notion | Importation Quip |
| `quote` | Citation | Enregistrer une citation | Citation |
| `replit` | Replit | Intégrer un bloc Replit | Replit |
| `simple_table` | Tableau | Ajouter du contenu sous forme de tableau simple à votre page | Tableau |
| `sketch` | Sketch | Intégrer un document Sketch | Sketch |
| `slide` | Diapositive | — | — |
| `subHeader` | Titre 2 | Titre de section moyenne | sous-titre 2 ## titre 2 h2 deux |
| `subSubHeader` | Titre 3 | Titre de petite section | sous sous-titre 3 ### titre 3 h3 trois |
| `tab` | Onglets | Organiser le contenu dans des onglets | — |
| `tableOfContents` | Table des matières | Afficher un plan de votre page | TDM Table des matières plan index |
| `tableRow` | Ligne de tableau | — | — |
| `tableView` | Vue Table | Ajouter une vue Table à une source de données nouvelle ou existante | — |
| `temporaryUI` | Interface utilisateur temporaire | — | — |
| `text` | Texte | Commencer à écrire du texte brut | Texte |
| `timelineView` | Vue Chronologie | Créer une vue de base de données sous forme de chronologie | — |
| `toDo` | Liste de tâches | Suivre les tâches avec une liste de tâches | À faire Liste de cases à cocher Faire |
| `toggle` | Menu dépliant | Les menus dépliants peuvent masquer et afficher le contenu qu’ils contiennent | Liste dépliante déplier réduire accordéon détails |
| `toggleFormatHeader` | Titre dépliant 1 | Masquer le contenu à l’intérieur d’un titre de grande taille | déplier le titre 1 h1 th1 |
| `toggleFormatHeader4` | Titre dépliant 4 | Masquer le contenu à l’intérieur d’un titre de plus petite taille | menu dépliant sous-sous-sous-titre 4 t4 quatre th4 |
| `toggleFormatSubHeader` | Titre 2 dépliant | Masquer le contenu à l’intérieur d’un titre de taille moyenne | déplier le sous-titre 2 h2 deux th2 |
| `toggleFormatSubSubHeader` | Titre dépliant 3 | Masquer le contenu à l’intérieur d’un titre de petite taille | déplier le sous sous-titre 3 h3 trois th3 |
| `transclusionContainer` | Bloc synchronisé | Synchroniser le contenu entre les pages | bloc synchronisé référence portail bloc intégrer groupe |
| `transcription` | Notes d’IA | Transformer les réunions en notes organisées | notes de réunion notes d’ia transcription dictée discours audio enregistrement vocal aimn |
| `trelloImport` | — | Importer des projets et tâches Trello dans Notion | Importation Trello |
| `tweet` | Tweet | Intégrer un tweet | Tweet |
| `typeform` | Typeform | Intégrer un formulaire Typeform | Typeform |
| `verticalBarChart` | Graphique à barres verticales | Créer un graphique à barres verticales à partir d’une base de données | — |
| `video` | Vidéo | Intégrer à partir de YouTube, Vimeo… | Vidéo |
| `whimsical` | Whimsical | Intégrer un tableau Whimsical | Whimsical |
| `wordImport` | — | Importer des documents Microsoft Word dans Notion | Importation Word |
| `workflowyImport` | — | Importer des documents Workflowy dans Notion | Importation Workflowy |

## Mécaniques transverses (des études du dépôt)

- **Slash** : `listbox`/`option`, filtre au fil de l'eau sans accents ni casse sur ces
  mots-clés, placeholder « /Saisissez du texte pour chercher », pied « Fermer le menu
  — esc », badge « Nouveau », raccourcis markdown affichés à droite (`#`, `[]`, ` ``` `…).
- **Transformation** : opération transactionnelle `from:"turn_into"` (étude DOM du
  2026-12-03) ; les chunks `turn_into` confirmés en session connectée (5 fichiers).
- **Poignées** : trois états d'aria (`dragHandleButton.ariaLabel`), drag
  transactionnel, indicateur de dépôt — v1 du plugin les porte.
- **Couleur de bloc** : 19 valeurs, marquées `%%couleur: x%%` côté Obsidian (v1).
- **Placeholder de bloc** : aucune clé `placeholder.<type>` dans la localisation
  française — ces textes vivent ailleurs (hors de portée en lecture de chaînes).

## Croisement avec l'inventaire d'import v2

L'inventaire (`inventaire-blocs-notion.md`) couvre les types **API** de l'import
(paragraph, headings, listes, quote, callout, code, divider, médias, bookmark, embed,
link_preview, link_to_page, child_page, child_database, columns, table, toc, toggle,
synced_block, equation, breadcrumb, template, mention, meeting notes, tab,
transcription, couleurs, unsupported). Le registre connecté ajoute **l'univers UI
complet** et révèle les types sans ligne d'inventaire — **à trancher pour l'import v2
ou v3** : intégrations tierces (`abstract`, `asanaImport`, autres services), IA
(`aiBlock`, `aiFreePromptBlock`), vues de base de données insérables inline
(`boardView`, `calendarView`, et leurs sœurs), `bookmark` (déjà couvert), `button`
(couvert en « non exposé »), et tout type rendu sur des offres non présentes dans ce
compte. Ces types non-API n'arrivent pas par l'API d'import : ils ne concernent que
l'édition (v1.x/v3) ou le signalement de contenu non importé.

## Limites

- Lecture de chaînes seule : les comportements (menus contextuels, options
  avancées par bloc, placeholders) ne sont pas tous dans la localisation — les
  mécaniques citées viennent des études DOM du dépôt, le reste est **explicitement
  inconnu**.
- Un compte, un instant : les types conditionnés par l'offre et les nouveautés
  graduelles ne sont pas tous rendus.
- Les libellés FR cités sont la copy officielle de Notion (faits de langue, pas du
  code) — aucune ligne de code Notion n'a été copiée dans ce dépôt.
