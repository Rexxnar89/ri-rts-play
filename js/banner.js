// Banner / heraldry drawing (vector, so any field/charge/sigil combo works at any size)
'use strict';
(function () {
const RTS = window.RTS;
function sigilPath(ctx, s, cx, cy, R) {
  ctx.beginPath();
  switch (s) {
    case 'sun': {
      ctx.arc(cx, cy, R * 0.42, 0, Math.PI * 2);
      for (let i = 0; i < 12; i++) {
        const a = i / 12 * Math.PI * 2, a2 = a + Math.PI / 12;
        ctx.moveTo(cx + Math.cos(a - 0.12) * R * 0.5, cy + Math.sin(a - 0.12) * R * 0.5);
        ctx.lineTo(cx + Math.cos(a) * R * 0.95, cy + Math.sin(a) * R * 0.95);
        ctx.lineTo(cx + Math.cos(a + 0.12) * R * 0.5, cy + Math.sin(a + 0.12) * R * 0.5);
      }
      break;
    }
    case 'star': {
      for (let i = 0; i < 16; i++) {
        const a = -Math.PI / 2 + i / 16 * Math.PI * 2, rr = i % 2 ? R * 0.36 : (i % 4 ? R * 0.7 : R);
        i ? ctx.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr) : ctx.moveTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
      }
      ctx.closePath(); break;
    }
    case 'wings': {
      for (const d of [-1, 1]) {
        ctx.moveTo(cx + d * R * 0.08, cy + R * 0.25);
        ctx.quadraticCurveTo(cx + d * R * 0.4, cy - R * 0.9, cx + d * R * 1.0, cy - R * 0.7);
        ctx.quadraticCurveTo(cx + d * R * 0.8, cy - R * 0.35, cx + d * R * 0.95, cy - R * 0.2);
        ctx.quadraticCurveTo(cx + d * R * 0.65, cy - R * 0.05, cx + d * R * 0.8, cy + R * 0.2);
        ctx.quadraticCurveTo(cx + d * R * 0.45, cy + R * 0.25, cx + d * R * 0.55, cy + R * 0.55);
        ctx.quadraticCurveTo(cx + d * R * 0.25, cy + R * 0.5, cx + d * R * 0.08, cy + R * 0.25);
      }
      break;
    }
    case 'crown': {
      ctx.moveTo(cx - R * 0.85, cy + R * 0.5); ctx.lineTo(cx - R * 0.85, cy - R * 0.45); ctx.lineTo(cx - R * 0.45, cy);
      ctx.lineTo(cx, cy - R * 0.75); ctx.lineTo(cx + R * 0.45, cy); ctx.lineTo(cx + R * 0.85, cy - R * 0.45);
      ctx.lineTo(cx + R * 0.85, cy + R * 0.5); ctx.closePath(); break;
    }
    case 'flame': {
      ctx.moveTo(cx, cy - R);
      ctx.bezierCurveTo(cx + R * 0.35, cy - R * 0.45, cx + R * 0.9, cy - R * 0.1, cx + R * 0.6, cy + R * 0.55);
      ctx.bezierCurveTo(cx + R * 0.4, cy + R * 0.95, cx - R * 0.4, cy + R * 0.95, cx - R * 0.6, cy + R * 0.55);
      ctx.bezierCurveTo(cx - R * 0.85, cy + R * 0.05, cx - R * 0.35, cy - R * 0.2, cx - R * 0.1, cy - R * 0.55);
      ctx.bezierCurveTo(cx - R * 0.05, cy - R * 0.3, cx + R * 0.1, cy - R * 0.6, cx, cy - R);
      break;
    }
    case 'horns': {
      for (const d of [-1, 1]) {
        ctx.moveTo(cx + d * R * 0.25, cy + R * 0.35);
        ctx.quadraticCurveTo(cx + d * R * 1.05, cy + R * 0.1, cx + d * R * 0.75, cy - R * 0.95);
        ctx.quadraticCurveTo(cx + d * R * 0.6, cy - R * 0.15, cx + d * R * 0.05, cy - R * 0.05);
        ctx.closePath();
      }
      ctx.moveTo(cx + R * 0.3, cy + R * 0.25); ctx.arc(cx, cy + R * 0.25, R * 0.3, 0, Math.PI * 2);
      break;
    }
    case 'eye': {
      ctx.moveTo(cx - R, cy);
      ctx.quadraticCurveTo(cx, cy - R * 0.9, cx + R, cy);
      ctx.quadraticCurveTo(cx, cy + R * 0.9, cx - R, cy);
      ctx.moveTo(cx + R * 0.3, cy); ctx.arc(cx, cy, R * 0.3, 0, Math.PI * 2, true);
      break;
    }
    case 'tower': {
      ctx.moveTo(cx - R * 0.5, cy + R * 0.8); ctx.lineTo(cx - R * 0.4, cy - R * 0.5); ctx.lineTo(cx - R * 0.6, cy - R * 0.5);
      ctx.lineTo(cx - R * 0.6, cy - R * 0.9); ctx.lineTo(cx - R * 0.3, cy - R * 0.9); ctx.lineTo(cx - R * 0.3, cy - R * 0.7);
      ctx.lineTo(cx - R * 0.1, cy - R * 0.7); ctx.lineTo(cx - R * 0.1, cy - R * 0.9); ctx.lineTo(cx + R * 0.1, cy - R * 0.9);
      ctx.lineTo(cx + R * 0.1, cy - R * 0.7); ctx.lineTo(cx + R * 0.3, cy - R * 0.7); ctx.lineTo(cx + R * 0.3, cy - R * 0.9);
      ctx.lineTo(cx + R * 0.6, cy - R * 0.9); ctx.lineTo(cx + R * 0.6, cy - R * 0.5); ctx.lineTo(cx + R * 0.4, cy - R * 0.5);
      ctx.lineTo(cx + R * 0.5, cy + R * 0.8); ctx.closePath();
      ctx.moveTo(cx + R * 0.15, cy + R * 0.8); ctx.lineTo(cx + R * 0.15, cy + R * 0.35);
      ctx.arc(cx, cy + R * 0.35, R * 0.15, 0, Math.PI, true); ctx.lineTo(cx - R * 0.15, cy + R * 0.8);
      break;
    }
  }
}
// Draw a hanging banner (swallow-tail for Infernal, pointed for Radiant) with field, division and sigil
RTS.drawBanner = function (ctx, b, x, y, w, h, faction) {
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w, y + h * 0.82);
  if (faction === 'inf') { ctx.lineTo(x + w * 0.75, y + h); ctx.lineTo(x + w * 0.5, y + h * 0.8); ctx.lineTo(x + w * 0.25, y + h); }
  else { ctx.lineTo(x + w / 2, y + h); }
  ctx.lineTo(x, y + h * 0.82); ctx.closePath();
  ctx.fillStyle = b.field; ctx.fill();
  ctx.clip();
  ctx.fillStyle = b.field2 || b.charge;
  ctx.globalAlpha = 0.85;
  if (b.division === 'pale') ctx.fillRect(x + w / 2, y, w / 2, h);
  else if (b.division === 'fess') ctx.fillRect(x, y + h * 0.5, w, h);
  else if (b.division === 'chevron') { ctx.beginPath(); ctx.moveTo(x, y + h); ctx.lineTo(x + w / 2, y + h * 0.45); ctx.lineTo(x + w, y + h); ctx.lineTo(x + w, y + h * 0.72); ctx.lineTo(x + w / 2, y + h * 0.18); ctx.lineTo(x, y + h * 0.72); ctx.closePath(); ctx.fill(); }
  else if (b.division === 'saltire') { ctx.lineWidth = w * 0.18; ctx.strokeStyle = ctx.fillStyle; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + w, y + h); ctx.moveTo(x + w, y); ctx.lineTo(x, y + h); ctx.stroke(); }
  ctx.globalAlpha = 1;
  // sigil with a dark halo so it reads on any field
  const R = Math.min(w, h) * 0.3, cx = x + w / 2, cy = y + h * 0.42;
  sigilPath(ctx, b.sigil, cx, cy, R);
  ctx.lineWidth = Math.max(1.5, R * 0.14); ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.stroke();
  ctx.fillStyle = b.charge; ctx.fill('evenodd');
  ctx.restore();
  // edge trim
  ctx.save(); ctx.strokeStyle = faction === 'inf' ? '#2a1410' : '#7a5a1e'; ctx.lineWidth = Math.max(1, w * 0.04);
  ctx.beginPath(); ctx.moveTo(x, y + h * 0.82); ctx.lineTo(x, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w, y + h * 0.82); ctx.stroke();
  ctx.restore();
};
RTS.randomBanner = function (fac, rnd) {
  const F = RTS.FACTIONS[fac], r = rnd || Math.random;
  const pick = a => a[Math.floor(r() * a.length)];
  let field = pick(F.fields), charge = pick(F.charges);
  if (charge === field) charge = F.charges[(F.charges.indexOf(charge) + 1) % F.charges.length];
  return { field, field2: pick(F.fields.filter(c => c !== field)), charge, sigil: pick(RTS.SIGILS), division: pick(RTS.DIVISIONS) };
};
})();
