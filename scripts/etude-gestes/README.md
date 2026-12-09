# etude-gestes

Relevé **en lecture seule** d'une page Notion ouverte dans un Chrome lancé avec
`--remote-debugging-port=9222` (profil dédié). N'envoie aucune frappe ni aucun clic.

```sh
node scripts/etude-gestes/gestes.mjs snap <etiquette> <dossier>   # écrit <dossier>/<etiquette>.json
node scripts/etude-gestes/gestes.mjs diff <a.json> <b.json>       # différences entre deux relevés
```

Protocole : `docs/superpowers/plans/2026-12-09-protocole-gestes-blocs.md`. Les relevés
vont dans `checks/notion-web-app/gestes/` (hors Git). Exige exactement une page Notion ouverte.

## Autres outils du dossier

- `auto.mjs` : `watch` (relevé continu, lecture seule), `survol` (souris seule), `clic` (un bouton nommé),
  `touche` (une frappe, avec modificateurs).
- `scenarios.mjs` : gestes clavier par bloc, avec annulation (⌘Z) et contrôle du retour à l'état initial.
- `etats.mjs` : ouvre un à un les menus, pop-ups, onglets et sections repliées d'une portée de la page,
  relève le changement, fait une capture et remet en état. **Portage de `web_page_states_capture` de
  Craft Anything** (MIT ; copyright et texte de licence dans l'en-tête et `LICENCE-craft-anything-MIT.txt`).
  Limite héritée : les contrôles qui n'existent qu'au survol (poignées) ne sont trouvés que si la souris est
  sur leur bloc au moment de l'appel.

## Rejouer toute l'analyse

```sh
node scripts/etude-gestes/rejouer.mjs              # page de test déjà en place
node scripts/etude-gestes/rejouer.mjs --preparer   # sur une page Notion VIDE : la construit d'abord (preparer.mjs)
node scripts/etude-gestes/rejouer.mjs --etapes=survol,menus,cas   # seulement certaines étapes
```

Étapes, dans l'ordre : `etat`, `survol`, `menus`, `fleche-ouvrir`, `cmd-entree-1`, `cmd-entree-2`, `fleche-fermer`,
`clavier-texte`, `clavier-encadre`, `glisser`, `saisie`, `cas`, `navigation`, `toolbar`, `menu-slash`, `tous-blocs`. Sorties : `checks/notion-web-app/analyse/<date>/`
(un journal par étape et `resume.json`). La structure de la page est contrôlée après chaque étape : au premier
écart, l'analyse s'arrête. `tous-blocs-liste.json` liste les 60 types créés ; `tous-blocs-exclus.json` les 50 exclus
et pourquoi (pages ou bases créées dans l'espace, imports, IA, connexion de compte, types internes).

## Avertissement (2026-12-09, soir)

`preparer.mjs` et `exclus.mjs` portent un bandeau **NON TESTÉ / NE PAS LANCER TEL QUEL** : la tentative des
23 types de blocs exclus a détruit la page de test (boucle d'annulation sans frein : 40 ⌘Z ont déroulé
l'historique d'avant la session, et ⌘Z ne marche plus après une navigation). `preparer.mjs` (réécrit 4 fois)
n'a jamais passé sa vérification finale. Reprise : poser le frein d'annulation, reconstruire la page en un
seul passage, relancer `rejouer.mjs` pour contrôler. Détail : `.remember/remember.md`.
