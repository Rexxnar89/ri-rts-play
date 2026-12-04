// Canvas renderer: painterly map, building cards, unit tokens, banners, fx, HUD.
'use strict';
(function () {
const RTS = window.RTS, U = RTS.UNITS, B = RTS.BUILDINGS;
const IMG = RTS.IMG = {};
RTS.NODE_STAGES = ['full', 'high', 'half', 'low', 'empty'];
RTS.nodeStage = function (n) {
  const max = RTS.NODE_AMT[n.type] || 1, f = n.amt / max;
  if (n.amt <= 0 || f <= 0) return 'empty';
  if (f >= 0.75) return 'full';
  if (f >= 0.50) return 'high';
  if (f >= 0.25) return 'half';
  return 'low';
};
RTS.NODE_SCALE = { full: 1, high: 0.94, half: 0.84, low: 0.72, empty: 0.62 };

RTS.loadImages = function (done) {
  const names = ['map_border', 'title_rad', 'title_inf'];
  for (const f of ['rad', 'inf']) { for (const b of Object.keys(B)) names.push(`bld_${f}_${b}`); }
  for (const t of Object.keys(U)) for (const f of ['rad', 'inf']) names.push(U[t].img[f]);
  const pngs = [];
  for (const typ of ['gold', 'ember']) for (let v = 0; v < 3; v++) for (const st of RTS.NODE_STAGES) pngs.push(`nodes/${typ}_${v}_${st}`);
  let left = names.length + pngs.length;
  const tick = () => { if (--left === 0) done(); };
  for (const n of names) { const im = new Image(); im.onload = im.onerror = tick; im.src = `assets/${n}.jpg`; IMG[n] = im; }
  for (const n of pngs) { const im = new Image(); im.onload = im.onerror = tick; im.src = `assets/${n}.png`; IMG[n] = im; }
};
RTS.HUD_H = 176; RTS.TOP_H = 36;

function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
RTS.rr = rr;

function drawNode(ctx, n, t, V) {
  const st = RTS.nodeStage(n), sc = RTS.NODE_SCALE[st], v = n.variant || 0;
  const img = IMG[`nodes/${n.type}_${v}_${st}`];
  const base = n.type === 'gold' ? 90 : 80;
  const w = base * sc, h = w;
  const z = (V && V.zoom) || 1;
  const hover = V && Math.hypot((V.mouseW.x || 0) - n.x, (V.mouseW.y || 0) - n.y) < n.r + 14;
  const sel = V && V.sel && V.sel.has(n.id);
  ctx.save();
  ctx.translate(n.x, n.y);
  // soft excavated pit under the node — grows and darkens as it's mined, no UI-like ring
  const dug = { full: 0.08, high: 0.36, half: 0.66, low: 0.88, empty: 1 }[st];
  const rad = n.r * (1.55 + 0.7 * dug);
  const pit = ctx.createRadialGradient(0, 8, 2, 1, 10, rad);
  pit.addColorStop(0, `rgba(6, 4, 3, ${0.12 + 0.62 * dug})`);
  pit.addColorStop(0.45, `rgba(16, 11, 8, ${0.10 + 0.38 * dug})`);
  pit.addColorStop(1, 'rgba(16, 11, 8, 0)');
  ctx.fillStyle = pit;
  ctx.beginPath(); ctx.ellipse(1, 10, rad, rad * 0.58, 0, 0, Math.PI * 2); ctx.fill();
  // ember under-glow (dims with stage, pulses)
  if (n.type === 'ember' && st !== 'empty') {
    const pulse = 0.58 + 0.42 * Math.sin(t * 2.6 + n.id * 0.7);
    const gm = { full: 1, high: 0.75, half: 0.45, low: 0.18 }[st] * pulse;
    const rad = n.r * 2.15 * sc;
    const g = ctx.createRadialGradient(0, 2, 2, 0, 2, rad);
    g.addColorStop(0, `rgba(255,196,110,${0.55 * gm})`);
    g.addColorStop(0.45, `rgba(255,120,40,${0.28 * gm})`);
    g.addColorStop(1, 'rgba(200,70,20,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 2, rad, 0, Math.PI * 2); ctx.fill();
  }
  if (img && img.complete && img.naturalWidth) ctx.drawImage(img, -w / 2, -h * 0.62, w, h);
  else { // fallback if a sprite failed to load
    ctx.fillStyle = n.type === 'gold' ? '#c6963a' : '#c06020';
    ctx.beginPath(); ctx.ellipse(0, 0, n.r * sc, n.r * 0.7 * sc, 0, 0, Math.PI * 2); ctx.fill();
  }
  // gold glint — a short spark that travels across the outcrop
  if (n.type === 'gold' && st !== 'empty') {
    const ph = (t * 0.85 + n.id * 1.3) % 3.2;
    if (ph < 0.55) {
      const k = ph / 0.55, a = (1 - Math.abs(k - 0.5) * 2) * { full: 0.7, high: 0.55, half: 0.4, low: 0.22 }[st];
      ctx.save();
      ctx.globalAlpha = a;
      ctx.fillStyle = 'rgba(255,230,160,0.95)';
      const x = -14 * sc + k * 28 * sc, y = -8 * sc + Math.sin(k * 3) * 5 * sc;
      ctx.rotate(-0.4); ctx.beginPath(); ctx.ellipse(x, y, 6 * sc, 1.8 * sc, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
  }
  // hover / selected outline (constant screen width at every zoom)
  if (hover || sel) {
    ctx.strokeStyle = n.type === 'gold' ? 'rgba(232, 200, 114, 0.95)' : 'rgba(255, 168, 80, 0.95)';
    ctx.lineWidth = (sel ? 3 : 2.2) / z;
    ctx.beginPath(); ctx.ellipse(0, 2, n.r * 1.25 * sc, n.r * 0.82 * sc, 0, 0, Math.PI * 2); ctx.stroke();
  }
  // hover amount bar — fixed screen size so it's readable at any zoom
  if (hover) {
    const bw = 42 / z, bh = 5 / z, bx = -bw / 2, by = -n.r * sc - 14 / z;
    const frac = Math.max(0, n.amt / (RTS.NODE_AMT[n.type] || 1));
    ctx.fillStyle = 'rgba(10,8,6,0.85)'; ctx.fillRect(bx - 1 / z, by - 1 / z, bw + 2 / z, bh + 2 / z);
    ctx.fillStyle = n.type === 'gold' ? '#c6963a' : '#d07028';
    ctx.fillRect(bx, by, bw * frac, bh);
    ctx.strokeStyle = 'rgba(240,220,170,0.8)'; ctx.lineWidth = 1 / z; ctx.strokeRect(bx, by, bw, bh);
    ctx.font = `bold ${Math.max(10, 12 / z)}px system-ui, sans-serif`;
    ctx.fillStyle = '#ffe9a8'; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
    const label = n.amt <= 0 ? 'Exhausted' : (st === 'full' ? 'Rich' : st === 'high' ? 'Steady' : st === 'half' ? 'Half gone' : 'Nearly gone');
    ctx.fillText(label, 0, by - 2 / z);
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  }
  ctx.restore();
}

function drawBuilding(ctx, G, b, sel) {
  const d = B[b.type], p = G.players[b.owner], img = IMG[`bld_${b.fac}_${b.type}`];
  const w = d.w, h = d.h, x = b.x - w / 2, y = b.y - h / 2 - 8;
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.beginPath(); ctx.ellipse(b.x + 4, b.y + h / 2 - 6, w * 0.55, h * 0.22, 0, 0, Math.PI * 2); ctx.fill();
  if (!b.done) ctx.globalAlpha = 0.45 + 0.4 * b.prog;
  rr(ctx, x, y, w, h, b.fac === 'rad' ? 14 : 4); ctx.save(); ctx.clip();
  if (img && img.complete && img.naturalWidth) ctx.drawImage(img, x, y, w, h); else { ctx.fillStyle = '#555'; ctx.fillRect(x, y, w, h); }
  if (b.hitT > 0) { ctx.fillStyle = 'rgba(255,60,30,0.25)'; ctx.fillRect(x, y, w, h); }
  ctx.restore();
  ctx.globalAlpha = 1;
  ctx.lineWidth = sel ? 3 : 2; ctx.strokeStyle = sel ? '#7dff8a' : p.banner.field; rr(ctx, x, y, w, h, b.fac === 'rad' ? 14 : 4); ctx.stroke();
  ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(0,0,0,0.7)'; rr(ctx, x - 1.5, y - 1.5, w + 3, h + 3, b.fac === 'rad' ? 15 : 5); ctx.stroke();
  // banner on a pole
  const bw = b.type === 'keep' ? 26 : 16, bh = bw * 1.5, px = x + w - 6, py = y - bh * 0.7;
  ctx.strokeStyle = '#2b2118'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(px, y + 10); ctx.lineTo(px, py - 4); ctx.stroke();
  RTS.drawBanner(ctx, p.banner, px + 1, py, bw, bh, b.fac);
  if (!b.done) { bar(ctx, x + 6, y + h - 10, w - 12, 6, b.prog, '#e8c46a'); }
  if (b.done && (sel || b.hp < b.maxhp)) bar(ctx, x + 6, y - 9, w - 12, 5, b.hp / b.maxhp, hpCol(b.hp / b.maxhp));
  if (b.queue.length && b.done) bar(ctx, x + 6, y + h - 10, w - 12, 5, b.qt / U[b.queue[0]].time, '#9bd1ff');
  ctx.restore();
}
function hpCol(f) { return f > 0.6 ? '#6fdc6f' : f > 0.3 ? '#e6c84a' : '#e0522f'; }
function bar(ctx, x, y, w, h, f, col) { ctx.fillStyle = 'rgba(0,0,0,0.7)'; ctx.fillRect(x - 1, y - 1, w + 2, h + 2); ctx.fillStyle = col; ctx.fillRect(x, y, w * Math.max(0, Math.min(1, f)), h); }
RTS.bar = bar;

function drawUnit(ctx, G, u, sel) {
  const p = G.players[u.owner], img = IMG[U[u.type].img[u.fac]], r = u.r + 3;
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.beginPath(); ctx.ellipse(u.x + 2, u.y + r * 0.8, r * 0.95, r * 0.4, 0, 0, Math.PI * 2); ctx.fill();
  if (sel) { ctx.strokeStyle = '#7dff8a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(u.x, u.y + r * 0.7, r * 1.25, r * 0.55, 0, 0, Math.PI * 2); ctx.stroke(); }
  ctx.beginPath(); ctx.arc(u.x, u.y, r, 0, Math.PI * 2); ctx.save(); ctx.clip();
  if (img && img.complete && img.naturalWidth) ctx.drawImage(img, 22, 4, 84, 84, u.x - r, u.y - r, r * 2, r * 2);
  if (u.hitT > 0) { ctx.fillStyle = 'rgba(255,40,20,0.35)'; ctx.fillRect(u.x - r, u.y - r, r * 2, r * 2); }
  ctx.restore();
  ctx.lineWidth = 3; ctx.strokeStyle = p.banner.field; ctx.beginPath(); ctx.arc(u.x, u.y, r, 0, Math.PI * 2); ctx.stroke();
  ctx.lineWidth = 1.2; ctx.strokeStyle = p.banner.charge; ctx.beginPath(); ctx.arc(u.x, u.y, r + 2, 0, Math.PI * 2); ctx.stroke();
  if (p.buffs.bloodlust > 0) { ctx.strokeStyle = 'rgba(255,60,20,0.8)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(u.x, u.y, r + 5, 0, Math.PI * 2); ctx.stroke(); }
  if (u.carry > 0) { ctx.fillStyle = u.carryK === 'gold' ? '#f2c94c' : '#ff9a40'; ctx.beginPath(); ctx.arc(u.x + r * 0.7, u.y - r * 0.7, 4, 0, Math.PI * 2); ctx.fill(); }
  if (sel || u.hp < u.maxhp) bar(ctx, u.x - r, u.y - r - 8, r * 2, 4, u.hp / u.maxhp, hpCol(u.hp / u.maxhp));
  ctx.restore();
}

function drawFx(ctx, G, f) {
  const k = f.t / f.d;
  ctx.save();
  if (f.k === 'bolt') { ctx.strokeStyle = f.fac === 'rad' ? `rgba(255,240,180,${1 - k})` : `rgba(255,110,40,${1 - k})`; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(f.x, f.y); ctx.lineTo(f.x + (f.x2 - f.x) * Math.min(1, k * 2.5), f.y + (f.y2 - f.y) * Math.min(1, k * 2.5)); ctx.stroke(); }
  else if (f.k === 'slash') { ctx.strokeStyle = `rgba(255,255,255,${1 - k})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(f.x, f.y, 10 + k * 8, -1, 0.6); ctx.stroke(); }
  else if (f.k === 'death') { ctx.fillStyle = f.fac === 'rad' ? `rgba(255,235,180,${0.6 * (1 - k)})` : `rgba(90,20,10,${0.7 * (1 - k)})`; ctx.beginPath(); ctx.arc(f.x, f.y, f.r * (f.bld ? 1.5 : 1) * (1 + k), 0, Math.PI * 2); ctx.fill(); }
  else if (f.k === 'beacon' || f.k === 'smite') {
    const g = ctx.createRadialGradient(f.x, f.y, 4, f.x, f.y, f.r);
    const c = f.k === 'beacon' ? '180,255,190' : '255,245,200';
    g.addColorStop(0, `rgba(${c},${0.85 * (1 - k)})`); g.addColorStop(1, `rgba(${c},0)`);
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2); ctx.fill();
    if (f.k === 'smite') { ctx.strokeStyle = `rgba(255,250,220,${1 - k})`; ctx.lineWidth = 8 * (1 - k); ctx.beginPath(); ctx.moveTo(f.x, f.y - 600); ctx.lineTo(f.x, f.y); ctx.stroke(); }
  } else if (f.k === 'hellfire') {
    const g = ctx.createRadialGradient(f.x, f.y, 4, f.x, f.y, f.r);
    g.addColorStop(0, 'rgba(255,170,60,0.55)'); g.addColorStop(0.7, 'rgba(200,40,10,0.35)'); g.addColorStop(1, 'rgba(120,10,0,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2); ctx.fill();
    for (let i = 0; i < 6; i++) { const a = (G.t * 3 + i) * 2.4, rr2 = (i * 37 % f.r); ctx.fillStyle = 'rgba(255,200,90,0.8)'; ctx.beginPath(); ctx.arc(f.x + Math.cos(a) * rr2, f.y + Math.sin(a) * rr2, 4, 0, Math.PI * 2); ctx.fill(); }
  }
  ctx.restore();
}

function drawTerrain(ctx, G, cam, vw, vh) {
  const t = RTS.TERR, c = t.cell, cols = t.cols, rows = t.rows;
  const x0 = Math.max(0, cam.x / c | 0), y0 = Math.max(0, cam.y / c | 0);
  const x1 = Math.min(cols - 1, (cam.x + vw) / c | 0), y1 = Math.min(rows - 1, (cam.y + vh) / c | 0);
  const colours = RTS.COLOURS_TERR || {};
  for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) {
    const id = (G.tgrid || t.grid)[cy * cols + cx];
    const name = t.types[id];
    ctx.fillStyle = colours[name] || 'rgba(255,255,255,0.15)';
    ctx.fillRect(cx * c, cy * c, c, c);
    if (G.blocked && G.blocked[cy * cols + cx]) { ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(cx * c, cy * c, c, c); }
  }
  ctx.strokeStyle = 'rgba(0,0,0,0.2)'; ctx.lineWidth = 1;
  if (vw / c < 80) {
    ctx.beginPath();
    for (let cx = x0; cx <= x1 + 1; cx++) { ctx.moveTo(cx * c, y0 * c); ctx.lineTo(cx * c, (y1 + 1) * c); }
    for (let cy = y0; cy <= y1 + 1; cy++) { ctx.moveTo(x0 * c, cy * c); ctx.lineTo((x1 + 1) * c, cy * c); }
    ctx.stroke();
  }
}

RTS.render = function (ctx, G, V) {
  const W = ctx.canvas.width, H = ctx.canvas.height, cam = V.cam;
  const viewH = H - RTS.HUD_H;
  ctx.fillStyle = '#0d0b0a'; ctx.fillRect(0, 0, W, H);
  const z = V.zoom || 1, vw = W / z, vh = viewH / z;
  ctx.save();
  ctx.beginPath(); ctx.rect(0, 0, W, viewH); ctx.clip();
  ctx.scale(z, z);
  ctx.translate(-cam.x, -cam.y);
  const map = IMG.map_border, s = RTS.WORLD.scale;
  if (map.complete) {
    const sx = Math.max(0, cam.x / s), sy = Math.max(0, cam.y / s), sw = Math.min(map.width - sx, vw / s + 2), sh = Math.min(map.height - sy, vh / s + 2);
    ctx.drawImage(map, sx, sy, sw, sh, sx * s, sy * s, sw * s, sh * s);
  }
  const vis = e => e.x + 160 > cam.x && e.x - 160 < cam.x + vw && e.y + 160 > cam.y && e.y - 160 < cam.y + vh;
  if (V.showTerrain && RTS.TERR) drawTerrain(ctx, G, cam, vw, vh);
  for (const e of G.ents) if (e.kind === 'res' && vis(e)) drawNode(ctx, e, G.t, V);
  for (const f of G.fx) if (f.k === 'hellfire' || f.k === 'beacon') drawFx(ctx, G, f);
  const sorted = G.ents.filter(e => e.kind !== 'res' && vis(e)).sort((a, b) => a.y - b.y);
  for (const e of sorted) { const sel = V.sel.has(e.id); if (e.kind === 'bld') drawBuilding(ctx, G, e, sel); else drawUnit(ctx, G, e, sel); }
  for (const f of G.fx) if (f.k !== 'hellfire' && f.k !== 'beacon') drawFx(ctx, G, f);
  // rally point
  for (const id of V.sel) { const b = RTS.getE(G, id); if (b && b.kind === 'bld' && b.rally && b.owner === 0) { ctx.strokeStyle = 'rgba(125,255,138,0.6)'; ctx.setLineDash([6, 6]); ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(b.rally.x, b.rally.y); ctx.stroke(); ctx.setLineDash([]); ctx.fillStyle = '#7dff8a'; ctx.beginPath(); ctx.arc(b.rally.x, b.rally.y, 5, 0, Math.PI * 2); ctx.fill(); } }
  // order pings
  for (const pg of V.pings) { const k = pg.t / 0.6; ctx.strokeStyle = pg.c; ctx.globalAlpha = 1 - k; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(pg.x, pg.y, 6 + 14 * k, 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1; }
  // placement ghost
  if (V.place) {
    const d = B[V.place], ok = !RTS.placementOk(G, 0, V.place, V.mouseW.x, V.mouseW.y);
    ctx.globalAlpha = 0.55; const img = IMG[`bld_${G.players[0].fac}_${V.place}`];
    if (img.complete) ctx.drawImage(img, V.mouseW.x - d.w / 2, V.mouseW.y - d.h / 2 - 8, d.w, d.h);
    ctx.globalAlpha = 1; ctx.strokeStyle = ok ? '#7dff8a' : '#ff5a3a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(V.mouseW.x, V.mouseW.y, d.r, 0, Math.PI * 2); ctx.stroke();
  }
  // ability targeting circle
  if (V.targeting) {
    const a = RTS.abilityDef(G.players[0].fac, V.targeting);
    ctx.strokeStyle = 'rgba(255,230,160,0.9)'; ctx.setLineDash([8, 5]); ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(V.mouseW.x, V.mouseW.y, a.radius, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
  }
  ctx.restore();
  // drag box
  if (V.drag && V.drag.active) { ctx.strokeStyle = '#7dff8a'; ctx.lineWidth = 1; ctx.fillStyle = 'rgba(125,255,138,0.08)'; const { x0, y0, x1, y1 } = V.drag; ctx.fillRect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0)); ctx.strokeRect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0)); }
  RTS.drawHUD(ctx, G, V);
  if (V.showTerrain && RTS.TERR) {
    const names = RTS.TERR.types, colours = RTS.COLOURS_TERR || {};
    const x = 10, y = RTS.TOP_H + 10;
    ctx.fillStyle = 'rgba(10,8,6,0.8)'; ctx.fillRect(x, y, 132, names.length * 16 + 28);
    ctx.fillStyle = '#ffe9a8'; ctx.font = 'bold 11px system-ui'; ctx.fillText('Terrain (F4)', x + 8, y + 14);
    ctx.font = '11px system-ui';
    names.forEach((n, i) => { ctx.fillStyle = colours[n] || '#fff'; ctx.fillRect(x + 8, y + 22 + i * 16, 12, 12); ctx.fillStyle = '#f3e6c8'; ctx.fillText(n + (RTS.TERR.cost[i] === 0 ? '  (blocked)' : ''), x + 26, y + 32 + i * 16); });
  }
};
})();
