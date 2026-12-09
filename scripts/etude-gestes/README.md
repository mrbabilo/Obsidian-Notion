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
