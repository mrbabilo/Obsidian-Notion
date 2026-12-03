# Changelog

Toutes les évolutions notables de ce projet sont documentées ici.
Format : [Keep a Changelog](https://keepachangelog.com/fr/1.1.0/).

## [Non publié]

- Création du projet.
- Rendu en lecture des cinq blocs stylés (button, card, label, progress, rating), erreurs de configuration affichées dans la note, premiers styles `nf-*`, chaîne de secours d'image banner → cover → image pour les cartes.
- Actions du bouton : commande Obsidian (via l'API non officielle `executeCommandById`, isolée dans `src/interop-obsidian.ts`), ouverture d'un lien externe (http, https et mailto seulement), ouverture d'une note (une note absente est créée, comme pour un lien non résolu ; chemins avec `..` refusés ; `[[Note]]` et `Note#Titre` acceptés), insertion de modèle de note au curseur (seulement dans la note du bouton, en mode édition ; variables non traitées) ; chaque échec est signalé par une notice, les actions s'enchaînent dans l'ordre et le bouton est désactivé pendant l'exécution.
