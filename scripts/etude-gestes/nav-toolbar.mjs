// Menu de navigation à droite de la page (mini-sommaire) et menu de mise en forme du texte sur sélection.
//   node nav-toolbar.mjs <dossier> nav       -> relevé, survol, clic sur un titre, défilement
//   node nav-toolbar.mjs <dossier> toolbar   -> sélection de texte, relevé de la barre, ouverture de chaque menu, bascules avec annulation
// Page Notion JETABLE de l'auteur (CDP, port 9222). Le défilement n'est pas du contenu ; les bascules de mise en
// forme sont annulées (⌘Z) avec contrôle de la structure et du texte.
import fs from 'node:fs';

const [, , dossier, mode] = process.argv;
const pause = ms => new Promise(r => setTimeout(r, ms));
const l = await fetch('http://127.0.0.1:9222/json/list').then(r => r.json());
const pages = l.filter(t => t.type === 'page' && /notion\.(com|so)/.test(t.url));
if (pages.length !== 1) { console.error(`pages Notion : ${pages.length}`); process.exit(1); }
const ws = new WebSocket(`ws://127.0.0.1:9222/devtools/page/${pages[0].id}`);
await new Promise((ok, ko) => { ws.onopen = ok; ws.onerror = ko; });
let id = 0; const at = new Map();
ws.onmessage = ev => { const m = JSON.parse(ev.data); if (at.has(m.id)) { at.get(m.id)(m); at.delete(m.id); } };
const cdp = (method, params = {}) => new Promise(r => { const k = ++id; at.set(k, r); ws.send(JSON.stringify({ id: k, method, params })); });
const evalue = async e => { const m = await cdp('Runtime.evaluate', { expression: e, returnByValue: true }); if (m.result?.exceptionDetails) throw new Error(m.result.exceptionDetails.text); return m.result.result.value; };
const souris = (x, y) => cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none', buttons: 0 });
const clic = async (x, y) => { await souris(x, y); await pause(150); await cdp('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 }); await cdp('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 }); };
const touche = async (key, code, vk, mods = 0) => { for (const type of ['rawKeyDown', 'keyUp']) await cdp('Input.dispatchKeyEvent', { type, key, code, windowsVirtualKeyCode: vk, modifiers: mods }); await pause(300); };
const capture = async nom => { const s = await cdp('Page.captureScreenshot', { format: 'png' }); if (s.result?.data) fs.writeFileSync(`${dossier}/${nom}`, Buffer.from(s.result.data, 'base64')); return nom; };
const fen = await evalue('({ w: innerWidth, h: innerHeight })');
const repos = async () => { await souris(Math.round(fen.w / 2), fen.h - 30); await pause(400); };
fs.mkdirSync(dossier, { recursive: true });
const sortie = {};
const fin = code => { fs.writeFileSync(`${dossier}/${mode}.json`, JSON.stringify(sortie, null, 1)); ws.close(); process.exit(code); };

const STRUCT = `[...document.querySelectorAll('.notion-frame [data-block-id]')].filter(x => { const q = x.getBoundingClientRect(); return q.width > 200 && q.x >= 90 && q.x <= 110 && q.height > 0 && !x.parentElement.closest('.notion-frame [data-block-id]'); }).map(x => [(String(x.className).match(/notion-([a-z_]+)-block/) || [, x.querySelector('h5') ? 'h5' : '?'])[1], (x.innerText || '').replace(/\\s+/g, ' ').trim().slice(0, 30)])`;
const MENUS = `[...document.querySelectorAll('[role="menu"],[role="listbox"],[role="dialog"],[role="tooltip"],[role="toolbar"]')].filter(e => { const q = e.getBoundingClientRect(); return q.width > 0 && q.height > 0; }).map(e => { const q = e.getBoundingClientRect(); return { role: e.getAttribute('role'), rect: [Math.round(q.x), Math.round(q.y), Math.round(q.width), Math.round(q.height)], lignes: (e.innerText || '').split('\\n').map(x => x.trim()).filter(Boolean).slice(0, 40) }; })`;

// ───────────────────────── Navigation à droite ─────────────────────────
const NAV = `(() => {
  const R = e => { const q = e.getBoundingClientRect(); return [Math.round(q.x), Math.round(q.y), Math.round(q.width), Math.round(q.height)]; };
  const W = innerWidth;
  const barres = [...document.querySelectorAll('div')].filter(e => { const q = e.getBoundingClientRect(); return q.x > W - 80 && q.width >= 6 && q.width <= 40 && q.height >= 1 && q.height <= 3 && q.y > 100; })
    .map(e => ({ rect: R(e), fond: getComputedStyle(e).backgroundColor, opacite: getComputedStyle(e).opacity }));
  const conteneur = barres.length ? (() => { const e = [...document.querySelectorAll('div')].find(d => { const q = d.getBoundingClientRect(); return q.x > W - 80 && q.width >= 6 && q.width <= 40 && q.height >= 1 && q.height <= 3 && q.y > 100; }); let n = e; for (let i = 0; i < 5 && n.parentElement; i++) { n = n.parentElement; if (n.getBoundingClientRect().height > 40) break; } const q = n.getBoundingClientRect(); const s = getComputedStyle(n); return { rect: R(n), position: s.position, pointerEvents: s.pointerEvents, curseur: s.cursor, enfants: n.children.length }; })() : null;
  // Le conteneur qui défile est l'ancêtre scrollable d'un titre de la page (pas un défileur interne de la barre latérale).
  const defile = (() => { let n = document.querySelector('.notion-frame h2'); while (n && n !== document.documentElement) { const o = getComputedStyle(n).overflowY; if ((o === 'auto' || o === 'scroll') && n.scrollHeight > n.clientHeight + 5) return n; n = n.parentElement; } return null; })();
  return { barres, conteneur, scrollTop: defile ? Math.round(defile.scrollTop) : null, scrollHeight: defile ? defile.scrollHeight : null, clientHeight: defile ? defile.clientHeight : null };
})()`;
const TITRES = `[...document.querySelectorAll('.notion-frame h2, .notion-frame h3, .notion-frame h4, .notion-frame h5')].filter(h => h.getBoundingClientRect().width > 0).map(h => { const q = h.getBoundingClientRect(); return { tag: h.tagName.toLowerCase(), texte: (h.innerText || '').trim().slice(0, 20), y: Math.round(q.y) }; })`;

if (mode === 'nav') {
  // La page de test tient dans la fenêtre : on émule une fenêtre basse (non destructif, annulé en fin de script)
  // pour rendre la page défilable.
  const HAUTEUR = 320;
  try {
    await cdp('Emulation.setDeviceMetricsOverride', { width: fen.w, height: HAUTEUR, deviceScaleFactor: 1, mobile: false }); await pause(900);
    sortie.fenetreEmulee = [fen.w, HAUTEUR];
    const repos0 = await evalue(NAV); sortie.repos = repos0;
    console.log('repos:', JSON.stringify({ barres: repos0.barres.length, conteneur: repos0.conteneur, scrollTop: repos0.scrollTop }));
    sortie.titres = await evalue(TITRES);
    sortie.captureRepos = await capture('nav-repos.png');
    // Survol du conteneur
    if (repos0.conteneur) {
      const [x, y, w, h] = repos0.conteneur.rect;
      await souris(Math.round(x + w / 2), Math.round(y + h / 2)); await pause(700);
      sortie.survol = { nav: await evalue(NAV), menus: await evalue(MENUS), capture: await capture('nav-survol.png') };
      console.log('survol: menus', JSON.stringify(sortie.survol.menus.map(m => ({ role: m.role, rect: m.rect, lignes: m.lignes.slice(0, 12) }))));
      // Panneau ouvert : repérer ses entrées cliquables (texte des titres)
      const entrees = await evalue(`(() => { const noms = ${JSON.stringify(sortie.titres.map(t => t.texte))}; return [...document.querySelectorAll('div,a,span')].filter(e => { const q = e.getBoundingClientRect(); return q.width > 0 && q.height > 0 && q.height < 40 && q.x > innerWidth - 260 && noms.includes((e.innerText || '').trim().slice(0, 20)); }).map(e => { const q = e.getBoundingClientRect(); return { texte: (e.innerText || '').trim().slice(0, 30), rect: [Math.round(q.x), Math.round(q.y), Math.round(q.width), Math.round(q.height)], curseur: getComputedStyle(e).cursor, role: e.getAttribute('role') }; }); })()`);
      sortie.survol.entrees = entrees; console.log('entrées:', JSON.stringify(entrees.slice(0, 8)));
      // Clic sur la dernière entrée (le titre le plus bas) : le défilement doit amener ce titre en vue
      sortie.survol.liens = entrees.filter(e => e.role === 'link').map(e => ({ texte: e.texte, rect: e.rect }));
      console.log('liens du panneau:', JSON.stringify(sortie.survol.liens));
      const cible = entrees.filter(e => e.role === 'link').slice(-1)[0] || entrees.filter(e => e.texte).slice(-1)[0];
      if (cible) {
        const avant = (await evalue(NAV)).scrollTop;
        await clic(Math.round(cible.rect[0] + cible.rect[2] / 2), Math.round(cible.rect[1] + cible.rect[3] / 2)); await pause(1000);
        const apres = await evalue(NAV); const t = await evalue(TITRES);
        sortie.clic = { cible: cible.texte, scrollAvant: avant, scrollApres: apres.scrollTop, titresApres: t, nav: apres, capture: await capture('nav-clic.png') };
        console.log('clic', cible.texte, 'scroll', avant, '→', apres.scrollTop);
      }
    }
    // Défilement à la molette : la barre « courante » doit changer
    await repos();
    const avantW = await evalue(NAV);
    await cdp('Input.dispatchMouseEvent', { type: 'mouseWheel', x: 300, y: 160, deltaX: 0, deltaY: -2000 }); await pause(900);
    const hautPage = await evalue(NAV);
    await cdp('Input.dispatchMouseEvent', { type: 'mouseWheel', x: 300, y: 160, deltaX: 0, deltaY: 400 }); await pause(900);
    const milieu = await evalue(NAV);
    sortie.molette = { avant: avantW, haut: hautPage, milieu, capture: await capture('nav-molette.png') };
    // Position de la barre « courante » (la seule au fond opaque) pour trois défilements : haut, bas, milieu.
    await cdp('Input.dispatchMouseEvent', { type: 'mouseWheel', x: 300, y: 160, deltaX: 0, deltaY: 3000 }); await pause(900);
    const bas = await evalue(NAV); sortie.molette.bas = bas;
    const courante = n => { const i = [...new Set(n.barres.map(b => b.rect[1]))].sort((a, b) => a - b); const o = n.barres.find(b => /^rgb\(/.test(b.fond)); return o ? i.indexOf(o.rect[1]) + 1 : null; };
    sortie.molette.courante = { haut: courante(hautPage), milieu: courante(milieu), bas: courante(bas) };
    sortie.molette.scroll = { haut: hautPage.scrollTop, milieu: milieu.scrollTop, bas: bas.scrollTop };
    console.log('barre courante (rang) haut/milieu/bas:', JSON.stringify(sortie.molette.courante), 'scroll', JSON.stringify(sortie.molette.scroll));
    const sombre = n => n.barres.map(b => b.fond).join(' | ');
    console.log('molette: scroll', avantW.scrollTop, '→', hautPage.scrollTop, '→', milieu.scrollTop, '| fonds haut:', sombre(hautPage).slice(0, 120));
    await repos();
    console.log('structure inchangée:', JSON.stringify(await evalue(STRUCT)).length);
    await cdp('Emulation.clearDeviceMetricsOverride'); await pause(600);
    fin(0);
  } catch (e) { await cdp('Emulation.clearDeviceMetricsOverride').catch(() => {}); console.error('erreur :', e.message); fin(1); }
}

// ───────────────────────── Menu de mise en forme (sélection de texte) ─────────────────────────
const SEL = `(() => { const s = getSelection(); if (!s || !s.rangeCount || s.isCollapsed) return null; const q = s.getRangeAt(0).getBoundingClientRect(); return { texte: s.toString().slice(0, 40), rect: [Math.round(q.x), Math.round(q.y), Math.round(q.width), Math.round(q.height)] }; })()`;
const R_ = `const R = e => { const q = e.getBoundingClientRect(); return [Math.round(q.x), Math.round(q.y), Math.round(q.width), Math.round(q.height)]; };`;
// Fenêtres flottantes à ombre (menus, bulles) : plus petit ancêtre à ombre portée de taille > 100px.
const FLOTTANTS = `(() => { ${R_}
  return [...document.querySelectorAll('div')].filter(d => { const q = d.getBoundingClientRect(); const s = getComputedStyle(d); return q.width > 100 && q.height > 60 && q.height < 700 && s.boxShadow !== 'none' && !d.closest('.notion-frame') && (d.innerText || '').trim().length > 0 && ![...d.children].some(c => { const sc = getComputedStyle(c); const qc = c.getBoundingClientRect(); return sc.boxShadow !== 'none' && qc.width > 100 && qc.height > 60; }); })
    .map(d => ({ rect: R(d), fond: getComputedStyle(d).backgroundColor, rayon: getComputedStyle(d).borderRadius, ombre: getComputedStyle(d).boxShadow.slice(0, 70), lignes: (d.innerText || '').split('\\n').map(x => x.trim()).filter(Boolean).slice(0, 30) })); })()`;
const BARRE = `(() => { ${R_}
  const sel = getSelection(); if (!sel || !sel.rangeCount) return null;
  const c = [...document.querySelectorAll('div')].filter(d => { const q = d.getBoundingClientRect(); const t = d.innerText || ''; return q.width > 150 && q.height > 100 && q.height < 600 && t.includes('Texte normal') && t.includes('Commenter') && !d.closest('.notion-frame'); }).sort((a, b) => a.getBoundingClientRect().width * a.getBoundingClientRect().height - b.getBoundingClientRect().width * b.getBoundingClientRect().height)[0];
  if (!c) return { trouvee: false };
  const cs = getComputedStyle(c);
  const items = [...c.querySelectorAll('*')].filter(e => { const q = e.getBoundingClientRect(); if (q.width < 14 || q.height < 14 || q.width > 330) return false; const s = getComputedStyle(e); return (s.cursor === 'pointer' || e.getAttribute('role') === 'button' || e.getAttribute('aria-label')) && ![...e.children].some(k => getComputedStyle(k).cursor === 'pointer' && k.getBoundingClientRect().width > 14); })
    .map(e => ({ aria: e.getAttribute('aria-label'), texte: (e.innerText || '').trim().slice(0, 28), role: e.getAttribute('role'), pressed: e.getAttribute('aria-pressed'), expanded: e.getAttribute('aria-expanded'), rect: R(e), svg: e.querySelectorAll('svg').length }));
  return { trouvee: true, rect: R(c), selectionRect: R(sel.getRangeAt(0)), fond: cs.backgroundColor, rayon: cs.borderRadius, ombre: cs.boxShadow.slice(0, 90), lignes: (c.innerText || '').split('\\n').map(x => x.trim()).filter(Boolean).slice(0, 40), items };
})()`;

const FORMATS = `(() => { const b = [...document.querySelectorAll('.notion-frame [data-block-id]')].find(x => (x.innerText || '').replace(/\\s+/g, ' ').trim().startsWith('Bloc test') || /^(𝑏|𝐵)/.test((x.innerText || '').trim())); if (!b) return null; const ed = b.querySelector('[contenteditable="true"]'); if (!ed) return null; return { texte: (ed.innerText || '').replace(/\\s+/g, ' ').trim().slice(0, 40), formats: [...new Set([...ed.querySelectorAll('*')].map(e => { const s = getComputedStyle(e); return ((e.tagName === 'A' ? 'lien ' : '') + (parseInt(s.fontWeight) >= 600 ? 'gras ' : '') + (s.fontStyle === 'italic' ? 'italique ' : '') + (s.textDecorationLine.includes('underline') ? 'souligné ' : '') + (s.textDecorationLine.includes('line-through') ? 'barré ' : '') + (/mono/i.test(s.fontFamily) ? 'code ' : '') + (e.querySelector('.katex') || e.classList.contains('katex') ? 'équation ' : '')).trim(); }).filter(Boolean))] }; })()`;

if (mode === 'toolbar') {
  try {
    const init = JSON.stringify(await evalue(STRUCT));
    const selectionner = async () => {
      const pos = await evalue(`(() => { const b = [...document.querySelectorAll('.notion-frame [data-block-id]')].find(x => (x.innerText || '').trim() === 'Bloc test'); if (!b) return null; b.scrollIntoView({ block: 'center' }); const q = b.getBoundingClientRect(); return [Math.round(q.x + 60), Math.round(q.y + q.height / 2)]; })()`);
      if (!pos) throw new Error('bloc « Bloc test » introuvable'); await pause(400);
      const p2 = await evalue(`(() => { const b = [...document.querySelectorAll('.notion-frame [data-block-id]')].find(x => (x.innerText || '').trim() === 'Bloc test'); const q = b.getBoundingClientRect(); return [Math.round(q.x + 60), Math.round(q.y + q.height / 2)]; })()`);
      await clic(p2[0], p2[1]); await pause(250); await touche('Home', 'Home', 36); await touche('End', 'End', 35, 8); await pause(800);
      return evalue(BARRE);
    };
    const barre = await selectionner(); if (!barre || !barre.trouvee) throw new Error('barre de mise en forme introuvable');
    sortie.barre = { rect: barre.rect, selectionRect: barre.selectionRect, fond: barre.fond, rayon: barre.rayon, ombre: barre.ombre, lignes: barre.lignes };
    sortie.capture = await capture('toolbar-selection.png');
    const [bx, by] = barre.rect;
    // Grille des boutons de mise en forme (centres relevés sur la barre : 2 rangées de 5, pas de 36px)
    const col = [208, 244, 280, 316, 350].map(x => x - 184 + bx), r1 = 353 - 294 + by, r2 = 385 - 294 + by;
    const GRILLE = [['couleur', col[0], r1], ['gras', col[1], r1], ['italique', col[2], r1], ['souligné', col[3], r1], ['effacer le format', col[4], r1], ['lien', col[0], r2], ['barré', col[1], r2], ['code', col[2], r2], ['équation', col[3], r2], ['plus', col[4], r2]];
    // 1. Bulles (survol de chaque bouton)
    sortie.bulles = {};
    for (const [nom, x, y] of GRILLE) {
      await souris(x, y); await pause(900);
      const f = await evalue(FLOTTANTS); const m = await evalue(MENUS);
      sortie.bulles[nom] = [...m.map(e => e.lignes.join(' ')), ...f.filter(e => e.rect[1] !== barre.rect[1]).map(e => e.lignes.join(' '))].slice(0, 3);
      console.log('bulle', nom.padEnd(18), JSON.stringify(sortie.bulles[nom]));
    }
    // 2. Menus ouverts par clic (puis Échap)
    const MENUS_CLIC = [['Texte normal (transformer en)', barre.rect[0] + 100, 307 - 294 + by], ['couleur', ...[col[0], r1]], ['plus (…)', col[4], r2], ['lien', col[0], r2], ['Commenter', 226 - 184 + bx + 40, 415 - 294 + by], ['réaction (emoji)', 329 - 184 + bx, 415 - 294 + by]];   // Le 3e bouton de la rangée « Commenter » active le MODE SUGGESTION de la page (bouton « Désactiver les suggestions » en haut) : il n'est pas cliqué ici.
    sortie.menusClic = {};
    for (const [nom, x, y] of MENUS_CLIC) {
      const b2 = await selectionner(); if (!b2 || !b2.trouvee) { sortie.menusClic[nom] = 'barre absente avant le clic'; console.log('menu', nom, '-> barre absente'); continue; }
      const dx = b2.rect[0] - bx, dy = b2.rect[1] - by;
      await clic(x + dx, y + dy); await pause(900);
      const f = await evalue(FLOTTANTS); const m = await evalue(MENUS);
      const nouveau = f.filter(e => !(e.rect[0] === b2.rect[0] && e.rect[1] === b2.rect[1] && e.rect[2] === b2.rect[2]));
      sortie.menusClic[nom] = { flottants: nouveau.map(e => ({ rect: e.rect, lignes: e.lignes })), roles: m.map(e => ({ role: e.role, rect: e.rect, lignes: e.lignes.slice(0, 16) })), capture: await capture(`toolbar-${nom.replace(/[^a-z]/gi, '_')}.png`) };
      console.log('menu', nom.padEnd(28), JSON.stringify(nouveau.map(e => ({ rect: e.rect, lignes: e.lignes.slice(0, 14) }))).slice(0, 420));
      for (let k = 0; k < 3; k++) { await touche('Escape', 'Escape', 27); }
      await pause(400);
    }
    // 3. Bascules de mise en forme (annulées)
    sortie.bascules = {};
    for (const [nom, x, y] of GRILLE.filter(g => ['gras', 'italique', 'souligné', 'barré', 'code', 'équation', 'effacer le format'].includes(g[0]))) {
      const b2 = await selectionner(); if (!b2 || !b2.trouvee) { sortie.bascules[nom] = 'barre absente'; continue; }
      const dx = b2.rect[0] - bx, dy = b2.rect[1] - by;
      const avant = await evalue(FORMATS);
      await clic(x + dx, y + dy); await pause(700);
      const apres = await evalue(FORMATS); const bar2 = await evalue(BARRE);
      const items = bar2 && bar2.trouvee ? bar2.items.filter(i => i.rect[2] <= 24).map(i => i.rect.join(',')).length : null;
      sortie.bascules[nom] = { avant, apres, barreApres: !!(bar2 && bar2.trouvee), selectionApres: await evalue(SEL) };
      console.log('bascule', nom.padEnd(18), JSON.stringify(avant && avant.formats), '→', JSON.stringify(apres && apres.formats), '| texte', apres && apres.texte, '| barre encore là', !!(bar2 && bar2.trouvee));
      for (let k = 0; k < 3 && JSON.stringify(await evalue(STRUCT)) !== init || (await evalue(FORMATS)).formats.length; k++) { await touche('z', 'KeyZ', 90, 4); await pause(500); }
    }
    await repos();
    const ok = JSON.stringify(await evalue(STRUCT)) === init; sortie.structureIdentique = ok; sortie.formatsFinaux = await evalue(FORMATS);
    console.log('structure identique:', ok, '| formats finaux:', JSON.stringify(sortie.formatsFinaux));
    fin(ok ? 0 : 3);
  } catch (e) { console.error('erreur :', e.message); fin(1); }
}
