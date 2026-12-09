// Scénarios clavier automatisés sur une page Notion JETABLE (CDP, port 9222).
//   node scenarios.mjs <dossier> <cible1,cible2,...> [geste1,geste2,...]
// Cible de clic : la balise de titre, sinon la zone éditable la plus large (évite l'icône d'un encadré).
// Pour chaque cible (début du texte d'un bloc, unique) et chaque geste : clic dans le texte, positionnement du caret,
// relevé AVANT, UNE frappe, relevé APRÈS, puis annulation (⌘Z) si le contenu a changé, et contrôle que la page est
// revenue à l'état initial. Si l'état n'est pas restauré après 2 annulations, le script S'ARRÊTE (jamais d'insistance).
// Ces gestes MODIFIENT le contenu de la page de test : à n'utiliser que sur la page jetable de l'auteur.
import fs from 'node:fs';

const [, , dossier, ciblesArg, gestesArg] = process.argv;
const pause = ms => new Promise(r => setTimeout(r, ms));

const KEYS = { Enter: [13, 'Enter'], Backspace: [8, 'Backspace'], Tab: [9, 'Tab'], Escape: [27, 'Escape'], Home: [36, 'Home'], End: [35, 'End'], ArrowUp: [38, 'ArrowUp'], ArrowDown: [40, 'ArrowDown'], ArrowRight: [39, 'ArrowRight'], d: [68, 'KeyD'], z: [90, 'KeyZ'], '/': [191, 'Slash'] };
const MODS = { alt: 1, ctrl: 2, meta: 4, shift: 8 };

// Catalogue de gestes : [clé, mods, positionnement préalable du caret]
const GESTES = {
  'entree-fin': { key: 'Enter', mods: [], pre: ['End'] },
  'entree-milieu': { key: 'Enter', mods: [], pre: ['Home', 'ArrowRight', 'ArrowRight', 'ArrowRight'] },
  'retour-debut': { key: 'Backspace', mods: [], pre: ['Home'] },
  'tab': { key: 'Tab', mods: [], pre: ['End'] },
  'maj-tab': { key: 'Tab', mods: ['shift'], pre: ['End'] },
  'dupliquer': { key: 'd', mods: ['meta'], pre: ['End'] },
  'monter': { key: 'ArrowUp', mods: ['meta', 'shift'], pre: ['End'] },
  'descendre': { key: 'ArrowDown', mods: ['meta', 'shift'], pre: ['End'] },
  'menu-bloc': { key: '/', mods: ['meta'], pre: ['End'], menu: true },
  'echap': { key: 'Escape', mods: [], pre: ['End'] },
};

async function ouvre() {
  const l = await fetch('http://127.0.0.1:9222/json/list').then(r => r.json());
  const p = l.filter(t => t.type === 'page' && /notion\.(com|so)/.test(t.url));
  if (p.length !== 1) throw new Error(`pages Notion trouvées : ${p.length} (attendu : 1)`);
  const ws = new WebSocket(`ws://127.0.0.1:9222/devtools/page/${p[0].id}`);
  await new Promise((ok, ko) => { ws.onopen = ok; ws.onerror = () => ko(new Error('WebSocket en échec')); });
  let id = 0; const attente = new Map();
  ws.onmessage = ev => { const m = JSON.parse(ev.data); if (m.id && attente.has(m.id)) { attente.get(m.id)(m); attente.delete(m.id); } };
  const cdp = (method, params = {}) => new Promise(r => { const i = ++id; attente.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const evalue = async expr => { const m = await cdp('Runtime.evaluate', { expression: expr, returnByValue: true }); if (m.result?.exceptionDetails) throw new Error(m.result.exceptionDetails.text); return m.result.result.value; };
  return { cdp, evalue, ferme: () => ws.close() };
}

const ETAT = `(() => {
  const R = e => { const q = e.getBoundingClientRect(); return [Math.round(q.x), Math.round(q.y), Math.round(q.width), Math.round(q.height)]; };
  const typeDe = b => { if (b.getBoundingClientRect().height < 20 && !(b.innerText || '').trim()) return 'separateur'; const t = b.querySelector('h1,h2,h3,h4,h5'); if (t) return t.tagName.toLowerCase(); if (b.querySelector('blockquote')) return 'quote'; if (b.querySelector('[role="checkbox"]')) return 'to_do'; if (b.querySelector('pre')) return 'code'; return 'texte'; };
  const blocs = [...document.querySelectorAll('.notion-frame [data-block-id]')].filter(e => { const q = e.getBoundingClientRect(); return q.width > 300 && q.height > 0 && q.x >= 90 && q.x < 400; })
    .map(e => [(e.innerText || '').replace(/\\s+/g, ' ').trim().slice(0, 16), R(e), typeDe(e)]);
  const sel = getSelection(), a = document.activeElement;
  const menus = [...document.querySelectorAll('[role="menu"],[role="listbox"],[role="dialog"]')].filter(e => { const q = e.getBoundingClientRect(); return q.width > 0 && q.height > 0; }).map(e => ({ role: e.getAttribute('role'), rect: R(e), lignes: (e.innerText || '').split('\\n').map(x => x.trim()).filter(Boolean).slice(0, 60) }));
  const selectionnes = [...document.querySelectorAll('.notion-frame [data-block-id]')].filter(e => e.getAttribute('aria-selected') === 'true' || e.matches('[data-selected=true]')).length;
  return { blocs, caret: sel && sel.rangeCount ? [sel.anchorOffset, ((sel.anchorNode && sel.anchorNode.parentElement && sel.anchorNode.parentElement.closest('[data-block-id]')) || document.body).innerText.replace(/\\s+/g, ' ').trim().slice(0, 16)] : null,
    actif: a ? [a.tagName, a.getAttribute('aria-label'), a.getAttribute('contenteditable')] : null, menus, selectionnes };
})()`;

// Signature stricte (texte, type, géométrie) et signature de STRUCTURE (sans y ni hauteur : le défilement de la page et
// l'état ouvert/fermé d'un titre dépliant ne sont pas annulés par ⌘Z et ne sont pas du contenu).
const signature = e => JSON.stringify(e.blocs.map(b => [b[0].split(' Menu dépliant')[0], b[2], b[1][0], b[1][3]]));
const structure = e => JSON.stringify(e.blocs.map(b => [b[0].split(' Menu dépliant')[0], b[2], b[1][0]]));

try {
  const { cdp, evalue, ferme } = await ouvre();
  fs.mkdirSync(dossier, { recursive: true });
  const cibles = ciblesArg.split(','); const gestes = (gestesArg ? gestesArg.split(',') : Object.keys(GESTES));
  const mods = l => l.reduce((m, x) => m | MODS[x], 0);
  const frappe = async (key, m = []) => { const [vk, code] = KEYS[key]; await cdp('Input.dispatchKeyEvent', { type: 'rawKeyDown', key, code, windowsVirtualKeyCode: vk, modifiers: mods(m) }); await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: vk, modifiers: mods(m) }); };
  const clique = async (x, y) => { await cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none', buttons: 0 }); await pause(120); await cdp('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 }); await cdp('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 }); };
  const fenetre = await evalue('({ w: innerWidth, h: innerHeight })');
  const repos = async () => { await cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x: Math.round(fenetre.w / 2), y: fenetre.h - 30, button: 'none', buttons: 0 }); await pause(300); };
  const sortie = [];
  const initial = await evalue(ETAT); const sigInitiale = signature(initial); const strInitiale = structure(initial);

  for (const cible of cibles) {
    for (const nom of gestes) {
      const g = GESTES[nom]; if (!g) throw new Error(`geste inconnu : ${nom}`);
      const pos = cible === '@separateur' ? await evalue(`(() => { const b = [...document.querySelectorAll('.notion-frame [data-block-id]')].filter(x => { const q = x.getBoundingClientRect(); return q.width >= 540 && q.x >= 90 && q.x <= 100 && q.height > 0 && q.height < 20 && !(x.innerText || '').trim(); }); if (b.length !== 1) return { erreur: b.length + ' séparateur(s)' }; const q = b[0].getBoundingClientRect(); return { x: Math.round(q.x + q.width / 2), y: Math.round(q.y + q.height / 2), sansCaret: true }; })()`) : await evalue(`(() => { const blocs = [...document.querySelectorAll('.notion-frame [data-block-id]')].filter(b => { const q = b.getBoundingClientRect(); return q.width > 300 && q.x >= 90 && q.x < 400 && q.height > 0; }).filter(b => (b.innerText || '').trim().startsWith(${JSON.stringify(cible)})); if (blocs.length !== 1) return { erreur: blocs.length + ' bloc(s) pour ' + ${JSON.stringify(cible)} }; const eds = [...blocs[0].querySelectorAll('[contenteditable="true"]')].filter(e => e.getBoundingClientRect().width > 0).sort((a, b) => b.getBoundingClientRect().width - a.getBoundingClientRect().width); const t = blocs[0].querySelector('h1,h2,h3,h4,h5') || eds[0] || blocs[0]; const q = t.getBoundingClientRect(); return { x: Math.round(q.x + 10), y: Math.round(q.y + q.height / 2) }; })()`);
      if (pos.erreur) throw new Error(pos.erreur);
      await clique(pos.x, pos.y); await pause(250);
      if (!pos.sansCaret) for (const k of g.pre) { await frappe(k); await pause(60); }   // un séparateur n'a pas de caret
      const avant = await evalue(ETAT);
      await frappe(g.key, g.mods); await pause(500);
      const apres = await evalue(ETAT);
      const change = structure(apres) !== strInitiale;
      const res = { cible, geste: nom, caretAvant: avant.caret, nbBlocs: [avant.blocs.length, apres.blocs.length], blocsApres: apres.blocs.map(b => `${b[2]}:${b[0]}@${b[1][0]},${b[1][1]},${b[1][3]}`).filter((x, i) => JSON.stringify(apres.blocs[i]) !== JSON.stringify(avant.blocs[i]) || !avant.blocs[i]).slice(0, 8), caretApres: apres.caret, actifApres: apres.actif, selectionnes: apres.selectionnes, menu: g.menu ? apres.menus.map(m => ({ rect: m.rect, lignes: m.lignes })) : undefined, contenuModifie: change };
      // Fermeture d'un éventuel menu / retour au repos
      if (apres.menus.length) { await frappe('Escape'); await pause(300); }
      // Annulation uniquement si le contenu a changé
      if (change) {
        let ok = false;
        for (let essai = 1; essai <= 2 && !ok; essai++) { await frappe('z', ['meta']); await pause(600); const e = await evalue(ETAT); ok = structure(e) === strInitiale; res.annulations = essai; res.etatUiIdentique = signature(e) === sigInitiale; }
        res.restaure = ok;
        if (!ok) { sortie.push(res); fs.writeFileSync(`${dossier}/scenarios.json`, JSON.stringify(sortie, null, 1)); console.log(JSON.stringify(res)); console.error('ARRÊT : la page n\'est pas revenue à l\'état initial après 2 annulations. Rien d\'autre n\'a été envoyé.'); ferme(); process.exit(3); }
      }
      await repos();
      sortie.push(res); console.log(JSON.stringify(res));
    }
  }
  fs.writeFileSync(`${dossier}/scenarios.json`, JSON.stringify(sortie, null, 1));
  console.log(`fini : ${sortie.length} scénario(s) → ${dossier}/scenarios.json ; état final identique à l'initial : ${signature(await evalue(ETAT)) === sigInitiale}`);
  ferme();
} catch (e) { console.error('erreur :', e.message); process.exit(1); }
