// Instantané et diff en LECTURE SEULE d'une page Notion (CDP, port 9222).
// Usage :
//   node gestes.mjs snap <etiquette> <dossierSortie>   -> écrit <dossier>/<etiquette>.json
//   node gestes.mjs diff <a.json> <b.json>             -> affiche les différences
//   node gestes.mjs survol <etiquette> <dossier>       -> relevé de survol en une ligne
// Aucun événement d'entrée n'est envoyé : uniquement Runtime.evaluate de lecture.
import fs from 'node:fs';

const [, , commande, a1, a2] = process.argv;

const EXPRESSION = `(() => {
  const vis = el => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none'; };
  const rect = el => { const r = el.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }; };
  const txt = (el, n = 40) => (el.innerText || el.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, n);
  const typeDe = el => {
    const dans = s => !!el.querySelector(s);
    if (dans('h1')) return 'h1'; if (dans('h2')) return 'h2'; if (dans('h3')) return 'h3'; if (dans('h4')) return 'h4'; if (dans('h5')) return 'h5'; if (dans('h6')) return 'h6';
    if (dans('blockquote')) return 'quote'; if (dans('pre')) return 'code';
    if (dans('[role="checkbox"]')) return 'to_do'; if (dans('.katex')) return 'equation';
    if (dans('iframe')) return 'embed'; if (dans('table')) return 'table'; if (dans('img')) return 'image';
    return 'texte/autre';
  };
  const a = document.activeElement;
  const sel = window.getSelection();
  const actif = a ? {
    tag: a.tagName, ce: a.getAttribute('contenteditable'), role: a.getAttribute('role'),
    aria: a.getAttribute('aria-label'), bloc: (a.closest('[data-block-id]') || {}).getAttribute ? a.closest('[data-block-id]').getAttribute('data-block-id') : null,
    texte: txt(a, 60),
  } : null;
  const selection = sel && sel.rangeCount ? {
    collapsed: sel.isCollapsed, anchorOffset: sel.anchorOffset, focusOffset: sel.focusOffset,
    texte: sel.toString().slice(0, 60), anchorTexte: txt(sel.anchorNode && sel.anchorNode.parentElement || document.body, 40),
  } : null;
  const blocsVisibles = [...document.querySelectorAll('.notion-frame [data-block-id]')].filter(vis);
  const blocs = blocsVisibles.slice(0, 60).map(el => ({
    id: el.getAttribute('data-block-id').slice(0, 8), type: typeDe(el), texte: txt(el), rect: rect(el),
    survole: el.matches(':hover'), selectionne: el.matches('.notion-selectable-hovered, [data-selected=true]') || el.getAttribute('aria-selected') === 'true',
  }));
  const flottants = [...document.querySelectorAll('[role="menu"],[role="listbox"],[role="dialog"],[role="tooltip"],[role="toolbar"],[role="option"][aria-selected="true"]')]
    .filter(vis).slice(0, 25).map(el => ({ role: el.getAttribute('role'), aria: el.getAttribute('aria-label'), texte: txt(el, 70), rect: rect(el) }));
  const poignees = [...document.querySelectorAll('[aria-label]')].filter(el => {
    const l = el.getAttribute('aria-label') || '';
    return /ouvrir le menu|glisser|déplacer|Ajouter un bloc|Cliquez/i.test(l) && vis(el);
  }).slice(0, 10).map(el => ({ aria: el.getAttribute('aria-label').slice(0, 70), rect: rect(el), opacite: getComputedStyle(el).opacity }));
  const boutons = [...document.querySelectorAll('[role="button"]')].filter(el => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.x > 440; }).slice(0, 40).map(el => ({
    texte: txt(el, 40), aria: (el.getAttribute('aria-label') || '').slice(0, 50), rect: rect(el), opacite: getComputedStyle(el).opacity, fond: getComputedStyle(el).backgroundColor,
  }));
  const survol = [...document.querySelectorAll(':hover')].slice(-3).map(el => ({ tag: el.tagName, aria: el.getAttribute('aria-label'), bloc: el.closest('[data-block-id]') ? el.closest('[data-block-id]').getAttribute('data-block-id').slice(0, 8) : null }));
  return {
    t: Date.now(), url: location.href.slice(0, 90), titre: document.title.slice(0, 40),
    actif, selection, survol, poignees, flottants, boutons, blocs, nbBlocs: document.querySelectorAll('[data-block-id]').length,
  };
})()`;

function cible() {
  return fetch('http://127.0.0.1:9222/json/list').then(r => r.json()).then(l => {
    const p = l.filter(t => t.type === 'page' && /notion\.(com|so)/.test(t.url));
    if (p.length !== 1) throw new Error(`pages Notion trouvées : ${p.length} (attendu : 1)`);
    return p[0].id;
  });
}

function evalCdp(id) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://127.0.0.1:9222/devtools/page/${id}`);
    const t = setTimeout(() => { reject(new Error('timeout 15 s')); }, 15000);
    ws.onopen = () => ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: EXPRESSION, returnByValue: true } }));
    ws.onmessage = ev => {
      const m = JSON.parse(ev.data);
      if (m.id === 1) { clearTimeout(t); ws.close(); m.result?.exceptionDetails ? reject(new Error(m.result.exceptionDetails.text)) : resolve(m.result.result.value); }
    };
    ws.onerror = () => reject(new Error('WebSocket en échec'));
  });
}

const egal = (x, y) => JSON.stringify(x) === JSON.stringify(y);

function diff(av, ap) {
  const out = [];
  for (const cle of ['url', 'actif', 'selection', 'survol', 'nbBlocs']) {
    if (!egal(av[cle], ap[cle])) out.push(`${cle}: ${JSON.stringify(av[cle])}  →  ${JSON.stringify(ap[cle])}`);
  }
  const cleDe = o => JSON.stringify(o);
  for (const liste of ['poignees', 'flottants', 'boutons']) {
    const A = new Set(av[liste].map(cleDe)), B = new Set(ap[liste].map(cleDe));
    for (const x of B) if (!A.has(x)) out.push(`+ ${liste}: ${x}`);
    for (const x of A) if (!B.has(x)) out.push(`- ${liste}: ${x}`);
  }
  const parId = l => Object.fromEntries(l.map(b => [b.id + b.type, b]));
  const A = parId(av.blocs), B = parId(ap.blocs);
  for (const k of Object.keys(B)) {
    if (!A[k]) out.push(`+ bloc: ${JSON.stringify(B[k])}`);
    else if (!egal(A[k], B[k])) out.push(`~ bloc ${B[k].id} (${B[k].type}): ${JSON.stringify(A[k])}  →  ${JSON.stringify(B[k])}`);
  }
  for (const k of Object.keys(A)) if (!B[k]) out.push(`- bloc: ${JSON.stringify(A[k])}`);
  return out;
}

try {
  if (commande === 'snap') {
    const id = await cible();
    const etat = await evalCdp(id);
    fs.mkdirSync(a2, { recursive: true });
    fs.writeFileSync(`${a2}/${a1}.json`, JSON.stringify(etat, null, 1));
    console.log(`ok ${a2}/${a1}.json — ${etat.nbBlocs} blocs, ${etat.poignees.length} poignée(s), ${etat.flottants.length} flottant(s), actif: ${etat.actif && etat.actif.tag}`);
  } else if (commande === 'survol') {
    // Relevé de survol en une ligne : bloc survolé + poignées + décalage vertical.
    const id = await cible();
    const e1 = await evalCdp(id);
    await new Promise(r => setTimeout(r, 400));
    const e2 = await evalCdp(id);
    const stable = JSON.stringify(e1.poignees) === JSON.stringify(e2.poignees) && JSON.stringify(e1.survol) === JSON.stringify(e2.survol);
    fs.mkdirSync(a2 || '.', { recursive: true });
    fs.writeFileSync(`${a2 || '.'}/${a1}.json`, JSON.stringify(e2, null, 1));
    const b = e2.blocs.find(x => x.survole);
    const plus = e2.poignees.find(x => /ajouter un bloc/i.test(x.aria)), pog = e2.poignees.find(x => /glisser/i.test(x.aria));
    const haut = e2.boutons.filter(x => x.rect.x > 440 && x.rect.y < 200 && /Ajouter/.test(x.texte));
    console.log(JSON.stringify({
      etiquette: a1, stable, bloc: b ? { type: b.type, texte: b.texte, rect: b.rect } : null,
      plus: plus ? { rect: plus.rect, opacite: plus.opacite } : null,
      poignee: pog ? { rect: pog.rect, opacite: pog.opacite } : null,
      decalageY: b && plus ? plus.rect.y - b.rect.y : null,
      boutonsHaut: haut.map(x => ({ t: x.texte, o: x.opacite })),
      flottants: e2.flottants.map(f => f.role + ':' + f.texte.slice(0, 30)),
    }));
  } else if (commande === 'diff') {
    const av = JSON.parse(fs.readFileSync(a1, 'utf8')), ap = JSON.parse(fs.readFileSync(a2, 'utf8'));
    const d = diff(av, ap);
    console.log(`délai entre relevés : ${ap.t - av.t} ms`);
    console.log(d.length ? d.join('\n') : 'aucune différence observée');
  } else {
    console.log('usage : snap <etiquette> <dossier> | diff <a.json> <b.json>');
    process.exit(2);
  }
} catch (e) {
  console.error('erreur :', e.message);
  process.exit(1);
}
