# Inventaire complet des blocs Notion → correspondance Obsidian

2026-12-03 · source : référence officielle de l'API (developers.notion.com/reference/block, 32 sections documentées) + observation réelle du compte (MCP). Base de la cartographie d'import v2 et du catalogue du menu slash v1.

## Vue d'ensemble

**32 types de blocs documentés** par l'API, plus la catégorie **Unsupported** (boutons, formulaires, Drive — détectables mais vides). Chaque bloc porte : `rich_text` (avec annotations gras/italique/barré/souligné/code + **couleur**), `color` de bloc (19 valeurs : couleurs pleines et `_background`), et `children` (imbrication universelle).

## Table de correspondance pour l'import v2

| Bloc Notion | Rôle | Équivalent Obsidian (import) | Remarques API |
|---|---|---|---|
| `paragraph` | paragraphe | paragraphe | couleur de bloc perdue (ou callout vide) |
| `heading_1` / `heading_2` / `heading_3` | titres | heading markdown | **`is_toggleable`** : titre dépliant → liste pliée + heading ; couleur → callout ou perte documentée |
| `bulleted_list_item` | liste à puces | liste à puces | imbrication infinie via `children` |
| `numbered_list_item` | liste numérotée | liste numérotée | |
| **To do** | case à cocher | tâche `- [ ]` | `checked: bool` |
| `quote` | citation | citation | couleur possible |
| `callout` | encadré | **callout Obsidian** (icône + type de couleur proches) | `icon` (emoji ou fichier), couleur |
| `code` | code | fence de code | `language`, `caption` |
| `divider` | séparateur | `---` | |
| `image` / `video` / `file` / `pdf` | médias | URL distante conservée **ou** téléchargée vers pièces jointes (option) | deux sources : `external.url` ou fichier Notion (download URL signée) |
| `bookmark` | marque-page | lien + bloc citation avec légende | `caption` |
| `embed` | iframe intégrée | **pas d'équivalent natif** → lien + note (les iframes ne passent pas en Markdown) | |
| `link_preview` | aperçu de lien | lien simple | |
| `link_to_page` | lien interne | **wikilink** | page ou base liée |
| `child_page` | sous-page | note liée + sous-dossier (cartographie validée) | |
| `child_database` | base inline | **fichier `.base` + embed** (vues limitées, cf. vues observées) | |
| `column_list` / `column` | **colonnes** | **callout `[!colonnes]` en grille CSS** avec sous-callouts `[!col]` et largeurs dans la signature (`|50-50`) ; lisible sans le plugin (callouts empilés) | v1.x ; dépend du drag de blocs ; à confronter à `horizontal-blocks` |
| `table` + `table_row` | tableau simple | tableau markdown ✓ | largeurs et couleurs de cellules perdues |
| `table_of_contents` | sommaire automatique | **bloc ```toc du plugin** (lit les titres via metadataCache, liens cliquables, se met à jour seul) | v1 ; observé dans un toggle chez l'auteur |
| `toggle` | bloc dépliant | liste pliée (`-` + contenu indenté) ou callout vide | children |
| `synced_block` | bloc synchronisé | **renvoi natif `![[note#^id]]`** — l'original reçoit un identifiant `^id`, chaque instance devient un embed Obsidian : la synchronisation est **préservée** (pas de copie figée) ; l'édition depuis l'embed peut s'appuyer sur le registre (`embed-editor`) ; source non partagée → placeholder (cas réel observé) | `synced_from` |
| `equation` | formule LaTeX | `$$…$$` ✓ | |
| `breadcrumb` | fil d'Ariane | omission (ou note) | |
| `template` | bouton modèle | **déprécié API depuis 2023** → contenu inline + note | |
| `mention` | mention d'utilisateur/date/page | texte `@nom` (date → propriété) | |
| **Meeting notes** 🆕 | notes de réunion | à documenter en v2 (page liée + modèle) | nouveau type 2025-2026 |
| **Tab** 🆕 | **onglets dans la page** | candidat **callout `[!onglets]`** (même modèle que les colonnes) | nouveau ; non observé dans le compte |
| **Transcription** 🆕 | transcription audio | à documenter en v2 | nouveau |
| **Couleur de bloc** (19 valeurs) | couleur de bloc/texte | **marqueur `%%couleur: bleu%%` en fin de bloc** (commentaire Obsidian, masqué nativement en lecture) → classe CSS `nf-bleu`/`nf-fond-violet` appliquée par le plugin en lecture et live preview ; entrée « Couleur » dans la poignée « … » et la toolbar | v1 ; 19 classes CSS suivant le thème clair/sombre |
| **Unsupported** (`button`, `form`, `drive`) | **non exposés** (contenu vide, seul le type est signalé) | **bloc-bouton du plugin « à reconfigurer »** pour les boutons ; placeholder pour les autres | confirmation API + docs |

## Enseignements pour obsidian-notion

1. **Le catalogue v1 du menu slash doit couvrir les blocs natifs Obsidian**, pas les blocs Notion sans équivalent (colonnes, onglets, TOC) — ceux-là sont des candidats de conversion documentés, pas des cibles d'implémentation.
2. **La couleur de bloc est omniprésente** dans l'API (19 valeurs) et **très utilisée** dans le compte réel (titres et quotes colorés observés) : la conversion couleur → callout est la principale perte esthétique de l'import ; à documenter dans le rapport d'import.
3. **Les titres dépliants** (`is_toggleable`) existent côté Notion : côté Obsidian, la combinaison heading + liste pliée est la correspondance la plus fidèle.
4. **Les nouveaux types** (Meeting notes, Tab, Transcription) confirment que l'import doit être **robuste à l'inconnu** : tout type non reconnu → bloc citation « bloc Notion non converti : `<type>` » avec le texte brut extrait quand disponible.
5. Les blocs médias ont **deux origines** (URL externe ou fichier Notion) : l'import doit gérer les deux, avec download URL signée pour les seconds.

## Cadre

Inventaire établi depuis la documentation publique de l'API Notion (référence Block, 32 sections) croisée avec l'observation réelle du compte de l'auteur (MCP). Aucun code Notion recopié.
