// Gestes complémentaires sur la page Notion JETABLE de l'auteur (CDP, port 9222) :
//   node suite.mjs <dossier> transformer <texte-du-bloc>[,<texte>...]   -> poignée, survol de « Transformer en », relevé du sous-menu
//   node suite.mjs <dossier> glisser <bloc-à-déplacer> <bloc-cible>     -> glisse la poignée sous le bloc cible, relève l'indicateur, annule
//   node suite.mjs <dossier> saisie                                     -> tape des déclencheurs (« # », « - », « / »…) dans le bloc vide, annule
// Chaque geste qui modifie le contenu est annulé (⌘Z, au plus 3 fois, contrôle après chacune) ; arrêt si la page
// n'est pas revenue à sa structure initiale.
import fs from 'node:fs';

const [, , dossier, mode, a1, a2] = process.argv;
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
const souris = (type, x, y, buttons = 0) => cdp('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' && !buttons ? 'none' : 'left', buttons, clickCount: type === 'mouseMoved' ? 0 : 1 });
const clic = async (x, y) => { await souris('mouseMoved', x, y); await pause(120); await souris('mousePressed', x, y, 1); await souris('mouseReleased', x, y, 0); };
const touche = async (key, code, vk, mods = 0, text) => { await cdp('Input.dispatchKeyEvent', { type: text ? 'keyDown' : 'rawKeyDown', key, code, windowsVirtualKeyCode: vk, modifiers: mods, ...(text ? { text, unmodifiedText: text } : {}) }); await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: vk, modifiers: mods }); };
const echap = () => touche('Escape', 'Escape', 27);
const annuler = () => touche('z', 'KeyZ', 90, 4);
const fen = await evalue('({ w: innerWidth, h: innerHeight })');
const repos = async () => { await souris('mouseMoved', Math.round(fen.w / 2), fen.h - 30); await pause(300); };
const capture = async nom => { const s = await cdp('Page.captureScreenshot', { format: 'png' }); if (s.result?.data) fs.writeFileSync(`${dossier}/${nom}`, Buffer.from(s.result.data, 'base64')); return nom; };

const BLOCS = `[...document.querySelectorAll('.notion-frame [data-block-id]')].filter(x => { const q = x.getBoundingClientRect(); return q.width >= 540 && q.x >= 90 && q.x <= 110 && q.height > 0; }).map(x => { const q = x.getBoundingClientRect(); const type = (String(x.className).match(/notion-([a-z_]+)-block/) || [, (x.querySelector('h5') ? 'h5' : 'inconnu')])[1];   /* type déclaré par Notion dans la classe du bloc (fiable : puces, tâches…) */ return { texte: (x.innerText || '').replace(/\\s+/g, ' ').trim().slice(0, 20), type, y: Math.round(q.y), h: Math.round(q.height), cx: Math.round(q.x + q.width / 2), cy: Math.round(q.y + q.height / 2) }; })`;
const MENUS = `[...document.querySelectorAll('[role="menu"],[role="listbox"],[role="dialog"]')].filter(e => { const q = e.getBoundingClientRect(); return q.width > 0 && q.height > 0; }).map(e => { const q = e.getBoundingClientRect(); return { role: e.getAttribute('role'), rect: [Math.round(q.x), Math.round(q.y), Math.round(q.width), Math.round(q.height)], lignes: (e.innerText || '').split('\\n').map(x => x.trim()).filter(Boolean).slice(0, 80) }; })`;
const structure = b => JSON.stringify(b.map(x => [x.texte.split(' Menu dépliant')[0], x.type]));
const bloc = (blocs, texte) => { const t = blocs.filter(b => b.texte.startsWith(texte)); if (t.length !== 1) throw new Error(`${t.length} bloc(s) pour « ${texte} »`); return t[0]; };
const poignee = async () => evalue(`(() => { const e = [...document.querySelectorAll('[aria-label]')].find(x => /glisser/i.test(x.getAttribute('aria-label')) && x.getBoundingClientRect().width > 0); if (!e) return null; const q = e.getBoundingClientRect(); return [Math.round(q.x + q.width / 2), Math.round(q.y + q.height / 2)]; })()`);
const restaure = async (initiale, res) => {
  for (let n = 1; n <= 3; n++) { await annuler(); await pause(600); if (structure(await evalue(BLOCS)) === initiale) { res.annulations = n; res.restaure = true; return true; } }
  res.restaure = false; return false;
};
fs.mkdirSync(dossier, { recursive: true });
const sortie = [];
const fin = (code = 0) => { fs.writeFileSync(`${dossier}/${mode}.json`, JSON.stringify(sortie, null, 1)); ws.close(); process.exit(code); };

try {
  const initiaux = await evalue(BLOCS); const initiale = structure(initiaux);

  if (mode === 'transformer') {
    for (const texte of a1.split(',')) {
      const b = bloc(await evalue(BLOCS), texte);
      await souris('mouseMoved', b.cx, b.cy); await pause(300);
      const p = await poignee(); if (!p) throw new Error('poignée absente');
      await clic(p[0], p[1]); await pause(700);
      const item = await evalue(`(() => { const lb = [...document.querySelectorAll('[role="listbox"],[role="menu"]')].filter(e => e.getBoundingClientRect().width > 0)[0]; if (!lb) return null; const it = [...lb.querySelectorAll('*')].find(e => (e.innerText || '').trim() === 'Transformer en' && e.getBoundingClientRect().height < 50); if (!it) return null; const q = it.getBoundingClientRect(); return [Math.round(q.x + q.width / 2), Math.round(q.y + q.height / 2)]; })()`);
      if (!item) throw new Error('entrée « Transformer en » introuvable');
      const res0 = {};
      const avantSurvol = await evalue(MENUS);
      await souris('mouseMoved', item[0], item[1]); await pause(900);
      let menus = await evalue(MENUS); let ouvertPar = 'survol';
      const nouveaux = ms => ms.filter(m => !avantSurvol.some(a => a.rect.join() === m.rect.join() && a.lignes.join('|') === m.lignes.join('|')));   // nouveau menu, ou même menu au contenu changé (sous-menu en place)
      // Le survol ne l'ouvre pas et un clic referme le menu (constaté) : on passe au clavier — ↓ jusqu'à l'entrée active
      // « Transformer en », puis → (puis Entrée si besoin).
      if (!nouveaux(menus).length) {
        const actif = () => evalue(`(() => { const e = document.querySelector('[role="listbox"] [aria-selected="true"], [role="menu"] [aria-selected="true"], [role="option"][aria-selected="true"]'); return e ? (e.innerText || '').trim().split('\\n')[0] : null; })()`);
        res0.actifs = [];
        for (let k = 0; k < 4 && (await actif()) !== 'Transformer en'; k++) { await touche('ArrowDown', 'ArrowDown', 40); await pause(150); res0.actifs.push(await actif()); }
        await touche('ArrowRight', 'ArrowRight', 39); await pause(800); menus = await evalue(MENUS); ouvertPar = 'clavier →';
        if (!nouveaux(menus).length) { await touche('Enter', 'Enter', 13, 0, '\r'); await pause(800); menus = await evalue(MENUS); ouvertPar = 'clavier Entrée'; }
      }
      const res = { bloc: texte, ouvertPar, ...res0, menuPoignee: avantSurvol.map(m => ({ role: m.role, rect: m.rect, lignes: m.lignes })), sousMenu: nouveaux(menus).map(m => ({ role: m.role, rect: m.rect, lignes: m.lignes })), tousLesMenus: menus.length, capture: await capture(`transformer-${sortie.length + 1}.png`) };
      for (let k = 0; k < 3; k++) { await echap(); await pause(250); }
      res.menusRestants = (await evalue(MENUS)).length;
      await repos(); sortie.push(res); console.log(JSON.stringify(res));
      if (structure(await evalue(BLOCS)) !== initiale) { console.error('ARRÊT : structure modifiée'); fin(3); }
    }
  }

  if (mode === 'glisser') {
    const bl = await evalue(BLOCS); const src = bloc(bl, a1), cib = bloc(bl, a2);
    await souris('mouseMoved', src.cx, src.cy); await pause(300);
    const p = await poignee(); if (!p) throw new Error('poignée absente');
    const dx = 300, dy = cib.y + cib.h - 6;
    await souris('mouseMoved', p[0], p[1]); await pause(150);
    await souris('mousePressed', p[0], p[1], 1); await pause(150);
    const etapes = [];
    for (let k = 1; k <= 14; k++) {
      const x = Math.round(p[0] + (dx - p[0]) * k / 14), y = Math.round(p[1] + (dy - p[1]) * k / 14);
      await souris('mouseMoved', x, y, 1); await pause(60);
      if (k === 7 || k === 14) {
        const indic = await evalue(`[...document.querySelectorAll('div')].filter(e => { const q = e.getBoundingClientRect(); const s = getComputedStyle(e); return q.width >= 200 && q.height > 0 && q.height <= 4 && s.backgroundColor !== 'rgba(0, 0, 0, 0)' && s.opacity !== '0'; }).map(e => { const q = e.getBoundingClientRect(); const s = getComputedStyle(e); return { rect: [Math.round(q.x), Math.round(q.y), Math.round(q.width), Math.round(q.height)], fond: s.backgroundColor, opacite: s.opacity }; }).slice(0, 5)`);
        const fantome = await evalue(`[...document.querySelectorAll('body *')].filter(e => { const s = getComputedStyle(e); const q = e.getBoundingClientRect(); return (s.position === 'fixed' || s.position === 'absolute') && q.width > 200 && q.height > 20 && parseFloat(s.opacity) > 0 && parseFloat(s.opacity) < 1; }).map(e => { const q = e.getBoundingClientRect(); return { rect: [Math.round(q.x), Math.round(q.y), Math.round(q.width), Math.round(q.height)], opacite: getComputedStyle(e).opacity, texte: (e.innerText || '').slice(0, 20) }; }).slice(0, 3)`);
        const curseur = await evalue(`getComputedStyle(document.elementFromPoint(${x}, ${y}) || document.body).cursor`);
        etapes.push({ etape: k, pointeur: [x, y], indicateurs: indic, fantome, curseur, capture: await capture(`glisser-etape-${k}.png`) });
      }
    }
    await souris('mouseReleased', dx, dy, 0); await pause(700);
    const apres = await evalue(BLOCS);
    const res = { deplace: a1, sous: a2, pointDepart: p, pointDepot: [dx, dy], etapes, ordreApres: apres.map(b => `${b.type}:${b.texte}`), modifie: structure(apres) !== initiale };
    if (res.modifie) { await repos(); await restaure(initiale, res); if (!res.restaure) { sortie.push(res); console.log(JSON.stringify(res)); console.error('ARRÊT : non restauré'); fin(3); } }
    await repos(); sortie.push(res); console.log(JSON.stringify(res));
  }

  if (mode === 'saisie') {
    const DECL = (a1 ? a1.split('|') : ['# ', '## ', '### ', '#### ', '- ', '1. ', '[] ', '> ', '" ', '---', '```', '/', '@', ':']).map(x => [x]);   // liste séparée par « | »
    for (const [suite] of DECL) {
      const bl = await evalue(BLOCS);
      const vides = bl.filter(b => b.texte === '' && b.type === 'text' && b.h === 40);
      const v = vides[vides.length - 1]; if (!v) throw new Error('bloc texte vide introuvable');
      await clic(v.cx - 200, v.cy); await pause(300);
      for (const ch of suite) {
        const code = { '#': 'Digit3', '-': 'Minus', '1': 'Digit1', '.': 'Period', '[': 'BracketLeft', ']': 'BracketRight', '>': 'IntlBackslash', '"': 'Digit3', ' ': 'Space', '`': 'Backquote', '/': 'Slash', '@': 'Backquote', ':': 'Period' }[ch] || '';
        await touche(ch, code, ch === ' ' ? 32 : 0, 0, ch); await pause(70);
      }
      await pause(700);
      const apres = await evalue(BLOCS); const menus = await evalue(MENUS);
      const res = { saisie: suite, nbBlocs: [bl.length, apres.length], nouveaux: apres.filter((b, i) => !bl[i] || JSON.stringify(b) !== JSON.stringify(bl[i])).map(b => `${b.type}:${b.texte}@${b.y},${b.h}`).slice(0, 4), menu: menus.map(m => ({ rect: m.rect, lignes: m.lignes.slice(0, 30) })), capture: await capture(`saisie-${sortie.length + 1}.png`) };
      if (menus.length) { await echap(); await pause(300); }
      if (structure(await evalue(BLOCS)) !== initiale) { await restaure(initiale, res);
        // Repli : après les annulations, il peut rester les caractères tapés dans le bloc de texte (cas « " »).
        if (!res.restaure) {
          const bl2 = await evalue(BLOCS); const d2 = bl2[bl2.length - 1];
          if (bl2.length === initiaux.length && d2.type === 'text' && d2.texte.length > 0 && d2.texte.length <= 4 && suite.startsWith(d2.texte)) {
            await clic(d2.cx - 200, d2.cy); await pause(250); await touche('End', 'End', 35);
            for (let k = 0; k < d2.texte.length; k++) { await touche('Backspace', 'Backspace', 8); await pause(80); }
            await pause(400); res.reste = d2.texte; res.restaure = structure(await evalue(BLOCS)) === initiale; res.repli = 'effacement des caractères restants';
          }
        }
        if (!res.restaure) { sortie.push(res); console.log(JSON.stringify(res)); console.error('ARRÊT : non restauré'); fin(3); } }
      await repos(); sortie.push(res); console.log(JSON.stringify({ ...res, menu: res.menu.map(m => `${m.rect.join('×')} : ${m.lignes.slice(0, 10).join(' | ')}`) }));
    }
  }
  console.log(`fini : structure finale identique à l'initiale : ${structure(await evalue(BLOCS)) === initiale}`);
  fin(0);
} catch (e) { console.error('erreur :', e.message); fin(1); }
