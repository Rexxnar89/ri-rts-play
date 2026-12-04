// HUD: top bar, minimap, selection panel, command card, ability buttons, tooltips, messages.
'use strict';
(function () {
const RTS = window.RTS, U = RTS.UNITS, B = RTS.BUILDINGS, IMG = RTS.IMG;
const rr = (...a) => RTS.rr(...a);
function fmtTime(t) { const m = Math.floor(t / 60), s = Math.floor(t % 60); return m + ':' + String(s).padStart(2, '0'); }
function costText(c) { return c.g + 'g' + (c.e ? ' ' + c.e + 'e' : ''); }

RTS.commandsFor = function (G, V) {
  const sel = [...V.sel].map(id => RTS.getE(G, id)).filter(e => e && e.owner === 0);
  const p = G.players[0], cmds = [];
  if (!sel.length) return cmds;
  const units = sel.filter(e => e.kind === 'unit');
  if (units.length) {
    if (units.some(u => u.type === 'worker')) {
      for (const t of RTS.BUILD_ORDER) {
        const d = B[t], lock = d.req && !RTS.hasBuilding(G, 0, d.req);
        cmds.push({ key: d.key, label: d.names[p.fac], sub: costText(d.cost), img: `bld_${p.fac}_${t}`, disabled: lock,
          tip: `${d.names[p.fac]} — ${costText(d.cost)}. ${d.desc}${lock ? ' (Needs ' + B[d.req].names[p.fac] + ')' : ''}`,
          fn: () => { if (lock) return V.say('Needs a ' + B[d.req].names[p.fac]); if (!RTS.canAfford(p, d.cost)) return V.say('Not enough ' + (p.gold < d.cost.g ? 'gold' : 'ember')); V.place = t; V.targeting = null; V.amove = false; } });
      }
    }
    cmds.push({ key: 'A', label: 'Attack-move', sub: 'then click', tip: 'Move and fight anything on the way (A, then left-click).', fn: () => { V.amove = true; V.place = null; V.targeting = null; } });
    cmds.push({ key: 'S', label: 'Stop', sub: '', tip: 'Stop current orders (S).', fn: () => RTS.command(G, units, { t: 'stop' }) });
    return cmds;
  }
  const b = sel[0];
  if (b.kind === 'bld' && b.done) {
    for (const t of B[b.type].trains) {
      const d = U[t];
      cmds.push({ key: d.key, label: d.names[p.fac], sub: costText(d.cost) + ' · ' + d.sup + ' sup', img: d.img[p.fac],
        tip: `${d.names[p.fac]} — ${costText(d.cost)}, ${d.sup} supply. ${d.desc}`,
        fn: () => { const err = RTS.train(G, b, t); if (err) V.say(err); } });
    }
    if (B[b.type].trains.length) cmds.push({ key: 'X', label: 'Cancel', sub: 'last in queue', tip: 'Cancel the last unit in the queue (refund) (X).', fn: () => RTS.cancelTrain(G, b) });
  }
  return cmds;
};

RTS.drawHUD = function (ctx, G, V) {
  const W = ctx.canvas.width, H = ctx.canvas.height, p = G.players[0], hy = H - RTS.HUD_H;
  V.buttons = [];
  // ---- top bar
  const tg = ctx.createLinearGradient(0, 0, 0, RTS.TOP_H); tg.addColorStop(0, 'rgba(20,16,14,0.95)'); tg.addColorStop(1, 'rgba(20,16,14,0.75)');
  ctx.fillStyle = tg; ctx.fillRect(0, 0, W, RTS.TOP_H);
  RTS.drawBanner(ctx, p.banner, 10, 2, 20, 30, p.fac);
  ctx.font = 'bold 15px Georgia, serif'; ctx.fillStyle = '#f3e6c8'; ctx.textBaseline = 'middle';
  ctx.fillText(p.name, 38, 18);
  const nw = ctx.measureText(p.name).width;
  ctx.font = '12px Georgia, serif'; ctx.fillStyle = '#b9a882'; ctx.fillText(RTS.FACTIONS[p.fac].name, 46 + nw, 19);
  const s = RTS.supply(G, 0);
  const res = [['#f2c94c', 'Gold', Math.floor(p.gold)], ['#ff9a40', 'Ember', Math.floor(p.ember)], [s.used >= s.cap ? '#ff6a4a' : '#cfe3ff', 'Supply', s.used + ' / ' + s.cap]];
  let x = Math.max(300, W / 2 - 200);
  ctx.font = 'bold 14px system-ui, sans-serif';
  for (const [c, n, v] of res) { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, 18, 6, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#eee'; ctx.fillText(n + '  ' + v, x + 12, 18); x += 140; }
  ctx.textAlign = 'right'; ctx.font = '13px system-ui, sans-serif'; ctx.fillStyle = '#d8ccb0';
  ctx.fillText(`${fmtTime(G.t)}   ·   vs ${G.players[1].name} (${G.diffName})   ·   F1 help   ·   P pause`, W - 118, 18);
  ctx.textAlign = 'left';
  // zoom buttons
  const z = V.zoom || 1;
  const zb = (bx, label, tip, fn) => {
    RTS.rr(ctx, bx, 6, 24, 24, 5); ctx.fillStyle = '#2e251d'; ctx.fill(); ctx.strokeStyle = '#6e5634'; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = '#ffe9a8'; ctx.font = 'bold 16px system-ui'; ctx.textAlign = 'center'; ctx.fillText(label, bx + 12, 19); ctx.textAlign = 'left';
    V.buttons.push({ x: bx, y: 6, w: 24, h: 24, tip, fn });
  };
  zb(W - 110, '−', 'Zoom out (− or mouse wheel)', () => V.zoomStep && V.zoomStep(-1));
  RTS.rr(ctx, W - 84, 6, 46, 24, 5); ctx.fillStyle = '#2e251d'; ctx.fill(); ctx.strokeStyle = '#6e5634'; ctx.stroke();
  ctx.fillStyle = '#f3e6c8'; ctx.font = 'bold 12px system-ui'; ctx.textAlign = 'center'; ctx.fillText(Math.round(z * 100) + '%', W - 61, 22); ctx.textAlign = 'left';
  V.buttons.push({ x: W - 84, y: 6, w: 46, h: 24, tip: 'Click to reset zoom to 100%', fn: () => V.setZoom && V.setZoom(1) });
  zb(W - 36, '+', 'Zoom in (+ or mouse wheel)', () => V.zoomStep && V.zoomStep(1));

  // ---- bottom panel
  const pg = ctx.createLinearGradient(0, hy, 0, H); pg.addColorStop(0, '#2a221c'); pg.addColorStop(1, '#15110e');
  ctx.fillStyle = pg; ctx.fillRect(0, hy, W, RTS.HUD_H);
  ctx.strokeStyle = p.fac === 'rad' ? '#b08a3a' : '#7a2a18'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, hy + 1); ctx.lineTo(W, hy + 1); ctx.stroke();

  // minimap
  const mm = V.mm = { x: 10, y: hy + 10, w: Math.round((RTS.HUD_H - 20) * RTS.WORLD.w / RTS.WORLD.h), h: RTS.HUD_H - 20 };
  const sx = mm.w / RTS.WORLD.w, sy = mm.h / RTS.WORLD.h;
  if (IMG.map_border.complete) ctx.drawImage(IMG.map_border, mm.x, mm.y, mm.w, mm.h);
  ctx.strokeStyle = '#000'; ctx.strokeRect(mm.x - 0.5, mm.y - 0.5, mm.w + 1, mm.h + 1);
  for (const e of G.ents) {
    const c = e.kind === 'res' ? (e.type === 'gold' ? '#f2c94c' : '#ff9a40') : e.owner === 0 ? '#7dff8a' : '#ff4a3a';
    const r = e.kind === 'bld' ? 3 : e.kind === 'res' ? 1.8 : 1.4;
    ctx.fillStyle = c; ctx.fillRect(mm.x + e.x * sx - r, mm.y + e.y * sy - r, r * 2, r * 2);
  }
  ctx.save(); ctx.beginPath(); ctx.rect(mm.x, mm.y, mm.w, mm.h); ctx.clip();
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 1; ctx.strokeRect(mm.x + V.cam.x * sx, mm.y + V.cam.y * sy, (W / z) * sx, ((H - RTS.HUD_H) / z) * sy);
  ctx.restore();
  const ua = p.underAttack; if (ua && G.t - ua.t < 3) { ctx.strokeStyle = `rgba(255,60,40,${1 - (G.t - ua.t) / 3})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(mm.x + ua.x * sx, mm.y + ua.y * sy, 6 + (G.t * 12 % 8), 0, Math.PI * 2); ctx.stroke(); }

  // command card area
  const cardW = 4 * 98 + 6, cx0 = W - cardW - 10;
  // ability buttons (always shown)
  const abY = hy + 8;
  p.abilities.forEach((id, i) => {
    const a = RTS.abilityDef(p.fac, id), key = i === 0 ? 'Q' : 'E', bx = cx0 + i * (cardW / 2), bw = cardW / 2 - 4;
    const cd = p.cds[id] || 0, active = V.targeting === id;
    rr(ctx, bx, abY, bw, 38, 6); ctx.fillStyle = active ? '#5a4a1e' : a.kind === 'passive' ? '#2c2a25' : '#3a2e22'; ctx.fill();
    ctx.strokeStyle = a.kind === 'passive' ? '#6a6250' : (p.fac === 'rad' ? '#d9b45a' : '#e2552b'); ctx.lineWidth = 1.5; ctx.stroke();
    if (cd > 0) { ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(bx, abY, bw * (cd / a.cd), 38); }
    ctx.fillStyle = '#f3e6c8'; ctx.font = 'bold 13px Georgia, serif'; ctx.fillText(a.name, bx + 30, abY + 14);
    ctx.font = '11px system-ui, sans-serif'; ctx.fillStyle = '#b9a882';
    ctx.fillText(a.kind === 'passive' ? 'Passive kingdom trait' : cd > 0 ? `Ready in ${Math.ceil(cd)} s` : 'Ready', bx + 30, abY + 29);
    ctx.fillStyle = '#000'; rr(ctx, bx + 5, abY + 8, 20, 22, 4); ctx.fill(); ctx.fillStyle = '#ffe9a8'; ctx.font = 'bold 13px system-ui'; ctx.fillText(key, bx + 10, abY + 20);
    V.buttons.push({ x: bx, y: abY, w: bw, h: 38, tip: `${a.name} (${key}) — ${a.desc}${a.cd ? ' Cooldown ' + a.cd + ' s.' : ''}`, fn: () => V.useAbility(i) });
  });
  const cmds = V.cmds = RTS.commandsFor(G, V);
  cmds.forEach((c, i) => {
    const col = i % 4, row = Math.floor(i / 4), bx = cx0 + col * 98, by = hy + 54 + row * 58;
    rr(ctx, bx, by, 94, 54, 6); ctx.fillStyle = c.disabled ? '#211d19' : '#3a2f25'; ctx.fill(); ctx.strokeStyle = '#7a6440'; ctx.lineWidth = 1; ctx.stroke();
    if (c.img && IMG[c.img] && IMG[c.img].complete) { ctx.save(); rr(ctx, bx + 3, by + 3, 32, 48, 4); ctx.clip(); const im = IMG[c.img]; const isU = c.img.startsWith('unit'); ctx.globalAlpha = c.disabled ? 0.4 : 1; ctx.drawImage(im, isU ? 10 : im.width * 0.25, 0, isU ? 108 : im.width * 0.5, im.height, bx + 3, by + 3, 32, 48); ctx.restore(); }
    const tx = c.img ? bx + 39 : bx + 8;
    ctx.fillStyle = c.disabled ? '#77705f' : '#f3e6c8'; ctx.font = 'bold 11px system-ui, sans-serif';
    wrap(ctx, c.label, tx, by + 15, bx + 92 - tx, 12, 2);
    ctx.fillStyle = '#b9a882'; ctx.font = '10px system-ui, sans-serif'; ctx.fillText(c.sub, tx, by + 44);
    ctx.fillStyle = '#ffe9a8'; ctx.font = 'bold 11px system-ui'; ctx.fillText(c.key, bx + 82, by + 44);
    V.buttons.push({ x: bx, y: by, w: 94, h: 54, tip: c.tip + ` [${c.key}]`, fn: c.fn });
  });

  // selection panel
  const px = mm.x + mm.w + 14, pw = cx0 - px - 14, py = hy + 10, ph = RTS.HUD_H - 20;
  rr(ctx, px, py, pw, ph, 8); ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fill();
  const sel = [...V.sel].map(id => RTS.getE(G, id)).filter(Boolean);
  if (sel.length === 1) drawSingle(ctx, G, sel[0], px, py, pw, ph);
  else if (sel.length > 1) {
    const per = Math.max(1, Math.floor((pw - 10) / 44)), cell = 44;
    sel.slice(0, per * 3).forEach((e, i) => {
      const bx = px + 8 + (i % per) * cell, by = py + 8 + Math.floor(i / per) * 50;
      const img = e.kind === 'unit' ? IMG[U[e.type].img[e.fac]] : IMG[`bld_${e.fac}_${e.type}`];
      ctx.save(); rr(ctx, bx, by, 40, 40, 5); ctx.clip(); if (img && img.complete) { if (e.kind === 'unit') ctx.drawImage(img, 22, 4, 84, 84, bx, by, 40, 40); else ctx.drawImage(img, bx, by, 40, 40); } ctx.restore();
      RTS.bar(ctx, bx, by + 42, 40, 4, e.hp / e.maxhp, e.hp / e.maxhp > 0.5 ? '#6fdc6f' : '#e0522f');
      V.buttons.push({ x: bx, y: by, w: 40, h: 46, tip: (e.kind === 'unit' ? U[e.type].names[e.fac] : B[e.type].names[e.fac]) + ' (click to select only this)', fn: () => { V.sel = new Set([e.id]); } });
    });
    if (sel.length > per * 3) { ctx.fillStyle = '#ccc'; ctx.font = '12px system-ui'; ctx.fillText('+' + (sel.length - per * 3) + ' more', px + pw - 70, py + ph - 10); }
  } else {
    ctx.fillStyle = '#9d8f74'; ctx.font = 'italic 13px Georgia, serif';
    wrap(ctx, 'Left-click or drag to select. Right-click to move, gather, build or attack. Workers build from the command card. Destroy the enemy keep to win; lose yours and you lose.', px + 14, py + 22, pw - 28, 18, 6);
  }

  // message + alerts
  const msg = V.msg && performance.now() - V.msg.at < 2600 ? V.msg.text : (ua && G.t - ua.t < 2.5 && !onScreen(V, ua, W, H) ? 'Your kingdom is under attack! (minimap)' : null);
  if (msg) { ctx.font = 'bold 15px Georgia, serif'; const mw = ctx.measureText(msg).width + 30; rr(ctx, W / 2 - mw / 2, hy - 42, mw, 30, 8); ctx.fillStyle = 'rgba(20,14,10,0.85)'; ctx.fill(); ctx.fillStyle = '#ffd98a'; ctx.textAlign = 'center'; ctx.fillText(msg, W / 2, hy - 27); ctx.textAlign = 'left'; }
  // mode hint
  const hint = V.place ? `Placing ${B[V.place].names[p.fac]} — left-click to place, right-click / Esc to cancel` : V.targeting ? `${RTS.abilityDef(p.fac, V.targeting).name} — left-click a spot, right-click / Esc to cancel` : V.amove ? 'Attack-move — left-click a spot or enemy, right-click / Esc to cancel' : null;
  if (hint) { ctx.font = '13px system-ui'; ctx.fillStyle = 'rgba(0,0,0,0.6)'; const hw = ctx.measureText(hint).width + 20; ctx.fillRect(W / 2 - hw / 2, RTS.TOP_H + 8, hw, 24); ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.fillText(hint, W / 2, RTS.TOP_H + 20); ctx.textAlign = 'left'; }
  // tooltip
  const hb = V.buttons.find(b => V.mouse.x >= b.x && V.mouse.x <= b.x + b.w && V.mouse.y >= b.y && V.mouse.y <= b.y + b.h);
  if (hb && hb.tip) { ctx.font = '12px system-ui'; const lines = splitLines(ctx, hb.tip, 300); const th = lines.length * 16 + 10; const tx = Math.min(W - 320, V.mouse.x + 10), ty = V.mouse.y - th - 10; rr(ctx, tx, ty, 310, th, 6); ctx.fillStyle = 'rgba(10,8,6,0.95)'; ctx.fill(); ctx.strokeStyle = '#7a6440'; ctx.stroke(); ctx.fillStyle = '#f3e6c8'; lines.forEach((l, i) => ctx.fillText(l, tx + 8, ty + 14 + i * 16)); }
  if (V.paused && !V.quietPause) { ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(0, 0, W, hy); ctx.fillStyle = '#ffe9a8'; ctx.font = 'bold 34px Georgia, serif'; ctx.textAlign = 'center'; ctx.fillText('Paused — press P', W / 2, hy / 2); ctx.textAlign = 'left'; }
};
function onScreen(V, pt, W, H) { const z = V.zoom || 1; return pt.x > V.cam.x && pt.x < V.cam.x + W / z && pt.y > V.cam.y && pt.y < V.cam.y + (H - RTS.HUD_H) / z; }
function splitLines(ctx, text, maxW) { const words = text.split(' '), lines = []; let l = ''; for (const w of words) { const t = l ? l + ' ' + w : w; if (ctx.measureText(t).width > maxW && l) { lines.push(l); l = w; } else l = t; } if (l) lines.push(l); return lines; }
function wrap(ctx, text, x, y, maxW, lh, maxLines) { splitLines(ctx, text, maxW).slice(0, maxLines).forEach((l, i) => ctx.fillText(l, x, y + i * lh)); }
function drawSingle(ctx, G, e, px, py, pw, ph) {
  const p = G.players[e.owner] || null;
  if (e.kind === 'res') { ctx.fillStyle = '#f3e6c8'; ctx.font = 'bold 16px Georgia'; ctx.fillText(e.type === 'gold' ? 'Gold vein' : 'Ember shrine', px + 14, py + 24); ctx.font = '13px system-ui'; ctx.fillStyle = '#ccc'; ctx.fillText(e.amt <= 0 ? 'Exhausted — nothing left to gather.' : `${Math.floor(e.amt)} left. Right-click with workers to gather.`, px + 14, py + 46); return; }
  const isU = e.kind === 'unit', img = isU ? IMG[U[e.type].img[e.fac]] : IMG[`bld_${e.fac}_${e.type}`];
  const iw = isU ? 96 : 150, ih = isU ? 129 : 100;
  ctx.save(); rr(ctx, px + 10, py + 10, iw, Math.min(ih, ph - 20), 6); ctx.clip(); if (img && img.complete) ctx.drawImage(img, px + 10, py + 10, iw, ih); ctx.restore();
  const tx = px + iw + 24;
  const name = isU ? U[e.type].names[e.fac] : B[e.type].names[e.fac];
  ctx.fillStyle = '#f3e6c8'; ctx.font = 'bold 17px Georgia, serif'; ctx.fillText(name, tx, py + 24);
  ctx.font = '12px system-ui'; ctx.fillStyle = e.owner === 0 ? '#9fe39f' : '#ff9d8a'; ctx.fillText(p ? p.name + ' · ' + RTS.FACTIONS[e.fac].name : '', tx, py + 42);
  RTS.bar(ctx, tx, py + 52, 220, 9, e.hp / e.maxhp, e.hp / e.maxhp > 0.5 ? '#6fdc6f' : '#e0522f');
  ctx.fillStyle = '#ddd'; ctx.fillText(`${Math.ceil(e.hp)} / ${Math.ceil(e.maxhp)}`, tx + 228, py + 61);
  ctx.fillStyle = '#c9bb9a';
  if (isU) {
    const d = U[e.type];
    ctx.fillText(`Damage ${d.dmg} · Range ${d.range > 40 ? d.range : 'melee'} · Armor ${e.armor} · Speed ${d.spd}`, tx, py + 82);
    const o = e.order, st = e.tgt ? 'Fighting' : !o ? 'Idle' : o.t === 'gather' ? (e.carry ? 'Carrying ' + Math.floor(e.carry) + ' ' + e.carryK : 'Gathering') : o.t === 'build' ? 'Building' : o.t === 'amove' ? 'Attack-moving' : 'Moving';
    ctx.fillText('Status: ' + st, tx, py + 100);
    ctx.fillStyle = '#9d8f74'; ctx.font = 'italic 12px Georgia'; ctx.fillText(d.desc, tx, py + 120);
  } else {
    const d = B[e.type];
    if (!e.done) ctx.fillText(`Under construction: ${Math.floor(e.prog * 100)}% (needs a worker)`, tx, py + 82);
    else {
      ctx.fillText(`Armor ${e.armor}${d.sup ? ' · +' + d.sup + ' supply' : ''}${d.atk ? ' · Attack ' + d.atk.dmg + ', range ' + d.atk.range : ''}`, tx, py + 82);
      if (e.queue.length) {
        ctx.fillText('Training:', tx, py + 102);
        e.queue.forEach((q, i) => { const im = IMG[U[q].img[e.fac]]; const bx = tx + 60 + i * 38; ctx.save(); rr(ctx, bx, py + 88, 32, 32, 4); ctx.clip(); if (im.complete) ctx.drawImage(im, 22, 4, 84, 84, bx, py + 88, 32, 32); ctx.restore(); if (!i) RTS.bar(ctx, bx, py + 122, 32, 4, e.qt / U[q].time, '#9bd1ff'); });
      } else if (d.trains.length && e.owner === 0) { ctx.fillStyle = '#9d8f74'; ctx.font = 'italic 12px Georgia'; ctx.fillText('Right-click the map to set a rally point.', tx, py + 102); }
    }
  }
}
})();
