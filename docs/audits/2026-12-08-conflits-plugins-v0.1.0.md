# Conflits de plugins — v0.1.0 (tâche 18, relecture I9)

Date : 2026-12-08. Vérification **en lecture seule** des coffres réels, plus le contrat d'écriture du
frontmatter (I7). Aucun coffre n'a été modifié.

## Méthode

Les plugins installés de chaque coffre ont été parcourus (`*.js`), à la recherche d'un enregistrement
de processeur de bloc de code dont le langage recouperait les six langages de Notion Flow
(`button`, `card`, `label`, `progress`, `rating`, `toc`). Deux motifs ont été employés pour couvrir
les formes minifiées :

```python
r'register(?:Markdown)?CodeBlockProcessor\(\s*["\']([^"\']+)["\']'
```

## Résultat : aucun processeur concurrent

Processeurs de bloc trouvés dans les coffres (tous actifs) :

| Coffre | Plugin | Langage |
|---|---|---|
| Archives-IA | notion-bases | `nb-database` |
| FluxRSS | metadata-menu | `mdm` |
| FluxRSS | notion-bases | `nb-database` |
| FluxRSS | smart-connections | `smart-connections` |
| atlas-jeu | dndbeyond-importer-for-atlas | `dnd-sheet-launcher-atlas` |
| babilObrain | ideaverse-maps | `moti` |
| babilObrain | notion-bases | `nb-database` |

Aucun ne recoupe `button`, `card`, `label`, `progress`, `rating`, `toc` : **pas de double rendu**.
make.md, installé dans babilObrain, n'enregistre aucun processeur de bloc de code (aucun conflit
` ```button `). Le coffre de test (« Coffre Notion ») n'a **pas** make.md installé : la condition
« make.md désactivé dans le coffre de test » est donc satisfaite par construction, sans rien
désactiver.

## Coexistence, plugin par plugin

- **editing-toolbar** : toolbar fixe de mise en forme ; Notion Flow ouvre une popover de sélection
  CodeMirror. Deux surfaces distinctes, aucun sélecteur ni raccourci partagé (la toolbar du plugin
  n'est jamais montée si la sélection est vide, et editing-toolbar ne lit pas les extensions
  CodeMirror).
- **Dataview** : traite les blocs ```dataview* et le code inline `= …`. Les marqueurs du plugin
  (`%%couleur: …%%`, `%%puces: …%%`) ne sont ni du code inline Dataview ni un langage de bloc.
- **Templater** : réécrit la note source au déclenchement d'un modèle. Comme pour toute écriture
  externe, le rendu des blocs stylés suit le rafraîchissement d'Obsidian ; rien n'est mis en cache
  entre deux rendus. À confirmer visuellement avec un modèle contenant une fence `button`.
- **Kanban** : rend les cartes comme des notes Markdown ; le postprocessor du plugin s'applique donc
  dans une carte comme dans une note (même sourcePath).
- **Iconize** : décore l'explorateur, pas le contenu des notes.
- **Pixel Banner** : lit la propriété `banner` — exactement celle qu'écrit la commande « définir comme
  bannière » (tâche 17).

## Écriture sur une note sans frontmatter (I7)

Contrat d'Obsidian : `processFrontMatter` remet au callback un objet vide quand la note n'a pas de
bloc YAML, puis crée le bloc. Notre callback ne présuppose aucune clé et n'ajoute que `banner` ; le
test `tests/bibliotheque/index.test.ts` « une note sans frontmatter reçoit la propriété » le fige.

## Ce qui reste à l'auteur (non scriptable)

- Templater : insérer un modèle contenant ```` ```button ```` et vérifier le rendu après réécriture.
- editing-toolbar : sélectionner du texte dans une note où la popover du plugin s'ouvre aussi.
- Kanban : ouvrir une carte contenant un bloc stylé.
- Pixel Banner : poser une bannière par la commande du plugin, la voir s'afficher (déjà dans la
  checklist images de la tâche 17).
