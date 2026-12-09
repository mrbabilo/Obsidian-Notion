# Protocole — gestes utilisateur par famille de blocs Notion (mesure)

Date : 2026-12-09. Pourquoi : le rapport `docs/audits/2026-12-09-blocs-exhaustifs.md` ne porte que les **libellés** des gestes (localisation FR), pas leur comportement. Ce plan définit la mesure réelle.

## Cadre

- Notion en session connectée, sur le Chrome dédié de l'auteur (`--remote-debugging-port=9222`, `--user-data-dir=$HOME/Chrome-debug-notion`), page jetable.
- **L'auteur exécute les gestes** (le pilotage CDP du slash a échoué : inconnue non résolue) ; l'agent ne fait que **lire** : DOM, styles calculés, écouteurs, captures. Aucune frappe envoyée par l'agent.
- Salle blanche : aucun code Notion exécuté ni recopié. Bruts dans `checks/notion-web-app/gestes/` (hors Git) ; le rapport ne cite que des faits observés.
- Constat préalable (Craft `web_listeners_list`, 2026-12-09) : les gestes sont délégués à la racine `#notion-app` (130 écouteurs, 3 gestionnaires) ; **rien ne se lit dans les écouteurs par bloc**. La mesure passe donc par l'effet observable des gestes.

## Cadre révisé (accord de l'auteur, 2026-12-09 soir)

L'agent peut **déplacer la souris** dans la page jetable (jamais de clic ni de frappe sans accord explicite
séparé) via `scripts/etude-gestes/auto.mjs survol`, validé contre les relevés manuels. Le mode
`auto.mjs watch` relève en continu (lecture seule) pendant que l'auteur fait ses gestes. Les clics
et le clavier restent à l'auteur tant que leur automatisation n'a pas été validée geste par geste.

## Méthode par geste

1. Instantané « avant » (script de lecture CDP) : DOM du bloc cible et de ses voisins, styles calculés, élément actif, sélection, éléments flottants visibles (poignée, barre d'action, menus `role=menu`/`listbox`), position et taille.
2. L'auteur fait **un seul geste**, annoncé par l'agent (« survole le bloc 3 », « Tab dans la puce »).
3. Instantané « après » + diff structuré (ce qui est apparu, disparu, changé ; délai estimé par deux relevés espacés de 150 ms).
4. Une ligne de relevé : `type de bloc | geste | résultat observé | éléments apparus | valeurs mesurées | preuve (fichier)`.
5. Les gestes sans effet visible sont notés « aucun effet observé », jamais omis.

## Liste de gestes (à appliquer à chaque famille)

| Catégorie | Gestes |
|---|---|
| Survol | bloc ; zone de gouttière ; poignée (apparition, position, délai) ; barre d'action du bloc |
| Pointeur | clic ; double-clic ; clic droit ; clic sur la poignée ; glisser de la poignée (indicateur de dépôt, aperçu) ; sélection de plage ; sélection de blocs multiples |
| Clavier — dans le bloc | Entrée (début/milieu/fin/bloc vide) ; Retour arrière (début de bloc, bloc vide) ; Suppr ; Tab / Maj+Tab ; ↑ ↓ en bord de bloc ; Échap |
| Clavier — raccourcis | ⌘/ (menu de bloc) ; ⌘D (dupliquer) ; ⌘⇧↑/↓ (déplacer) ; ⌘Entrée (déplier/cocher) ; ⌘⇧H (surlignage) ; ⌘B/I/U/E |
| Markdown | raccourci de création (`#`, `-`, `1.`, `[]`, `>`, `"`, `---`, ```` ``` ````) ; annulation par Retour arrière / ⌘Z immédiat |
| Presse-papiers | copier, couper, coller (texte, lien, image) ; collage d'URL (lien / mention / aperçu / intégration) |
| Menu de bloc | liste et **ordre** des actions pour ce type ; sous-menu « Transformer en » (types proposés) ; réglages propres (langue, format, taille…) |

## Familles et ordre

1. **Texte** : texte, titres 1-4, titres dépliants, citation, encadré, séparateur.
2. **Listes** : puces, numérotée, tâches, menu dépliant (imbrication).
3. **Code et maths** : code (langue, wrap, formats), équation (bloc et ligne), Mermaid.
4. **Tables** : tableau simple (en-têtes, fusion, drag-and-fill), vues de base (table, galerie, tableau, liste, calendrier).
5. **Médias** : image, vidéo, audio, fichier, PDF, aperçu de lien, intégration.
6. **Structure** : colonnes, onglets, bloc synchronisé, table des matières, fil d'Ariane, bouton.
7. **Intégrations et IA** : une passe légère (comportement d'ajout, dialogue d'URL) ; pas de mesure fine hors compte.

Une famille = une session courte, un rapport partiel, un commit.

## Livrables

- [x] 0. Script de lecture réutilisable (instantané avant/après + diff), testé sur un bloc texte le 2026-12-09 : repos stable (0 différence sur deux relevés), survol détecté (voir ci-dessous). Limite : pas de mesure de délai (deux relevés ne donnent pas la latence) ; un mode `watch` (relevés toutes les ~50 ms pendant un geste) reste à ajouter si le délai compte

### Résultat du test de l'étape 0 (bloc texte, thème clair)

Survol d'un bloc texte « Bloc test » (x=96, y=248, 550×40) : apparaissent **deux boutons à gauche du bloc**, opacité 1, absents du DOM au repos (donc montés au survol, pas un fondu d'opacité) :
- « + » : aria « Cliquez pour ajouter un bloc en dessous… », x=44, y=256, 24×24 ;
- poignée : aria « Faites glisser pour déplacer, cliquez pour ouvrir le menu », x=68, y=256, 18×24.
Le menu de suggestions de page vide (« Premiers pas… », rect 565×243) a disparu dès la saisie de texte. Caret après saisie : offset 9, sélection réduite.
- [x] 1. Famille texte (survol, clavier, menus de poignée, glisser, saisie ; manque : sous-menu « Transformer en », copier/coller, clic droit, double-clic, sélection multiple)
- [ ] 2. Famille listes
- [ ] 3. Famille code et maths
- [ ] 4. Famille tables
- [ ] 5. Famille médias
- [ ] 6. Famille structure
- [ ] 7. Famille intégrations et IA (passe légère)
- [ ] 8. Rapport consolidé `docs/audits/2026-12-09-gestes-mesures.md` : matrice bloc × geste, écarts avec nos poignées/slash/toolbar v1, candidats v1.x ; CHANGELOG ; passation
  - État au soir du 2026-12-09 : le rapport existe et est alimenté (59 types créés-mesurés + 32 intégrations = 86/109,
    dénombrement du menu slash 109 + 1, navigation à droite, fenêtre de mise en forme) ; CHANGELOG et passation faits.
  - Familles 2 à 7 non faites en tant que telles ; les 23 types exclus (bases, pages, IA) non créés : `exclus.mjs`
    porte un bandeau NE PAS LANCER (frein d'annulation à poser) et la page de test est à reconstruire
    (voir `.remember/remember.md`).
  - Les cases 1 et 8 restent ouvertes (sous-menu « Transformer en », copier/coller, clic droit, sélection multiple,
    matrice complète).

## Questions à valider par l'auteur

- Périmètre : les 7 familles, ou seulement 1 à 4 (cœur de l'édition) dans un premier temps ?
- Thème et langue : clair + FR uniquement ? (le thème sombre doublerait la palette, pas les gestes)
- Rythme : une famille par session, avec toi qui exécutes les gestes que j'annonce ?
