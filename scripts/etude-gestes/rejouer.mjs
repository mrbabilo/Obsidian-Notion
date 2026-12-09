// Rejoue TOUTE l'analyse de la page Notion de test, dans l'ordre, et range les sorties dans un dossier daté.
//   node scripts/etude-gestes/rejouer.mjs [--preparer] [--etapes=etat,survol,...]
// Prérequis : Chrome lancé par l'auteur avec --remote-debugging-port=9222 --user-data-dir=<profil dédié>, connecté à
// Notion, UN SEUL onglet Notion ouvert sur la page de test (ou sur une page vide avec --preparer).
// Sécurité : chaque étape vérifie elle-même qu'elle a remis la page en état ; ici, on vérifie EN PLUS la structure
// après chaque étape et on s'arrête au premier écart (aucune étape suivante n'est lancée).
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ICI = path.dirname(new URL(import.meta.url).pathname);
const RACINE = path.resolve(ICI, '../..');
const args = process.argv.slice(2);
const filtre = (args.find(a => a.startsWith('--etapes=')) || '').slice(9).split(',').filter(Boolean);
const date = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
const SORTIE = path.join(RACINE, 'checks/notion-web-app/analyse', date);
const LISTE = path.join(ICI, 'tous-blocs-liste.json');   // 60 types (libellés de la localisation Notion) ; exclusions motivées : tous-blocs-exclus.json
const s = n => path.join(ICI, n);
const d = n => path.join(SORTIE, n);

const ETAPES = [
  ['etat', 'relevé de départ', ['gestes.mjs', 'snap', 'etat-initial', SORTIE]],
  ['survol', 'survol automatique de chaque bloc', ['auto.mjs', 'survol', 'survol', d('survol')]],
  ['menus', 'menus de poignée par bloc (portage Craft Anything)', ['etats.mjs', d('menus'), '--par-bloc']],
  ['fleche-ouvrir', 'flèche du titre dépliant : ouvrir', ['auto.mjs', 'clic', 'fleche-ouvrir', d('depliant'), 'Ouvrir'], 'laisse-ouvert'],
  ['cmd-entree-1', '⌘Entrée : replier', ['auto.mjs', 'touche', 'cmd-entree-1', d('depliant'), '@depliant', 'Enter', 'Enter', '13', 'meta']],
  ['cmd-entree-2', '⌘Entrée : déplier', ['auto.mjs', 'touche', 'cmd-entree-2', d('depliant'), '@depliant', 'Enter', 'Enter', '13', 'meta'], 'laisse-ouvert'],
  ['fleche-fermer', 'flèche du titre dépliant : fermer', ['auto.mjs', 'clic', 'fleche-fermer', d('depliant'), 'Fermer']],
  ['clavier-texte', 'clavier : texte, Titre 2, citation', ['scenarios.mjs', d('clavier-texte'), 'Bloc test,Titre 2,Citation', 'entree-fin,entree-milieu,retour-debut,maj-tab,dupliquer,monter,descendre,menu-bloc,echap,tab']],
  ['clavier-encadre', 'clavier : encadré, séparateur', ['scenarios.mjs', d('clavier-encadre'), '💡,@separateur']],
  ['glisser', 'glisser-déposer de la poignée', ['suite.mjs', d('glisser'), 'glisser', 'Bloc test', 'Titre 2']],
  ['saisie', 'saisie de déclencheurs', ['suite.mjs', d('saisie'), 'saisie']],
  ['cas', 'cas limites (AppFlowy, AFFiNE, registre Notion)', ['cas.mjs', d('cas')]],
  ['navigation', 'menu de navigation à droite (mini-sommaire)', ['nav-toolbar.mjs', d('navigation'), 'nav']],
  ['toolbar', 'menu de mise en forme du texte sur sélection', ['nav-toolbar.mjs', d('toolbar'), 'toolbar']],
  ['menu-slash', 'dénombrement des blocs proposés par le menu slash', ['menu-slash.mjs', d('menu-slash')]],
  ['tous-blocs', 'création et mesure de chaque type de bloc', ['tous-blocs.mjs', d('tous-blocs'), LISTE]],
];

// Structure de la page (type et texte des blocs de premier niveau) : contrôle entre deux étapes.
const STRUCT = `[...document.querySelectorAll('.notion-frame [data-block-id]')].filter(x => { const q = x.getBoundingClientRect(); return q.width > 200 && q.x >= 90 && q.x <= 110 && q.height > 0 && !x.parentElement.closest('.notion-frame [data-block-id]'); }).map(x => [(String(x.className).match(/notion-([a-z_]+)-block/) || [, x.querySelector('h5') ? 'h5' : '?'])[1], (x.innerText || '').replace(/\\s+/g, ' ').trim().slice(0, 30).split(' Menu dépliant')[0]])`;
async function page(expr) {
  const l = await fetch('http://127.0.0.1:9222/json/list').then(r => r.json());
  const p = l.filter(t => t.type === 'page' && /notion\.(com|so)/.test(t.url));
  if (p.length !== 1) throw new Error(`pages Notion ouvertes : ${p.length} (attendu : 1)`);
  const ws = new WebSocket(`ws://127.0.0.1:9222/devtools/page/${p[0].id}`);
  await new Promise((ok, ko) => { ws.onopen = ok; ws.onerror = ko; });
  const v = await new Promise(r => { ws.onmessage = ev => { const m = JSON.parse(ev.data); if (m.id === 1) r(m.result?.result?.value); }; ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: expr, returnByValue: true } })); });
  ws.close(); return v;
}
const lance = argv => { const t0 = Date.now(); const r = spawnSync('node', argv, { cwd: RACINE, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }); return { code: r.status, duree: Date.now() - t0, sortie: (r.stdout || '') + (r.stderr || '') }; };

fs.mkdirSync(SORTIE, { recursive: true });
const resume = { date, dossier: SORTIE, etapes: [] };
const ecrire = () => fs.writeFileSync(path.join(SORTIE, 'resume.json'), JSON.stringify(resume, null, 1));
try {
  if (args.includes('--preparer')) {
    const r = lance([s('preparer.mjs')]); fs.writeFileSync(d('preparer.log'), r.sortie);
    resume.etapes.push({ id: 'preparer', code: r.code, duree: r.duree }); ecrire();
    if (r.code !== 0) throw new Error('préparation de la page en échec (voir preparer.log)');
  }
  const reference = JSON.stringify(await page(STRUCT));
  resume.structure = JSON.parse(reference);
  const dernier = resume.structure[resume.structure.length - 1];
  if (!dernier || dernier[0] !== 'text' || dernier[1] !== '') throw new Error('le dernier bloc de la page doit être un bloc texte vide (lancer avec --preparer sur une page vide)');
  for (const [id, libelle, argv, option] of ETAPES) {
    if (filtre.length && !filtre.includes(id)) continue;
    const [script, ...reste] = argv;
    process.stdout.write(`▶ ${id} — ${libelle}… `);
    const r = lance([s(script), ...reste]);
    fs.writeFileSync(d(`${id}.log`), r.sortie);
    // Un titre dépliant laissé ouvert (⌘Z n'annule pas l'ouverture) est refermé avant le contrôle.
    // (sauf pour les étapes de la séquence ouvrir → ⌘Entrée → ⌘Entrée → fermer, qui attendent l'état ouvert)
    if (option !== 'laisse-ouvert' && await page(`[...document.querySelectorAll('.notion-frame [aria-label="Fermer"][aria-expanded="true"]')].length`)) lance([s('auto.mjs'), 'clic', `${id}-refermer`, d('depliant'), 'Fermer']);
    const conforme = JSON.stringify(await page(STRUCT)) === reference;
    resume.etapes.push({ id, libelle, code: r.code, duree: r.duree, pageConforme: conforme }); ecrire();
    console.log(`${r.code === 0 ? 'ok' : 'code ' + r.code} (${Math.round(r.duree / 1000)} s)${conforme ? '' : ' — PAGE MODIFIÉE'}`);
    if (r.code !== 0 || !conforme) throw new Error(`étape « ${id} » : ${r.code !== 0 ? 'arrêt du script' : 'page non conforme après l\'étape'} (voir ${id}.log). Analyse interrompue.`);
  }
  resume.fini = true; ecrire();
  console.log(`Analyse complète : ${SORTIE}`);
} catch (e) { resume.erreur = e.message; ecrire(); console.error('ARRÊT :', e.message); process.exit(1); }
