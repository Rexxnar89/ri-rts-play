// AI opponent: economy -> housing -> barracks -> sanctum -> tower, trains an army, attacks in waves, defends, uses abilities.
'use strict';
(function () {
const RTS = window.RTS, U = RTS.UNITS, B = RTS.BUILDINGS;
RTS.newAI = function (G, p) {
  const me = p.id, foe = 1 - me;
  let tick = 0, nextWave = G.diff.firstWave, waveSize = G.diff.wave, attacking = false;
  const mine = (kind, type) => G.ents.filter(e => e.owner === me && e.kind === kind && (!type || e.type === type) && !e.dead);
  function keep() { return RTS.getE(G, p.keepId); }
  function findSpot(type) {
    const k = keep(); if (!k) return null;
    const toward = RTS.getE(G, G.players[foe].keepId) || { x: k.x, y: RTS.WORLD.h / 2 };
    for (let i = 0; i < 60; i++) {
      const base = Math.atan2(toward.y - k.y, toward.x - k.x);
      const a = base + (G.rnd() - 0.5) * (type === 'tower' ? 1.2 : Math.PI * 1.8);
      const r = (type === 'tower' ? 200 : 150) + G.rnd() * 180;
      const x = k.x + Math.cos(a) * r, y = k.y + Math.sin(a) * r;
      if (!RTS.placementOk(G, me, type, x, y)) return { x, y };
    }
    return null;
  }
  function tryBuild(type) {
    const d = B[type];
    if (!RTS.canAfford(p, d.cost)) return false;
    if (d.req && !RTS.hasBuilding(G, me, d.req)) return false;
    const ws = mine('unit', 'worker').filter(w => !w.order || w.order.t === 'gather'); if (!ws.length) return false;
    const s = findSpot(type); if (!s) return false;
    ws.sort((a, b) => RTS.dist(a, s) - RTS.dist(b, s));
    return !RTS.placeBuilding(G, me, type, s.x, s.y, ws.slice(0, type === 'house' ? 1 : 2));
  }
  function think(dt) {
    tick += dt; if (tick < 0.5) return; tick = 0;
    const k = keep(); if (!k) return;
    const workers = mine('unit', 'worker'), army = mine('unit').filter(u => u.type !== 'worker');
    const blds = mine('bld'), sup = RTS.supply(G, me);
    const count = t => blds.filter(b => b.type === t).length;
    // idle workers gather (some on ember once sanctum is planned)
    const emberWorkers = workers.filter(w => w.order && w.order.t === 'gather' && RTS.getE(G, w.order.id) && RTS.getE(G, w.order.id).type === 'ember').length;
    for (const w of workers) if (!w.order) {
      const wantEmber = count('barracks') > 0 && emberWorkers < 3;
      const n = RTS.nearestNode(G, w, wantEmber ? 'ember' : 'gold', 900) || RTS.nearestNode(G, w, 'gold');
      if (n) w.order = { t: 'gather', id: n.id };
    }
    // unfinished buildings get a builder
    for (const b of blds) if (!b.done && !workers.some(w => w.order && w.order.t === 'build' && w.order.id === b.id)) {
      const w = workers.find(w => !w.order || w.order.t === 'gather'); if (w) w.order = { t: 'build', id: b.id };
    }
    // economy and build order
    if (workers.length < G.diff.maxWorkers && k.queue.length < 2) RTS.train(G, k, 'worker');
    const pendingHouse = blds.some(b => b.type === 'house' && !b.done);
    if (sup.cap - sup.used < 5 && sup.cap < 80 && !pendingHouse) tryBuild('house');
    else if (count('barracks') < 1 && workers.length >= 7) tryBuild('barracks');
    else if (count('sanctum') < 1 && RTS.hasBuilding(G, me, 'barracks') && G.t > 120) tryBuild('sanctum');
    else if (count('tower') < 1 && G.t > 200) tryBuild('tower');
    else if (count('barracks') < 2 && G.t > 300 && p.gold > 400) tryBuild('barracks');
    // army
    for (const b of blds) if (b.done && b.queue.length < 2) {
      if (b.type === 'barracks') RTS.train(G, b, 'melee');
      if (b.type === 'sanctum') RTS.train(G, b, G.rnd() < 0.55 ? 'ranged' : 'elite');
    }
    // defend: enemies near our buildings
    let threat = null;
    for (const e of G.ents) if (e.owner === foe && e.kind === 'unit' && !e.dead) { for (const b of blds) if (RTS.dist(e, b) < 380) { threat = e; break; } if (threat) break; }
    if (threat && !attacking) {
      for (const u of army) if (!u.tgt) u.order = { t: 'amove', x: threat.x, y: threat.y };
    }
    // waves
    const armySup = army.reduce((s, u) => s + U[u.type].sup, 0);
    if (!attacking && G.t >= nextWave && armySup >= waveSize) {
      attacking = true; const ek = RTS.getE(G, G.players[foe].keepId);
      if (ek) RTS.command(G, army, { t: 'amove', x: ek.x, y: ek.y });
    }
    if (attacking) {
      const ek = RTS.getE(G, G.players[foe].keepId);
      for (const u of army) if (!u.order && !u.tgt && ek) u.order = { t: 'amove', x: ek.x, y: ek.y };
      if (army.length < 3) { attacking = false; nextWave = G.t + 70; waveSize += G.diff.waveGrow; }
    }
    // abilities
    for (const id of p.abilities) {
      const a = RTS.abilityDef(p.fac, id); if (!a || a.kind === 'passive' || (p.cds[id] || 0) > 0) continue;
      if (id === 'bloodlust') { if (army.some(u => u.tgt)) RTS.castAbility(G, me, id); continue; }
      if (id === 'beacon') {
        const hurt = army.filter(u => u.hp < u.maxhp * 0.6);
        if (hurt.length >= 3) RTS.castAbility(G, me, id, hurt[0].x, hurt[0].y);
        continue;
      }
      // damage abilities: on a clump of enemies fighting us
      const foes = G.ents.filter(e => e.owner === foe && e.kind === 'unit' && !e.dead);
      let best = null, bc = 0;
      for (const f of foes) { const c = foes.filter(o => RTS.dist(o, f) < a.radius).length; if (c > bc && army.some(u => RTS.dist(u, f) < 300)) { bc = c; best = f; } }
      if (best && bc >= 3) RTS.castAbility(G, me, id, best.x, best.y);
    }
  }
  return { think, get attacking() { return attacking; } };
};
})();
