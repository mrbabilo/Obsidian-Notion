# obsidian-notion

Plugin Obsidian « façon Notion » : édition fluide (menu slash riche, poignées de blocs, blocs stylés programmables), import complet depuis Notion, publication WordPress.

> En développement — la v1 (expérience d'édition) est en cours. Design : [docs/superpowers/specs/](docs/superpowers/specs/).

## Démarrage

### Installation par BRAT (recommandé)

1. Installez [BRAT](https://github.com/TfTHacker/obsidian42-brat) dans Obsidian (Plugins communautaires → Parcourir → « BRAT »).
2. BRAT → **Add Beta plugin** → `https://github.com/mrbabilo/Obsidian-Notion` → **Add Plugin**.
3. Activez **Notion Flow** dans les plugins communautaires, puis rouvrez la note à éditer.

### Installation manuelle

Copiez `main.js`, `manifest.json` et `styles.css` (assets de la dernière release) dans
`.obsidian/plugins/obsidian-notion/`, redémarrez Obsidian, puis activez le plugin.

## Usage

- **Menu slash** : tapez `/` (réglable) en début de ligne pour insérer un bloc.
- **Menu de la page** : la commande « Menu de la page » ou l'icône ⋯ de la barre latérale gauche ouvre une palette cherchable (« Rechercher des actions… », comme le menu « … » d'une page Notion) : copier le lien vers la note, copier tout le contenu, dupliquer la note, déplacer dans la corbeille — avec la date de modification et le comptage de la note en pied de menu.
- **Poignées de blocs** : survolez un bloc, « + » insère, « … » duplique, copie, colore, supprime ou déplace (glisser-déposer).
- **Toolbar de sélection** : met en forme le texte sélectionné (gras, italique, surligné, code, lien, couleur).
- **Blocs stylés** : ```` ```button ````, ```` ```card ````, ```` ```label ````, ```` ```progress ````, ```` ```rating ```` et ```` ```toc ````, renseignés en `clé: valeur` dans la fence.
- **Bibliothèque d'images** (commandes) : « insérer une illustration » (embed au curseur) et « définir comme bannière » (propriété `banner`, affichée par Pixel Banner si vous l'utilisez).
- **Réglages** : caractère du menu, indication sur ligne vide, poignées, toolbar, **propriétés repliées**, modèles automatiques par dossier, styles globaux (titres et blocs), dossier de la bibliothèque d'images.


## Sécurité

- Un bloc `button` peut lancer une **commande Obsidian** (y compris celle d'un autre plugin) : à n'activer que sur des notes de confiance. Le plugin n'agit que sur **clic explicite** sur le bouton, jamais à l'ouverture ni au rendu d'une note. Risque connu et accepté : l'action `command` s'appuie sur `executeCommandById`, une API non officielle d'Obsidian.
- Le contenu YAML des blocs n'est jamais interprété comme du HTML. Les liens ouverts par un bouton se limitent à `http`, `https` et `mailto`.

## Compatibilité

- **Menu slash d'Obsidian.** Quand le menu de Notion Flow s'ouvre sur « / » (son déclencheur par défaut), Notion Flow **désactive le module principal « Commandes slash »** (Réglages → Modules principaux) : les deux menus s'ouvrent sinon sur « / » et la suggestion d'Obsidian capte Entrée, les flèches et Échap avant notre popover. Le module est réactivé quand Notion Flow est désactivé ou quand tu choisis un autre caractère de déclencheur ; s'il était déjà désactivé, rien n'est changé. Le menu de Notion Flow propose les mêmes entrées courantes (titres, listes, citations, encadrés, tableau, code, séparateur) et les blocs stylés.
- **Live preview.** Notion Flow n'ajoute aucune extension CodeMirror pour afficher ses blocs : Obsidian rend lui-même chaque bloc ```` ```button ````, ```` ```card ````, ```` ```label ````, ```` ```progress ```` et ```` ```rating ```` en widget, avec les mêmes processeurs qu'en lecture. Un bloc s'affiche en code brut tant que le curseur est dans sa fence ; sortez de la fence pour le revoir rendu.
- **Un langage de bloc ne peut être pris que par un plugin à la fois.** Si un autre plugin enregistre déjà l'un de ces langages (par exemple *Buttons* pour ```` ```button ````), Notion Flow ne rend plus ce langage, ni en lecture ni en édition, et le dit par une notice au démarrage ; les autres langages continuent de fonctionner. Désactivez l'autre plugin, puis rechargez Obsidian.
- **Le conflit est symétrique.** Il dépend de l'ordre de chargement des plugins : si l'autre plugin se charge **après** Notion Flow, c'est lui qui échoue, et Notion Flow ne peut pas le détecter. Le plugin qui échoue peut laisser son post-processeur de lecture enregistré (Obsidian l'ajoute avant de constater le conflit) : en lecture, **les deux** plugins peuvent alors agir sur le même bloc. Le résultat n'est donc pas garanti : la recommandation est de n'activer **qu'un seul plugin par langage de bloc**.
- **Casse du langage.** Obsidian ne rend un bloc que si le langage est écrit en minuscules (```` ```Button ```` reste du code brut).

## Licences

- Le plugin est publié sous licence **MIT** (`LICENSE`).
- **Un seul fichier est sous MPL-2.0** : `src/slash/filtre.ts`, portage d'un algorithme d'appflowy-editor. Origine, modifications et texte de la licence : [NOTICE-MPL.md](NOTICE-MPL.md).
- **Aucun code sous AGPL-3.0** n'est repris.

### Codes repris

- AFFiNE (front) : MIT — idée de classement des résultats seulement, **aucun code repris**.
- appflowy-editor : dual AGPL-3.0 / MPL-2.0 — fichiers repris **sous MPL-2.0**, en-têtes conservés, modifications publiées.
- Cœur AppFlowy (AGPL-3.0) et make.md (tous droits réservés) : **aucun code repris**, idées et mécaniques seulement.
