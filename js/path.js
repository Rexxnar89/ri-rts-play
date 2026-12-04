// Terrain grid, A* pathfinding, group destination spreading, buildable-ground checks.
'use strict';
(function () {
const RTS = window.RTS;
const T = () => RTS.TERR;
const idx = (cx, cy) => cy * T().cols + cx;
const D8 = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.4142], [1, -1, 1.4142], [-1, 1, 1.4142], [-1, -1, 1.4142]];

(function decode() {
  const t = RTS.TERR, g = new Uint8Array(t.cols * t.rows);
  for (let y = 0; y < t.rows; y++) {
    const row = t.rowsData[y];
    for (let x = 0; x < t.cols; x++) g[y * t.cols + x] = row.charCodeAt(x) - 48;
  }
  t.grid = g;
})();

RTS.cellAt = function (x, y) {
  const t = T(), c = t.cell;
  return { cx: Math.max(0, Math.min(t.cols - 1, x / c | 0)), cy: Math.max(0, Math.min(t.rows - 1, y / c | 0)) };
};
RTS.cellCenter = function (cx, cy) { const c = T().cell; return { x: cx * c + c / 2, y: cy * c + c / 2 }; };
RTS.terrType = function (G, x, y) { const { cx, cy } = RTS.cellAt(x, y); return (G && G.tgrid ? G.tgrid : T().grid)[idx(cx, cy)]; };
RTS.terrCost = function (G, x, y) { return T().cost[RTS.terrType(G, x, y)] || 0; };

function walkCell(G, cx, cy) {
  const t = T();
  if (cx < 0 || cy < 0 || cx >= t.cols || cy >= t.rows) return false;
  const i = idx(cx, cy);
  if (G && G.blocked && G.blocked[i]) return false;
  return t.cost[(G && G.tgrid ? G.tgrid : t.grid)[i]] > 0;
}
RTS.walkableCell = walkCell;
RTS.walkableAt = function (G, x, y) { const p = RTS.cellAt(x, y); return walkCell(G, p.cx, p.cy); };

RTS.closestWalkable = function (G, x, y) {
  const t = T(), c = t.cell, p = RTS.cellAt(x, y);
  if (walkCell(G, p.cx, p.cy)) return { x, y, cx: p.cx, cy: p.cy };
  for (let d = 1; d <= 16; d++) {
    for (let iy = p.cy - d; iy <= p.cy + d; iy++) {
      for (let ix = p.cx - d; ix <= p.cx + d; ix++) {
        if (ix !== p.cx - d && ix !== p.cx + d && iy !== p.cy - d && iy !== p.cy + d) continue;
        if (walkCell(G, ix, iy)) { const w = RTS.cellCenter(ix, iy); return { x: w.x, y: w.y, cx: ix, cy: iy }; }
      }
    }
  }
  return { x, y, cx: p.cx, cy: p.cy };
};

RTS.buildableArea = function (G, x, y, r) {
  const t = T(), c = t.cell;
  const x0 = Math.max(0, (x - r) / c | 0), y0 = Math.max(0, (y - r) / c | 0);
  const x1 = Math.min(t.cols - 1, (x + r) / c | 0), y1 = Math.min(t.rows - 1, (y + r) / c | 0);
  for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) {
    const i = idx(cx, cy);
    if (G.blocked[i]) return false;
    if (!t.build[G.tgrid[i]]) return false;
  }
  return true;
};

RTS.initGrid = function (G) {
  const t = T();
  G.tgrid = Uint8Array.from(t.grid);
  G.blocked = new Uint8Array(t.cols * t.rows);
  G.blockN = new Uint8Array(t.cols * t.rows);
  G.pathCache = new Map();
  G.pathStats = { calls: 0, ms: 0, hits: 0, blockedHits: 0 };
  G.pathBudget = 0;
};

RTS.stampBuilding = function (G, b, on) {
  const t = T(), c = t.cell, r = Math.max(c * 0.6, b.r * 0.55);
  const x0 = Math.max(0, (b.x - r) / c | 0), y0 = Math.max(0, (b.y - r) / c | 0);
  const x1 = Math.min(t.cols - 1, (b.x + r) / c | 0), y1 = Math.min(t.rows - 1, (b.y + r) / c | 0);
  for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) {
    const i = idx(cx, cy);
    if (on) { G.blockN[i] = Math.min(255, G.blockN[i] + 1); G.blocked[i] = 1; }
    else { G.blockN[i] = Math.max(0, G.blockN[i] - 1); if (!G.blockN[i]) G.blocked[i] = 0; }
  }
  if (G.pathCache) G.pathCache.clear();
};

// ---- A* ----
function heapPush(h, node) {
  h.push(node);
  let i = h.length - 1;
  while (i > 0) {
    const p = (i - 1) >> 1;
    if (h[p].f <= h[i].f) break;
    const t = h[p]; h[p] = h[i]; h[i] = t; i = p;
  }
}
function heapPop(h) {
  const out = h[0], last = h.pop();
  if (!h.length) return out;
  h[0] = last;
  let i = 0;
  for (;;) {
    let s = i, l = i * 2 + 1, r = l + 1;
    if (l < h.length && h[l].f < h[s].f) s = l;
    if (r < h.length && h[r].f < h[s].f) s = r;
    if (s === i) break;
    const t = h[s]; h[s] = h[i]; h[i] = t; i = s;
  }
  return out;
}

function los(G, a, b) {
  const t = T(), c = t.cell;
  let x0 = a.cx, y0 = a.cy, x1 = b.cx, y1 = b.cy;
  const dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let err = dx - dy, x = x0, y = y0;
  while (x !== x1 || y !== y1) {
    const e2 = 2 * err;
    let nx = x, ny = y;
    if (e2 > -dy) { err -= dy; nx = x + sx; }
    if (e2 < dx) { err += dx; ny = y + sy; }
    // no corner cutting
    if (nx !== x && ny !== y) {
      if (!walkCell(G, nx, y) || !walkCell(G, x, ny)) return false;
    }
    if (!walkCell(G, nx, ny)) return false;
    x = nx; y = ny;
  }
  return true;
}

function pull(G, cells) {
  if (cells.length <= 2) return cells;
  const out = [cells[0]];
  let i = 0;
  while (i < cells.length - 1) {
    let j = cells.length - 1;
    while (j > i + 1 && !los(G, cells[i], cells[j])) j--;
    out.push(cells[j]);
    i = j;
  }
  return out;
}

RTS.findPath = function (G, x0, y0, x1, y1) {
  const t0 = performance.now();
  const t = T();
  const a = RTS.closestWalkable(G, x0, y0), b = RTS.closestWalkable(G, x1, y1);
  const key = a.cx + ',' + a.cy + '>' + b.cx + ',' + b.cy;
  G.pathStats.calls++;
  if (G.pathCache && G.pathCache.has(key)) {
    G.pathStats.hits++;
    return G.pathCache.get(key);
  }
  if (a.cx === b.cx && a.cy === b.cy) {
    const res = { found: true, pts: [{ x: b.x, y: b.y }] };
    if (G.pathCache) G.pathCache.set(key, res);
    return res;
  }
  const cols = t.cols, rows = t.rows, n = cols * rows;
  const gScore = new Float32Array(n); gScore.fill(1e15);
  const came = new Int32Array(n); came.fill(-1);
  const closed = new Uint8Array(n);
  const start = idx(a.cx, a.cy), goal = idx(b.cx, b.cy);
  gScore[start] = 0;
  const open = [];
  const heur = (cx, cy) => Math.hypot(cx - b.cx, cy - b.cy);
  heapPush(open, { i: start, f: heur(a.cx, a.cy) });
  let found = false, expanded = 0;
  const LIMIT = 8000;
  while (open.length && expanded < LIMIT) {
    const cur = heapPop(open); if (closed[cur.i]) continue;
    closed[cur.i] = 1; expanded++;
    if (cur.i === goal) { found = true; break; }
    const cx = cur.i % cols, cy = (cur.i / cols) | 0;
    for (const [dx, dy, mul] of D8) {
      const nx = cx + dx, ny = cy + dy;
      if (!walkCell(G, nx, ny)) continue;
      if (dx && dy && (!walkCell(G, nx, cy) || !walkCell(G, cx, ny))) continue;
      const ni = idx(nx, ny); if (closed[ni]) continue;
      const terr = t.cost[G.tgrid[ni]] || 1;
      const ng = gScore[cur.i] + mul * terr;
      if (ng < gScore[ni]) { gScore[ni] = ng; came[ni] = cur.i; heapPush(open, { i: ni, f: ng + heur(nx, ny) }); }
    }
  }
  let pts = [];
  if (found) {
    const cells = [];
    for (let i = goal; i !== -1; i = came[i]) cells.push({ cx: i % cols, cy: (i / cols) | 0 });
    cells.reverse();
    const pulled = pull(G, cells);
    pts = pulled.map(c => RTS.cellCenter(c.cx, c.cy));
    // last point is the real destination, not just the cell centre
    if (pts.length) pts[pts.length - 1] = { x: b.x, y: b.y };
  }
  const res = { found, pts };
  if (G.pathCache) {
    if (G.pathCache.size > 400) { const first = G.pathCache.keys().next().value; G.pathCache.delete(first); }
    G.pathCache.set(key, res);
  }
  G.pathStats.ms += performance.now() - t0;
  return res;
};

RTS.ensurePath = function (G, u, tx, ty) {
  const dest = RTS.closestWalkable(G, tx, ty);
  const same = u.path && u.pathTo && Math.hypot(u.pathTo.x - dest.x, u.pathTo.y - dest.y) < 18 && u.pathI < (u.path.length || 0);
  if (same) return u.path;
  if (G.pathBudget <= 0) return u.path || null;
  G.pathBudget--;
  const res = RTS.findPath(G, u.x, u.y, dest.x, dest.y);
  u.path = res.found ? res.pts : [{ x: dest.x, y: dest.y }];
  u.pathI = 0; u.pathTo = dest;
  return u.path;
};

RTS.snapWalk = function (G, u) {
  if (RTS.walkableAt(G, u.x, u.y)) return;
  const w = RTS.closestWalkable(G, u.x, u.y);
  u.x = w.x; u.y = w.y;
  if (G.pathStats) G.pathStats.corrections = (G.pathStats.corrections || 0) + 1;
};

RTS.tryMove = function (G, u, nx, ny) {
  if (RTS.walkableAt(G, nx, ny)) { u.x = nx; u.y = ny; return true; }
  if (RTS.walkableAt(G, nx, u.y)) { u.x = nx; return true; }
  if (RTS.walkableAt(G, u.x, ny)) { u.y = ny; return true; }
  return false;
};

RTS.COLOURS_TERR = {
  grass: 'rgba(210,190,80,0.38)', road: 'rgba(240,220,150,0.5)', forest: 'rgba(30,110,45,0.45)',
  hill: 'rgba(160,110,55,0.38)', rock: 'rgba(40,36,32,0.55)', water: 'rgba(20,70,160,0.5)',
  ford: 'rgba(80,200,220,0.55)', ash: 'rgba(130,125,125,0.38)', lava: 'rgba(255,50,10,0.55)',
  volcanic: 'rgba(150,60,40,0.4)',
};
})();
