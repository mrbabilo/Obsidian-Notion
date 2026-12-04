# Changelog

Toutes les évolutions notables de ce projet sont documentées ici.
Format : [Keep a Changelog](https://keepachangelog.com/fr/1.1.0/).

## [Non publié]

- Création du projet.
- Rendu en lecture des cinq blocs stylés (button, card, label, progress, rating), erreurs de configuration affichées dans la note, premiers styles `nf-*`, chaîne de secours d'image banner → cover → image pour les cartes.
- Actions du bouton : commande Obsidian (via l'API non officielle `executeCommandById`, isolée dans `src/interop-obsidian.ts`), ouverture d'un lien externe (http, https et mailto seulement), ouverture d'une note (une note absente est créée, comme pour un lien non résolu ; chemins avec `..` refusés ; `[[Note]]` et `Note#Titre` acceptés), insertion de modèle de note au curseur (seulement dans la note du bouton, en mode édition ; variables non traitées ; un fichier qui n'est pas une note Markdown ou qui dépasse 1 Mo est refusé) ; chaque échec est signalé par une notice, les actions s'enchaînent dans l'ordre et le bouton est désactivé pendant l'exécution, et l'exécution d'une action ne rejette jamais, même avec un type d'action qui n'est pas du texte.
- Progression et évaluation liées au frontmatter : la propriété est la source de vérité (donc lisible par Bases), le bloc la lit et, pour l'évaluation, l'écrit. Clic ou Entrée/Espace sur une étoile écrit la note (re-cliquer sur la note actuelle la remet à 0), affichage immédiat puis retour à l'ancienne valeur avec une notice si l'écriture échoue ; les blocs suivent une modification faite ailleurs (panneau Propriétés, Bases) et libèrent leurs écouteurs quand ils disparaissent. Écriture uniquement par `processFrontMatter`, et seulement dans une note Markdown (une carte de canvas ou un fichier JSON n'est jamais écrit : bloc en lecture seule). Note introuvable : notice et bloc en lecture seule. YAML cassé : la progression et l'évaluation s'affichent vides avec une notice (une par panne) ; l'évaluation reste cliquable, mais l'écriture est refusée par Obsidian : notice, puis retour à l'ancienne valeur. Une progression écrite « 40% » est comprise ; « 0x10 » ou « 1e3 » ne le sont pas.
- Détection pure des fences de blocs stylés dans le texte d'une note (`detecterFences` : casse, `~~~`, fence non fermée, blocs adjacents, callout, liste, CRLF), base de la bascule « éditer la source » en live preview.
