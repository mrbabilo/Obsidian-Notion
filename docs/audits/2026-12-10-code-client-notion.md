# Le code du client Notion (macOS) — ce qu'il contient, ce qu'il ne contient pas

2026-12-10 · demande explicite de l'auteur (« Check le code de l'application Notion ») : la
clean-room posée en début de chantier (ne jamais ouvrir Notion.app) est levée **en lecture seule**
par cette demande — jamais lancée, jamais recopiée : l'application est propriétaire, **idées
seules**, aucune ligne portée. Méthode : listing et extraction locale de `app.asar` (outil
`@electron/asar`), balayage de chaînes et cartographie statique des bundles ; l'application
n'a jamais été exécutée pour cette étude.

## Résultat principal : l'éditeur n'est pas dans l'app locale

L'archive locale (12 Mo) est une **coquille Electron** : aucun des tokens du cœur d'édition n'y
figure (`toggle_block`, `slash_menu`, `table_of_contents` : zéro occurrence dans les 46 fichiers
`.webpack/renderer/*/index.js`). L'éditeur est le **bundle web chargé à l'exécution** depuis les
domaines de l'éditeur (`www.notion.so`, environnements `stg`/`dev`/`exp` pour les canaux internes,
`file.notion.so` pour les pièces jointes). Conséquence pour le projet : **le comportement
d'édition « façon Notion » ne se vérifie pas dans le code local** — les sources fiables restent
l'inventaire API ([inventaire-blocs-notion.md](inventaire-blocs-notion.md), 32 types) et l'étude
UI ([etude-ui-notion.md](etude-ui-notion.md)), déjà à la base de la v1 et de la v2.

## Ce que la coquille contient (Notion 7.46.1)

| Composant local | Ce que les chaînes en disent | Rapport au plugin |
|---|---|---|
| Chargeur d'éditeur web | URLs des canaux (`www`/`stg`/`dev`/`exp`), `file.notion.so` | rien à porter : c'est l'app hôte |
| **Notion Mail** | `mail.notion.so`, `app.mail.dev.notion.so` | hors périmètre (app distincte) |
| **Calendar menu-bar** | intégration Zoom, Google Meet, Teams, Webex, Whereby dans la barre des menus macOS | hors périmètre (app hôte) |
| **Meeting notes** | capture audio (`meeting-notes-capture-start`), diagnostics audio, pont d'authentification, statut de divulgation | confirme le type API « Meeting notes » 🆕 déjà cartographié pour l'import v2 ; la capture elle-même est un service de l'app |
| **Onglets** (`tabs`, `tab_browser_view`) | fenêtres à onglets internes, chaque onglet une vue navigateur | confirme le bloc « Tab » 🆕 de l'inventaire API (candidat callout `[!onglets]` en v2) ; la mécanique fenêtre est de l'app hôte |
| **Client MCP** (`ClientMcpHostWorker`) | `mcp-host`, `mcp-relay` : Notion héberge des serveurs MCP pour son assistant | curiosité documentaire ; aucune incidence sur le plugin |
| **SQLite** (`SqliteServer`, `sqlite_browser`) | serveur SQLite local (schéma non lisible en chaînes) | index local de l'éditeur ; rien à porter |
| Divers | `activity_monitor`, `applecart`, lanceur `notion-meeting-notes-host` | outilage interne |

## Enseignements pour obsidian-notion

1. **La demande « check le code » est instruite** : le code local ne documente pas l'édition —
   les études API + UI existantes sont les bonnes bases et restent la référence du projet.
2. **Les features coquille (onglets de fenêtre, calendrier menu-bar, notes de réunion en direct)
   appartiennent à l'application hôte**, pas à l'éditeur : elles ne sont pas des cibles de plugin
   (un plugin Obsidian ne peut pas reproduire la mécanique fenêtre de l'hôte).
3. **Pour l'import v2**, le code local confirme les types récents déjà inventoriés (Tab,
   Meeting notes) sans rien y ajouter ; la règle « robuste à l'inconnu » reste la bonne.
4. La seule piste d'analyse plus profonde serait le **bundle web** de l'éditeur (capture des
   scripts servis à une session) — un autre chantier, non nécessaire pour la v1.x/v2.

## Preuves

- `app.asar` extrait en local (12 Mo), `package.json` : `name: Notion`, `version: 7.46.1`.
- `grep -c toggle_block|slash_menu|table_of_contents` sur les bundles renderer : **0 occurrence**.
- URLs de chargement relevées dans `.webpack/main/index.js` (3,8 Mo, sha256
  `0c9bd44ec2636f73a2bce8d0ca125cd2e435cbc25d4eeb47125cf049f61ad4ce`) : `www|stg|dev|exp.notion.so`,
  `mail.notion.so`, `calendar.notion.so`, `file.notion.so`.
- Chaînes `menuBarSchedule{GoogleMeet,MicrosoftTeams,Webex,Whereby,Zoom}`,
  `meeting-notes-{capture-start,audio-diagnostics,bridge-authentication,disclosure-status}`,
  `mcp-host`, `mcp-relay` relevées dans le même bundle et dans `ClientMcpHostWorker.js`.
