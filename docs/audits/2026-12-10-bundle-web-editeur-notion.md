# Le bundle web de l'éditeur Notion — ce que les scripts servis disent de l'édition

2026-12-10 · demande explicite de l'auteur (« vas-y » sur la capture du bundle web, suite directe de
[2026-12-10-code-client-notion.md](2026-12-10-code-client-notion.md) qui montrait que l'éditeur n'est
pas dans l'app locale). Méthode : navigateur privé (aucune connexion, aucun compte), lecture passive
des scripts servis, analyse statique des chaînes ; **jamais exécuté, jamais recopié** — idées seules.
Les captures (52 Mo) restent dans `checks/notion-web-app/` (preuve, hors dépôt) ; ce document ne cite
que des clés i18n et des messages courts.

## Résultat principal : le cœur d'édition est capturable sans connexion

Deux pages suffisent, sans aucun compte :

| Page ouverte | Scripts servis | Apport |
|---|---|---|
| Connexion de l'app web (`app.notion.com/login` ; `www.notion.so` redirige vers le site marketing hors connexion) | 328 scripts · 18,8 Mo | le shell **plus le chunk partagé qui porte le registre des types de blocs** |
| Page publique « partagée au web » (`*.notion.site`, éditeur en lecture) | 708 scripts · 33 Mo | les mêmes **plus les chunks propres à l'éditeur** (registre des commandes slash IA, composants de blocs) |

Le chunk partagé `UISpacePermissionGroupToken-33219e705b98eb09.js` (3,9 Mo) est servi **identique** aux
deux pages (même sha256 `39699c75…807d74` dans les deux captures) : c'est lui qui porte les clés du
cœur d'édition relevées ci-dessous. Constat du jour : **aucune source map servie** (0 `.map`) —
l'analyse reste celle des chaînes et des mécaniques, pas du source.

## Mécaniques de l'étude UI confirmées au niveau code

| Mécanique | Ce que les chaînes servies disent | Rapport au plugin |
|---|---|---|
| Ouverture du slash | événements `open_slash_menu` avec source `slash_command` (frappe « / ») ou `add_button` (poignée « + ») ; fermeture `close_slash_menu` source `click_outside` | confirme l'étude DOM du 2026-12-03 : le « + » ouvre bien le menu, le clic extérieur le ferme |
| Région vivante | clés `liveRegion.editorMenu.slashMenuOpened` (« Command menu. Type to filter. Use up and down to navigate. Press Enter to select, Escape to close. »), `…mentionMenuOpened`, `…emojiPickerOpened` | la phrase française observée en DOM est bien une clé unique ; notre popover a le même message — bon format |
| Poignée ⋮⋮ | `dragHandleButton.ariaLabel` à trois états : `dragOnly` « Drag to move », `clickOnly` « Click to open menu », `dragAndClick` | le libellé s'adapte à la capacité du pointeur ; nuance à porter dans nos poignées (souris : les deux ; tactile : clic seul) |
| Transformation de bloc | opération transactionnelle `from:"turn_into"` (aussi `turn_into_collection`, `turn_into_simple_table`) ; action `action.turnInto` | le « transformer en » est une vraie opération du modèle de blocs, pas un Effet DOM — même philosophie que notre arbre stable |
| Palette de couleurs | 10 clés `action.backgroundColor.<couleur>.fuzzySearchKeyword` (gray, brown, orange, yellow, teal, blue, purple, pink, red, default), chacune avec des **mots-clés de recherche** (« Grey Gray background… ») ; pas d'équivalent relevé pour le texte | la palette de Notion est **cherchable au clavier**, couleur par couleur — idée directe pour notre palette (19 couleurs) en v1.x |
| Cases à cocher | événements `todo_block_check`, `todo_block_property_edit` | instrumentation du même grain disponible si on veut mesurer nos blocs |

## Le registre des types de blocs : 74 types nommés (`newBlock.<type>.title`)

Le registre des libellés du menu est **dans le chunk partagé**, en clair. Outre les types connus
(texte, titres 1-3, listes, tâche, toggle, citation, encadré, séparateur, code, image, vidéo, audio,
fichier, PDF, page, lien vers page, équation, colonnes, table des matières, bouton…), il nomme des
types absents de l'inventaire API (32 types) :

- **Nouveaux titres** : `header4` (Heading 4) et **titres dépliants** `toggleFormatHeader`,
  `toggleFormatSubHeader`, `toggleFormatSubSubHeader`, `toggleFormatHeader4` — Notion généralise le
  toggle à tous les niveaux de titre.
- **Onglets** : `tab` (« Tabs ») — confirme le bloc Tab de l'inventaire API (le code local 7.46.1
  l'avait déjà suggéré par les fenêtres à onglets).
- **Notes de réunion** : `transcription` (« AI Meeting Notes ») et `mailBlock` (« Mail ») — les deux
  types propriétaires déjà cartographiés pour l'import.
- **Boutons** : `button` (bouton de workflow) et `factory` (« Template button ») — le second est le
  modèle du premier, direct à comparer à notre bloc `button`.
- **Divers** : `breadcrumb`, `slide`, `drawing`, `folder`, `mermaidCode` (Code - Mermaid),
  `transclusionContainer` (bloc synchronisé), colonnes 2 à 5 explicites, `abstract`, `temporaryUI`.
- **Intégrations** (embeds nommés) : Figma, Loom, Miro, CodePen, Google Drive, Google Maps, Tweet,
  Typeform, Excalidraw, Whimsical, Replit, Sketch, Framer, Invision, Deepnote, Hex, Mixpanel.

Conséquence pour l'**import v2** : la règle « robuste à l'inconnu » reste la bonne, mais elle gagne
une table de reconnaissance — chaque type nommé ici peut être cartographié (callout `[!onglets]`
pour Tab déjà prévu, titres dépliants → titres + replis Obsidian, mermaid → fence `mermaid`,
breadcrumb/slide/intégrations → notice « non porté ») sans surprise à l'exécution.

## Ce que la capture n'a pas (limites)

1. **Le registre complet du menu slash** (groupes, sous-libellés « Transformer en », raccourcis
   markdown affichés à droite, lazy loading par section) n'est présent dans **aucun** chunk chargé
   sur ces deux pages : il charge à l'ouverture du menu, dans une session connectée. L'étude DOM du
   2026-12-03 ([etude-ui-notion.md](etude-ui-notion.md)) reste la référence de structure.
2. **Comportement d'exécution** : analyse statique de code minifié (chaînes, clés, événements) ;
   aucune hypothèse sur les rendus visuels ne vient de cette capture.
3. La page publique sert un éditeur **en lecture** : tout ce qui n'apparaît qu'en édition
   (toolbar de sélection, palette posée) reste hors de ces chunks.

## Enseignements pour obsidian-notion

1. **La capture ne demande pas de connexion** pour le cœur partagé : elle est reprise à tout moment,
   à coût faible, sans compte ni session (navigateur privé).
2. Les observations DOM de l'étude UI du 2026-12-03 sont **confirmées au niveau code** — l'étude UI
   peut être citée comme référence doublement sourcée (DOM + chaînes servies).
3. Deux idées transplantables en v1.x : **palette cherchable au clavier** (mots-clés par couleur) et
   **libellé de poignée selon la capacité** du pointeur.
4. Pour l'import v2, le registre de 74 types affine la table de reconnaissance des types inconnus.
5. La suite éventuelle (registre complet du slash en session connectée) exige que l'auteur se
   connecte dans une fenêtre visible : inconnue basse posée, à trancher plus tard.

## Preuves

- Captures hors dépôt : `checks/notion-web-app/2026-12-10-login-sources/` (328 scripts, 18 776 451
  octets) et `checks/notion-web-app/2026-12-10-site-public-sources/` (708 scripts, 33 025 500 octets),
  chaque fichier avec son sha256 dans le `manifest.json` du dossier.
- `UISpacePermissionGroupToken-33219e705b98eb09.js` : sha256 `39699c75e36f17ae99455d7bf16d951ee015552a1425ec9cb3a1712cf7807d74`
  — identique dans les deux captures (3 906 489 octets).
- `8948-350e3c4915e7ef36.js` (messages de l'éditeur, 207 944 octets) : sha256
  `d1ac98719be2745b58b9e1383e7dc475c33b8e094e8933a22ff43322791df0bb` — clé
  `liveRegion.editorMenu.slashMenuOpened` et familles `newBlock.*`, `dragHandleButton.*`.
- Registre de l'enquête : sauvegardes `ev_0f62f21fe813603727634acf4f5d8217dd7583ac48dcec9caefe1e4ab3962d56`
  (connexion) et `ev_18e909822e7d1c77627200574264865289a5747a67705b0500f80522d887e51b` (page
  publique) ; constats `fnd_3` à `fnd_6`.
