# Étude de l'API Notion — tables et bases de données

2026-12-03 · Rapport d'étude pour le projet **obsidian-notion** (plugin Obsidian « façon Notion »).
> Généralisé dans SavoirIA : notion-api-pieges-dates-importeur
Objectifs : (a) nourrir l'**import v2** depuis Notion, (b) établir la correspondance avec les **Bases d'Obsidian** (cœur 1.9+ : vues table/cards/list/kanban/map, formules, filtres, tris — **pas** de relations ni rollups natifs ; les backlinks/Dataview comptent les liens).

Méthode : lecture des sources officielles Notion (versions `.md` brutes de developers.notion.com, index `llms.txt`), de la doc d'aide Notion (`notion.com/help`) et de la doc Obsidian (`help.obsidian.md`), confrontation avec les observations réelles sur le compte de l'auteur (base « MATHS • Fiches » : 13 propriétés dont 7 relations et 2 rollups, 8 vues, format data source avec schéma SQLite, page-layout cover/title/properties/discussions/editor). Lecture seule : rien d'installé, rien de commité.

---

## 1. Vue d'ensemble du modèle d'objets

### 1.1 L'imbrication database → data source → page → view

Depuis la version d'API **`2025-09-03`** (septembre 2025), le modèle est :

```
Database (conteneur : titre, icône, cover, parent, is_inline, data_sources[])
 ├── Data source 1 (le « tableau » : properties = schéma, title, parent)
 │    ├── Page (ligne) → parent { data_source_id, database_id }
 │    │    ├── Property values (les cellules)
 │    │    └── Content blocks (le corps de la page)
 │    └── View(s) (filter, sorts, configuration de présentation)
 ├── Data source 2 (schéma indépendant, ses propres lignes)
 └── ...
```

- Une **database** « is an object that contains one or more data sources » ; le schéma (les `properties`) **n'apparaît plus** sur l'objet database mais sur chaque data source. Un champ `data_sources[]` (id + name) liste les sources. Source : <https://developers.notion.com/reference/database>.
- Une **data source** est « the individual table of data that lives under a database » ; les pages en sont les enfants et « page property values must conform to the property objects laid out in the parent data source object ». Les permissions se gèrent au niveau de la **database** (les data sources n'ont pas de réglages propres). Source : <https://developers.notion.com/reference/data-source>.
- Une **page** d'une data source a `parent: { type: "data_source_id", data_source_id, database_id }`. Ses valeurs de propriétés sont contraintes par le schéma. Source : <https://developers.notion.com/guides/data-apis/working-with-databases>.
- Une **view** est « scoped to a single data source within a database » : chaque vue porte `parent.database_id`, `data_source_id`, `type`, `filter`, `sorts`, `configuration`. Les vues se listent avec `GET /v1/views?database_id=…` ou `?data_source_id=…` et se récupèrent individuellement. Source : <https://developers.notion.com/reference/view> et <https://developers.notion.com/guides/data-apis/working-with-views>.

### 1.2 Ce qui a changé en 2025-09-03 (et ensuite)

| Changement | Détail | Source |
|---|---|---|
| Séparation database / data source | Le schéma migre de `database.properties` vers `data_source.properties` ; la database expose `data_sources[]`. Le code qui lit `database.properties` est du code d'avant 2025-09-03. | <https://developers.notion.com/reference/database>, <https://developers.notion.com/guides/data-apis/working-with-databases> |
| Nouvelle suite d'endpoints | `POST /v1/data_sources/{id}/query` (remplace `POST /v1/databases/{id}/query`, déprécié), `GET /v1/data_sources/{id}`, create/update data source. | <https://developers.notion.com/reference/data-source>, <https://developers.notion.com/reference/post-database-query> |
| Relations ciblent la data source | `relation.data_source_id` est la cible à utiliser dans les requêtes courantes ; `relation.database_id` reste fourni en réponse (compat). Avant 2025-09-03 : `database_id` en requête. | <https://developers.notion.com/reference/property-object> |
| Views API (première classe) | List/Retrieve/Create/Update/Delete view + view queries (`POST /v1/views/{id}/queries`) — requiert ≥ 2025-09-03. | <https://developers.notion.com/guides/data-apis/working-with-views> |
| 2026-03-11 | `archived` disparaît des requêtes/réponses au profit de `in_trash` (alias avant cette version). | <https://developers.notion.com/reference/database> |
| 2026-12-01 | **Une query ne renvoie plus que la propriété `title` de chaque page** sauf si `filter_properties` est passé explicitement (avant : toutes les propriétés). Filtres de groupe de statut `group_equals`/`group_does_not_equal` stabilisés (plus besoin de header beta). | <https://developers.notion.com/reference/query-a-data-source> |

Versions observées dans les exemples officiels actuels : `Notion-Version: 2026-12-01`. Pour l'import v2, viser ≥ `2025-09-03` (idéalement `2026-12-01` avec `filter_properties` systématique).

### 1.3 Confrontation avec l'observation réelle

Le format « data source » avec schéma SQLite généré observé chez l'auteur correspond au **serveur MCP Notion** (voir §8), pas à l'API REST : `notion-fetch` renvoie pour chaque data source son schéma et une URL `collection://`, et les outils SQL du MCP interrogent ces représentations. Le `page-layout` (cover/title/properties/discussions/editor) observé correspond au `page_layout` documenté côté MCP (`notion-update-data-source`, ressource `notion://docs/database-page-layouts`) : <https://developers.notion.com/guides/mcp/tools-databases-reference>. La doc développeurs ne décrit pas de `page_layout` dans l'objet data source REST — **à vérifier** s'il apparaît dans des versions futures.

---

## 2. Types de propriétés — liste exhaustive

Source principale : <https://developers.notion.com/reference/property-object> (24 types documentés). Règles communes : chaque propriété a `id` (stable malgré les renommages ; la propriété Name a toujours l'id `title`), `name`, `description`, `type`, et un objet de réglages du même nom que `type`. Réglages complets pour `title`, `rich_text`, `people`, `relation` → écritures OK ; types dit « read-only » : pas d'écriture de valeur de page. **Recommandé : max 500 propriétés / 50 Ko de schéma** par data source (<https://developers.notion.com/reference/data-source>).

Types de propriétés **Obsidian** (frontmatter) : **Text, List, Number, Checkbox, Date, Date & time, Tags** (<https://help.obsidian.md/properties>). Les valeurs URL/wikilink dans le frontmatter sont reconnues comme objets URL/Link par les Bases (<https://help.obsidian.md/bases/syntax>). Les Bases ajoutent deux familles de « propriétés » : **file properties** (`file.name`, `file.mtime`, `file.links`, …) et **formula properties** (définies dans le `.base`).

### Table exhaustive (24 types)

| Type Notion | Réglages de schéma | Lecture API | Écriture valeur | Correspondance Obsidian (import) | Remarques |
|---|---|---|---|---|---|
| `title` | `{}` — exactement un par data source, id toujours `title`, non déplaçable | ✓ | ✓ (rich text) | **Nom de fichier** (+ H1 optionnel) ; ne pas dupliquer en frontmatter | « It names each page » |
| `rich_text` | `{}` | ✓ | ✓ | propriété **Text** | array de rich text ; 2 000 caractères/segment, 100 segments/requête |
| `number` | `format` (44 formats : `number`, `number_with_commas`, `percent`, 39 devises, `bitcoin`…) | ✓ | ✓ | **Number** | le format ne change que l'affichage ; conserver le format dans un fichier de mapping (perte en frontmatter) |
| `select` | `options[]` : `id`, `name` (unique sans casse, pas de virgules), `color` (default/gray/brown/orange/yellow/green/blue/purple/pink/red), `description` | ✓ | ✓ (par `name` ou `id`) | **Text** (1 valeur) ; les emojis observés dans les options sont portés par le nom → conservés ; la **couleur** est perdue en frontmatter → mapping/couleur dans un meta | valeurs de page : `{id, name, color}` |
| `multi_select` | `options[]` (mêmes champs) — max 100 options | ✓ | ✓ | **List** | couleurs perdues ; 100 options max/requête |
| `status` | `options[]` + `groups[]` (`To-do`, `In progress`, `Complete`) + `default_option` (lecture seule) | ✓ | ✓ | **Text** (+ documenter les groupes et l'option par défaut dans le meta de mapping) | groupes gérés dans l'app ; créer `status: {}` génère les 3 options par défaut |
| `date` | `{}` | ✓ | ✓ (`{start, end, time_zone}`) | **Date** (ou Date & time) ; les **plages** (start+end) n'ont pas d'équivalent frontmatter → 2 propriétés (`X`, `X_fin`) ou texte ; `time_zone` perdu | filtres par dates relatives côté Notion (§5) |
| `people` | `{}` | ✓ | ✓ | **Text/List de noms** figés à l'import (pas d'objets personnes dans Obsidian) | valeurs : array d'users ; 100 users/requête ; la capability « user info » détermine nom/email visibles (§7) |
| `files` | `{}` | ✓ | ✓ | **List de liens** (URL externes conservées ; fichiers Notion → téléchargés en pièces jointes ou URL signées) | valeurs : `{name, type: external/file, …}` |
| `checkbox` | `{}` | ✓ | ✓ (booléen) | **Checkbox** ✓ | correspondance parfaite |
| `url` | `{}` | ✓ | ✓ (2000 caractères) | **Text** (reconnu comme URL par les Bases) | |
| `email` | `{}` | ✓ | ✓ (200 caractères) | **Text** | |
| `phone_number` | `{}` | ✓ | ✓ (200 caractères) | **Text** | |
| `relation` | `data_source_id` (cible en requête), `database_id` (réponse), `type: single_property` (one-way) ou `dual_property` (two-way, avec `synced_property_id/name`), `limit` (**lecture seule**, « max related pages », `null` = illimité) | ✓ (paginable) | ✓ | **List de wikilinks** ✓ — le cœur de la correspondance ; relation duale → l'inverse existe comme backlinks Obsidian ; résoudre les ids → titres via un registre | « single vs multi » : pas de type distinct — la limite `limit: 1` simule le single ; 100 relations/requête en écriture |
| `rollup` | `relation_property_name/id`, `rollup_property_name/id`, `function` (25 fonctions, §3) | ✓ (paginé, parfois `unsupported`) | ✗ (lecture seule) | **pré-calculé à l'import** (Number/Date/List selon la fonction), figé + note de provenance | pas d'équivalent natif Bases ; §3 |
| `formula` | `expression` (syntaxe Notion, §6 ; référence par id, tolère les renommages) | ✓ (`string`/`number`/`boolean`/`date`/`unsupported`) | ✗ | **pré-calculé à l'import** (valeur lue) + conserver l'expression dans le meta de mapping (non portable tel quel) | résultat peut être `null` ou `unsupported` |
| `created_time` | `{}` | ✓ | ✗ | **Date** figée en frontmatter (le mtime Obsidian n'est pas fiable pour un import) | idem pour tri/filtre natif (§5) |
| `created_by` | `{}` | ✓ | ✗ | **Text** (nom) | |
| `last_edited_time` | `{}` | ✓ | ✗ (readOnly, conforme à l'observation) | **Date** figée | |
| `last_edited_by` | `{}` | ✓ | ✗ | **Text** (nom) | |
| `unique_id` | `prefix` (string ou null, ex. `TASK`) ; numéro auto non écrivable | ✓ | ✗ (numéro) | **Text** (`PREFIX-42`) | filtres numériques dédiés (§5) |
| `place` | `{}` (ex-type « location ») | ✓ | ✓ (`{lat, lon, name, address, aws_place_id, google_place_id}`) | **Text** (`"nom (lat, lon)"`) ; vue map Notion perdue (§4) | nouvelle propriété 2025-2026 |
| `button` | `{}` en réponse ; **l'API ignore les réglages en écriture de schéma**, ne peut ni créer le bouton ni le presser | ✓ (vide) | ✗ | **ignoré** + placeholder documenté (conforme à la classification « Unsupported » de l'inventaire blocs) | actions de bouton non exposées |
| `verification` | `{}` — créée par Notion pour les **wikis**, non créable par schéma write | ✓ | ✓ (état + période) | **Text** (état) ou ignoré hors wikis | valeur : `{state: verified/expired/none, date, verified_by}` |

Types du champ « filter » non présents comme propriétés : les filtres `timestamp` (created_time/last_edited_time de page) et `ID` (unique_id) s'appliquent sans propriété dédiée (§5).

Confrontation observation : la base « MATHS • Fiches » (title, 2 select avec options colorées + emojis, text, number, last_edited_time readOnly, 7 relations, 2 rollups) se projette **intégralement** dans ce tableau sans type inconnu.

---

## 3. Rollups — fonctions, limites, recalcul Obsidian

### 3.1 Configuration

Un rollup « reads a property through a relation and applies a `function` » : `relation_property_name`/`id` (la relation **de cette** data source), `rollup_property_name`/`id` (la propriété **de la data source cible**), `function` (obligatoire en écriture). Source : <https://developers.notion.com/reference/property-object>.

### 3.2 Les 25 fonctions d'agrégation

Liste officielle complète : `count`, `count_values`, `empty`, `not_empty`, `unique`, `show_unique`, `percent_empty`, `percent_not_empty`, `sum`, `average`, `median`, `min`, `max`, `range`, `earliest_date`, `latest_date`, `date_range`, `checked`, `unchecked`, `percent_checked`, `percent_unchecked`, `count_per_group`, `percent_per_group`, `show_original`.

### 3.3 Limites API à connaître à l'import

- **Non calculés** par l'endpoint property-item (le résultat renvoie les items bruts + `type: "unsupported"`) : `show_unique`, `unique`, `median`, `count_per_group`, `percent_per_group`. Source : <https://developers.notion.com/reference/property-item-object>.
- Un rollup paginé renvoie `type: "incomplete"` tant que la dernière page n'est pas lue (ne jamais sommer une réponse partielle) ; résultat final dans `property_item.rollup` (`number`, `date`, ou `array` pour `show_original` — les valeurs sont alors dans `results`, pas dans le champ array).
- `unsupported` aussi quand la formule/rollup dépend de trop de pages liées ou de calculs imbriqués — **ce n'est ni 0 ni une absence récupérable en relançant**.
- Legacy (endpoint déprécié) : « if a formula depends on a page property that is a relation, and that relation has more than 25 references, only 25 will be evaluated » et « rollups and formulas that depend on multiple layers of relations may not return correct results ». Source : <https://developers.notion.com/reference/post-database-query>.
- Partage : si la base cible de la relation n'est pas partagée avec la connexion, « relation values [can be] empty or formula and rollup results incomplete » — ne pas interpréter un résultat vide comme une absence de données. Source : <https://developers.notion.com/reference/property-object>.

### 3.4 Recalcul côté Obsidian

| Famille de fonctions | Recalculable en Bases ? | Voie Obsidian |
|---|---|---|
| `count` (pages liées), `count_values`, `empty`/`not_empty`, `checked`/`unchecked`, `unique` sur une **List** | **Oui** — les Bases agrègent une propriété **à travers les lignes de la vue** (summaries : Average, Min, Max, Sum, Range, Median, Stddev, Earliest, Latest, Checked, Unchecked, Empty, Filled, Unique) | Mais attention : cela agrège **au niveau de la vue**, pas par ligne. Un « count de relations **par ligne** » n'est pas une summary : l'équivalent est `file.links.length()`/`file.backlinks` ou une formule sur la List issue de la relation (§6). Sources : <https://help.obsidian.md/bases/syntax>, <https://help.obsidian.md/bases/functions> |
| `sum`, `average`, `median`, `min`, `max`, `range` sur une propriété **des pages liées** | **Non** en Bases (pas d'agrégation cross-notes par ligne) | **Dataview** (TABLE par backlinks/relations) ou **pré-calcul à l'import** ; les Bases ne savent pas suivre une relation |
| `earliest_date`, `latest_date`, `date_range` | Non (idem) | pré-calcul à l'import |
| `percent_*`, `checked`, `unique` **en summary de vue** | **Oui** via les summaries par défaut + `summaries:` personnalisés (`values.mean()`…) | <https://help.obsidian.md/bases/syntax> |
| `show_original` | Oui — c'est juste la List des valeurs liées → la List de wikilinks importée **est** la valeur | la propriété relation suffit |
| `count_per_group`, `percent_per_group` | Équivalent : **groupBy** dans une vue + summary `Filled`/`Checked` par groupe (les Bases groupent et agrègent par groupe) | <https://help.obsidian.md/bases/views> |

**Décision d'import recommandée** : figer chaque rollup dans une propriété frontmatter (nom d'origine + suffixe du type), avec un fichier de mapping `rollup → (relation, propriété, fonction)` pour permettre un recalcul futur (Dataview ou mise à jour). Les rollups `count` sur relation duale sont les seuls « vivants » naturellement : ils re-deviennent calculables via les backlinks (`file.backlinks.length()`, performance-weighted — préférer inverser avec `file.links` quand c'est possible, cf. doc Bases).

Observation confirmée : les 2 rollups de la base réelle (un `count` sur relation, un rollup de relation → `show_original`) tombent dans les deux catégories les plus simples à reproduire.

---

## 4. Vues — types et paramètres

### 4.1 Les 10 types de vues de l'API

`table`, `board`, `calendar`, `timeline`, `gallery`, `list`, `form`, `chart`, `map`, `dashboard`. Source : <https://developers.notion.com/reference/view>. Chaque vue a en plus : `filter` (même forme que les filtres de query), `sorts` (même forme que les tris), `quick_filters` (barre de filtres), `configuration` (union discriminée par `type`), `position` (onglet), et le `create_database` (vue liée « linked database » sur une page). Source : <https://developers.notion.com/guides/data-apis/working-with-views>.

### 4.2 Paramètres par type de vue

| Vue | Paramètres de configuration | Notes |
|---|---|---|
| `table` | `properties[]` (visibilité, largeur, wrap, formats date/heure, `status_show_as`), **`group_by` optionnel**, `subtasks` (hiérarchie via relation auto-référencée : `display_mode` show/hidden/flattened/disabled, `filter_scope`), `wrap_cells`, `frozen_column_index`, `show_vertical_lines` | |
| `board` | **`group_by` obligatoire**, `sub_group_by` optionnel, `properties[]`, `cover` (`page_cover` / `page_content` / `property` + `property_id`), `cover_size` (small/medium/large), `cover_aspect` (contain/cover), `card_layout` (list/compact) | le groupBy sur **relation** est autorisé (§4.4) — conforme à l'observation (boards groupés par relation, `hideEmptyGroups`) |
| `gallery` | `properties[]`, `cover` (mêmes 3 sources — `page_content` = première image du contenu de page ≈ « page_content_first » observé ; `page_cover` = couverture de page), `cover_size`, `cover_aspect`, `card_layout` | |
| `list` | `properties[]` | minimal |
| `calendar` | **`date_property_id` obligatoire**, `properties[]`, `view_range` (week/month), `show_weekends` | |
| `timeline` | **`date_property_id` obligatoire**, `end_date_property_id`, `properties[]`, `show_table`, `table_properties`, `preference` (zoom_level hours→5_years, center_timestamp), `arrows_by` (flèches de dépendance via relation), `color_by` | |
| `map` | `height`, **`map_by`** (propriété de localisation = `place`), `properties[]` | |
| `form` | `is_form_closed`, `anonymous_submissions`, `submission_permissions` | saisie |
| `chart` | **`chart_type`** obligatoire (column/bar/line/donut/number), `x_axis` (group-by) + `y_axis` (`aggregator`: count, count_values, sum, average, median, min, max, range, unique, empty, not_empty, percent_empty, percent_not_empty, checked, unchecked, percent_checked, percent_unchecked, earliest_date, latest_date, date_range) ou mode `results` brut, `stack_by`, `hide_empty_groups`, `legend_position`, `show_data_labels`, `color_by_value`, `reference_lines[]`, etc. | agrégations = quasi les fonctions de rollup |
| `dashboard` | `rows[]` de widgets (chaque widget = une vue d'un autre type ; read-only, max 4 widgets/ligne) | pas de dashboard imbriqué |

Group-by (commun table/board/chart) : `type` = select, multi_select, status (`group_by: "group"` ou `"option"`), **`relation`**, person/created_by/last_edited_by, date/created_time/last_edited_time (`relative`/`day`/`week`/`month`/`year` + `start_day_of_week`), text/title/url/email/phone_number (`exact`/`alphabet_prefix`), number (buckets `range_start`/`range_end`/`range_size`), checkbox, formula (group-by imbriqué selon le type de résultat). Chaque group-by porte `sort` (manual/ascending/descending) et **`hide_empty_groups`**. Sources : <https://developers.notion.com/guides/data-apis/working-with-views> (Group-by configuration).

### 4.3 Correspondance avec les vues Bases d'Obsidian

Vues Bases natives : **table** (1.9), **cards** (1.9), **list** (1.10), **Kanban** (1.14), **map** (1.10, plugin Maps) ; d'autres layouts peuvent venir de plugins communautaires. Chaque vue Bases a : `filters` (globales + par vue, concaténées en AND), `sorts` (plusieurs, prioritaires), `groupBy` (**une seule** propriété + direction ASC/DESC, `groupOrder` pour l'ordre/visibilité manuels des groupes, `null` = groupe vide), `summaries` par propriété, `limit`, `order` (colonnes affichées), `properties.displayName`. Sources : <https://help.obsidian.md/bases/views>, <https://help.obsidian.md/bases/syntax>.

| Vue Notion | Cible Obsidian Bases | Ce qu'on garde | Ce qu'on perd |
|---|---|---|---|
| `table` | `type: table` | filter/sorts/limit/colonnes visibles (order)/summaries | largeurs de colonnes, gel de colonnes, wrap, formats de date par colonne, subtasks hiérarchiques |
| `board` (groupBy select/status/date/text…) | `type: kanban` (1.14) | groupBy + direction + groupOrder (ordre manuel des groupes) ; hideEmptyGroups → émulation par `groupOrder` listant les groupes voulus | sous-groupes (`sub_group_by`) |
| `board` **groupBy relation** | `type: kanban` avec `groupBy.property` = la **List de wikilinks** issue de la relation | possible ✓ : une propriété note de type List est groupable ; chaque lien = un groupe ; `groupOrder` pour l'ordre/visibilité | le groupement par valeur exacte de lien exige que les wikilinks soient normalisés (titres stables) ; pas de comptage natif par groupe (les summaries par groupe restent possibles) |
| `gallery` | `type: cards` | grille de cartes | `cover` : cards Obsidian affiche les images de la note ; le choix « page_cover vs page_content vs propriété file » est **perdu** (heuristique interne) ; cover_size/aspect |
| `list` | `type: list` (1.10) | liste | propriétés affichées limitées selon le layout |
| `calendar` | **aucune vue native** | → note de rapport d'import ; dégradation en table triée par date (ou plugin communautaire) | tout le rendu calendrier |
| `timeline` | aucune | idem | zoom, flèches de dépendance |
| `chart` | aucune native documentée à ce jour (**à vérifier** selon versions récentes/plugins) | les agrégations restent reproduites via `summaries` dans une vue table | le rendu graphique |
| `form` | aucune | → ignoré + documenté | saisie |
| `map` | `type: map` (1.10, plugin Maps) si propriété de localisation | pins si lat/lon importés en 2 nombres ou format lisible | `map_by` nommé différemment ; dépendance plugin |
| `dashboard` | aucun (un .base = un ensemble de vues) | recréer les widgets en vues du .base | la grille de mise en page |

Bonus Bases sans équivalent Notion API : embed `![[File.base]]` / `![[File.base#Vue]]`, export CSV, limit.

### 4.4 GroupBy sur une relation — verdict

- **Notion** : autorisé et documenté (`group_by.type: "relation"` sur table et board) — l'observation (3 boards groupés par une relation, `hideEmptyGroups`) est conforme. Source : <https://developers.notion.com/guides/data-apis/working-with-views>.
- **Bases Obsidian** : possible ✓ via la propriété **List de wikilinks** (tout `note.*` est groupable ; `groupBy` + `groupOrder` + `null` pour les vides). Contrainte : une ligne avec plusieurs liens tombe dans plusieurs groupes ou dans le groupe de sa première valeur selon l'implémentation — **à vérifier** empiriquement sur des cartes multi-liens ; le `hideEmptyGroups` Notion s'émule par `groupOrder`.

### 4.5 Interroger une vue (utile pour comparer l'import)

« View queries » : `POST /v1/views/{id}/queries` → `query_id` + première page (cache ~15 min), pagination par `query_id`, suppression recommandée. On ne peut **pas** empiler de filtres sur la définition sauvegardée ; le jeu de résultats est plafonné à 10 000 comme les queries (non fenêtrable). Pour lire toutes les lignes derrière une vue : lire `view.filter`, l'appliquer à une query de data source fenêtrée, et ré-appliquer `view.sorts` localement. Sources : <https://developers.notion.com/guides/data-apis/working-with-views> (Querying a view), <https://developers.notion.com/guides/data-apis/query-large-data-sources>.

---

## 5. Filtres — opérateurs par type

Source : <https://developers.notion.com/reference/filter-data-source-entries>. Un filtre = `{property: nom ou id, <type>: condition}` ; composés `and`/`or` (imbrication max 2 niveaux) ; sans filtre → toutes les pages non archivées ; `archive_status` (active/archived/all) s'applique **avant** les filtres.

| Type de condition | Opérateurs |
|---|---|
| `checkbox` | `equals`, `does_not_equal` (booléens) |
| `date` (aussi pour `created_time`/`last_edited_time` de page) | `equals`, `before`, `after`, `on_or_before`, `on_or_after` (ISO 8601 ou relatifs : `today`, `tomorrow`, `yesterday`, `one_week_ago`, `one_week_from_now`, `one_month_ago`, `one_month_from_now`), `is_empty`, `is_not_empty`, `past_week`, `past_month`, `past_year`, `this_week`, `next_week`, `next_month`, `next_year` ; **un seul opérateur par condition** (une plage = `and` de 2 conditions) |
| `rich_text` | `equals`, `does_not_equal`, `contains`, `does_not_contain`, `starts_with`, `ends_with`, `is_empty`, `is_not_empty` |
| `number` | `equals`, `does_not_equal`, `greater_than`, `greater_than_or_equal_to`, `less_than`, `less_than_or_equal_to`, `is_empty`, `is_not_empty` |
| `select` | `equals`, `does_not_equal` (string **ou tableau** multi-valeurs), `is_empty`, `is_not_empty` |
| `multi_select` | `contains`, `does_not_contain` (string ou tableau), `is_empty`, `is_not_empty` |
| `status` | `equals`, `does_not_equal` (noms d'options ; sur 2026-12-01 un nom de groupe → erreur), `group_equals`, `group_does_not_equal` (groupes), `is_empty`, `is_not_empty` |
| `people` (aussi created_by/last_edited_by) | `contains`, `does_not_contain` (UUID ou **`"me"`**), `is_empty`, `is_not_empty` |
| `relation` | `contains`, `does_not_contain` (UUID de page), `is_empty`, `is_not_empty` |
| `files` | `is_empty`, `is_not_empty` |
| `formula` | condition selon le type de résultat : `string` (→ rich_text), `number`, `checkbox`, `date` |
| `rollup` | selon la valeur calculée : `any`/`every`/`none` (tableau), `date` (condition date), `number` (condition nombre) |
| `timestamp` (sans `property` !) | `timestamp: "created_time"` ou `"last_edited_time"` + condition date |
| `ID` (unique_id) | `equals`, `does_not_equal`, `greater_than`, `greater_than_or_equal_to`, `less_than`, `less_than_or_equal_to` |
| `verification` | `status` / `does_not_equal` (`verified`, `expired`, `none`) |

**Transposition en filtres Bases** : un filtre Bases = expression `and`/`or`/`not` de comparaisons (`==`, `!=`, `>`, `>=`, `<`, `<=`) et de fonctions (`file.hasTag()`, `file.inFolder()`, `file.hasLink()`, `contains()`, `isEmpty()`…). Mapping direct : `equals`→`==`, `contains` (texte)→`.contains()`, `starts_with`→`startsWith()`, `ends_with`→`endsWith()`, `is_empty`→`.isEmpty()` ou `!isTruthy()`, comparaisons nombre/date→opérateurs ; les dates **relatives** Notion se réécrivent avec `today()`/`now()` + arithmétique de durées (`file.mtime > now() - "1 week"`). Les filtres Notion sur relation (`contains <id>`) deviennent des tests sur la List de wikilinks (`.contains(link("Titre"))`). Les quick_filters et les filtres de groupe de statut n'ont pas d'équivalent UI Bases (mais se traduisent en filtres de vue). Sources : <https://help.obsidian.md/bases/syntax>, <https://help.obsidian.md/bases/views>.

---

## 6. Langage de formules Notion → formules Bases

### 6.1 Syntaxe Notion

Schéma : `{formula: {expression: 'prop("Estimate") * 2'}}` — `prop("Nom")` par nom courant, stockage par id (tolère les renommages) ; expression non parseable → `validation_error` ; si non représentable, la réponse utilise des références `{{notion:block_property:…}}` (valides aussi en requête). Source : <https://developers.notion.com/reference/property-object>.

Fonctions principales (référence officielle <https://www.notion.com/help/formula-syntax>, guide <https://www.notion.com/help/formulas>) :

- **Conditionnelles** : `if`, `ifs`, ternaire `X ? Y : Z`, `empty()`
- **Texte** : `length`, `substring`, `contains`, `test` (regex), `match`, `replace`, `replaceAll`, `lower`, `upper`, `repeat`, `link`, `style` (b/u/i/c/s + 9 couleurs + `_background`), `unstyle`, `format`
- **Maths** : `+ - * / % ^`, `add/subtract/multiply/divide/mod/pow`, `min`, `max`, `sum`, `median`, `mean`, `abs`, `round`, `ceil`, `floor`, `sqrt`, `cbrt`, `exp`, `ln`, `log10`, `log2`, `sign`, `pi`, `e`, `toNumber`
- **Dates** : `now`, `today`, `minute`, `hour`, `day` (1=lundi…7=dimanche), `date`, `week` (ISO), `month`, `year`, `dateAdd(d, n, unité)`, `dateSubtract`, `dateBetween(d1, d2, unité)` (unités : years, quarters, months, weeks, days, hours, minutes), `dateRange`, `dateStart`, `dateEnd`, `timestamp`, `fromTimestamp`, `formatDate`, `parseDate`
- **Listes** : `at`, `first`, `last`, `slice`, `concat`, `join`, `includes`, `unique`, `sort`, `reverse`, `map(current)`, `filter(current)`, `find`, `findIndex`, `some`, `every(current)`
- **Personnes/pages** : `name()`, `email()`, `id` ; **relation en formule** : `prop("Tasks").length()`, `.filter(current.prop("Status") !== "Done")` (listes de pages)
- **Logique** : `and`, `or`, `not`, `==`, `!=`, `>`, `>=`, `<`, `<=`

Types de résultats API : `string`, `number`, `boolean`, `date`, `unsupported` (voire `null`). Source : <https://developers.notion.com/reference/page-property-values>.

### 6.2 Équivalences partielles avec les formules Bases

Formules Bases = mêmes familles, syntaxe méthode-sur-objet, système de types (string, number, boolean, **date, duration**, list, link/file, url, object, regex). Sources : <https://help.obsidian.md/bases/functions>, <https://help.obsidian.md/bases/syntax>.

| Notion | Bases Obsidian | Fidélité |
|---|---|---|
| `prop("X")` | `note.X` (ou `X`) / `file.X` / `formula.X` | ✓ |
| `if(c, a, b)`, `ifs` | `if(c, a, b)` (ternaire `? :` non documenté) | ✓ |
| `empty(x)` | `.isEmpty()` / `isTruthy()` | ✓ |
| `length("txt")` | `.length` (champ) / `length()` | ✓ |
| `contains/replaceAll/lower/upper/repeat/reverse/slice/replace/test` | `.contains()/.containsAll()/.containsAny()`, `.replace()`, `.lower()`, `.upper()`, `.repeat()`, `.reverse()`, `.slice()`, `.split()`, `.startsWith()`, `.endsWith()`, `.title()`, `.trim()` ; regex → type regex `.matches()` | ✓ presque 1:1 |
| `format(v)`, `formatDate(d, fmt)` | `toString()`, `d.format("YYYY-MM-DD")` | partiel (styles `style()` sans équivalent) |
| `dateAdd(d,n,"days")` / `dateSubtract` | `d + "1d"` / `d - "2h"` (arithmétique de durées) | ✓ |
| `dateBetween(d1,d2,"days")` | `d1 - d2` → duration (extraire `.days` etc.) | ✓ |
| `now()` / `today()` | `now()` / `today()` | ✓ |
| `year/month/week/day/date/hour/minute` | champs date (`now().hour`…) + `.date()`, `.time()`, `.relative()` | ✓ |
| `sum/mean/median/min/max` sur liste | `list.mean()`, `.sort()`, `.unique()`, `.filter()`, `.map()`, `.reduce()`, `.flat()`, `.join()`… (pas de `median` documenté sur liste — `values.median()` existe en summary) | partiel |
| `style("x","red","b")` | aucune (HTML via `html()`/`escapeHTML()` seulement) | ✗ |
| `prop("Relation").filter(current.prop("Status")=="Done")` | **impossible en Bases** (pas de traversée de relation/note liée) ; les listes Bases opèrent sur leurs propres éléments | ✗ — écroulement des formules qui traversent des relations |
| `id`/`name()`/`email()` sur personnes | aucune notion de personne | ✗ (figer en texte) |

**Politique d'import** : les formules **sans relation** se traduisent pour la plupart quasi 1:1 ; celles qui traversent une relation ne le peuvent pas — exporter la **valeur calculée** en frontmatter + garder l'expression dans le fichier de mapping.

---

## 7. Limites, quotas, authentification, modèle de partage

### 7.1 Rate limits

Source : <https://developers.notion.com/reference/request-limits>.

| Limite | Valeur |
|---|---|
| Par connexion, plans Business/Enterprise | **600 req/min** (10/s moyen) |
| Par connexion, autres plans | **180 req/min** (3/s moyen) |
| **Query de data source** | limite séparée ≈ **3 req/s par connexion** (HTTP 429 + `Retry-After`) |
| Par workspace (partagée entre connexions) | budget propre au plan ; `Retry-After` peut dépasser 1 min |
| Réponses | 429 `rate_limited` (+ `rate_limit_reason`), 529 `service_overload` (retry comme 429) ; **toujours respecter `Retry-After`** ; SDK JS : retry auto |
| Écriture 503 | peut avoir été appliquée quand même → lire `additional_data.retry_guidance` / `committed_resource_id`, **ne pas rejouer** aveuglément |

### 7.2 Tailles

- Payload : **1000 blocs / 500 Ko** max ; 100 éléments de tableau de blocs.
- Valeurs : rich text 2 000 caractères par segment (100 segments max par requête), URL 2 000, email/téléphone 200, **multi-select 100 options**, **relation 100 pages liées par requête** (une relation peut en contenir plus — paginer via property item), people 100.
- Pagination générale : `page_size` 1–100 (défaut 100), `start_cursor`/`next_cursor` opaques, `has_more`. Source : <https://developers.notion.com/reference/pagination>.
- **Query de data source : 10 000 résultats max par requête** ; au plafond, `has_more` passe à `false` **et** chaque page porte `request_status: {type: "incomplete", incomplete_reason: "query_result_limit_reached"}`. Contournement officiel : fenêtrage par `created_time` ascensif (jamais `last_edited_time`), dédoublonnage par id, ou helpers SDK `iterateAllDataSourceRows` (≥ v5.23). Sources : <https://developers.notion.com/reference/query-a-data-source>, <https://developers.notion.com/guides/data-apis/query-large-data-sources>.
- Schéma : ~500 propriétés / ~50 Ko recommandé max. Sources : <https://developers.notion.com/reference/data-source>.

### 7.3 Capacités des intégrations

Source : <https://developers.notion.com/reference/capabilities>.

- **Contenu** : `read content` / `update content` / `insert content` (combinables librement). Pour l'import : `read content` suffit ; une connexion en lecture seule peut appeler retrieve database/data source mais pas update.
- **Commentaires** : read/insert (les discussions de page-layout observées sont hors périmètre property).
- **Utilisateurs** : aucune info / sans email / avec email → détermine ce que renvoient les propriétés `people`/`created_by` et `GET /users`. Pour l'import, « user info sans email » suffit.
- Point d'accès : `https://api.notion.com`, `Authorization: Bearer <token>` + `Notion-Version` ; ids avec ou sans tirets ; ISO 8601. Source : <https://developers.notion.com/reference/intro>.

### 7.4 Modèle de partage

- « Before a connection can query a database, the database must be shared with the connection » — sinon **404** (pas 403) ; pareil pour les vues (404 si pas d'accès au parent). Sources : <https://developers.notion.com/reference/post-database-query>, <https://developers.notion.com/guides/data-apis/working-with-views>.
- Une connexion ajoutée à une page accède à ses enfants (pages, bases inline) — <https://developers.notion.com/reference/capabilities>.
- **Linked databases** : « API access requires sharing the original database with the connection. Sharing only the page that contains a linked view is not enough » — <https://developers.notion.com/guides/data-apis/working-with-databases>.
- **Synced blocks** : la source non partagée est inaccessible — l'instance renvoie `synced_from` sans contenu ; c'est le cas réel déjà prouvé chez l'auteur (cohérent avec `inventaire-blocs-notion.md` §synced_block).
- Relations/rollups : la base **cible** doit aussi être partagée, sinon valeurs de relation vides et rollups/formules incomplets — <https://developers.notion.com/reference/property-object>.
- Search (`POST /v1/search`) ne renvoie que ce à quoi la connexion accède ; attention aux limites documentées avant d'utiliser search comme inventaire — <https://developers.notion.com/reference/post-search>, <https://developers.notion.com/reference/search-optimizations-and-limitations>.

---

## 8. Le « schéma SQLite généré » — que vaut-il pour l'import ?

Ce que l'auteur observe (format « data source » avec schéma SQLite, types TEXT / JSON arrays / FLOAT, commentaires « JSON array of page URLs », champ `notAvailableInQuerySql`) **ne provient pas de l'API REST** : c'est la représentation du **serveur MCP Notion**.

- `notion-query-data-sources` (mode `rows` ou SQL) : « Query Notion data sources with SQL » ; le mode SQL exécute du **SQLite en lecture seule**. Source : <https://developers.notion.com/guides/mcp/tools-databases-reference>.
- `notion-query-multiple-data-sources` : « Runs one read-only **SQLite** query across 2 to 10 data sources » — il faut d'abord **`notion-fetch`** chaque data source pour obtenir son **schéma et son URL `collection://`**, puis passer ces URLs comme noms de tables quotés. Filtres/sorts des vues sauvegardées **non appliqués** en SQL (tout en `WHERE`).
- Typage observé cohérent avec la doc : les propriétés rich text sont exposées en **chaînes Markdown Notion** ; « SQL output can omit mention text, link targets, and formatting » (avertissement officiel répété deux fois) ; les relations en JSON array de page URLs ; les nombres en FLOAT.
- `notAvailableInQuerySql` : champ de la représentation MCP signalant les propriétés non requêtables en SQL (typiquement formules/rollups et valeurs calculées) — **à vérifier** (non documenté publiquement ; cohérent avec le fait que le SQL porte les données brutes, pas les calculs).
- Quotas MCP : SQL multi-sources illimité sur Business/Enterprise avec Notion AI ; sinon **allocation horaire partagée** (rows mode comprise) avec `usage_limit_reached` ; jusqu'à 1 000 mentions résolues par requête. Les view queries (mode view) restent sans quota outil.

**Verdict pour l'import v2** : le schéma SQLite est un **outil d'inspection rapide** (joindre deux bases, vérifier une option, lister les valeurs de select) mais il n'est **pas contractuel** : formatage possiblement omis, résultats tronqués, quotas, aucune garantie de stabilité de schéma, et il ne décrit pas les vues. L'import doit s'appuyer sur **l'API REST** (§recette) ; le SQL MCP peut servir d'outil de contrôle humain pendant le développement.

---

## 9. Tables simples (bloc `table` + `table_row`) — à ne pas confondre

- Une table simple est un **bloc de contenu de page**, pas une base : `type: "table"` avec `table_width`, `has_column_header`, `has_row_header`, et désormais `merged_cells[]` (fusions avec `row_index/column_index/row_span/column_span`) ; les lignes sont des blocs enfants `table_row` avec `cells` (array de rich text). Sources : <https://developers.notion.com/reference/block>.
- L'API n'expose **aucune** sémantique de colonne (pas de types par colonne, pas de filtres/tris) : l'import v2 les convertit en tableaux Markdown (décision déjà prise dans `inventaire-blocs-notion.md` : « table + table_row → tableau markdown ✓, largeurs et couleurs de cellules perdues ») ; les cellules fusionnées n'ont pas d'équivalent Markdown → aplatir (le `merged_cells` permet au moins de détecter et documenter les fusions).
- Les vraies bases inline apparaissent comme bloc `child_database` (lien vers l'objet database) — c'est le point d'entrée de l'import, pas `table`.

---

## 10. Ce que l'import v2 doit faire concrètement (recette)

1. **Auth & version** : token d'intégration interne, capability `read content` + user info (sans email suffit) ; header `Notion-Version: 2025-09-03` minimum (cible `2026-12-01` pour `filter_properties`). URLs absolues `https://api.notion.com/v1/…`.
2. **Découverte** : `POST /v1/search` (type data sources) → inventaire des bases accessibles ; pour chaque base : `GET /v1/databases/{id}` (titre, icône, cover, parent, `data_sources[]`, `is_inline`) ; `GET /v1/data_sources/{id}` (schéma complet) ; `GET /v1/views?database_id=…` puis `GET /v1/views/{id}` pour chaque vue (filter, sorts, quick_filters, configuration).
3. **Extraction des lignes** : `POST /v1/data_sources/{id}/query`, `page_size: 100`, `sorts: [{timestamp: "created_time", direction: "ascending"}]` (pour le fenêtrage), `filter_properties` explicite (sur 2026-12-01 sinon title seul !). **Vérifier `request_status.type === "incomplete"` sur CHAQUE page** → fenêtrage `created_time` (dédup par id). Gérer 429/529 (attendre `Retry-After`), 503 d'écriture sans rejeu. Relations > 100 ou rich text longs : `GET /v1/pages/{id}/properties/{prop}` paginé.
4. **Conversion des propriétés** : suivre la table du §2. Registre `page_id → note cible` construit **au fil de l'eau** pour résoudre les relations en wikilinks (les relations entre bases → wikilinks inter-notes). Les people → noms figés. Les rollups/formules → valeurs pré-calculées + mapping d'origine (§3, §6). Fichier unique de mapping par base : options select/status (id, nom, couleur, emoji, description), formats number, groupes de status, expressions de formules, définitions de rollups, correspondance des vues.
5. **Génération des Bases** : un `.base` par data source ; `filters` globales = `file.inFolder(<dossier importé>)` et/ou `file.hasTag(<tag de base>)` ; pour chaque vue Notion représentable : une vue Bases (table→table, gallery→cards, board→kanban, list→list, map→map si plugin) avec `filters` traduites (§5), `sortBy`/`groupBy` (§4), `groupOrder` pour l'ordre manuel et l'émulation de `hideEmptyGroups`, `summaries` pour les agrégations de titre de vue, `limit`. Vues non représentables (calendar, timeline, chart, form, dashboard) : les dégrader en table triée pertinente + ligne dans le rapport d'import.
6. **Vérifications d'égalité** : compter les lignes par vue (view query `total_count` vs nombre de notes filtrées), échantillonner des rollups `count` (backlinks) et des groupements (kanban par relation), contrôler les options select (valeur exacte avec emoji).
7. **Rapport d'import** : lister explicitement tout ce qui est perdu ou figé — couleurs d'options, plages de dates, people vivants, formules non portées, rollups figés, vues dégradées, sous-tâches hiérarchiques, `status_show_as`, formats number/date par colonne, quick_filters, dashboards.
8. **Robustesse** : tout type de propriété inconnu (l'API en ajoute régulièrement — `place` est très récent) → propriété Text avec le JSON sérialisé + signalement ; 404 sur une base liée ou cible de relation = non-partagé → placeholder documenté (même politique que les synced blocks).

---

## 11. Sources citées

Documentation développeurs Notion (versions `.md` officielles) :

1. <https://developers.notion.com/llms.txt> — index complet de la doc
2. <https://developers.notion.com/reference/intro> — base URL, conventions
3. <https://developers.notion.com/reference/database> — objet Database
4. <https://developers.notion.com/reference/data-source> — objet Data source (+ sync metadata, limites schéma)
5. <https://developers.notion.com/reference/property-object> — les 24 types de propriétés, options, relation, rollup, formule
6. <https://developers.notion.com/reference/page-property-values> — valeurs par type, résultats de formule, unsupported
7. <https://developers.notion.com/reference/property-item-object> — property items paginés, rollups incomplete/unsupported
8. <https://developers.notion.com/reference/query-a-data-source> — query, archive_status, filter_properties, plafond 10 000
9. <https://developers.notion.com/reference/filter-data-source-entries> — opérateurs de filtres par type
10. <https://developers.notion.com/reference/sort-data-source-entries> — objets de tri
11. <https://developers.notion.com/reference/post-database-query> — endpoint legacy déprécié (2025-09-03) + limite 25 refs
12. <https://developers.notion.com/reference/view> — objet View, types de vues
13. <https://developers.notion.com/guides/data-apis/working-with-databases> — guide structure db/data source/page
14. <https://developers.notion.com/guides/data-apis/working-with-views> — guide complet des vues et configurations
15. <https://developers.notion.com/guides/data-apis/query-large-data-sources> — fenêtrage created_time, helpers SDK
16. <https://developers.notion.com/reference/request-limits> — rate limits et tailles
17. <https://developers.notion.com/reference/pagination> — page_size/curseurs
18. <https://developers.notion.com/reference/capabilities> — capacités des connexions
19. <https://developers.notion.com/reference/post-search> — search (périmètre partagé)
20. <https://developers.notion.com/reference/search-optimizations-and-limitations> — limites de search
21. <https://developers.notion.com/reference/block> — blocs table/table_row/child_database
22. <https://developers.notion.com/guides/mcp/tools-databases-reference> — MCP : SQL SQLite, page_layout, quotas

Aide Notion :

23. <https://www.notion.com/help/formula-syntax> — syntaxe et liste des fonctions de formules
24. <https://www.notion.com/help/formulas> — guide des formules (exemples, automations)

Doc Obsidian :

25. <https://help.obsidian.md/properties> — types de propriétés frontmatter
26. <https://help.obsidian.md/bases> — introduction aux Bases
27. <https://help.obsidian.md/bases/syntax> — syntaxe .base (filters, formulas, summaries, groupBy, types)
28. <https://help.obsidian.md/bases/views> — layouts de vues Bases et réglages
29. <https://help.obsidian.md/bases/functions> — fonctions de formules Bases

---

## 12. Points incertains (« à vérifier »)

1. **`notAvailableInQuerySql`** : non documenté publiquement ; hypothèse = marqueur MCP des propriétés exclues du schéma SQL (formules/rollups). À confirmer sur une vraie data source via `notion-fetch`.
2. **`page_layout`** (cover/title/properties/discussions/editor) : documenté côté MCP uniquement (`notion://docs/database-page-layouts`) ; absent du modèle REST data source. À suivre dans le changelog.
3. **Vue chart native dans Bases** : absente de la doc help.obsidian.md consultée ce jour (table/cards/list/kanban/map). Les versions récentes ou plugins peuvent en ajouter — à revérifier à l'implémentation.
4. **groupBy Bases sur une List multi-valeurs** : comportement exact (un groupe par valeur ? première valeur ?) non précisé par la doc — test empirique requis avant de convertir des boards groupés par relation.
5. **Kanban Bases 1.14** : version minimum annoncée par la doc ; sur les Obsidian plus anciens, dégrader en cards groupées visuellement (ou table) et le signaler.
6. Le plafond « 25 références » des formules sur relation vient de la page **legacy** (`post-database-query`) ; il n'est pas re-précisé sur les pages courantes — à traiter comme limite indicative, pas contractuelle.
