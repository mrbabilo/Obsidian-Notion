# Design — Obsidian-Notion (plugin Obsidian « façon Notion »)

2026-12-03 · statut : brouillon pour relecture · livraison : phases v1/v2/v3 · licence visée : MIT

## Intention

Obsidian est puissant mais inconfortable : l'édition et le menu slash y sont jugés pénibles, l'expérience « façon Notion » demande aujourd'hui d'assembler un thème et cinq plugins (le coffre de l'auteur en est la preuve). Make.md, le seul tout-en-un, est mort (dépôt supprimé, registre sans lui) et 73 plugins « notion » du registre sont mono-fonction : **la place du « mode Notion » cohérent dans Obsidian est vacante**. Le projet la prend avec un plugin unique, livré en trois phases, pour un usage auteur de contenu : rédaction fluide, données structurées, migration depuis Notion, publication WordPress.

## Objectifs

- **v1 — expérience d'édition** : menu slash riche sur CodeMirror 6 (blocs natifs + blocs stylés : **bouton programmable**, carte, étiquette, progression, évaluation, table des matières), poignées « + » et « … » (actions + drag), toolbar de sélection, frontmatter masqué visuellement, fluidité de référence Notion (timings AFFiNE, le caret survit aux overlays), **modèles automatiques par dossier**, **panneau de styles globaux** (couleur/gras des titres, couleur de bloc par défaut), **listes à puces personnalisées** et **bibliothèque d'images** (bandeaux, illustrations).
- **v2 — import Notion complet** via l'API officielle : pages → notes Markdown, bases → fichiers `.base` + notes à propriétés, médias → dossier pièces jointes, équations conservées, boutons → blocs-bouton « à reconfigurer », file d'attente au rythme de l'API (~3 req/s), progression et annulation.
- **v3 — publication WordPress** : REST + mots de passe d'application, Markdown → blocs Gutenberg natifs, upload d'images, vidéos par oEmbed, galeries/carrousels, formules maths rendues côté site (KaTeX/MathJax à installer — recommandation fournie par le plugin), brouillon puis mise à jour d'un article publié.
- **Bases de données** : construire sur Bases cœur (jamais réinventer) ; tableaux croisés : évaluer le plugin `basecraft` (pivots pour Bases) — intégrer ou recommander.
- **Facilité d'installation** : un plugin, pas un assemblage.

## Non-objectifs

- Réimplémenter les vues de Bases (grille, kanban, cartes) — le cœur Obsidian les fournit.
- Synchronisation temps réel / CRDT (Yjs réservé à un avenir lointain).
- API non officielle de Notion (contournement des ToS) — jamais.
- Application autonome, collaboration multi-utilisateurs, éditeur mobile (CM6 mobile : différé).

## Anti-objectifs (échecs même si ça marche)

- **Lenteur** : si l'édition devient moins fluide qu'Obsidian nu, le projet échoue (réactivité = objectif explicite).
- **UX en morceaux** : les modules doivent paraître un seul produit ; un utilisateur ne doit jamais sentir « cinq plugins ».
- **Recopier du code interdit** : une ligne AGPL (cœur AppFlowy) ou Make.md (tous droits réservés) dans le dépôt = violation.

## Contraintes

- TypeScript, plugin Obsidian standard (`manifest.json`, `main.js`), édition via **CodeMirror 6** (socle confirmé par les trois sources d'inspiration).
- Registre officiel Obsidian : fichier LICENSE, attribution des codes repris dans le README, nom d'**affichage** du plugin sans la marque « Obsidian » (le nom de dépôt GitHub passe), pas de télémétrie, pas d'auto-update.
- Licences des sources : AFFiNE front = MIT (attribution) ; appflowy-editor = **choix MPL-2.0** (en-têtes conservés, modifications publiées) ; cœur AppFlowy = AGPL-3.0 → idées seules ; Make.md = rien du tout (mécaniques documentées dans `~/Outils/analyses/make-md-1.3.5/mecaniques.md`).
- Obsidian ≥ 1.9 (Bases), desktop d'abord.
- Cible WordPress : auto-hébergé (o2switch/cPanel), 6.x, thème **Divi 5**, articles en **contenu classique** (pas de mise en page Divi Builder), aucun renderer maths installé côté site.
- Local-first : aucune donnée ne sort de la machine sans action explicite de l'utilisateur (import Notion, publication WP).

## Approches envisagées

| Approche | Principe | Compromis | Verdict |
|---|---|---|---|
| A | Tout-en-un livré d'un coup | UX complète mais v1 longue et demi-fonctionnelle longtemps | écarté |
| B | Suite de petits plugins spécialisés | livraisons rapides mais recrée la douleur « assemblez vous-même » | écarté |
| **C** | **Un plugin, des phases** (v1 éditeur, v2 import, v3 WordPress), même dépôt | livraison progressive vérifiable, UX cohérente, un seul install | **choisi** (validé par l'auteur) |

## Décisions prises (avec l'auteur)

- **Socle d'édition : CodeMirror 6** — convergence des trois sources (Make.md y est bâti ; AFFiNE popovers/keymaps s'y transpose ; AppFlowy mécaniques portables en StateField/decorations).
- **Menu slash** : filtrage par mots-clés en sous-chaîne avec auto-fermeture tolérante (portage MPL de l'algorithme AppFlowy) **+** groupes visuels et recherche floue avec score (AFFiNE) **+** whitelist contextuelle récursive (le `/` n'ouvre que dans les blocs prévus, AppFlowy) ; déclencheur configurable avec placeholder (Make.md) ; **état filtré fusionnant insertion et « transformer en » avec coche sur le type courant, raccourcis markdown affichés par item, région vivante ARIA et pied « Fermer — esc »** (étude UI Notion, `docs/audits/etude-ui-notion.md`).
- **Blocs stylés** : définis par blocs de code de configuration (```button, ```card…), rendus en lecture ; actions du bouton = commandes Obsidian, insertion de modèle de note, ouverture d'URL — aligné sur « perform actions and open links » (Make.md) et sur la limite API Notion (les boutons importés arrivent vides → placeholders à reconfigurer, pas de magie).
- **Couvertures** : chaîne de secours banner → cover → image (Make.md), compatible avec Pixel Banner déjà présent dans les coffres de l'auteur.
- **Import Notion** : API officielle + jeton d'intégration ; modèle de partage expliqué à l'utilisateur (l'intégration ne voit que ce qui est partagé) ; Bases générées avec propriétés ; ~3 req/s en file d'attente de fond avec progression.
- **WordPress** : REST + Application Passwords ; blocs Gutenberg natifs (pas de JSON Divi généré — fragile) ; maths **côté site** (KaTeX/MathJax à installer, le plugin fournit la recommandation et la syntaxe attendue `$$…$$`) ; vidéos par oEmbed ; carrousels via bloc galerie + module carrousel du site (à choisir en v3).
- **Licence plugin : MIT** ; dépôt GitHub public ; développement en français (commits, docs).
- **Blocs stylés interactifs en live preview dès la v1** (widgets CM6 à la Kanban ; la source s'édite sur demande) — validé par l'auteur.
- **Évaluation et progression liées au frontmatter** : la propriété est la source de vérité, le bloc est un contrôle qui la lit et l'écrit → alimente directement Bases et tableaux croisés.
- **Cartographie d'import Notion validée** : sous-pages → sous-dossiers · liens → wikilinks `[[ ]]` · relation → liste de `[[wikilinks]]` · rollup/formule → valeurs figées en texte marquées « import » · personne → texte · boutons → bloc-bouton à reconfigurer · vues Notion → vues Bases quand un équivalent existe (tableau/cartes), sinon signalées.
- **Cartographie observée sur le compte réel** (MCP Notion, 2026-12-03) — la base « MATHS • Fiches » (13 propriétés, 8 vues) et deux pages confirment et affinent les choix :
  - **Relations massives** : 7 relations par fiche, dont 3 auto-relations de chaînage pédagogique (Prérequis, Fiche précédente/suivante) → les wikilinks Obsidian les préservent ; le compte `Nbre d'exercices` (rollup) est recalculable côté Obsidian par comptage de backlinks (Dataview/Bases) — documenté en v2.
  - **Vues observées** : 3 tables (filtres Statut, tris doubles), 2 galeries (cover `page_content_first`/`page_cover`), **3 boards groupés par relation** — le groupBy Bases sur une *relation* est à vérifier (groupBy natif sur select certain) ; sinon la vue est livrée en cartes avec note.
  - **Blocs observés** : callouts imbriqués (2 niveaux) ✓ callouts Obsidian ; titres et quotes **colorés** → marqueur `%%couleur%%` du plugin (fidèle) ; **bases inline dans des toggles** → embeds de fichiers `.base` Obsidian ; **TOC dans un toggle** → bloc ```toc du plugin ; **synced block pointant vers une page non partagée avec l'intégration** → placeholder « contenu non partagé » (cas réel prouvé) ; images externes (math-coaching.com) → option téléchargement vers pièces jointes.
  - Layout de page Notion (cover, titre, propriétés, discussions, éditeur) → frontmatter + bannière Pixel Banner.
- **Étude API bases de données** (`docs/audits/etude-api-bases-notion.md`, 31 sources) — pièges majeurs pour l'import v2 : modèle **database → data sources[]** (2025-09-03, le schéma vit sur la data source) ; **depuis 2026-12-01 une query ne renvoie plus que `title` sans `filter_properties`** ; **5 fonctions de rollup non calculées** par l'API (résultats `incomplete`/`unsupported` à pré-calculer côté serveur Notion) ; **groupBy sur relation** confirmé côté Notion, possible côté Bases en kanban sur la List de wikilinks (multi-valeurs à vérifier) ; limites : 3 req/s sur les queries, 10 000 résultats max par query avec fenêtrage `created_time`, 404 sur les pages non partagées. La recette d'import en 8 étapes est dans le rapport (§10).
- **Tests sur les vrais environnements** de l'auteur : espace Notion réel via un jeton d'intégration dédié ; site WordPress réel avec un article de test pour la mise au point.
- **Interface en français d'abord**, chaînes centralisées dans un fichier unique (prêt pour i18n ultérieur).
- **Phasage des décisions** (relecture critique) : la chaîne de secours banner → cover → image s'applique à l'`image` des **cartes dès la v1** ; les bannières de note restent l'affaire de Pixel Banner (non dupliquées) ; la recherche floue de la v1 est un **score léger** (position et nature du match) sur le filtrage par mots-clés, sans bibliothèque floue dédiée.
- **Les « pertes » Notion deviennent des blocs du plugin** (validé par l'auteur) : **table des matières** = bloc ```toc (v1) ; **couleur de bloc** = marqueur `%%couleur: x%%` en fin de bloc → classe CSS, masqué nativement en lecture (v1) ; **colonnes** = callout `[!colonnes]` en grille CSS avec largeurs dans la signature (v1.x, après le drag) ; **blocs synchronisés** = renvoi natif `![[note#^id]]` (rien à construire, sync préservée) ; **onglets** (`Tab`) = callout `[!onglets]` en réserve.
- **Modèles automatiques** : réglage « dossier → modèle » appliqué à la création de tout fichier `.md` vide, placeholders `{{titre}}`/`{{date}}`/`{{heure}}` ; **si Templater est installé avec son déclencheur actif sur un dossier réglé, le plugin le détecte, avertit et se désactive pour ce dossier** (jamais de double application).
- **Styles globaux** : panneau de réglages définissant couleur et gras par niveau de titre et couleur de bloc par défaut, injectés en **variables CSS** sur `body` (consommées par le CSS du plugin, valeurs par défaut héritées) ; **les marqueurs `%%couleur%%` locaux priment sur les styles globaux** (le spécifique bat le général).
- **Listes à puces personnalisées** : marqueur `%%puces: ✦%%` (emoji, caractère ou preset nommé) sur la **première ligne de la liste** → la liste entière prend le style (CSS `list-style-type` + couleur de puce), en lecture comme en live preview ; prior art cité (`list-style`, `custom-list-character` — ordonnées et création seulement).
- **Bibliothèque d'images** : dossier réglé (défaut `05 Pièces jointes/Bibliothèque`) + **modal en grille avec recherche et aperçu**, deux commandes — « insérer une illustration » (embed au curseur) et « définir comme bannière » (propriété `banner` via processFrontMatter) ; prior art cité (`image-picker`, `media-atlas` recommandés pour les besoins généraux).

## Choix tranchés par le concepteur (à relire par l'auteur)

- **Drag v1 = blocs atomiques de premier niveau** (paragraphes, titres, listes entières, callouts, tableaux, blocs de code) ; items de liste individuels et « transformer en » dans le menu « … » → v1.x. Raison : la mécanique CM6 la plus risquée du projet ne doit pas retarder la v1.
- **Frontmatter masqué = ne pas reconstruire** : Obsidian 1.4+ a déjà un panneau Propriétés ; l'option v1 se limite à replier ce panneau natif, le thème fait le reste. Raison : coûteux en conflits pour peu de valeur.
- **Évaluation/progression branchées au frontmatter** (cf. décisions) : deux architectures étaient possibles (rendu purement local vs données) ; le choix données découle de l'objectif « bases dynamiques » de l'auteur.

## Laissé au constructeur

- Découpage CM6 précis : quelles extensions/StateFields/decorations pour poignées, toolbar, menu slash, placeholder.
- Format exact des blocs de configuration (YAML de ```button etc.) et leur rendu lecture.
- Coexistence avec les plugins du coffre de l'auteur (Templater, Dataview, Kanban, Iconize, Pixel Banner, editing-toolbar) — tester les conflits.
- Nom d'affichage du plugin (sans « Obsidian »), icône, page de marché.
- Choix du renderer maths recommandé côté WordPress (KaTeX vs MathJax) et du module carrousel.
- Plan de tests : unitaires TypeScript + tests manuels scriptés par phase sur les vrais environnements (Notion via jeton dédié, WordPress via article de test) ; reproductibilité des conflits.
- Priorisation fine des blocs stylés de la v1 (bouton + carte + étiquette suffisent-ils pour livrer ?).

## Sources d'inspiration consignées

- Audit AFFiNE : `docs/audits/rapport-audit-affine.md` (34 chemins cités) — MIT.
- Audit AppFlowy : `docs/audits/rapport-audit-appflowy.md` (53 chemins cités) — cœur AGPL (idées), éditeur dual AGPL/MPL (code MPL possible).
- Note de mécaniques make.md 1.3.5 : `~/Outils/analyses/make-md-1.3.5/mecaniques.md` — aucun code, idées seules.
- Notes de mécaniques Notion desktop et TheBrain 15 : `~/Outils/analyses/notion-desktop/mecaniques.md`, `~/Outils/analyses/thebrain-15/mecaniques.md` — aucun code, idées seules. Généralisé dans SavoirIA : etude-app-electron-installee-interface-locale-ou-servie
- Registre officiel obsidian-releases (paysage concurrentiel, 73 plugins « notion »).

## Idées en réserve (phases ultérieures, non engagées)

Issues des analyses Notion shell et TheBrain 15 — à reconsidérer après la v1 :

- **Journal d'activations** : le plugin marque la date d'activation de chaque note ouverte (propriété frontmatter) → vues Bases « récemment visité » triées par activation (motif TheBrain, peu coûteux, grosse valeur face au graphe natif).
- **Panneau d'associations** autour de la note active (voisinages liens/liés — motif Plex de TheBrain), distinct de la vue contenu.
- **Catalogue de commandes + raccourcis dans un fichier texte éditable** par l'utilisateur (motif TheBrain : lignes #Default/#Retired) plutôt que des hotkeys figés.
- **File d'actions persistante avec reprise** et backup avant opération lourde (motif offline Notion) — directement utile pour l'import Notion v2 interrompu.
- Geste « créer-ou-relier » dans la saisie (TheBrain) ; onglet comme unité de fermeture réversible (Notion shell).
