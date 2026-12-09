# Roadmap — obsidian-notion

<!-- jalons, du plus proche au plus lointain -->

## Terminé

- **Menu de la page avec recherche d'actions** (2026-12-10, « vas-y » de l'auteur sur « que vaut-il la peine d'en extraire pour v1.x ») : la candidate v1.x de l'étude UI — la palette cherchable du menu « … » de page de Notion portée sur la note active (lien, contenu, duplication, corbeille + pied de métadonnées), par équivalents natifs Obsidian et API publique ; le lazy loading par section est sans objet en local (registre statique) et le registre complet du slash (session connectée) reste l'inconnue basse.

- **Capture du bundle web de l'éditeur Notion** (2026-12-10, accord de l'auteur) : les scripts servis hors connexion (connexion de l'app web + page publique en lecture, 328 + 708 scripts) sont analysés en statique — registre des **74 types de blocs** (`newBlock.*.title`), mécaniques du menu slash, de la poignée et de la palette confirmées au niveau code ; le registre complet du slash (session connectée) reste une inconnue basse. Étude : [docs/audits/2026-12-10-bundle-web-editeur-notion.md](docs/audits/2026-12-10-bundle-web-editeur-notion.md).

- **v1 — expérience d'édition** (18 tâches, TDD + relectures à froid) : menu slash riche (CodeMirror 6), poignées « + » / « … », toolbar de sélection, blocs stylés interactifs (bouton programmable, carte, étiquette, progression, évaluation, **table des matières**), **couleurs de bloc par marqueur**, **modèles automatiques par dossier**, **styles globaux des titres/blocs**, **listes à puces personnalisées**, **bibliothèque d'images**, panneau de propriétés repliable, interface française. **Release `v0.1.0`** (2026-12-08 : installable via BRAT). Design : [docs/superpowers/specs/2026-12-03-obsidian-notion-design.md](docs/superpowers/specs/2026-12-03-obsidian-notion-design.md) ; plan : [docs/superpowers/plans/2026-12-03-v1-experience-edition.md](docs/superpowers/plans/2026-12-03-v1-experience-edition.md) ; études : [docs/audits/](docs/audits/).

## En cours

- **Prochaine étape : v2 — import Notion complet** (recette : `docs/audits/etude-api-bases-notion.md` §10)

## À venir

- **v2 — import Notion complet** : API officielle, pages → notes, bases → Bases, médias et équations conservés, boutons → blocs-bouton à reconfigurer, ~3 req/s en file d'attente (persistante, avec reprise)
- **v3 — publication WordPress** : REST + Application Passwords, blocs Gutenberg, upload d'images, galeries/carrousels, maths rendues côté site (KaTeX/MathJax)
- Évaluation de `basecraft` pour les tableaux croisés (intégrer ou recommander)
- Candidats en réserve (design §Idées en réserve) : journal d'activations → vues Bases, panneau d'associations façon Plex, catalogue de raccourcis éditable
