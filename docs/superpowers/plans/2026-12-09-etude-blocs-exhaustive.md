# Plan — Étude exhaustive des blocs Notion (fonctionnement / UX-UI)

Date : 2026-12-09. Sources : chunks connectés (`checks/notion-web-app/2026-12-09-editeur-connecte-sources/`, 990 fichiers, 57 Mo, jamais versionné), localisation FR (`localeSetup-fr-FR-*.js`), études existantes du dépôt (inventaire-blocs, étude-ui, étude-api), étude DOM connectée du jour. Cadre : analyse de chaînes statique, aucune exécution de code Notion, aucun code recopié dans le dépôt (libellés et mécaniques oui) — fruit : un rapport `docs/audits/`.

- [x] 1. Extraction : clés `newBlock.<type>.*` et `slashMenu.*` du localisation FR → `checks/notion-web-app/registre-blocs-fr.json` (par type : title, description, keywords, section, placeholder…)
- [x] 2. Mécaniques par type : greps ciblés dans les chunks (comportements, raccourcis clavier, sous-menus « turn_into », options avancées) — chaque constat cité avec son chunk
- [x] 3. Consolidation par type : libellés FR + mécaniques + type API (étude-api) + équivalent Obsidian (inventaire existant) + limites plugin connues → table exhaustive
- [x] 4. Rapport `docs/audits/2026-12-09-blocs-exhaustifs.md` + mise à jour de l'inventaire v2 si la table progresse + CHANGELOG + commit
- [x] 5. Passation (mise à jour .remember) et rendu
