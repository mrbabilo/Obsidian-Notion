# Catalogue des gestes utilisateur de l'éditeur Notion (2026-12-09)

Demande de l'auteur : établir, à partir du code capturé lors des sessions précédentes, la liste
de tous les gestes utilisateur possibles. **Sources** (analyse statique de chaînes, aucun code
exécuté, aucun code recopié dans le dépôt) :

1. **Registre des raccourcis clavier** trouvé dans le chunk `ClientFramework-*.js` (bundle
   connecté du 2026-12-09) : **96 entrées** `{id, description, defaultKeyCombination}`.
   Extraction brute : `checks/notion-web-app/registre-raccourcis-clavier.json` (hors Git).
2. **Localisation FR** (`localeSetup-fr-FR-*.js`) : libellés des gestes de pointeur, glissements,
   annonces ARIA (`checks/notion-web-app/gestes-chaines-fr.json`, 222 chaînes hors administration).
3. **Écouteurs d'événements** relevés par Craft Anything sur `#notion-app` (80 types d'événements).
4. **Mesures** de `2026-12-09-gestes-mesures.md` (statut « mesuré » ci-dessous).

**Ce que « tous » veut dire ici** : tous les gestes **déclarés** dans ces sources. Le registre
clavier est complet pour les raccourcis nommés ; les gestes de pointeur ne sont pas centralisés
dans un registre (ils vivent dans les composants) : leur liste vient des libellés et peut être
incomplète. Notation : `command` = ⌘ sur macOS ; sur Windows/Linux la correspondance (Ctrl) est
l'usage courant mais **n'a pas été vérifiée dans le code lu**.

## 1. Clavier — registre complet (96 raccourcis)

### Édition des blocs

| Raccourci (id du code) | Combinaison(s) | Effet | Statut |
|---|---|---|---|
| `enter` | `enter` | Insérer une ligne de texte | mesuré (nouveau bloc texte) |
| `shiftEnter` | `shift+enter` | Saut de ligne dans le bloc | non mesuré |
| `space` | `space` | Insert space character | non mesuré |
| `esc` | `esc` | Sélectionner le bloc courant | mesuré (quitte l'édition) ; le code dit « Select current block » |
| `altUp` | `alt+up` | Handle Option+Up separately from generic upward navigation | non mesuré |
| `altDown` | `alt+down` | Handle Option+Down separately from generic downward navigation | non mesuré |
| `moveUp` | `command+shift+up` | Monter le bloc | mesuré (3 cas) |
| `moveDown` | `command+shift+down` | Descendre le bloc | mesuré (1 cas non expliqué) |
| `tab` | `tab` | Indenter | mesuré (citation → enfant du titre dépliant ; sans effet ailleurs) |
| `untab` | `shift+tab` | Désindenter | mesuré (aucun effet à la racine) |
| `group` | `command+g` | Grouper les blocs | non mesuré |
| `ungroup` | `command+shift+g` | Dégrouper | non mesuré |
| `selectAll` | `command+a` | Sélectionner le bloc (puis tout) | non mesuré |
| `duplicate` | `command+d` | Dupliquer les blocs sélectionnés | mesuré (copie dessous) |
| `duplicateSchema` | `command+shift+d` | Dupliquer la structure de la base | non mesuré |
| `fillRight` | `command+r` | Remplir les cellules vers la droite (tableau) | non mesuré |
| `cut` | `command+x` | Couper | non mesuré |
| `copy` | `command+c` | Copier | non mesuré |
| `paste` | `command+v` | Coller | non mesuré |
| `redo` | `command+shift+z` ; `command+y` | Rétablir | non mesuré |

### Mise en forme du texte et insertions

| Raccourci (id du code) | Combinaison(s) | Effet | Statut |
|---|---|---|---|
| `toggleBold` | `command+b` | Gras | non mesuré |
| `toggleItalics` | `command+i` | Italique | non mesuré |
| `toggleUnderline` | `command+u` | Souligné | non mesuré |
| `toggleStrike` | `command+shift+x` ; `command+shift+s` | Barré | non mesuré |
| `toggleCode` | `command+e` | Code en ligne | non mesuré |
| `toggleHighlight` | `command+shift+h` | Surligner | non mesuré |
| `clearTextFormat` | `command+alt+\\` | Effacer le format | non mesuré |
| `openLinkMenuOrOpenSearch` | `command+k` | Ajouter un lien au texte sélectionné | non mesuré |
| `openEquationMenu` | `command+shift+e` | Ajouter une équation TeX | non mesuré |

### Navigation dans le texte

| Raccourci (id du code) | Combinaison(s) | Effet | Statut |
|---|---|---|---|
| `home` | `home` ; `shift+home` | Go to beginning of line | non mesuré |
| `end` | `end` ; `shift+end` | Go to end of line | non mesuré |
| `pageUp` | `code:PageUp` ; `shift+code:PageUp` | Scroll up one page | non mesuré |
| `pageDown` | `code:PageDown` ; `shift+code:PageDown` | Scroll down one page | non mesuré |
| `commandLeft` | `command+left` | Go to beginning of line | non mesuré |
| `commandRight` | `command+right` | Go to end of line | non mesuré |
| `goToBeginningOfLine` | `ctrl+a` ; `ctrl+shift+a` | Go to beginning of line | non mesuré |
| `goToEndOfLine` | `ctrl+e` ; `ctrl+shift+e` | Go to end of line | non mesuré |
| `goForwardOneChar` | `ctrl+f` ; `ctrl+shift+f` | Move forward one character | non mesuré |
| `goBackwardOneChar` | `ctrl+b` ; `ctrl+shift+b` | Move backward one character | non mesuré |
| `peekUp` | `alt+k` ; `ctrl+shift+k` | Peek at content above | non mesuré |
| `peekDown` | `alt+j` ; `ctrl+shift+j` | Peek at content below | non mesuré |

### Menus et actions de bloc

| Raccourci (id du code) | Combinaison(s) | Effet | Statut |
|---|---|---|---|
| `commandSlash` | `command+/` | Modifier/changer les blocs sélectionnés (menu de bloc) | mesuré (ouvre le menu de bloc) |
| `commandEnter` | `command+enter` | Exécuter / confirmer | mesuré (bascule le titre dépliant) |
| `commandAltEnter` | `command+alt+enter` | Exécuter (variante Alt) | non mesuré |
| `commandShiftEnter` | `command+shift+enter` | Exécuter (variante Maj) | non mesuré |
| `commandS` | `command+S` | Enregistrer / synchroniser | non mesuré |
| `comment` | `command+shift+m` | Commenter | libellé vu dans le menu de bloc |
| `suggest` | `command+shift+alt+x` | Suggérer des modifications | libellé vu dans le menu de bloc |
| `caption` | `command+alt+m` | Ajouter une légende (média) | non mesuré |
| `react` | `command+alt+r` | Réagir | non mesuré |
| `rename` | `command+shift+r` | Renommer la page ou le bloc | non mesuré |
| `moveTo` | `command+shift+p` | Déplacer le bloc vers une autre page | libellé vu dans le menu de bloc |
| `toggleAllToggles` | `command+alt+t` | Déplier/replier tous les menus dépliants | non mesuré |
| `copyLinkToBlock` | `command+ctrl+l` ; `alt+shift+l` | Copier le lien du bloc | libellé vu dans le menu de bloc |

### Liens et partage

| Raccourci (id du code) | Combinaison(s) | Effet | Statut |
|---|---|---|---|
| `copyLinkToCurrentPage` | `command+l` | Copier le lien de la page | non mesuré |
| `copyLinkToPageInCommandSearch` | `command+shift+c` | Copier le lien depuis la recherche | non mesuré |
| `copyCurrentPageLinkifiedBlockTitle` | `command+alt+l` | Copier le titre de la page comme lien | non mesuré |
| `openShareMenu` | `command+shift+o` ; `ctrl+shift+o` | Ouvrir le menu Partager | non mesuré |
| `openInSidePeek` | `alt+click` | Ouvrir un lien en aperçu latéral | non mesuré |

### Pages et navigation

| Raccourci (id du code) | Combinaison(s) | Effet | Statut |
|---|---|---|---|
| `goBack` | `command+[` | Page précédente | non mesuré |
| `goForward` | — | Page suivante | non mesuré |
| `goUp` | `command+shift+u` | Aller à la page parente | non mesuré |
| `newTab` | `command+t` | Nouvel onglet Notion | non mesuré |
| `newPage` | `command+n` | Nouvelle page | non mesuré |
| `quickFind` | `command+p` | Recherche rapide / pages récentes | non mesuré |
| `search` | `command+f` | Chercher dans la page | non mesuré |
| `toggleInPageFindReplace` | `command+alt+f` | Chercher/remplacer dans la page | non mesuré |
| `openHome` | `command+ctrl+h` ; `ctrl+alt+shift+h` | Ouvrir l'accueil | non mesuré |
| `switchSpacesPreTabs` | `command+1` ; `command+2` ; `command+3` ; `command+4` ; `command+5` ; `command+6` ; `command+7` ; `command+8` ; `command+9` | Changer d'espace (avant les onglets) | non mesuré |
| `presentPage` | `command+alt+p` | Présenter la page | non mesuré |
| `backbutton` | `backbutton` | Bouton retour du navigateur | non mesuré |

### Barres latérales et interface

| Raccourci (id du code) | Combinaison(s) | Effet | Statut |
|---|---|---|---|
| `toggleBothSidebars` | `command+.` | Afficher/masquer les deux barres latérales | non mesuré |
| `openCommentsTabInUpdateSidebar` | `ctrl+alt+9` | Open comments tab in update sidebar | non mesuré |
| `openUpdatesTabInUpdateSidebar` | `ctrl+alt+0` | Open updates tab in update sidebar | non mesuré |
| `openSlipperySlopeHomeTab` | `command+alt+g` ; `ctrl+alt+g` | Open home tab in slippery slope sidebar | non mesuré |
| `openSlipperySlopeChatsTab` | `command+alt+k` ; `ctrl+alt+k` | Open chats tab in slippery slope sidebar | non mesuré |
| `openSlipperySlopeMeetingsTab` | `command+alt+y` ; `ctrl+alt+y` | Open meetings tab in slippery slope sidebar | non mesuré |
| `toggleAllUpdates` | `command+alt+u` ; `ctrl+alt+u` | Toggle all updates visibility | non mesuré |
| `toggleAllTeams` | `command+alt+a` ; `ctrl+alt+a` | Toggle all teams visibility | non mesuré |
| `toggleFavorite` | `command+ctrl+shift+f` ; `ctrl+alt+shift+f` | Ajouter/retirer des favoris | non mesuré |
| `togglePropertyVisibility` | — | Toggle property visibility | non mesuré |
| `zoomIn` | `command+=` | Zoom + | non mesuré |
| `zoomOut` | `command+-` | Zoom − | non mesuré |
| `zoomReset` | `command+0` | Zoom 100 % | non mesuré |
| `settings` | `command+,` | Réglages | non mesuré |
| `toggleDarkMode` | `command+shift+l` ; `ctrl+shift+l` | Mode sombre | non mesuré |
| `toggleHighContrast` | `command+shift+alt+l` ; `ctrl+shift+alt+l` | Contraste élevé | non mesuré |
| `toggleKeyboardShortcutsModalVisibility` | `command+alt+/` | Afficher l'aide des raccourcis | non mesuré |
| `openExperimentSettings` | `command+alt+shift+e` ; `ctrl+alt+shift+e` | Open experiment settings | non mesuré |

### IA

| Raccourci (id du code) | Combinaison(s) | Effet | Statut |
|---|---|---|---|
| `commandAltJ` | `command+alt+j` | Open AI writer | non mesuré |
| `commandCtrlE` | `command+ctrl+e` ; `alt+shift+e` | Focus AI input bar | non mesuré |
| `commandJ` | `command+j` | Open AI command search | libellé vu dans le menu de bloc |
| `createAIChatThread` | `command+shift+;` | Create new AI chat thread | non mesuré |
| `newFullPageAIChat` | `command+o` | Open new full page AI chat | non mesuré |
| `notionAiCommandSearchDefault` | `shift+command+j` ; `shift+ctrl+j` | Open AI command search | non mesuré |

### Technique

| Raccourci (id du code) | Combinaison(s) | Effet | Statut |
|---|---|---|---|
| `keypress` | `keypress` | Handle all key presses | non mesuré |

Absent du registre : `undo` (⌘Z) n'y figure pas sous ce nom (seul `redo` y est) — ⌘Z annule bien
(utilisé pour restaurer la page pendant les mesures) ; il est géré ailleurs.

## 2. Saisie au clavier qui déclenche un menu ou un bloc

| Geste | Effet | Source | Statut |
|---|---|---|---|
| `/` sur une ligne vide | Menu de commandes ; flèches ↑/↓ pour naviguer, Entrée sélectionne, Échap ferme (annonce ARIA) | `liveRegion.editorMenu.slashMenuOpened` | observé à la main ; échec du `/` envoyé par CDP |
| `@` | Menu Mention (mêmes touches) | `liveRegion.*.mentionMenuOpened` ; déclencheur `@` : usage courant, non lu dans le code | non mesuré |
| Sélecteur d'émojis | Filtrer, flèches, Entrée, Échap | `liveRegion.*.emojiPickerOpened` ; déclencheur non extrait | non mesuré |
| `#`, `##`, `###`, `####` + espace | Titre 1 à 4 | raccourcis affichés dans le menu slash | mesuré (création par CDP) |
| `-` / `1.` / `[]` / `>` / `"` / `---` / ```` ``` ```` + espace | Puce, numérotée, tâche, menu dépliant, citation, séparateur, code | idem | créés (comptages partiels, voir relevés) |
| Entrée sur une page vide avec modèles | Continuer avec une page vide (↑/↓ pour choisir un modèle) | `templatePicker.webEmptyPage.withTemplates.prompt` | non mesuré |

## 3. Pointeur (souris, trackpad)

| Geste | Effet | Source | Statut |
|---|---|---|---|
| Survol d'un bloc (rangée entière, gouttière comprise) | Affiche « + » et la poignée, centrés sur la 1re ligne | mesures | **mesuré** |
| Survol au-dessus du titre de page | Ajouter une icône / une couverture / un commentaire (fondu) | mesures | **mesuré** |
| Clic sur « + » | Ajouter un bloc **en dessous** | `block.selectableAddMenu.tooltip.addBlockBelow` | non mesuré |
| **Option+clic** (Alt sur Windows) sur « + » | Ajouter un bloc **au-dessus** | `block.selectableAddMenu.tooltip.addAbove` | non mesuré |
| Clic sur la poignée | Menu de bloc (équivalent ⌘/) | `dragHandleButton.*` | non mesuré (menu mesuré via ⌘/) |
| Glisser la poignée | Déplacer le bloc (3 libellés selon le pointeur : clic seul, glisser seul, les deux) | `dragHandleButton.ariaLabel.*` | non mesuré |
| Clic sur la flèche d'un dépliant | Ouvrir / Fermer | mesures | **mesuré** |
| Clic dans le message d'un dépliant vide | Crée un enfant éditable | mesures (déduit du diff) | à confirmer |
| **Alt+clic** sur un lien | Ouvrir en aperçu latéral | registre `openInSidePeek` | non mesuré |
| Tableau simple : clic sur le bord | Ajouter une colonne / une ligne | `simpleTable.resizer.tooltip*` | non mesuré |
| Tableau simple : glisser le bord / le coin | Ajouter ou supprimer des colonnes, des lignes | `simpleTable.resizer.tooltipSubtitle*` | non mesuré |
| Vue table : glisser verticalement | Remplir la valeur (drag-and-fill) | `tableView.selectionOverlay.dragAndFill` | non mesuré |
| Vue table : glisser horizontalement | Figer des colonnes | `tableView.selectionOverlay.repositioner` | non mesuré |
| Calendrier : glisser une page | Lui donner une date | `collectionEmptyOrganizeByMenu.addResultToCalendar.prompt` | non mesuré |
| Relation : glisser une page liée | La déplacer | `database.relationMenuRow.dragRowHandle` | non mesuré |
| Barre latérale / panneaux : glisser le bord | Redimensionner (aussi au clavier : flèches ←/→, Début pour réinitialiser) ; clic pour fermer/verrouiller | `sidebarResizer.*`, `collapsiblePanelResizer.*` | non mesuré |
| Pointeur au **bord gauche** de la fenêtre | Ouvre la barre latérale repliée | constaté pendant les mesures (incident) | **observé** |
| Clic sur le texte alternatif d'une image | Afficher / modifier l'alt | `AltTextActionBar.tooltip.*` | non mesuré |
| Barres d'action de bloc au survol (code, média, tableau, bloc synchronisé) | Copier, langue, retour à la ligne, alignement, légende, rogner, plein écran… | `CodeBlockActionBar.*`, `EmbedBlockActionBar.*`… | libellés seulement |
| Double-clic, clic droit, clic du milieu | Écoutés à la racine (`dblclick`, `contextmenu`, `auxclick`) | écouteurs Craft | **effet inconnu** |

## 4. Autres familles déclarées

- **Presse-papiers** : `copy`, `cut`, `paste` (registre + écouteurs) ; collage d'URL qui devient
  un aperçu (« L'URL collée ne peut pas être intégrée et a été transformée en aperçu », `action.urlTurnedBookmark`).
- **Saisie de langues à composition** (IME) : `compositionstart/update/end` écoutés sur l'éditeur.
- **Tactile** : `touchstart/move/end/cancel` à la racine ; barre d'actions mobile
  (`mobileActionBar.*`, 42 libellés d'accessibilité) — non étudiés (hors bureau).
- **Molette et défilement** : `wheel`, `scroll` ; propriétés épinglées défilables
  (`PinnedPropertiesScroller.*`).

## 5. Ce que cette liste ne couvre pas

- Le **comportement par type de bloc** des gestes de pointeur (colonnes, médias, bases) : non
  déclaré dans un registre, à mesurer.
- L'effet du **double-clic** et du **clic droit** (écoutés, mais sans libellé dédié trouvé).
- Les gestes **dans les bases de données** au-delà des libellés cités (filtres, tris, vues).
- Les raccourcis d'**inline markdown** (`**gras**`, `` `code` ``…) : non trouvés dans les sources lues.
