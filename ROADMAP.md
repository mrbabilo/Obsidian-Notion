# Roadmap — obsidian-notion

<!-- jalons, du plus proche au plus lointain -->

## Terminé

- **v1 — expérience d'édition** (18 tâches, TDD + relectures à froid) : menu slash riche (CodeMirror 6), poignées « + » / « … », toolbar de sélection, blocs stylés interactifs (bouton programmable, carte, étiquette, progression, évaluation, **table des matières**), **couleurs de bloc par marqueur**, **modèles automatiques par dossier**, **styles globaux des titres/blocs**, **listes à puces personnalisées**, **bibliothèque d'images**, panneau de propriétés repliable, interface française. **Release `v0.1.0`** (2026-12-08 : installable via BRAT). Design : [docs/superpowers/specs/2026-12-03-obsidian-notion-design.md](docs/superpowers/specs/2026-12-03-obsidian-notion-design.md) ; plan : [docs/superpowers/plans/2026-12-03-v1-experience-edition.md](docs/superpowers/plans/2026-12-03-v1-experience-edition.md) ; études : [docs/audits/](docs/audits/).

## En cours

- **Prochaine étape : v2 — import Notion complet** (recette : `docs/audits/etude-api-bases-notion.md` §10)

## À venir

- **v2 — import Notion complet** : API officielle, pages → notes, bases → Bases, médias et équations conservés, boutons → blocs-bouton à reconfigurer, ~3 req/s en file d'attente (persistante, avec reprise)
- **v3 — publication WordPress** : REST + Application Passwords, blocs Gutenberg, upload d'images, galeries/carrousels, maths rendues côté site (KaTeX/MathJax)
- Évaluation de `basecraft` pour les tableaux croisés (intégrer ou recommander)
- Candidats en réserve (design §Idées en réserve) : journal d'activations → vues Bases, panneau d'associations façon Plex, catalogue de raccourcis éditable
