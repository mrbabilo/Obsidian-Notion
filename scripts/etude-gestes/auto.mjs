// Relevés automatisés d'une page Notion (CDP, port 9222) — page jetable de l'auteur uniquement.
//   node auto.mjs watch <etiquette> <dossier> <secondes>   -> relève en continu (LECTURE SEULE), journal des changements horodatés
//   node auto.mjs survol <etiquette> <dossier>             -> déplace la souris sur chaque bloc visible, mesure boutons et délai d'apparition
// ATTENTION : ne jamais poser la souris sur un bord (le bord gauche ouvre la barre latérale de Notion) ; le point de repos est au centre.
// `watch` n'envoie aucun événement. `survol` envoie UNIQUEMENT des déplacements de souris (Input.dispatchMouseEvent mouseMoved),
// jamais de clic ni de frappe. Arrêt : Ctrl+C.
import fs from 'node:fs';

const [, , commande, etiquette, dossier, arg3] = process.argv;
const pause = ms => new Promise(r => setTimeout(r, ms));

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

// État léger : ce qui change quand on survole, clique ou replie.
const ETAT = `(() => {
  const R = e => { const q = e.getBoundingClientRect(); return [Math.round(q.x), Math.round(q.y), Math.round(q.width), Math.round(q.height)]; };
  const vis = e => { const q = e.getBoundingClientRect(); return q.width > 0 && q.height > 0; };
  const poignees = [...document.querySelectorAll('[aria-label]')].filter(e => /glisser|ajouter un bloc/i.test(e.getAttribute('aria-label')) && vis(e)).map(e => [e.getAttribute('aria-label').slice(0, 20), R(e)]);
  const fleches = [...document.querySelectorAll('.notion-frame [aria-expanded]')].filter(vis).map(e => [e.getAttribute('aria-label'), e.getAttribute('aria-expanded'), R(e)]);
  const a = document.activeElement, sel = getSelection();
  const blocs = [...document.querySelectorAll('.notion-frame [data-block-id]')].filter(e => { const q = e.getBoundingClientRect(); return q.width > 300 && q.height > 0; }).map(e => [(e.innerText || '').replace(/\\s+/g, ' ').trim().slice(0, 14), R(e)]);
  const survol = [...document.querySelectorAll(':hover')].slice(-1).map(e => e.tagName)[0] || null;
  const boutonsOpaques = [...document.querySelectorAll('[role="button"]')].filter(e => vis(e) && e.getBoundingClientRect().x > 440 && getComputedStyle(e).opacity !== '0').map(e => (e.getAttribute('aria-label') || (e.innerText || '')).slice(0, 24)).slice(0, 12);
  return { poignees, fleches, blocs, survol, boutonsOpaques,
    actif: a ? [a.tagName, a.getAttribute('aria-label'), a.getAttribute('contenteditable')] : null,
    caret: sel && sel.rangeCount ? [sel.anchorOffset, (sel.anchorNode && sel.anchorNode.parentElement ? sel.anchorNode.parentElement.innerText : '').slice(0, 14)] : null };
})()`;

function diffEtat(a, b) {
  const out = [];
  for (const k of Object.keys(b)) if (JSON.stringify(a[k]) !== JSON.stringify(b[k])) out.push(k);
  return out;
}

try {
  const { cdp, evalue, ferme } = await ouvre();
  fs.mkdirSync(dossier, { recursive: true });

  if (commande === 'watch') {
    const duree = Number(arg3 || 60) * 1000, debut = Date.now();
    const journal = []; let prec = await evalue(ETAT);
    journal.push({ t: 0, evenement: 'état initial', etat: prec });
    console.log(`watch ${etiquette} : ${duree / 1000} s, relevé toutes les ~100 ms. Fais tes gestes. Ctrl+C pour arrêter.`);
    while (Date.now() - debut < duree) {
      await pause(100);
      const e = await evalue(ETAT); const d = diffEtat(prec, e);
      if (d.length) { journal.push({ t: Date.now() - debut, changements: d, etat: e }); console.log(`${String(Date.now() - debut).padStart(6)} ms  ${d.join(', ')}`); prec = e; }
    }
    fs.writeFileSync(`${dossier}/${etiquette}.json`, JSON.stringify(journal, null, 1));
    console.log(`fini : ${journal.length - 1} changement(s) → ${dossier}/${etiquette}.json`);

  } else if (commande === 'survol') {
    const bouge = (x, y) => cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none', buttons: 0 });
    const attendBoutons = async (max) => { const t0 = Date.now(); for (;;) { const e = await evalue(ETAT); if (e.poignees.length >= 2) return { e, delai: Date.now() - t0 }; if (Date.now() - t0 > max) return { e, delai: null }; await pause(30); } };
    const initial = await evalue(ETAT);
    const fenetre = await evalue('({ w: innerWidth, h: innerHeight })');
    const dernier = initial.blocs.reduce((m, b) => Math.max(m, b[1][1] + b[1][3]), 0);
    const pointRepos = { x: Math.round(fenetre.w / 2), y: Math.min(fenetre.h - 30, dernier + 40) };   // centre horizontal, sous le dernier bloc : ni bord, ni rangée de bloc
    const barreOuverte = () => evalue(`[...document.querySelectorAll('div')].some(d => (d.innerText || '').startsWith('Pages privées') && d.getBoundingClientRect().width > 0 && d.getBoundingClientRect().x > -5)`);
    let barreOuverteVue = 0;
    const cibles = initial.blocs.filter(b => b[1][0] >= 90 && b[1][0] <= 100 && b[1][2] >= 540);
    const resultats = [];
    for (const [texte, [x, y, w, h]] of cibles) {
      await bouge(pointRepos.x, pointRepos.y); await pause(700);           // retour au repos (centre, jamais un bord)
      const repos = await evalue(ETAT);
      await bouge(Math.round(x + w / 2), Math.round(y + h / 2)); // survol au centre du bloc
      const { e, delai } = await attendBoutons(2000);
      await pause(250);
      const fin = await evalue(ETAT);
      const plus = fin.poignees.find(p => /ajouter/i.test(p[0])), pog = fin.poignees.find(p => /glisser/i.test(p[0]));
      resultats.push({ texte, bloc: [x, y, w, h], reposBoutons: repos.poignees.length, delaiApparitionMs: delai, plus: plus && plus[1], poignee: pog && pog[1], decalageY: plus ? plus[1][1] - y : null, survol: fin.survol });
      if (await barreOuverte()) barreOuverteVue++;
      console.log(JSON.stringify(resultats[resultats.length - 1]));
    }
    await bouge(pointRepos.x, pointRepos.y);
    fs.writeFileSync(`${dossier}/${etiquette}.json`, JSON.stringify(resultats, null, 1));
    console.log(`point de repos : (${pointRepos.x}, ${pointRepos.y}) ; barre latérale vue ouverte ${barreOuverteVue} fois sur ${resultats.length}`);
    console.log(`fini : ${resultats.length} bloc(s) → ${dossier}/${etiquette}.json`);
  } else {
    console.log('usage : watch <etiquette> <dossier> <secondes> | survol <etiquette> <dossier>');
  }
  ferme();
} catch (e) {
  console.error('erreur :', e.message); process.exit(1);
}
