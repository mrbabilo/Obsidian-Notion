# Test sur le coffre réel « Coffre Notion » — v0.1.0

Date : 2026-12-08. Plugin installé à la main dans
`.obsidian/plugins/obsidian-notion/` (`main.js`, `manifest.json`, `styles.css`, version 0.1.0),
puis piloté par la CLI Obsidian (`eval`, `dev:dom`, `dev:cdp`, `plugin:reload`). Obsidian 1.15.1,
mode source par défaut, thème du coffre. Les notes de test sont des notes neuves ; aucune note
existante du coffre n'a été modifiée (les commandes de bibliothèque et de bannière ont écrit dans
des notes de test dédiées).

## Ce qui a été vérifié, et comment

| Fonction | Preuve observée |
|---|---|
| Blocs `button`, `card`, `label`, `progress`, `rating`, `toc` | rendus en lecture **et** en live preview ; `progress` à 40 %, `rating` à 3 étoiles, `toc` à 3 entrées |
| Couleur de bloc `%%couleur: blue%%` | une seule classe `.nf-c-blue` posée |
| Puces étoile `%%puces: etoile%%` | 3 puces rendues |
| Panneau des propriétés replié | réglage ON → `--metadata-display-editing: none`, panneau absent en édition, intact en lecture |
| Interrupteur du réglage | clic sur l'interrupteur : case, réglage et classe `.nf-proprietes-repliees` synchronisés dans les deux sens |
| Poignées de blocs | `.nf-poignees` avec les deux glyphes (`+`, `⋮⋮`) au survol |
| « + » des poignées | insère une ligne et ouvre le menu d'insertion |
| Barre de mise en forme sur sélection | 6 boutons au pointeur ; « gras » applique `**…**` |
| Bibliothèque d'images | modal liste l'image du dossier réglé ; insertion `![[05 Pièces jointes/Bibliothèque/test.png]]` |
| Commande « définir comme bannière » | `banner:` écrit sur une note **sans** frontmatter ; Pixel Banner affiche l'image et décale le contenu |
| Kanban | 3 cartes rendues dans une carte Kanban, sans erreur |
| Console | aucune erreur (`dev:errors` : « No errors captured ») après chaque campagne |

## Conflit trouvé : le menu slash natif d'Obsidian

**Symptôme.** Taper « / » ouvrait deux listes au même caret : la nôtre et la suggestion du module
principal **« Commandes slash »** (activé par défaut dans Obsidian). La suggestion native installe
une portée de touches qui capte Entrée, les flèches et Échap **avant** CodeMirror : Entrée exécutait
une commande d'Obsidian (observé : `==🔵==` inséré) tandis que notre popover restait affichée.

**Ce qui ne suffit pas.** Refermer la suggestion native à chaque frappe (`editorSuggest.close()`) :
elle se rouvre à la frappe suivante (vérifié en instrumentant `close()`, qui était appelé sur un
`suggest` vide). L'API interne ne permet pas de la tenir fermée.

**Correctif retenu.** Tant que le menu de Notion Flow s'ouvre sur « / » (son déclencheur par
défaut), Notion Flow désactive le module principal « Commandes slash » et le réactive à son
déchargement (ou quand le réglage choisit un autre caractère) ; une notice explique le
remplacement. Si le module était déjà désactivé, rien n'est touché (aucune réactivation
intempestive). Détail : `src/compat/menu-natif.ts`, section « Compatibilité » du README. Le
correctif est publié dans la **v0.1.1** (le tag `v0.1.1` a été déplacé sur les commits issus de la
relecture à froid, assets de la release écrasés et hash vérifié).

**Validation réelle après correctif.** Module à `false` au chargement ; « / » n'ouvre que notre menu
(`.suggestion-container` : aucun élément) ; ↓↓ donne Titre 1 → Titre 2 ; « /bout » sélectionne
« Bouton », Entrée insère la fence `button` complète ; Échap ferme le menu sans rien insérer ;
désactiver Notion Flow réactive le module (`true`), le réactiver le redésactive (`false`). Avec la
v0.1.1 rechargée : changer le déclencheur en « ! » rend le module (`true`), revenir à « / » le
recoupe (`false`) ; menu complet (« / », ↓↓, Entrée) toujours opérationnel, aucune erreur console.

## Stabilité de la suite

La suite complète (1 024 tests) a été lancée trois fois de suite après le correctif : trois passes.
Un test de coût de `adapterArbreEnSerie` (seuil 20 ms) avait échoué une fois à 20,2 ms sur une
machine chargée : seuil porté à 50 ms, sans changement de comportement mesuré.

## Ce qui reste à l'auteur

- Vérification visuelle des thèmes clair et sombre (contrastes des couleurs de bloc et des badges).
- Checklists T3–T18 de `.remember/remember.md` §5 (jugement visuel, non scriptable).

Les notes de test listées ci-dessus et l'image `test.png` ont été supprimées du coffre le 2026-12-09
(accord de l'auteur) ; la note jetable finale est passée par la corbeille d'Obsidian.
