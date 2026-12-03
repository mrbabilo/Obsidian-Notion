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

## Licences des codes repris

- AFFiNE (front) : MIT — attribution dans ce README.
- appflowy-editor : dual AGPL-3.0 / MPL-2.0 — fichiers repris **sous MPL-2.0**, en-têtes conservés, modifications publiées.
- Cœur AppFlowy (AGPL-3.0) et make.md (tous droits réservés) : **aucun code repris**, idées et mécaniques seulement.
