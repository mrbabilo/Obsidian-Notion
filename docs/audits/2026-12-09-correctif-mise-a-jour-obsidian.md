# Correctif de la mise à jour d'Obsidian — diagnostic, fix et preuves réelles (2026-12-09)

Trois problèmes remontés par l'auteur après une mise à jour d'Obsidian (coffre réel, Obsidian
1.15.1) : poignées de blocs invisibles et intouchables, palette/toolbar en boutons système,
blocs « repassés en markdown » au clic. Ce rapport fixe le diagnostic, le correctif et ce qui
est prouvé en réel.

## 1. Diagnostic (preuves en réel)

### 1.1 Poignées invisibles et intouchables (donc blocs non déplaçables, « + » mort)

Deux règles nouvelles de la feuille `app.css` de l'hôte (constatées le 2026-12-09, avec
`getPropertyPriority`) :

- `contain: paint !important` sur `.markdown-source-view.mod-cm6 .cm-content >
  [contenteditable="false"]` : tout widget de bloc direct portant l'attribut est **rogné à sa
  boîte**. Le conteneur de poignées était un bloc de hauteur nulle (boutons peints hors de la
  boîte, dans la marge gauche) → boutons jamais peints, jamais touchés (hit-test réel :
  `elementFromPoint` au centre des boutons tombait sur `cm-scroller`).
- `margin: 0 !important` sur les enfants de `.cm-content` : toute parade par marge est annulée.

**Le pivot `6260a55` (ne plus poser `contenteditable="false"` pour ne plus matcher la règle) a
été réfuté par le réel** : l'hôte pose **lui-même** l'attribut sur les widgets de bloc dès
l'insertion (constaté : un widget fraîchement monté le porte après rechargement du plugin comme
de l'application entière, sans aucune mutation `contenteditable` après insertion). On ne peut
pas échapper au rognage par l'attribut.

### 1.2 Palette/toolbar en boutons système

- L'hôte stylise `button:not(.clickable-icon)` (0,1,1) devant nos classes seules (0,1,0) →
  fond blanc encadré au lieu du design plat. Corrigé par préfixes `.nf-* .nf-*__bouton` etc.
- En réel, une règle plus précise est repassée malgré les préfixes (0,2,0) :
  `button:not(.clickable-icon):not(.mod-cta):not(.mod-destructive)` — **spécificité 0,3,1,
  sans `!important`** (scan réel `getPropertyPriority`) — bordure système d'un pixel sur nos
  boutons. La question ouverte « la règle est-elle `!important` ? » est donc **tranchée : non**.

### 1.3 « Blocs repassés en markdown » au clic

Comportement v1 **assumé** (curseur dans la fence = code brut). La demande Notion-like (le bloc
reste rendu au clic, édition sur geste explicite) part au plan v1.x — pas un correctif.

## 2. Correctif (appliqué)

- **Boîte réelle des poignées** (`src/poignees/extension.ts` + `styles.css`) : le conteneur a
  désormais une boîte qui **couvre exactement ses deux boutons**, décalée dans la marge gauche
  par un `left` relatif (aucun effet de flux, aucune ligne décalée) — le rognage de l'hôte
  épargne ce qui est **dans** la boîte. L'attribut `contenteditable="false"` est **reposé** par
  le plugin (il tient le caret à l'écart ; c'est de toute façon ce que fait l'hôte).
- **Anneau de focus** déplacé à l'intérieur du bouton (`outline-offset` négatif) : un anneau
  peint hors de la boîte serait rogné pareil.
- **Indicateur de dépôt du drag** : même famille de défaut (boîte de hauteur nulle, trait peint
  hors des bornes par `::after`) → le trait **est** la boîte de l'indicateur
  (`height: var(--border-width)`), un pixel de décalage de ligne négligeable (la cible du dépôt
  est mesurée avant l'apparition de l'indicateur).
- **Classe du bouton triplée** (`.nf-…__bouton.nf-…__bouton.nf-…__bouton`, 0,4,0 — même
  philosophie que les marqueurs doublés) pour reprendre la main sur la règle 0,3,1 de l'hôte,
  sans `!important` (les tests de styles refusent `!important` chez nous).

## 3. Preuves

### Automatisées (au moment du commit)

- Suite **1028/1028 verte** (garde DOM anti-régression retournée : l'attribut doit être là ;
  tests de styles ajustés à la boîte réelle, au trait-indicateur et à la classe triplée).
- `tsc --noEmit` 0, `npm run build` 0 (build de production, `main.js` régénéré).

### Réelles (campagne CDP du 2026-12-09, Obsidian lancé, coffre réel, assets déployés)

- **Hit-test** : `elementFromPoint` au centre des deux poignées → les **boutons** répondent.
- **Drag complet** (événements pointeur réels) : bloc déplacé **atomiquement**, indicateur de
  dépôt présent et visible (**419 × 1 px**), **zéro résidu**, décalage de lignes **0**.
- **Vrai clic « + »** : menu slash ouvert, **22 items**, déclencheur inséré.
- Règle des boutons de l'hôte : **0,3,1 sans `!important`** (scan `getPropertyPriority`).

## 4. Reste ouvert

- **Toolbar de sélection sur sélection réelle** : elle s'ouvre sur un dispatch synthétique, mais
  une sélection réelle CDP ne l'a pas laissée visible — savoir si elle s'ouvre puis se ferme
  (transaction suivante) ou ne s'ouvre pas. Campagne à reprendre **Obsidian ouvert** (il est
  fermé à la clôture de ce rapport).
- **Clamp bas de la palette** (328 px) quand la toolbar est posée bas : `positionToolbar` ne
  clampe pas — retournement ou max-height + scroll à trancher.
- **v1.x** : bloc rendu au clic (demande Notion-like) — plan à écrire.
- **v0.1.2** : décision de publication avec l'auteur (correctifs 2026-12-09 + v0.1.1 déjà
  taguée), puis v2 (import Notion).
