# Étude UI Notion (web, session connectée) — observations pour obsidian-notion

2026-12-03 · méthode : navigateur intégré connecté au compte de l'auteur · captures et lecture DOM · **lecture seule + page scratch supprimée** · aucune ligne de code Notion recopiée (mécaniques décrites avec nos mots)

## Menu slash

- Ouverture : `/` dans un bloc vide ; Notion affiche alors le placeholder **« Appuyez sur / pour insérer des blocs »** sur le bloc vide (le logiciel enseigne son raccourci).
- **Structure non filtrée** (popover ~375 px, hauteur bornée avec scroll interne, items de 32 px) :
  - **Suggestions** : HTML · Intégrations (badge « Nouveau »)
  - **Blocs de base** : Texte · Titre 1-4 · Liste à puces · Liste numérotée · Liste de tâches · Menu dépliant · Page · Encadré · Citation · Tableau · Séparateur · Lien vers une page
  - **Média** : Image · Vidéo · Audio · Code · Fichier · Aperçu de lien Web
  - **Base de données** : (suite)
  - Chaque item affiche **son raccourci markdown aligné à droite** : `#`, `##`, `###`, `####`, `-`, `1.`, `[]`, `>`, `"`, `---`, ```` ``` ```` — le menu enseigne le markdown pendant qu'on l'utilise.
  - **Lazy loading par section** : « Chargement en cours… » dans chaque groupe avant peuplement.
- **État filtré** (`/t`) : l'en-tête devient **« Résultats filtrés »** et la liste **fusionne les items d'insertion et les « Transformer en »** — le type courant du bloc apparaît dans la liste avec une **coche ✓**, les items portent leur catégorie en sous-libellé (« · Intégrations », « · Transformer en »). Le slash filtré joue donc le rôle de menu de transformation.
- **Accessibilité** : région vivante annonçant *« Menu de commandes. Saisissez du texte pour filtrer. Utilisez les flèches haut et bas pour naviguer. Appuyez sur Entrée pour sélectionner, sur Échap pour fermer. »*
- **Pied de menu** : « Fermer le menu — esc » toujours visible.

## Poignées de bloc

- Au survol d'un bloc : deux poignées dans la **gouttière gauche** — « + » (insérer) et « ⋮⋮ » (aria-label « Actions » : menu d'actions + poignée de drag), à la manière décrite par l'audit AppFlowy (le « + » insère et ouvre le slash ; Alt+clic = au-dessus).
- Le bloc vide avant toute saisie n'existe pas : la page neuve affiche des **boutons « Premiers pas »** (Demander à l'IA, Base de données, Formulaire, …) et le placeholder **« Appuyez sur / »** ; le premier bloc n'apparaît qu'au clic dans la zone.

## Menu « … » de page (observé au passage)

- **Champ « Rechercher des actions… » en tête du menu** : le menu de page est lui-même une palette de commandes filtrable.
- Items : Copier le lien (⌘⇧L), Copier le contenu, Dupliquer (⌘D), Déplacer (⌘⇧P), Historique des versions, Apparence et mise en page ▸, Utiliser avec l'IA ▸, Suggérer des modifications, Notifications ▸, **Verrouiller la page (toggle)**, Déplacer dans la corbeille, Plus ▸.
- **Pied de menu contextuel** : « Date de modification — auteur — horodatage — 3 mots » (métadonnées vivantes dans le menu).

## À reproduire dans obsidian-notion (v1)

1. Raccourci markdown affiché à droite de chaque item du menu slash (enseignement passif).
2. État filtré = **fusion insertion + transformer-en** avec coche sur le type courant (décision design mise à jour : le « turn into » vivra aussi dans le slash filtré, pas seulement dans les poignées).
3. Région vivante ARIA décrivant le menu (filtrage, navigation, Entrée, Échap).
4. Pied de menu « Fermer — esc » permanent.
5. Lazy loading des sections (rendu progressif des groupes).
6. Placeholder pédagogique sur bloc vide (« Appuyez sur / pour insérer des blocs » — déjà prévu dans le design via `placeholderMenu`).
7. Menu de page/bloc avec **recherche d'actions intégrée** et pied de métadonnées (candidate v1.x).

## Cadre

Étude réalisée dans le navigateur intégré, session connectée de l'auteur, sur une page scratch créée puis supprimée (après confirmation). Aucun code Notion copié : observations de comportement et de structure, reformulées.
