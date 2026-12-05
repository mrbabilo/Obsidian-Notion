# AGENTS.md — obsidian-notion

Les consignes globales s'appliquent déjà (`~/.config/opencode/AGENTS.md`, lu aussi par
Claude Code via le renvoi `@` de `~/.claude/CLAUDE.md`) : ce fichier porte seulement les
règles propres au projet — une ligne par règle, renvoi vers le détail, jamais un journal.

## Savoir partagé

Avant d'implémenter, chercher un piège connu : `babilObrain/SavoirIA/Index.md`
(MCP `omcs`, coffre `coffre`). Nommage : skill `conventions-nommage`.

## Règles du projet

<!-- une ligne par règle -->

- Chaque tâche implémentée met à jour `CHANGELOG.md` (entrée en français sous « [Non publié] ») dans son commit final.

## Vérification

<!-- une ligne par commande de vérification (lint, typecheck, tests) : l'agent les
lance après chaque modification et via la commande globale /audit.
Exemple : - `ruff check .` puis `pytest` -->

## Architecture

<!-- une ligne par module : rôle, point d'entrée — tenue à jour via la commande /archi -->
