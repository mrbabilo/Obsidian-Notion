# etude-gestes

Relevé **en lecture seule** d'une page Notion ouverte dans un Chrome lancé avec
`--remote-debugging-port=9222` (profil dédié). N'envoie aucune frappe ni aucun clic.

```sh
node scripts/etude-gestes/gestes.mjs snap <etiquette> <dossier>   # écrit <dossier>/<etiquette>.json
node scripts/etude-gestes/gestes.mjs diff <a.json> <b.json>       # différences entre deux relevés
```

Protocole : `docs/superpowers/plans/2026-12-09-protocole-gestes-blocs.md`. Les relevés
vont dans `checks/notion-web-app/gestes/` (hors Git). Exige exactement une page Notion ouverte.
