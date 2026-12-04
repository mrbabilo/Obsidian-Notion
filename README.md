# obsidian-notion

Plugin Obsidian « façon Notion » : édition fluide (menu slash riche, poignées de blocs, blocs stylés programmables), import complet depuis Notion, publication WordPress.

> En développement — la v1 (expérience d'édition) est en cours. Design : [docs/superpowers/specs/](docs/superpowers/specs/).

## Démarrage

<!-- installation / lancement : à compléter à la première version installable -->

## Usage

<!-- ce que ça fait, comment s'en servir : à compléter -->

## Sécurité

- Un bloc `button` peut lancer une **commande Obsidian** (y compris celle d'un autre plugin) : à n'activer que sur des notes de confiance. Le plugin n'agit que sur **clic explicite** sur le bouton, jamais à l'ouverture ni au rendu d'une note. Risque connu et accepté : l'action `command` s'appuie sur `executeCommandById`, une API non officielle d'Obsidian.
- Le contenu YAML des blocs n'est jamais interprété comme du HTML. Les liens ouverts par un bouton se limitent à `http`, `https` et `mailto`.

## Compatibilité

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
