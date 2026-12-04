// Simulation: entities, orders, economy, building, combat, abilities, win/lose.
'use strict';
(function () {
const RTS = window.RTS;
const U = RTS.UNITS, B = RTS.BUILDINGS;
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
RTS.dist = dist;

function mulberry(seed) { return function () { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

RTS.newGame = function (opts) {
  // opts: {faction:'rad'|'inf', name, banner, abilities:[id,id], difficulty, seed, autoplay}
  const rnd = mulberry(opts.seed || 12345);
  const pf = opts.faction, ef = pf === 'rad' ? 'inf' : 'rad';
  const eAb = RTS.ABILITIES[ef].map(a => a.id).sort(() => rnd() - 0.5).slice(0, 2);
  const G = {
    t: 0, nextId: 1, ents: [], byId: new Map(), fx: [], over: null, rnd,
    diff: RTS.DIFFICULTY[opts.difficulty || 'normal'], diffName: opts.difficulty || 'normal',
    players: [
      { id: 0, fac: pf, name: opts.name || 'Player Kingdom', banner: opts.banner || RTS.randomBanner(pf, rnd), gold: 200, ember: 0,
        abilities: opts.abilities || RTS.ABILITIES[pf].slice(0, 2).map(a => a.id), cds: {}, buffs: {}, ai: !!opts.autoplay, stats: { trained: 0, lost: 0, killed: 0, gathered: 0 } },
      { id: 1, fac: ef, name: ef === 'rad' ? 'Sunreach Wardens' : 'Cinder Court', banner: RTS.randomBanner(ef, rnd), gold: 200, ember: 0,
        abilities: eAb, cds: {}, buffs: {}, ai: true, stats: { trained: 0, lost: 0, killed: 0, gathered: 0 } },
    ],
  };
  RTS.G = G;
  if (RTS.initGrid) RTS.initGrid(G);
  const nodes = (RTS.TERR && RTS.TERR.nodes && RTS.TERR.nodes.length) ? RTS.TERR.nodes : RTS.NODES;
  nodes.forEach((n, i) => addEnt(G, { kind: 'res', type: n.k, x: n.x, y: n.y, r: n.k === 'gold' ? 30 : 24, amt: RTS.NODE_AMT[n.k], owner: -1, variant: i % 3 }));
  for (const p of G.players) {
    const kp = RTS.FACTIONS[p.fac].keepPos;
    const keep = spawnBuilding(G, p.id, 'keep', kp.x, kp.y, true);
    p.keepId = keep.id;
    if (RTS.stampBuilding) RTS.stampBuilding(G, keep, true);
    const dir = p.fac === 'rad' ? 1 : -1;
    for (let i = 0; i < 5; i++) spawnUnit(G, p.id, 'worker', kp.x - 80 + i * 40, kp.y + dir * 95);
    spawnUnit(G, p.id, 'melee', kp.x + 120, kp.y + dir * 70);
  }
  if (RTS.snapWalk) for (const e of G.ents) if (e.kind === 'unit') RTS.snapWalk(G, e);
  // starting workers gather
  for (const e of G.ents) if (e.kind === 'unit' && e.type === 'worker') {
    const n = nearestNode(G, e, 'gold'); if (n) e.order = { t: 'gather', id: n.id };
  }
  for (const p of G.players) if (p.ai) p.brain = RTS.newAI(G, p);
  return G;
};

function addEnt(G, e) { e.id = G.nextId++; G.ents.push(e); G.byId.set(e.id, e); return e; }
RTS.getE = (G, id) => G.byId.get(id);
function hasAb(G, pid, id) { return G.players[pid].abilities.includes(id); }

function spawnUnit(G, owner, type, x, y) {
  const d = U[type], p = G.players[owner];
  let hp = d.hp * (hasAb(G, owner, 'vow') ? 1.2 : 1);
  return addEnt(G, { kind: 'unit', type, owner, x, y, r: d.r, hp, maxhp: hp, armor: d.armor + (hasAb(G, owner, 'ashhide') ? 2 : 0),
    order: null, cd: 0, carry: 0, carryK: null, tgt: null, scan: G.rnd() * 0.5, vx: 0, vy: 0, fac: p.fac });
}
RTS.spawnUnit = spawnUnit;
function spawnBuilding(G, owner, type, x, y, done) {
  const d = B[type], p = G.players[owner];
  const hp = d.hp * (hasAb(G, owner, 'ashhide') ? 1.25 : 1);
  return addEnt(G, { kind: 'bld', type, owner, x, y, r: d.r, hp: done ? hp : hp * 0.1, maxhp: hp, armor: d.armor, done: !!done,
    prog: done ? 1 : 0, queue: [], qt: 0, rally: null, cd: 0, fac: p.fac });
}
RTS.spawnBuilding = spawnBuilding;

function nearestNode(G, from, k, maxD) {
  let best = null, bd = maxD || 1e9;
  for (const e of G.ents) if (e.kind === 'res' && (!k || e.type === k) && e.amt > 0) { const d = dist(e, from); if (d < bd) { bd = d; best = e; } }
  return best;
}
RTS.nearestNode = nearestNode;
function nearestDrop(G, u) {
  let best = null, bd = 1e9;
  for (const e of G.ents) if (e.kind === 'bld' && e.owner === u.owner && e.done && B[e.type].drop) { const d = dist(e, u); if (d < bd) { bd = d; best = e; } }
  return best;
}

RTS.supply = function (G, pid) {
  let used = 0, cap = 0;
  for (const e of G.ents) if (e.owner === pid) {
    if (e.kind === 'unit') used += U[e.type].sup;
    else if (e.kind === 'bld') { if (e.done) cap += B[e.type].sup; for (const q of e.queue) used += U[q].sup; }
  }
  return { used, cap: Math.min(cap, 80) };
};
RTS.canAfford = (p, c) => p.gold >= c.g && p.ember >= c.e;
RTS.hasBuilding = (G, pid, type) => G.ents.some(e => e.kind === 'bld' && e.owner === pid && e.type === type && e.done);

RTS.train = function (G, bld, type) {
  const p = G.players[bld.owner], d = U[type];
  if (!bld.done || !B[bld.type].trains.includes(type)) return 'Cannot train here';
  if (bld.queue.length >= 5) return 'Queue full';
  if (!RTS.canAfford(p, d.cost)) return 'Not enough ' + (p.gold < d.cost.g ? 'gold' : 'ember');
  const s = RTS.supply(G, p.id);
  if (s.used + d.sup > s.cap) return 'Need more supply (build housing)';
  p.gold -= d.cost.g; p.ember -= d.cost.e; bld.queue.push(type);
  return null;
};
RTS.cancelTrain = function (G, bld) {
  const t = bld.queue.pop(); if (!t) return; const p = G.players[bld.owner];
  p.gold += U[t].cost.g; p.ember += U[t].cost.e; if (!bld.queue.length) bld.qt = 0;
};

RTS.placementOk = function (G, pid, type, x, y) {
  const d = B[type], W = RTS.WORLD;
  if (x < d.r + 20 || y < d.r + 20 || x > W.w - d.r - 20 || y > W.h - d.r - 20) return 'Out of bounds';
  if (RTS.buildableArea && !RTS.buildableArea(G, x, y, d.r)) return 'Cannot build on this ground';
  for (const e of G.ents) {
    if (e.kind === 'bld' || e.kind === 'res') { if (dist(e, { x, y }) < e.r + d.r + 14) return 'Blocked'; }
  }
  let near = false;
  for (const e of G.ents) if (e.kind === 'bld' && e.owner === pid && dist(e, { x, y }) < 520) { near = true; break; }
  if (!near) return 'Too far from your buildings';
  return null;
};
RTS.placeBuilding = function (G, pid, type, x, y, workers) {
  const p = G.players[pid], d = B[type];
  if (d.req && !RTS.hasBuilding(G, pid, d.req)) return 'Needs a ' + B[d.req].names[p.fac];
  if (!RTS.canAfford(p, d.cost)) return 'Not enough ' + (p.gold < d.cost.g ? 'gold' : 'ember');
  const bad = RTS.placementOk(G, pid, type, x, y); if (bad) return bad;
  p.gold -= d.cost.g; p.ember -= d.cost.e;
  const b = spawnBuilding(G, pid, type, x, y, false);
  if (RTS.stampBuilding) RTS.stampBuilding(G, b, true);
  for (const w of workers) { w.order = { t: 'build', id: b.id }; w.path = null; }
  return null;
};

RTS.command = function (G, units, order, queue) {
  // order: {t:'move',x,y} {t:'amove',x,y} {t:'attack',id} {t:'gather',id} {t:'build',id} {t:'stop'}
  const n = units.length; let i = 0;
  const cols = Math.ceil(Math.sqrt(n));
  for (const u of units) {
    if (u.kind !== 'unit') continue;
    if (order.t === 'stop') { u.order = null; u.tgt = null; continue; }
    if ((order.t === 'gather' || order.t === 'build') && u.type !== 'worker') { const t = RTS.getE(G, order.id); u.order = { t: 'move', x: t.x, y: t.y }; continue; }
    const o = Object.assign({}, order);
    if ((o.t === 'move' || o.t === 'amove') && n > 1) { // formation offsets + group spreading
      const cx = (i % cols) - (cols - 1) / 2, cy = Math.floor(i / cols) - (cols - 1) / 2;
      o.x += cx * 36; o.y += cy * 36;
    }
    if ((o.t === 'move' || o.t === 'amove') && RTS.closestWalkable) {
      const w = RTS.closestWalkable(G, o.x, o.y); o.x = w.x; o.y = w.y;
    }
    u.order = o; u.tgt = o.t === 'attack' ? o.id : null; u.path = null; u.pathI = 0; i++;
  }
};

// ---------- abilities ----------
RTS.abilityDef = (fac, id) => RTS.ABILITIES[fac].find(a => a.id === id);
RTS.castAbility = function (G, pid, id, x, y) {
  const p = G.players[pid], a = RTS.abilityDef(p.fac, id);
  if (!a || a.kind === 'passive' || !p.abilities.includes(id)) return 'Not an active ability';
  if ((p.cds[id] || 0) > 0) return 'On cooldown';
  p.cds[id] = a.cd;
  if (id === 'beacon') {
    for (const e of G.ents) if (e.kind === 'unit' && e.owner === pid && Math.hypot(e.x - x, e.y - y) < a.radius) e.hp = Math.min(e.maxhp, e.hp + 70);
    G.fx.push({ k: 'beacon', x, y, r: a.radius, t: 0, d: 1.2 });
  } else if (id === 'smite') {
    for (const e of G.ents) if ((e.kind === 'unit' || e.kind === 'bld') && e.owner !== pid && e.owner >= 0 && Math.hypot(e.x - x, e.y - y) < a.radius + e.r * 0.5) dealDamage(G, null, e, 110, pid);
    G.fx.push({ k: 'smite', x, y, r: a.radius, t: 0, d: 0.9 });
  } else if (id === 'hellfire') {
    G.fx.push({ k: 'hellfire', x, y, r: a.radius, t: 0, d: 5, owner: pid, tick: 0 });
  } else if (id === 'bloodlust') {
    p.buffs.bloodlust = 10;
    G.fx.push({ k: 'bloodlust', pid, t: 0, d: 1.0 });
  }
  return null;
};

function dealDamage(G, src, tgt, raw, pid) {
  if (tgt.hp <= 0) return;
  const dmg = Math.max(1, raw - (tgt.armor || 0));
  tgt.hp -= dmg; tgt.hitT = 0.25;
  if (tgt.kind === 'unit' && tgt.owner >= 0 && G.players[tgt.owner]) G.players[tgt.owner].underAttack = { t: G.t, x: tgt.x, y: tgt.y };
  if (tgt.kind === 'bld' && G.players[tgt.owner]) G.players[tgt.owner].underAttack = { t: G.t, x: tgt.x, y: tgt.y };
  // retaliation: idle or gathering combat units hit back
  if (src && tgt.kind === 'unit' && tgt.type !== 'worker' && (!tgt.order || tgt.order.t === 'amove') && !tgt.tgt) tgt.tgt = src.id;
  if (tgt.hp <= 0) {
    tgt.dead = true;
    const killer = pid != null ? pid : (src ? src.owner : -1);
    if (killer >= 0 && G.players[killer] && killer !== tgt.owner) G.players[killer].stats.killed++;
    if (G.players[tgt.owner]) G.players[tgt.owner].stats.lost++;
    G.fx.push({ k: 'death', x: tgt.x, y: tgt.y, r: tgt.r, t: 0, d: 1.4, fac: tgt.fac, bld: tgt.kind === 'bld' });
  }
}

function acquire(G, u, range) {
  let best = null, bd = 1e9;
  for (const e of G.ents) {
    if (e.dead || e.owner < 0 || e.owner === u.owner || e.kind === 'res') continue;
    if (e.kind === 'bld' && !e.done && e.hp < 5) continue;
    const d = dist(e, u) - e.r;
    const w = d + (e.kind === 'bld' ? 120 : 0); // prefer units
    if (d < range && w < bd) { bd = w; best = e; }
  }
  return best;
}

function moveToward(G, u, tx, ty, stopD, dt) {
  const dx0 = tx - u.x, dy0 = ty - u.y, d0 = Math.hypot(dx0, dy0);
  if (d0 <= stopD) { u.path = null; return true; }
  // If the target itself is blocked (a keep core, a gold on a cell edge), arriving at
  // the nearest walkable cell is close enough to work / drop off / attack from range.
  if (RTS.closestWalkable && !RTS.walkableAt(G, tx, ty)) {
    const near = RTS.closestWalkable(G, tx, ty);
    if (Math.hypot(u.x - near.x, u.y - near.y) <= 16) { u.path = null; return true; }
  }
  if (RTS.ensurePath) RTS.ensurePath(G, u, tx, ty);
  let ax = tx, ay = ty;
  if (u.path && u.path.length) {
    if (u.pathI == null) u.pathI = 0;
    while (u.pathI < u.path.length - 1 && Math.hypot(u.path[u.pathI].x - u.x, u.path[u.pathI].y - u.y) < 14) u.pathI++;
    const wp = u.path[Math.min(u.pathI, u.path.length - 1)];
    ax = wp.x; ay = wp.y;
  }
  const dx = ax - u.x, dy = ay - u.y, d = Math.hypot(dx, dy);
  if (d < 0.5) {
    if (u.path && u.pathI < u.path.length - 1) { u.pathI++; return false; }
    if (d0 <= stopD + 2) { u.path = null; return true; }
    return false;
  }
  const p = G.players[u.owner];
  let spd = U[u.type].spd * (p.buffs.bloodlust > 0 ? 1.2 : 1);
  const cost = (RTS.terrCost && RTS.terrCost(G, u.x, u.y)) || 1;
  if (cost > 0) spd /= cost;
  let vx = dx / d, vy = dy / d;
  // light steer around resource piles and buildings we are not walking into on purpose
  for (const e of G.ents) {
    if ((e.kind !== 'bld' && e.kind !== 'res') || e.dead) continue;
    const ex = u.x - e.x, ey = u.y - e.y, ed = Math.hypot(ex, ey), min = e.r + u.r + 6;
    if (ed < min + 24 && ed > 0.01) {
      const goal = Math.hypot(tx - e.x, ty - e.y);
      if (goal < e.r + u.r + 2) continue;
      const push = (min + 24 - ed) / 24;
      let txn = -ey / ed, tyn = ex / ed; if (txn * vx + tyn * vy < 0) { txn = -txn; tyn = -tyn; }
      vx += (ex / ed) * push * 0.8 + txn * push * 0.7; vy += (ey / ed) * push * 0.8 + tyn * push * 0.7;
    }
  }
  const m = Math.hypot(vx, vy) || 1;
  const step = Math.min(spd * dt, Math.max(d, d0) - stopD + 0.5);
  const nx = u.x + vx / m * step, ny = u.y + vy / m * step;
  const moved = RTS.tryMove ? RTS.tryMove(G, u, nx, ny) : (u.x = nx, u.y = ny, true);
  if (!moved) { u.path = null; } // blocked mid-path; repath next tick
  // stuck watchdog
  if (!u._lx) { u._lx = u.x; u._ly = u.y; u._lt = 0; }
  u._lt += dt;
  if (u._lt > 0.8) {
    if (Math.hypot(u.x - u._lx, u.y - u._ly) < 4) u.path = null;
    u._lx = u.x; u._ly = u.y; u._lt = 0;
  }
  return false;
}

function separate(G) {
  const units = G.ents.filter(e => e.kind === 'unit' && !e.dead);
  // grid bucket
  const cell = 48, grid = new Map();
  for (const u of units) { const k = (u.x / cell | 0) + ',' + (u.y / cell | 0); (grid.get(k) || grid.set(k, []).get(k)).push(u); }
  for (const u of units) {
    const cx = u.x / cell | 0, cy = u.y / cell | 0;
    for (let ix = -1; ix <= 1; ix++) for (let iy = -1; iy <= 1; iy++) {
      const arr = grid.get((cx + ix) + ',' + (cy + iy)); if (!arr) continue;
      for (const o of arr) {
        if (o.id <= u.id) continue;
        const dx = o.x - u.x, dy = o.y - u.y, d = Math.hypot(dx, dy), min = u.r + o.r - 2;
        if (d < min && d > 0.001) { const push = (min - d) / 2 * 0.5; u.x -= dx / d * push; u.y -= dy / d * push; o.x += dx / d * push; o.y += dy / d * push; }
        else if (d <= 0.001) { u.x += 1; }
      }
    }
    // hard push out of buildings/nodes
    for (const e of G.ents) {
      if ((e.kind !== 'bld' && e.kind !== 'res') || e.dead) continue;
      const dx = u.x - e.x, dy = u.y - e.y, d = Math.hypot(dx, dy), min = e.r + u.r - 4;
      if (d < min && d > 0.01) { u.x = e.x + dx / d * min; u.y = e.y + dy / d * min; }
    }
    u.x = Math.max(u.r, Math.min(RTS.WORLD.w - u.r, u.x)); u.y = Math.max(u.r, Math.min(RTS.WORLD.h - u.r, u.y));
    if (RTS.tryMove && !RTS.walkableAt(G, u.x, u.y)) {
      if (!RTS.tryMove(G, u, u.x, u.y)) RTS.snapWalk(G, u);
    }
  }
}

function attackStep(G, u, t, dt, atk) {
  const p = G.players[u.owner];
  const reach = atk.range + u.r + t.r;
  const d = dist(u, t);
  if (d > reach) { if (u.kind === 'unit') moveToward(G, u, t.x, t.y, reach - 2, dt); return; }
  if (u.cd <= 0) {
    const cdMul = p.buffs.bloodlust > 0 ? 1 / 1.4 : 1;
    u.cd = atk.cd * cdMul;
    dealDamage(G, u, t, atk.dmg, u.owner);
    if (atk.range > 40) G.fx.push({ k: 'bolt', x: u.x, y: u.y, x2: t.x, y2: t.y, t: 0, d: 0.18, fac: u.fac });
    else G.fx.push({ k: 'slash', x: t.x, y: t.y, t: 0, d: 0.15, fac: u.fac });
  }
}

function unitStep(G, u, dt) {
  const d = U[u.type], p = G.players[u.owner];
  u.cd -= dt; if (u.hitT) u.hitT -= dt;
  const o = u.order;
  const atk = { dmg: d.dmg, range: d.range, cd: d.cd };
  // explicit target
  if (u.tgt) {
    const t = RTS.getE(G, u.tgt);
    if (!t || t.dead) { u.tgt = null; if (o && o.t === 'attack') u.order = null; }
    else {
      // chase leash for auto-acquired targets
      if ((!o || o.t !== 'attack') && dist(u, t) > 420) { u.tgt = null; }
      else { attackStep(G, u, t, dt, atk); return; }
    }
  }
  if (!o) {
    if (u.type !== 'worker') { u.scan -= dt; if (u.scan <= 0) { u.scan = 0.4; const t = acquire(G, u, d.range > 40 ? 240 : 200); if (t) u.tgt = t.id; } }
    return;
  }
  if (o.t === 'move') { if (moveToward(G, u, o.x, o.y, 4, dt)) u.order = null; return; }
  if (o.t === 'amove') {
    u.scan -= dt; if (u.scan <= 0) { u.scan = 0.35; const t = acquire(G, u, d.range > 40 ? 250 : 210); if (t) { u.tgt = t.id; return; } }
    if (moveToward(G, u, o.x, o.y, 6, dt)) u.order = null; return;
  }
  if (o.t === 'attack') { const t = RTS.getE(G, o.id); if (!t || t.dead) { u.order = null; return; } u.tgt = t.id; return; }
  if (o.t === 'build') {
    const b = RTS.getE(G, o.id);
    if (!b || b.dead || b.done) { u.order = null; if (b && b.done && !b.dead) autoGather(G, u); return; }
    if (moveToward(G, u, b.x, b.y, b.r + u.r + 4, dt)) {
      const bd = B[b.type];
      const inc = dt / bd.time; b.prog = Math.min(1, b.prog + inc); b.hp = Math.min(b.maxhp, b.hp + b.maxhp * 0.9 * inc);
      if (b.prog >= 1) { b.done = true; u.order = null; autoGather(G, u); }
    }
    return;
  }
  if (o.t === 'gather') {
    const n = RTS.getE(G, o.id);
    if (u.carry > 0 && (u.carryK !== (n && n.type) || o.phase === 'return')) { returnCargo(G, u, dt); return; }
    if (!n || n.amt <= 0) { const nn = nearestNode(G, u, n ? n.type : 'gold', 700); if (nn) o.id = nn.id; else u.order = null; return; }
    if (moveToward(G, u, n.x, n.y, n.r + u.r + 3, dt)) {
      o.gt = (o.gt || 0) + dt;
      const gtime = n.type === 'gold' ? 1.6 : 2.4;
      if (o.gt >= gtime) {
        o.gt = 0;
        let amt = (n.type === 'gold' ? 8 : 5) * (hasAb(G, u.owner, 'tithe') ? 1.3 : 1) * (p.ai && u.owner === 1 ? G.diff.gather : 1);
        amt = Math.min(amt, n.amt); n.amt -= amt; u.carry = amt; u.carryK = n.type; o.phase = 'return';
      }
    }
    return;
  }
}
function returnCargo(G, u, dt) {
  const drop = nearestDrop(G, u); if (!drop) return;
  if (moveToward(G, u, drop.x, drop.y, drop.r + u.r + 4, dt)) {
    const p = G.players[u.owner];
    if (u.carryK === 'gold') p.gold += u.carry; else p.ember += u.carry;
    p.stats.gathered += u.carry; u.carry = 0; u.carryK = null;
    if (u.order) u.order.phase = 'go';
  }
}
function autoGather(G, u) { const n = nearestNode(G, u, 'gold', 600); if (n) u.order = { t: 'gather', id: n.id }; }
RTS.autoGather = autoGather;

function bldStep(G, b, dt) {
  if (b.hitT) b.hitT -= dt;
  if (!b.done) return;
  const d = B[b.type], p = G.players[b.owner];
  if (d.atk) {
    b.cd -= dt;
    if (b.cd <= 0) {
      const t = acquire(G, b, d.atk.range + b.r);
      if (t) { b.cd = d.atk.cd; dealDamage(G, b, t, d.atk.dmg, b.owner); G.fx.push({ k: 'bolt', x: b.x, y: b.y - 20, x2: t.x, y2: t.y, t: 0, d: 0.2, fac: b.fac }); }
      else b.cd = 0.3;
    }
  }
  if (b.queue.length) {
    const ud = U[b.queue[0]];
    const mul = hasAb(G, b.owner, 'sunroad') ? 1.25 : 1;
    b.qt += dt * mul;
    if (b.qt >= ud.time) {
      const s = RTS.supply(G, b.owner);
      const type = b.queue.shift(); b.qt = 0;
      const ang = G.rnd() * Math.PI * 2;
      const u = spawnUnit(G, b.owner, type, b.x + Math.cos(ang) * (b.r + 18), b.y + Math.sin(ang) * (b.r + 18));
      if (RTS.snapWalk) RTS.snapWalk(G, u);
      p.stats.trained++;
      if (b.rally) {
        const rt = b.rally.id ? RTS.getE(G, b.rally.id) : null;
        if (rt && rt.kind === 'res' && type === 'worker') u.order = { t: 'gather', id: rt.id };
        else u.order = { t: type === 'worker' ? 'move' : 'amove', x: b.rally.x, y: b.rally.y };
      } else if (type === 'worker') autoGather(G, u);
      void s;
    }
  }
}

RTS.step = function (G, dt) {
  if (G.over) return;
  G.t += dt;
  if (G.pathBudget != null) G.pathBudget = 12;
  for (const p of G.players) {
    for (const k in p.cds) if (p.cds[k] > 0) p.cds[k] = Math.max(0, p.cds[k] - dt);
    for (const k in p.buffs) if (p.buffs[k] > 0) p.buffs[k] = Math.max(0, p.buffs[k] - dt);
    if (p.brain) p.brain.think(dt);
  }
  for (const e of G.ents) { if (e.dead) continue; if (e.kind === 'unit') unitStep(G, e, dt); else if (e.kind === 'bld') bldStep(G, e, dt); }
  separate(G);
  // ongoing fx damage
  for (const f of G.fx) {
    f.t += dt;
    if (f.k === 'hellfire') {
      f.tick += dt;
      while (f.tick >= 0.5) { f.tick -= 0.5; for (const e of G.ents) if ((e.kind === 'unit' || e.kind === 'bld') && !e.dead && e.owner !== f.owner && e.owner >= 0 && Math.hypot(e.x - f.x, e.y - f.y) < f.r + e.r * 0.5) dealDamage(G, null, e, 15 + (e.armor || 0), f.owner); }
    }
  }
  G.fx = G.fx.filter(f => f.t < f.d);
  // cleanup
  // Exhausted resource nodes stay in the world (empty rock / cold pit) so players can see they were mined out.
  if (G.ents.some(e => e.dead)) {
    G.ents = G.ents.filter(e => {
      const gone = e.dead;
      if (gone) {
        if (e.kind === 'bld' && RTS.stampBuilding) RTS.stampBuilding(G, e, false);
        G.byId.delete(e.id);
      }
      return !gone;
    });
  }
  if (G.pathStats && RTS.walkableAt) {
    for (const e of G.ents) if (e.kind === 'unit' && !e.dead && !RTS.walkableAt(G, e.x, e.y)) G.pathStats.blockedHits++;
  }
  // win / lose: lose your keep and you lose
  for (const p of G.players) if (!RTS.getE(G, p.keepId)) { G.over = { winner: 1 - p.id, loser: p.id, t: G.t }; break; }
};
})();
