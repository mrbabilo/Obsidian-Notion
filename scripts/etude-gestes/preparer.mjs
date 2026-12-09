// Construit la page de test dans une page Notion VIDE (CDP, port 9222), par frappes, puis vérifie sa structure.
//   node preparer.mjs
// Contenu attendu, dans l'ordre (celui de l'étude du 2026-12-09) :
//   texte « Bloc test » · Titre 1 · Titre 2 · Titre 3 · Titre 4 · Titre 1 dépliant · citation « Citation » ·
//   encadré « Encadré » · séparateur · texte vide (dernier bloc, point de départ des cas et de la création des blocs).
// Refuse de travailler si la page n'est pas vide (au plus le titre et un bloc vide).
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
const clic = async (x, y) => { await cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none', buttons: 0 }); await pause(100); await cdp('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 }); await cdp('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 }); };
const VK = { Enter: [13, 'Enter', '\r'], Tab: [9, 'Tab'], Escape: [27, 'Escape'] };
const touche = async (key, mods = 0) => { const [vk, code, text] = VK[key]; await cdp('Input.dispatchKeyEvent', { type: text && !mods ? 'keyDown' : 'rawKeyDown', key, code, windowsVirtualKeyCode: vk, modifiers: mods, ...(text && !mods ? { text } : {}) }); await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: vk, modifiers: mods }); await pause(350); };
const tape = async txt => { for (const ch of txt) { const sp = ch === ' '; await cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: ch, code: sp ? 'Space' : '', windowsVirtualKeyCode: sp ? 32 : 0, text: ch, unmodifiedText: ch }); await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: ch, code: sp ? 'Space' : '', windowsVirtualKeyCode: sp ? 32 : 0 }); await pause(40); } await pause(300); };
const HAUT = `[...document.querySelectorAll('.notion-frame [data-block-id]')].filter(x => { const q = x.getBoundingClientRect(); return q.width > 200 && q.x >= 90 && q.x <= 110 && q.height > 0 && !x.parentElement.closest('.notion-frame [data-block-id]'); })`;
const STRUCT = `${HAUT}.map(x => [(String(x.className).match(/notion-([a-z_]+)-block/) || [, x.querySelector('h5') ? 'h5' : '?'])[1], (x.innerText || '').replace(/\\s+/g, ' ').trim().slice(0, 30)])`;
const slash = async libelle => {
  await tape('/'); await pause(500);
  for (const mot of libelle.split(' ')) { await tape((libelle.startsWith(mot) ? '' : ' ') + mot); }
  const o = await evalue(`(() => { const lb = [...document.querySelectorAll('[role="listbox"]')].filter(e => e.getBoundingClientRect().width > 0)[0]; if (!lb) return null; const n = s => s.replace(/\\u00a0/g, ' ').replace(/\\s+/g, ' ').trim().toLowerCase(); const o = [...lb.querySelectorAll('[role="option"]')].find(e => n((e.innerText || '').split('\\n')[0]) === ${JSON.stringify(libelle.toLowerCase())}); if (!o) return null; const q = o.getBoundingClientRect(); return [Math.round(q.x + q.width / 2), Math.round(q.y + q.height / 2)]; })()`);
  if (!o) throw new Error(`option « ${libelle} » introuvable dans le menu slash`);
  await clic(o[0], o[1]); await pause(800);
};
const ATTENDU = [['text', 'Bloc test'], ['header', 'Titre 1'], ['sub_header', 'Titre 2'], ['sub_sub_header', 'Titre 3'], ['h5', 'Titre 4'], ['header', 'Titre 1'], ['quote', 'Citation'], ['callout', '💡 Encadré'], ['divider', ''], ['text', '']];

try {
  const depart = await evalue(STRUCT);
  const corps = depart.filter(b => b[0] !== 'page');
  if (corps.length > 1 || (corps[0] && corps[0][1] !== '')) throw new Error('la page n\'est pas vide : préparez une nouvelle page');
  // Caret dans le premier bloc du corps (ou fin du titre puis Entrée).
  const p = await evalue(`(() => { const b = ${HAUT}.filter(x => !String(x.className).includes('notion-page-block'))[0] || ${HAUT}[0]; const q = b.getBoundingClientRect(); return [Math.round(q.x + 40), Math.round(q.y + Math.min(q.height / 2, 20)), String(b.className).includes('notion-page-block')]; })()`);
  await clic(p[0], p[1]); await pause(300);
  if (p[2]) await touche('Enter');
  await tape('Bloc test'); await touche('Enter');
  await tape('# Titre 1'); await touche('Enter');
  await tape('## Titre 2'); await touche('Enter');
  await tape('### Titre 3'); await touche('Enter');
  await tape('#### Titre 4'); await touche('Enter');
  await slash('Titre dépliant 1'); await tape('Titre 1'); await touche('Enter');
  // Si Entrée a créé le bloc DANS le titre dépliant, on le ressort.
  let s = await evalue(STRUCT); if (s.length && s[s.length - 1][0] === 'header') { await touche('Tab', 8); }
  await tape('" Citation'); await touche('Enter');
  await slash('Encadré'); await tape('Encadré'); await touche('Enter'); await touche('Tab', 8);
  await tape('---'); await pause(600);
  s = await evalue(STRUCT);
  const corpsFin = s.filter(b => b[0] !== 'page');
  const ok = JSON.stringify(corpsFin) === JSON.stringify(ATTENDU);
  console.log(JSON.stringify({ structure: corpsFin, conforme: ok }, null, 1));
  if (!ok) { console.error('structure non conforme : corriger la page à la main avant de lancer l\'analyse'); process.exit(3); }
  ws.close();
} catch (e) { console.error('erreur :', e.message); process.exit(1); }
