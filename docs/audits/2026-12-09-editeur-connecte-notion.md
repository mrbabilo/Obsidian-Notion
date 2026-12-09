# Étude de l'éditeur Notion en session connectée (2026-12-09)

Demande de l'auteur : se connecter à Notion pour étudier l'interface et le code de
l'éditeur — suite de l'audit du code client du 2026-12-10 et de la capture du bundle
web du même jour ; vise l'inconnue `unk_956ceca9889f08f7` (le registre complet du menu
slash « ne charge qu'à l'ouverture du menu en session connectée »).

## Circuit retenu

- **Craft Anything v0.7.0, murs constatés en agent MCP** : `web_site_sign_in` et
  `web_site_open` portent une règle propre « runs code or changes a device » qui
  exige l'OK de la personne par carte — et le serveur refuse au sec quand l'appel
  vient d'un agent (`consent_required` immédiat, pas de carte). `core_action_approve`
  le confirme : « Auto mode never allows… The person can choose to allow it, or to be
  asked, in this project's approvals ("other_tools") ». La catégorie `other_tools`
  a bien été passée à « Autoriser » dans l'app sans lever le mur : la règle propre de
  ces deux outils est au-dessus du réglage par catégorie. **Candidat à un signalement
  upstream** (un canal d'approbation atteignable depuis un agent manque).
- **Circuit utilisé** : Chrome dédié de l'auteur (`--remote-debugging-port=9222`,
  `--user-data-dir` requis — Chrome refuse le débogage sur le profil par défaut),
  connexion faite par l'auteur dans cette fenêtre, puis **lecture CDP directe** par un
  script jetable hors dépôt (WebSocket `Runtime.evaluate`, lecture seule :
  `innerText`, `getAttribute`, `performance.getEntriesByType`, `Page.captureScreenshot`).
  Aucun clic, aucune frappe, aucun code Notion exécuté, aucun code recopié.
- Salle blanche de Craft ON ; captures dans `checks/notion-web-app/` (jamais versionné).

## Le registre du menu slash, rendu en session connectée

Menu ouvert sur un bloc vide (« / » tapé par l'auteur). **4 groupes, 25 items** :

| Groupe | Items (raccourci markdown affiché) |
|---|---|
| Suggestions | HTML · Intégrations (badge **Nouveau**) |
| Blocs de base | Texte · Titre 1 `#` · Titre 2 `##` · Titre 3 `###` · Titre 4 `####` · Liste à puces `-` · Liste numérotée `1.` · Liste de tâches `[]` · Menu dépliant `>` · Page · Encadré · Citation `"` · Tableau · Séparateur `---` · Lien vers une page |
| Média | Image · Vidéo · Audio · Code ` ``` ` · Fichier · Aperçu de lien Web |
| Base de données | Vue Table · Vue Tableau · Vue Galerie |

Mécaniques visibles (confirmations DOM de l'étude du 2026-12-03) :

- Le champ de filtre du slash porte le placeholder **« /Saisissez du texte pour
  chercher »** — le filtre au fil de l'eau, même convention que notre portage v1.x.
- Pied de menu : **« Fermer le menu — esc »**, l'échappement est une action explicite
  de dernière ligne.
- Les raccourcis markdown sont affichés à droite de chaque item, séparés du libellé.
- **Titre 4 (`####`) est proposé** par Notion — nos limites v1 héritées notaient
  « h4-h6 non réglés » : c'est confirmé utile à traiter, un jour, côté plugin.
- Un badge « **Nouveau** » marque les types récemment ajoutés (HTML · Intégrations).
- Rôle ARIA du menu : `listbox` avec enfants `option` ; le conteneur englobant est un
  `dialog` sans nom accessible lisible (classes utilitaires anonymes) — notre popover
  nommée (listbox nommée + région de statut) reste plus riche en ARIA que l'original.
- Sur cette page et ce compte, 25 items rendus ; le registre du bundle (74 types,
  étude du 2026-12-10) contient les types hors suggestions (boutons, emplacements,
  IA…) — l'écart est dans les types conditionnés (base de données payantes,
  intégrations) et dans les sous-menus de transformation (« turn into »), non ouverts.

## Code chargé en session connectée

- **186 ressources JS transférées, ≈ 1,88 Mo** (somme `transferSize`) — contre
  328 scripts · 18,8 Mo sur la page de connexion sans session (étude du 2026-12-10) :
  l'éditeur connecté porte son code sur 12 chunks `app.notion.com/_assets` + 1 script
  Google GSI (connexion), le reste venant du cache.
- Le registre complet des 74 types n'a pas été extrait du store JS : l'atteindre
  exigerait d'exécuter le code du site — hors cadre (salle blanche). La lecture DOM
  donne le registre **rendu**, suffisant pour les libellés réellement proposés.

## Preuves

- `checks/notion-web-app/etat-connecte-2026-12-09.json` — état de la page, 25 items, menus ouverts.
- `checks/notion-web-app/structure-connecte-2026-12-09.json` — groupes du listbox, ressources JS.
- `checks/notion-web-app/editeur-connecte-2026-12-09.png` — capture 2400×1524 de l'éditeur avec le menu ouvert.
- Scripts d'étude jetables hors dépôt (`Runtime.evaluate` lecture seule).

## Limites

- Une page, un compte, un instant : les types conditionnés (offres, intégrations
  d'entreprise) et les sous-menus de transformation ne sont pas dans le périmètre lu.
- La fenêtre de débogage reste ouverte le temps de l'étude — à refermer après.
