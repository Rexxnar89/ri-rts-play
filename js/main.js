// Input, setup (kingdom founding) screen, end screen, main loop.
'use strict';
(function () {
const RTS = window.RTS, U = RTS.UNITS, B = RTS.BUILDINGS;
const cv = document.getElementById('game'), ctx = cv.getContext('2d');
const params = new URLSearchParams(location.search);
let G = null;
RTS.ZOOM_MIN = 0.5; RTS.ZOOM_MAX = 2.5;
const V = RTS.V = {
  cam: { x: 0, y: 0 }, zoom: 1, sel: new Set(), mouse: { x: 0, y: 0, in: false }, mouseW: { x: 0, y: 0 }, drag: null, keys: {},
  place: null, targeting: null, amove: false, pings: [], buttons: [], groups: {}, paused: false, speed: 1, msg: null, lastClick: -1e9, showTerrain: false,
  say(t) { V.msg = { text: t, at: performance.now() }; },
};
function resize() { cv.width = window.innerWidth; cv.height = window.innerHeight; V.zoom = Math.max(minZoom(), Math.min(RTS.ZOOM_MAX, V.zoom || 1)); clampCam(); }
window.addEventListener('resize', resize);
function viewH() { return cv.height - RTS.HUD_H; }
function minZoom() { return Math.max(RTS.ZOOM_MIN, cv.width / RTS.WORLD.w, viewH() / RTS.WORLD.h); }
function viewW() { return cv.width / V.zoom; }
function viewWH() { return viewH() / V.zoom; }
function clampCam() {
  const vw = viewW(), vh = viewWH(), minY = -RTS.TOP_H / V.zoom;
  const maxX = RTS.WORLD.w - vw, maxY = RTS.WORLD.h - vh;
  V.cam.x = maxX < 0 ? (RTS.WORLD.w - vw) / 2 : Math.max(0, Math.min(maxX, V.cam.x));
  V.cam.y = maxY < minY ? (RTS.WORLD.h - vh) / 2 : Math.max(minY, Math.min(maxY, V.cam.y));
}
function centerOn(x, y) { V.cam.x = x - viewW() / 2; V.cam.y = y - viewWH() / 2; clampCam(); }
const toWorld = (sx, sy) => ({ x: V.cam.x + sx / V.zoom, y: V.cam.y + sy / V.zoom });
const toScreen = (wx, wy) => ({ x: (wx - V.cam.x) * V.zoom, y: (wy - V.cam.y) * V.zoom });
function setZoom(next, sx, sy) {
  if (sx == null || sy == null) { sx = cv.width / 2; sy = viewH() / 2; }
  const z0 = V.zoom, z1 = Math.max(minZoom(), Math.min(RTS.ZOOM_MAX, next));
  const w = toWorld(sx, sy);
  V.zoom = z1;
  V.cam.x = w.x - sx / z1; V.cam.y = w.y - sy / z1;
  clampCam();
  if (G) V.mouseW = toWorld(V.mouse.x, V.mouse.y);
  return z0 !== V.zoom;
}
function zoomBy(factor, sx, sy) { return setZoom(V.zoom * factor, sx, sy); }
V.setZoom = setZoom;
V.zoomStep = zoomStep;
function zoomStep(dir) {
  const around = (V.mouse.in && inView(V.mouse.x, V.mouse.y)) ? V.mouse : { x: cv.width / 2, y: viewH() / 2 };
  zoomBy(dir > 0 ? 1.15 : 1 / 1.15, around.x, around.y);
}
function inView(x, y) { return y > RTS.TOP_H && y < viewH(); }
function entAt(w, filter) {
  let best = null, bd = 1e9;
  const slop = 8 / V.zoom; // at least ~8 screen pixels of click forgiveness at any zoom
  for (const e of G.ents) { if (filter && !filter(e)) continue; const r = (e.kind === 'bld' ? B[e.type].w / 2 : e.r) + slop; const d = RTS.dist(e, w); if (d < r && d < bd) { bd = d; best = e; } }
  return best;
}
const mySel = () => [...V.sel].map(id => RTS.getE(G, id)).filter(e => e && e.owner === 0);
function ping(x, y, c) { V.pings.push({ x, y, t: 0, c }); }

V.useAbility = function (i) {
  const p = G.players[0], id = p.abilities[i]; if (!id) return;
  const a = RTS.abilityDef(p.fac, id);
  if (a.kind === 'passive') return V.say(a.name + ' is a passive kingdom trait (always on).');
  if ((p.cds[id] || 0) > 0) return V.say(a.name + ' ready in ' + Math.ceil(p.cds[id]) + ' s');
  if (a.kind === 'instant') { const err = RTS.castAbility(G, 0, id); V.say(err || a.name + '!'); return; }
  V.targeting = id; V.place = null; V.amove = false;
};

function issueRight(w) {
  const sel = mySel(); if (!sel.length) return;
  const units = sel.filter(e => e.kind === 'unit');
  const tgt = entAt(w);
  if (!units.length) { // buildings: rally
    for (const b of sel) if (b.kind === 'bld' && B[b.type].trains.length) b.rally = { x: w.x, y: w.y, id: tgt && tgt.kind === 'res' ? tgt.id : null };
    ping(w.x, w.y, '#7dff8a'); return;
  }
  if (tgt && tgt.owner === 1) { RTS.command(G, units, { t: 'attack', id: tgt.id }); ping(tgt.x, tgt.y, '#ff5a3a'); return; }
  if (tgt && tgt.kind === 'res') {
    const ws = units.filter(u => u.type === 'worker'), rest = units.filter(u => u.type !== 'worker');
    RTS.command(G, ws, { t: 'gather', id: tgt.id }); if (rest.length) RTS.command(G, rest, { t: 'move', x: w.x, y: w.y });
    ping(tgt.x, tgt.y, '#f2c94c'); return;
  }
  if (tgt && tgt.kind === 'bld' && tgt.owner === 0 && !tgt.done) {
    const ws = units.filter(u => u.type === 'worker'); RTS.command(G, ws, { t: 'build', id: tgt.id }); ping(tgt.x, tgt.y, '#e8c46a'); return;
  }
  if (tgt && tgt.kind === 'bld' && tgt.owner === 0 && B[tgt.type].drop) { // workers return cargo
    for (const u of units) if (u.type === 'worker' && u.carry) { const n = RTS.nearestNode(G, u, u.carryK); if (n) u.order = { t: 'gather', id: n.id, phase: 'return' }; }
  }
  RTS.command(G, units, { t: 'move', x: w.x, y: w.y }); ping(w.x, w.y, '#7dff8a');
}

function selectClick(sx, sy, shift, dbl) {
  const w = toWorld(sx, sy);
  const e = entAt(w, e => e.owner === 0) || entAt(w);
  if (!e) { if (!shift) V.sel.clear(); return; }
  if (dbl && e.owner === 0 && e.kind === 'unit') {
    V.sel = new Set(G.ents.filter(o => o.owner === 0 && o.kind === 'unit' && o.type === e.type && o.x > V.cam.x && o.x < V.cam.x + viewW() && o.y > V.cam.y && o.y < V.cam.y + viewWH()).map(o => o.id));
    return;
  }
  if (shift && e.owner === 0) { V.sel.has(e.id) ? V.sel.delete(e.id) : V.sel.add(e.id); }
  else V.sel = new Set([e.id]);
}
function boxSelect(d, shift) {
  const a = toWorld(Math.min(d.x0, d.x1), Math.min(d.y0, d.y1)), b = toWorld(Math.max(d.x0, d.x1), Math.max(d.y0, d.y1));
  let ids = G.ents.filter(e => e.owner === 0 && e.kind === 'unit' && e.x >= a.x && e.x <= b.x && e.y >= a.y && e.y <= b.y).map(e => e.id);
  if (!ids.length) ids = G.ents.filter(e => e.owner === 0 && e.kind === 'bld' && e.x >= a.x && e.x <= b.x && e.y >= a.y && e.y <= b.y).map(e => e.id).slice(0, 1);
  if (!shift) V.sel = new Set(ids); else ids.forEach(i => V.sel.add(i));
}
function inMinimap(x, y) { const m = V.mm; return m && x >= m.x && x <= m.x + m.w && y >= m.y && y <= m.y + m.h; }
function mmWorld(x, y) { const m = V.mm; return { x: (x - m.x) / m.w * RTS.WORLD.w, y: (y - m.y) / m.h * RTS.WORLD.h }; }

cv.addEventListener('contextmenu', e => e.preventDefault());
cv.addEventListener('wheel', e => {
  if (!G || el('setup').style.display !== 'none') return;
  e.preventDefault();
  const steps = Math.max(0.2, Math.min(3, Math.abs(e.deltaY) / 100));
  const factor = Math.pow(1.12, -Math.sign(e.deltaY) * steps);
  if (inView(e.offsetX, e.offsetY)) zoomBy(factor, e.offsetX, e.offsetY);
  else zoomBy(factor, cv.width / 2, viewH() / 2);
}, { passive: false });
let pinch = null;
function touchPt(t) { const r = cv.getBoundingClientRect(); return { x: t.clientX - r.left, y: t.clientY - r.top }; }
cv.addEventListener('touchstart', e => {
  if (e.touches.length === 2) {
    e.preventDefault();
    const a = touchPt(e.touches[0]), b = touchPt(e.touches[1]);
    pinch = { dist: Math.hypot(a.x - b.x, a.y - b.y), midX: (a.x + b.x) / 2, midY: (a.y + b.y) / 2, zoom: V.zoom };
  }
}, { passive: false });
cv.addEventListener('touchmove', e => {
  if (e.touches.length === 2 && pinch && pinch.dist > 0) {
    e.preventDefault();
    const a = touchPt(e.touches[0]), b = touchPt(e.touches[1]);
    const dist = Math.hypot(a.x - b.x, a.y - b.y), midX = (a.x + b.x) / 2, midY = (a.y + b.y) / 2;
    setZoom(pinch.zoom * (dist / pinch.dist), midX, midY);
  }
}, { passive: false });
cv.addEventListener('touchend', e => { if (e.touches.length < 2) pinch = null; });
cv.addEventListener('touchcancel', () => { pinch = null; });
cv.addEventListener('mousemove', e => {
  V.mouse.x = e.offsetX; V.mouse.y = e.offsetY; V.mouse.in = true; if (G) V.mouseW = toWorld(e.offsetX, e.offsetY);
  if (V.drag) { V.drag.x1 = e.offsetX; V.drag.y1 = e.offsetY; if (Math.abs(V.drag.x1 - V.drag.x0) + Math.abs(V.drag.y1 - V.drag.y0) > 8) V.drag.active = true; }
  if (V.mmDrag && inMinimap(e.offsetX, e.offsetY)) { const w = mmWorld(e.offsetX, e.offsetY); centerOn(w.x, w.y); }
});
cv.addEventListener('mouseleave', () => { V.mouse.in = false; });
cv.addEventListener('mousedown', e => {
  if (!G || G.over) return;
  const x = e.offsetX, y = e.offsetY, w = toWorld(x, y);
  if (e.button === 0) {
    const btn = V.buttons.find(b => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);
    if (btn) { btn.fn(); return; }
    if (inMinimap(x, y)) { V.mmDrag = true; const mw = mmWorld(x, y); centerOn(mw.x, mw.y); return; }
    if (!inView(x, y)) return;
    if (V.place) {
      const ws = mySel().filter(u => u.kind === 'unit' && u.type === 'worker');
      const err = RTS.placeBuilding(G, 0, V.place, w.x, w.y, ws.length ? ws.sort((a, b) => RTS.dist(a, w) - RTS.dist(b, w)).slice(0, Math.max(1, Math.min(3, ws.length))) : []);
      if (err) V.say(err); else { ping(w.x, w.y, '#e8c46a'); if (!e.shiftKey) V.place = null; }
      return;
    }
    if (V.targeting) { const err = RTS.castAbility(G, 0, V.targeting, w.x, w.y); if (err) V.say(err); else V.say(RTS.abilityDef(G.players[0].fac, V.targeting).name + '!'); V.targeting = null; return; }
    if (V.amove) {
      const units = mySel().filter(u => u.kind === 'unit'); const t = entAt(w, o => o.owner === 1);
      if (t) RTS.command(G, units, { t: 'attack', id: t.id }); else RTS.command(G, units, { t: 'amove', x: w.x, y: w.y });
      ping(w.x, w.y, '#ff5a3a'); if (!e.shiftKey) V.amove = false; return;
    }
    V.drag = { x0: x, y0: y, x1: x, y1: y, active: false };
  } else if (e.button === 2) {
    if (V.place || V.targeting || V.amove) { V.place = null; V.targeting = null; V.amove = false; return; }
    if (inMinimap(x, y)) { issueRight(mmWorld(x, y)); return; }
    if (inView(x, y)) issueRight(w);
  }
});
window.addEventListener('mouseup', e => {
  V.mmDrag = false;
  if (!G || e.button !== 0 || !V.drag) return;
  const d = V.drag; V.drag = null;
  if (d.active) boxSelect(d, e.shiftKey);
  else { const now = performance.now(); selectClick(d.x0, d.y0, e.shiftKey, now - V.lastClick < 300); V.lastClick = now; }
});
window.addEventListener('keydown', e => {
  if (document.activeElement && document.activeElement.tagName === 'INPUT') return;
  V.keys[e.key] = true;
  if (!G || G.over || document.getElementById('setup').style.display !== 'none') return;
  const k = e.key.length === 1 ? e.key.toUpperCase() : e.key;
  if (e.key === 'F1') { e.preventDefault(); toggleHelp(); return; }
  if (k === 'P' || e.key === 'F10') { V.paused = !V.paused; return; }
  if (e.key === 'F4') { e.preventDefault(); V.showTerrain = !V.showTerrain; return; }
  if (e.key === 'Escape') { V.place = null; V.targeting = null; V.amove = false; return; }
  if (e.key === '+' || e.key === '=' || e.code === 'NumpadAdd' || e.key === 'Add') { e.preventDefault(); zoomStep(1); return; }
  if (e.key === '-' || e.key === '_' || e.code === 'NumpadSubtract' || e.key === 'Subtract') { e.preventDefault(); zoomStep(-1); return; }
  if (k === ' ') { e.preventDefault(); const kp = RTS.getE(G, G.players[0].keepId); if (kp) centerOn(kp.x, kp.y); return; }
  if (k === 'Q') return V.useAbility(0);
  if (k === 'E') return V.useAbility(1);
  if (k === '.') { const idle = G.ents.filter(u => u.owner === 0 && u.kind === 'unit' && u.type === 'worker' && !u.order); if (idle.length) { const u = idle[(V.idleIdx = ((V.idleIdx || 0) + 1) % idle.length)]; V.sel = new Set([u.id]); centerOn(u.x, u.y); } else V.say('No idle workers'); return; }
  if (/^[1-5]$/.test(k)) {
    if (e.ctrlKey || e.metaKey) { e.preventDefault(); V.groups[k] = [...V.sel]; V.say('Group ' + k + ' set'); }
    else if (V.groups[k]) { const ids = V.groups[k].filter(id => RTS.getE(G, id)); V.sel = new Set(ids); const now = performance.now(); if (V.lastGroup === k && now - V.lastGroupT < 400 && ids.length) { const u = RTS.getE(G, ids[0]); centerOn(u.x, u.y); } V.lastGroup = k; V.lastGroupT = now; }
    return;
  }
  const c = (V.cmds || []).find(c => c.key === k); if (c) { c.fn(); e.preventDefault(); }
});
window.addEventListener('keyup', e => { V.keys[e.key] = false; });

// ---------- setup screen ----------
const S = { faction: 'rad', name: 'Kingdom of the Dawn', banner: null, abilities: [], difficulty: 'normal' };
function el(id) { return document.getElementById(id); }
function buildSetup() {
  const F = RTS.FACTIONS[S.faction];
  if (!S.banner || S.banner.fac !== S.faction) { S.banner = Object.assign(RTS.randomBanner(S.faction, () => 0.1), { fac: S.faction }); S.banner.field = F.fields[0]; S.banner.charge = F.charges[0]; S.banner.field2 = F.fields[1]; S.banner.sigil = S.faction === 'rad' ? 'sun' : 'horns'; S.banner.division = 'plain'; }
  if (!S.abilities.length || !S.abilities.every(a => RTS.ABILITIES[S.faction].some(x => x.id === a))) S.abilities = RTS.ABILITIES[S.faction].slice(0, 2).map(a => a.id);
  el('fac-cards').innerHTML = ['rad', 'inf'].map(f => { const d = RTS.FACTIONS[f]; return `<button class="fac ${S.faction === f ? 'on' : ''}" data-f="${f}" style="background-image:url(${d.title})"><span><b>${d.name}</b><i>${d.side} · start at ${d.town}</i><small>${d.blurb}</small></span></button>`; }).join('');
  const sw = (arr, key) => arr.map(c => `<button class="sw ${S.banner[key] === c ? 'on' : ''}" data-k="${key}" data-v="${c}" style="background:${c}" title="${c}"></button>`).join('');
  el('sw-field').innerHTML = sw(F.fields, 'field');
  el('sw-field2').innerHTML = sw(F.fields, 'field2');
  el('sw-charge').innerHTML = sw(F.charges, 'charge');
  el('sw-sigil').innerHTML = RTS.SIGILS.map(s => `<button class="chip ${S.banner.sigil === s ? 'on' : ''}" data-k="sigil" data-v="${s}">${s}</button>`).join('');
  el('sw-div').innerHTML = RTS.DIVISIONS.map(s => `<button class="chip ${S.banner.division === s ? 'on' : ''}" data-k="division" data-v="${s}">${s}</button>`).join('');
  el('abilities').innerHTML = RTS.ABILITIES[S.faction].map(a => `<label class="ab ${S.abilities.includes(a.id) ? 'on' : ''}"><input type="checkbox" data-ab="${a.id}" ${S.abilities.includes(a.id) ? 'checked' : ''}><b>${a.name}</b> <em>${a.kind === 'passive' ? 'passive' : 'active · ' + a.cd + ' s'}</em><small>${a.desc}</small></label>`).join('');
  el('diff').innerHTML = ['easy', 'normal', 'hard'].map(d => `<button class="chip ${S.difficulty === d ? 'on' : ''}" data-diff="${d}">${d}</button>`).join('');
  el('kname').value = S.name;
  const pc = el('bprev'), px = pc.getContext('2d'); px.clearRect(0, 0, pc.width, pc.height);
  RTS.drawBanner(px, S.banner, 30, 10, 140, 210, S.faction);
  el('units-list').innerHTML = Object.keys(U).map(t => `<div class="u"><img src="assets/${U[t].img[S.faction]}.jpg"><span>${U[t].names[S.faction]}</span></div>`).join('');
}
el('setup').addEventListener('click', e => {
  const t = e.target.closest('button,input'); if (!t) return;
  if (t.dataset.f) { S.faction = t.dataset.f; S.name = S.faction === 'rad' ? 'Kingdom of the Dawn' : 'Throne of Cinders'; }
  else if (t.dataset.k) S.banner[t.dataset.k] = t.dataset.v;
  else if (t.dataset.diff) S.difficulty = t.dataset.diff;
  else if (t.dataset.ab) {
    const id = t.dataset.ab;
    if (S.abilities.includes(id)) S.abilities = S.abilities.filter(a => a !== id); else { S.abilities.push(id); if (S.abilities.length > 2) S.abilities.shift(); }
  } else if (t.id === 'start') return startGame();
  else if (t.id === 'rand') { S.banner = Object.assign(RTS.randomBanner(S.faction), { fac: S.faction }); }
  else return;
  buildSetup();
});
el('kname').addEventListener('input', e => { S.name = e.target.value.slice(0, 28); });
function startGame() {
  if (S.abilities.length !== 2) { alert('Pick exactly 2 kingdom abilities.'); return; }
  G = RTS.newGame({ faction: S.faction, name: S.name.trim() || 'Nameless Kingdom', banner: S.banner, abilities: S.abilities.slice(), difficulty: S.difficulty, seed: (Math.random() * 1e9) | 0, autoplay: params.has('autoplay') });
  el('setup').style.display = 'none'; el('end').style.display = 'none';
  V.sel.clear(); V.place = V.targeting = null; V.amove = false; V.paused = false; V.groups = {}; V.zoom = Math.max(1, minZoom());
  const kp = RTS.getE(G, G.players[0].keepId); centerOn(kp.x, kp.y + (S.faction === 'rad' ? 80 : -80));
  V.say(`${G.players[0].name} is founded. Destroy the ${G.players[1].name}'s keep.`);
}
function showEnd() {
  const won = G.over.winner === 0, p = G.players[0], e = G.players[1];
  el('end').style.display = 'flex';
  el('end-title').textContent = won ? 'Victory' : 'Defeat';
  el('end-sub').textContent = won ? `The ${e.name} keep has fallen. ${p.name} holds the border.` : `Your keep has fallen to the ${e.name}.`;
  const m = Math.floor(G.t / 60), s = Math.floor(G.t % 60);
  el('end-stats').innerHTML = `<tr><th></th><th>${p.name}</th><th>${e.name}</th></tr>` + [['Units trained', 'trained'], ['Kills', 'killed'], ['Losses', 'lost'], ['Resources gathered', 'gathered']].map(([n, k]) => `<tr><td>${n}</td><td>${Math.floor(p.stats[k])}</td><td>${Math.floor(e.stats[k])}</td></tr>`).join('') + `<tr><td>Time</td><td colspan="2">${m}:${String(s).padStart(2, '0')}</td></tr>`;
}
el('again').onclick = () => { el('end').style.display = 'none'; el('setup').style.display = 'flex'; buildSetup(); };
el('rematch').onclick = () => startGame();
function toggleHelp() { const h = el('help'); h.style.display = h.style.display === 'block' ? 'none' : 'block'; }
el('help-close').onclick = toggleHelp; el('help-open').onclick = toggleHelp;

// ---------- loop ----------
let last = performance.now(), acc = 0, endShown = false;
const STEP = 1 / 30;
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (G && !V.paused && !G.over && el('setup').style.display === 'none' && el('help').style.display !== 'block') {
    acc += dt * V.speed;
    while (acc >= STEP) { RTS.step(G, STEP); acc -= STEP; }
    // camera pan
    const sp = 900 * dt / V.zoom; let dx = 0, dy = 0;
    if (V.keys.ArrowLeft) dx -= sp; if (V.keys.ArrowRight) dx += sp; if (V.keys.ArrowUp) dy -= sp; if (V.keys.ArrowDown) dy += sp;
    if (V.mouse.in && !V.drag && !V.mmDrag) { if (V.mouse.x < 6) dx -= sp; if (V.mouse.x > cv.width - 6) dx += sp; if (V.mouse.y < 6) dy -= sp; if (V.mouse.y > cv.height - 6) dy += sp; }
    if (dx || dy) { V.cam.x += dx; V.cam.y += dy; clampCam(); }
    for (const id of [...V.sel]) if (!RTS.getE(G, id)) V.sel.delete(id);
    V.pings.forEach(p => p.t += dt); V.pings = V.pings.filter(p => p.t < 0.6);
  }
  if (G) RTS.render(ctx, G, V);
  if (G && G.over && !endShown) { endShown = true; showEnd(); }
  if (G && !G.over) endShown = false;
  requestAnimationFrame(frame);
}

// test/debug hooks (local only)
RTS.debug = {
  get G() { return G; }, V, startGame, S,
  advance(sec) { const n = Math.round(sec * 30); for (let i = 0; i < n && !G.over; i++) RTS.step(G, STEP); },
  centerOn, toWorld, toScreen, setZoom, zoomBy, minZoom,
  get zoom() { return V.zoom; },
};

resize();
RTS.loadImages(() => {
  buildSetup();
  el('loading').style.display = 'none';
  if (params.get('faction') === 'inf' || params.get('faction') === 'rad') { S.faction = params.get('faction'); S.name = S.faction === 'rad' ? 'Kingdom of the Dawn' : 'Throne of Cinders'; S.banner = null; buildSetup(); }
  if (params.has('autostart')) startGame();
  requestAnimationFrame(frame);
});
})();
