'use strict';
/* Gale Courier — pseudo-3D chase-camera renderer on a 2D canvas.
   World: +X east, +Y up, +Z north. The camera sits behind/above the plane;
   every object is projected through the camera basis and painter-sorted. */
window.GC = window.GC || {};
const clampR = GC.clamp;

GC.makeCamera = function (p) {
  const cy = Math.cos(p.yaw), sy = Math.sin(p.yaw);
  const cp = Math.cos(p.pitch), sp = Math.sin(p.pitch);
  const f = { x: sy * cp, y: sp, z: cy * cp };
  const r0 = { x: cy, y: 0, z: -sy };
  const u0 = { x: f.y * r0.z - f.z * r0.y, y: f.z * r0.x - f.x * r0.z, z: f.x * r0.y - f.y * r0.x };
  const cr = Math.cos(p.roll * 0.55), sr = Math.sin(p.roll * 0.55);
  const r = { x: r0.x * cr + u0.x * sr, y: r0.y * cr + u0.y * sr, z: r0.z * cr + u0.z * sr };
  const u = { x: -r0.x * sr + u0.x * cr, y: -r0.y * sr + u0.y * cr, z: -r0.z * sr + u0.z * cr };
  return {
    f, r, u,
    x: p.x - f.x * 34, y: p.y - f.y * 34 + 11, z: p.z - f.z * 34
  };
};

function projector(cam, W, H) {
  const focal = H * 1.08, cx = W / 2, cy = H * 0.46;
  return function (x, y, z) {
    const dx = x - cam.x, dy = y - cam.y, dz = z - cam.z;
    const rx = dx * cam.r.x + dy * cam.r.y + dz * cam.r.z;
    const ry = dx * cam.u.x + dy * cam.u.y + dz * cam.u.z;
    const rz = dx * cam.f.x + dy * cam.f.y + dz * cam.f.z;
    if (rz < 4) return null;
    return { x: cx + (rx / rz) * focal, y: cy - (ry / rz) * focal, z: rz, s: focal / rz };
  };
}

function poly(ctx, pts, fill) {
  ctx.beginPath();
  pts.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
  ctx.closePath();
  ctx.fillStyle = fill; ctx.fill();
}

function drawSky(ctx, W, H, cam, t, storm) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  if (storm > 0.5) {
    g.addColorStop(0, '#2c3558'); g.addColorStop(0.45, '#5a5570');
    g.addColorStop(0.72, '#c97a5a'); g.addColorStop(1, '#3c4a6b');
  } else {
    g.addColorStop(0, '#27407e'); g.addColorStop(0.38, '#5d7fc4');
    g.addColorStop(0.62, '#f2a65e'); g.addColorStop(0.78, '#ffd98a'); g.addColorStop(1, '#2e6f8e');
  }
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

  // Sun: fixed far away to the north-west, so it parallaxes as you turn.
  const sunDir = { x: -0.45, y: 0.16, z: 0.88 };
  const dotF = sunDir.x * cam.f.x + sunDir.y * cam.f.y + sunDir.z * cam.f.z;
  if (dotF > 0.05) {
    const rx = sunDir.x * cam.r.x + sunDir.y * cam.r.y + sunDir.z * cam.r.z;
    const ry = sunDir.x * cam.u.x + sunDir.y * cam.u.y + sunDir.z * cam.u.z;
    const sx = W / 2 + (rx / dotF) * H * 1.08, sy2 = H * 0.46 - (ry / dotF) * H * 1.08;
    const glow = ctx.createRadialGradient(sx, sy2, 8, sx, sy2, 300);
    glow.addColorStop(0, 'rgba(255,240,190,0.95)');
    glow.addColorStop(0.18, 'rgba(255,205,110,0.55)');
    glow.addColorStop(1, 'rgba(255,170,80,0)');
    ctx.fillStyle = glow; ctx.fillRect(sx - 300, sy2 - 300, 600, 600);
    ctx.beginPath(); ctx.arc(sx, sy2, 44, 0, 6.29);
    ctx.fillStyle = '#fff3c4'; ctx.fill();
  }
  // A few early stars up top.
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  for (let i = 0; i < 46; i++) {
    const sx = ((i * 173.3 + Math.sin(i * 7.1) * 40) % W + W) % W;
    const sy2 = (i * 61.7) % (H * 0.3);
    ctx.globalAlpha = 0.25 + 0.5 * Math.abs(Math.sin(t * 0.7 + i));
    ctx.fillRect(sx, sy2, 2, 2);
  }
  ctx.globalAlpha = 1;
}

function drawSea(ctx, W, H, cam, project, p, t) {
  // Horizon fill: project a far ring of sea points, fill below them.
  const horizonY = H * 0.46 + cam.f.y * H * 1.08;
  const g = ctx.createLinearGradient(0, horizonY - 40, 0, H);
  g.addColorStop(0, '#e8a05c'); g.addColorStop(0.25, '#3f8fae');
  g.addColorStop(0.6, '#1f6f96'); g.addColorStop(1, '#14486e');
  ctx.fillStyle = g;
  ctx.fillRect(0, Math.max(0, horizonY - 2), W, H);

  // Moving grid so speed over water reads clearly.
  ctx.lineWidth = 1.4;
  const step = 220, R = 2600;
  const gx = Math.round(p.x / step) * step, gz = Math.round(p.z / step) * step;
  for (let i = -12; i <= 12; i++) {
    for (const vertical of [true, false]) {
      ctx.beginPath();
      let started = false;
      for (let s = -R; s <= R; s += 220) {
        const wx = vertical ? gx + i * step : gx + s;
        const wz = vertical ? gz + s : gz + i * step;
        const pt = project(wx, 0, wz);
        if (!pt || pt.z > 3400) { started = false; continue; }
        if (!started) { ctx.moveTo(pt.x, pt.y); started = true; }
        else ctx.lineTo(pt.x, pt.y);
      }
      ctx.strokeStyle = 'rgba(190,240,255,0.20)';
      ctx.stroke();
    }
  }
  // Sun glitter path.
  ctx.fillStyle = 'rgba(255,220,150,0.5)';
  for (let i = 0; i < 70; i++) {
    const a = (i * 37.7) % 6.28, d = 120 + ((i * 211) % 1900);
    const wx = p.x - Math.sin(0.47) * d + Math.cos(a) * 130;
    const wz = p.z + Math.cos(0.47) * d + Math.sin(a) * 60;
    const pt = project(wx, 1, wz);
    if (!pt) continue;
    const w = Math.max(2, 26 * pt.s * (0.6 + 0.4 * Math.sin(t * 3 + i * 2.4)));
    ctx.globalAlpha = clampR(1.4 - pt.z / 1800, 0, 0.8);
    ctx.fillRect(pt.x - w / 2, pt.y, w, Math.max(1, 2.2 * pt.s));
  }
  ctx.globalAlpha = 1;
}

function drawIsland(ctx, isl, project) {
  const base = [], N = 11;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2 + isl.seed;
    const rr = isl.r * (0.82 + 0.28 * Math.abs(Math.sin(isl.seed * 3 + i * 2.1)));
    const pt = project(isl.x + Math.cos(a) * rr, 0, isl.z + Math.sin(a) * rr);
    if (!pt) return;
    base.push(pt);
  }
  const peak = project(isl.x, isl.h, isl.z);
  const shore = project(isl.x, 2, isl.z);
  if (!peak || !shore) return;
  // Sandy shore disc, slightly larger than the cone base.
  const sand = base.map(pt => ({
    x: shore.x + (pt.x - shore.x) * 1.13, y: shore.y + (pt.y - shore.y) * 1.13 + 2
  }));
  poly(ctx, sand, '#e9c884');
  const greens = ['#2e7d4f', '#35955c', '#27704a', '#3fa668', '#2b8555'];
  const rock = isl.h > 300;
  for (let i = 0; i < N; i++) {
    const a = base[i], b = base[(i + 1) % N];
    poly(ctx, [a, b, peak], rock && i % 2 ? '#6d6a7d' : greens[(i + (isl.hue * 5 | 0)) % greens.length]);
  }
  if (isl.h > 330) { // snow / ash cap
    const capY = peak.y + (shore.y - peak.y) * 0.2;
    poly(ctx, [
      { x: peak.x - (shore.y - peak.y) * 0.1, y: capY },
      { x: peak.x + (shore.y - peak.y) * 0.1, y: capY }, peak
    ], '#f4f1e8');
  }
  // Palms: little green starbursts on low islands.
  if (isl.h < 190 && peak.z < 1500) {
    ctx.strokeStyle = '#1e5c38'; ctx.lineWidth = Math.max(1, 2.4 * peak.s);
    for (let i = 0; i < isl.palms; i++) {
      const a = isl.seed + i * 2.4;
      const px = isl.x + Math.cos(a) * isl.r * 0.45, pz = isl.z + Math.sin(a) * isl.r * 0.45;
      const top = project(px, isl.h * 0.55 + 16, pz), bot = project(px, isl.h * 0.4, pz);
      if (!top || !bot) continue;
      ctx.beginPath(); ctx.moveTo(bot.x, bot.y); ctx.lineTo(top.x, top.y); ctx.stroke();
      for (let k = 0; k < 5; k++) {
        const fa = (k / 5) * 6.28 + i;
        ctx.beginPath(); ctx.moveTo(top.x, top.y);
        ctx.lineTo(top.x + Math.cos(fa) * 13 * top.s, top.y - 4 * top.s + Math.sin(fa) * 5 * top.s);
        ctx.stroke();
      }
    }
  }
}

function drawTower(ctx, tw, project, t) {
  const base = project(tw.x, 0, tw.z), top = project(tw.x, tw.h, tw.z);
  if (!base || !top) return;
  const w = Math.max(2, tw.r * base.s);
  const bands = 5;
  for (let i = 0; i < bands; i++) {
    const y0 = base.y + (top.y - base.y) * (i / bands);
    const y1 = base.y + (top.y - base.y) * ((i + 1) / bands);
    const w0 = w * (1 - i / bands * 0.45), w1 = w * (1 - (i + 1) / bands * 0.45);
    poly(ctx, [
      { x: base.x - w0, y: y0 }, { x: base.x + w0, y: y0 },
      { x: base.x + w1, y: y1 }, { x: base.x - w1, y: y1 }
    ], i % 2 ? '#e8e2d4' : '#d84b35');
  }
  // Lamp room + rotating beam + blinking beacon.
  ctx.beginPath(); ctx.arc(top.x, top.y - 6 * top.s, Math.max(2.5, 11 * top.s), 0, 6.29);
  ctx.fillStyle = '#2c3550'; ctx.fill();
  const blink = (Math.sin(t * 2.4 + tw.blink) > 0.55);
  ctx.beginPath(); ctx.arc(top.x, top.y - 6 * top.s, Math.max(1.6, 6 * top.s), 0, 6.29);
  ctx.fillStyle = blink ? '#ffe98a' : '#8a7a4a'; ctx.fill();
  if (blink && top.z < 2200) {
    const ang = t * 0.9 + tw.blink;
    ctx.beginPath();
    ctx.moveTo(top.x, top.y - 6 * top.s);
    ctx.lineTo(top.x + Math.cos(ang) * 190 * top.s, top.y - 6 * top.s + Math.sin(ang) * 34 * top.s - 16 * top.s);
    ctx.lineTo(top.x + Math.cos(ang) * 190 * top.s, top.y - 6 * top.s + Math.sin(ang) * 34 * top.s + 16 * top.s);
    ctx.closePath();
    ctx.fillStyle = 'rgba(255,233,138,0.20)'; ctx.fill();
  }
}

function drawMine(ctx, m, project, t) {
  const bobY = m.y + Math.sin(t * 1.6 + m.bob) * 5;
  const c = project(m.x, bobY, m.z);
  if (!c) return;
  const r = Math.min(56, Math.max(2, m.r * c.s));
  ctx.strokeStyle = '#39415e'; ctx.lineWidth = Math.max(1, r * 0.16);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * 6.28 + t * 0.4;
    ctx.beginPath(); ctx.moveTo(c.x, c.y);
    ctx.lineTo(c.x + Math.cos(a) * r * 1.45, c.y + Math.sin(a) * r * 1.45); ctx.stroke();
    ctx.beginPath();
    ctx.arc(c.x + Math.cos(a) * r * 1.45, c.y + Math.sin(a) * r * 1.45, Math.max(1, r * 0.16), 0, 6.29);
    ctx.fillStyle = '#39415e'; ctx.fill();
  }
  const g = ctx.createRadialGradient(c.x - r * 0.35, c.y - r * 0.4, r * 0.1, c.x, c.y, r);
  g.addColorStop(0, '#7c86a8'); g.addColorStop(0.6, '#454e70'); g.addColorStop(1, '#232a44');
  ctx.beginPath(); ctx.arc(c.x, c.y, r, 0, 6.29); ctx.fillStyle = g; ctx.fill();
  const blink = Math.sin(t * 5 + m.bob * 3) > 0.2;
  ctx.beginPath(); ctx.arc(c.x, c.y, Math.max(1.4, r * 0.24), 0, 6.29);
  ctx.fillStyle = blink ? '#ff4444' : '#7a2020'; ctx.fill();
  if (blink && c.z < 900) {
    ctx.beginPath(); ctx.arc(c.x, c.y, r * 0.55, 0, 6.29);
    ctx.fillStyle = 'rgba(255,60,60,0.18)'; ctx.fill();
  }
}

const PICKUP_STYLE = {
  fuel:   { bg: '#2fae5f', icon: '⛽', label: 'FUEL' },
  cargo:  { bg: '#e07b2a', icon: '📦', label: 'CARGO' },
  repair: { bg: '#3a86d8', icon: '🔧', label: 'PATCH' },
  boost:  { bg: '#9b4fd8', icon: '⚡', label: 'BOOST' }
};

function drawPickup(ctx, pk, project, t) {
  const bobY = pk.y + Math.sin(t * 2.2 + pk.spin) * 6;
  const c = project(pk.x, bobY, pk.z);
  if (!c) return;
  const s = PICKUP_STYLE[pk.kind];
  const r = Math.min(30, Math.max(3, 17 * c.s));
  ctx.beginPath(); ctx.arc(c.x, c.y, r * 1.5, 0, 6.29);
  ctx.fillStyle = 'rgba(255,255,255,0.14)'; ctx.fill();
  ctx.save();
  ctx.translate(c.x, c.y); ctx.rotate(Math.sin(t * 2 + pk.spin) * 0.18);
  ctx.fillStyle = s.bg;
  ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = Math.max(1, r * 0.14);
  const rr = r * 0.32;
  ctx.beginPath();
  ctx.roundRect(-r, -r, r * 2, r * 2, rr);
  ctx.fill(); ctx.stroke();
  ctx.font = `${r * 1.25}px sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(s.icon, 0, r * 0.06);
  ctx.restore();
  if (c.z < 1100) {
    ctx.font = `800 ${Math.min(15, Math.max(9, 13 * c.s))}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(10,16,36,0.55)';
    const w = ctx.measureText(s.label).width + 12;
    ctx.fillRect(c.x - w / 2, c.y + r * 1.25, w, Math.min(20, Math.max(13, 18 * c.s)));
    ctx.fillStyle = '#fff';
    ctx.fillText(s.label, c.x, c.y + r * 1.25 + Math.min(15, Math.max(10, 14 * c.s)));
  }
}

function drawRing(ctx, ring, project, t, isNext, isBeacon) {
  const u = { x: Math.cos(ring.heading), z: -Math.sin(ring.heading) };
  const pts = [], N = 42;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2;
    const pt = project(
      ring.x + u.x * Math.cos(a) * ring.r,
      ring.y + Math.sin(a) * ring.r,
      ring.z + u.z * Math.cos(a) * ring.r);
    if (!pt) return null;
    pts.push(pt);
  }
  const centre = project(ring.x, ring.y, ring.z);
  if (!centre) return null;
  const pulse = isNext ? 1 + Math.sin(t * 5) * 0.05 : 1;
  const col = ring.done ? 'rgba(120,220,170,0.5)'
    : isBeacon ? '#ffd24d' : isNext ? '#ffc94d' : 'rgba(55,224,200,0.85)';
  ctx.save();
  ctx.beginPath();
  pts.forEach((p, i) => {
    const x = centre.x + (p.x - centre.x) * pulse, y = centre.y + (p.y - centre.y) * pulse;
    i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
  });
  ctx.closePath();
  ctx.lineWidth = Math.max(2, (isNext || isBeacon ? 7.5 : 5) * centre.s);
  ctx.strokeStyle = col;
  ctx.shadowColor = col; ctx.shadowBlur = isNext || isBeacon ? 26 : 12;
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.lineWidth = Math.max(1, 2.2 * centre.s);
  ctx.strokeStyle = 'rgba(255,255,255,0.95)';
  ctx.stroke();
  // Rotating chevrons on the next gate so the eye finds it instantly.
  if ((isNext || isBeacon) && !ring.done) {
    ctx.fillStyle = '#fff';
    for (let k = 0; k < 4; k++) {
      const a = t * 1.8 + k * Math.PI / 2;
      const idx = ((a / (Math.PI * 2) * N) | 0) % N;
      const p = pts[(idx + N) % N];
      const r = Math.max(2.5, 5.2 * centre.s);
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - r); ctx.lineTo(p.x + r * 0.8, p.y + r * 0.7); ctx.lineTo(p.x - r * 0.8, p.y + r * 0.7);
      ctx.closePath(); ctx.fill();
    }
    // Beacon light pillar.
    if (isBeacon) {
      const top = project(ring.x, ring.y + 520, ring.z);
      if (top) {
        const g = ctx.createLinearGradient(0, top.y, 0, centre.y);
        g.addColorStop(0, 'rgba(255,210,77,0)');
        g.addColorStop(1, 'rgba(255,210,77,0.4)');
        ctx.fillStyle = g;
        const w = Math.max(6, 34 * centre.s);
        ctx.fillRect(centre.x - w / 2, top.y, w, centre.y - top.y);
      }
    }
  }
  ctx.restore();
  return centre;
}

function drawCloud(ctx, cl, project, alpha) {
  const c = project(cl.x, cl.y, cl.z);
  if (!c) return;
  const s = cl.s * c.s;
  if (s < 4) return;
  for (let i = 0; i < 7; i++) {
    const ox = Math.sin(cl.seed + i * 2.2) * s * 0.5;
    const oy = Math.cos(cl.seed * 2 + i * 1.7) * s * 0.1 - Math.abs(i - 3) * -s * 0.03;
    const r = s * (0.3 - Math.abs(i - 3) * 0.035);
    ctx.fillStyle = `rgba(255,244,230,${alpha})`;
    ctx.beginPath();
    ctx.ellipse(c.x + ox, c.y + oy, r, r * 0.66, 0, 0, 6.29);
    ctx.fill();
    ctx.fillStyle = `rgba(214,178,190,${alpha * 0.55})`;
    ctx.beginPath();
    ctx.ellipse(c.x + ox, c.y + oy + r * 0.42, r * 0.92, r * 0.34, 0, 0, 6.29);
    ctx.fill();
  }
}

function drawBirds(ctx, flock, project, t) {
  ctx.strokeStyle = 'rgba(30,36,60,0.85)';
  for (let i = 0; i < flock.n; i++) {
    const bx = flock.x + Math.sin(t * 0.11 + flock.ph) * 260 + (i % 3 - 1) * 34;
    const by = flock.y + Math.sin(t * 0.9 + i) * 7 + ((i / 3) | 0) * 16;
    const bz = flock.z + Math.cos(t * 0.11 + flock.ph) * 260 + ((i / 3) | 0) * 40;
    const c = project(bx, by, bz);
    if (!c) continue;
    const w = Math.max(2, 13 * c.s), flap = Math.sin(t * 9 + i * 1.3 + flock.ph) * w * 0.55;
    ctx.lineWidth = Math.max(1, 2.2 * c.s);
    ctx.beginPath();
    ctx.moveTo(c.x - w, c.y + flap);
    ctx.quadraticCurveTo(c.x - w * 0.3, c.y - w * 0.3, c.x, c.y);
    ctx.quadraticCurveTo(c.x + w * 0.3, c.y - w * 0.3, c.x + w, c.y + flap);
    ctx.stroke();
  }
}

/* The courier plane, seen from behind-above: banked wings, tail feathers,
   cargo pods, lanterns and a fluttering scarf. */
function drawPlane(ctx, W, H, st, t) {
  const p = st.plane;
  const shake = st.shake > 0 ? st.shake : 0;
  const cx = W / 2 + (st.aimX || 0) * 26 + (Math.random() - 0.5) * shake * 14;
  const cy = H * 0.685 + Math.sin(t * 2.1) * 4 - p.pitch * 46 + (Math.random() - 0.5) * shake * 12;
  const S = H / 720;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-p.roll * 0.82);
  ctx.scale(S * 0.9, S * 0.9);

  // Boost flames.
  if (st.boosting) {
    for (const sx of [-58, 58]) {
      const fl = 66 + Math.random() * 46;
      const g = ctx.createLinearGradient(0, 26, 0, 26 + fl);
      g.addColorStop(0, 'rgba(160,240,255,0.95)');
      g.addColorStop(0.4, 'rgba(80,180,255,0.7)');
      g.addColorStop(1, 'rgba(60,90,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(sx - 13, 24); ctx.lineTo(sx + 13, 24); ctx.lineTo(sx, 26 + fl);
      ctx.closePath(); ctx.fill();
    }
  }
  // Scarf.
  ctx.strokeStyle = '#e83e5c'; ctx.lineWidth = 9; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(0, -34);
  ctx.quadraticCurveTo(16 + Math.sin(t * 11) * 9, -8, 26 + Math.sin(t * 13 + 1) * 14, 22);
  ctx.stroke();
  // Main wing (behind fuselage).
  const wing = (dir) => {
    poly(ctx, [
      { x: dir * 14, y: -6 }, { x: dir * 196, y: 16 }, { x: dir * 208, y: 34 },
      { x: dir * 120, y: 34 }, { x: dir * 16, y: 22 }
    ], dir < 0 ? '#c94f30' : '#e05c36');
    poly(ctx, [
      { x: dir * 150, y: 10 }, { x: dir * 196, y: 16 }, { x: dir * 208, y: 34 }, { x: dir * 152, y: 30 }
    ], '#ffc94d');
    // Roundel.
    ctx.beginPath(); ctx.arc(dir * 118, 16, 15, 0, 6.29);
    ctx.fillStyle = '#fff7ea'; ctx.fill();
    ctx.beginPath(); ctx.arc(dir * 118, 16, 9, 0, 6.29);
    ctx.fillStyle = '#37b8a8'; ctx.fill();
    ctx.beginPath(); ctx.arc(dir * 118, 16, 4, 0, 6.29);
    ctx.fillStyle = '#e83e5c'; ctx.fill();
    // Wingtip lantern.
    const lg = ctx.createRadialGradient(dir * 202, 26, 1, dir * 202, 26, 26);
    lg.addColorStop(0, dir < 0 ? 'rgba(255,90,90,0.95)' : 'rgba(90,255,170,0.95)');
    lg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = lg;
    ctx.beginPath(); ctx.arc(dir * 202, 26, 26, 0, 6.29); ctx.fill();
    // Cargo pod under wing.
    poly(ctx, [
      { x: dir * 52, y: 26 }, { x: dir * 84, y: 26 }, { x: dir * 80, y: 48 }, { x: dir * 56, y: 48 }
    ], '#8a5a33');
    ctx.strokeStyle = '#5e3c20'; ctx.lineWidth = 2;
    ctx.strokeRect(dir < 0 ? -80 : 56, 30, 24, 14);
  };
  wing(-1); wing(1);
  // Tailplane + fin.
  poly(ctx, [{ x: -64, y: 66 }, { x: 64, y: 66 }, { x: 50, y: 84 }, { x: -50, y: 84 }], '#c94f30');
  poly(ctx, [{ x: -7, y: 40 }, { x: 7, y: 40 }, { x: 5, y: 82 }, { x: -5, y: 82 }], '#ffc94d');
  ctx.beginPath(); ctx.arc(0, 62, 8, 0, 6.29); ctx.fillStyle = '#e83e5c'; ctx.fill();
  // Fuselage.
  const fg = ctx.createLinearGradient(-30, 0, 30, 0);
  fg.addColorStop(0, '#b8482c'); fg.addColorStop(0.5, '#f0764a'); fg.addColorStop(1, '#a83f26');
  ctx.beginPath(); ctx.ellipse(0, 8, 27, 78, 0, 0, 6.29);
  ctx.fillStyle = fg; ctx.fill();
  ctx.beginPath(); ctx.ellipse(0, -52, 20, 30, 0, 0, 6.29);
  ctx.fillStyle = '#f58a5c'; ctx.fill();
  // Mail stripe + envelope emblem.
  ctx.fillStyle = '#fff7ea';
  ctx.fillRect(-27, 34, 54, 9);
  ctx.save(); ctx.translate(0, 52); ctx.rotate(0);
  ctx.fillStyle = '#fff7ea'; ctx.fillRect(-13, -8, 26, 17);
  ctx.strokeStyle = '#c94f30'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-13, -8); ctx.lineTo(0, 3); ctx.lineTo(13, -8); ctx.stroke();
  ctx.restore();
  // Canopy + pilot helmet.
  const cg = ctx.createLinearGradient(0, -46, 0, -4);
  cg.addColorStop(0, '#bfeaff'); cg.addColorStop(1, '#3d7ea8');
  ctx.beginPath(); ctx.ellipse(0, -24, 16, 27, 0, 0, 6.29);
  ctx.fillStyle = cg; ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.beginPath(); ctx.arc(0, -30, 9, 0, 6.29);
  ctx.fillStyle = '#8a5a33'; ctx.fill();
  ctx.beginPath(); ctx.arc(0, -33, 9, Math.PI, 0); ctx.fillStyle = '#e83e5c'; ctx.fill();
  // Propeller blur at the nose.
  ctx.save(); ctx.translate(0, -78);
  ctx.beginPath(); ctx.ellipse(0, 0, 74, 13, 0, 0, 6.29);
  ctx.fillStyle = 'rgba(240,240,255,0.20)'; ctx.fill();
  ctx.rotate(t * 40 % 6.28);
  ctx.fillStyle = 'rgba(60,44,34,0.75)';
  ctx.fillRect(-72, -3.5, 144, 7);
  ctx.restore();
  ctx.beginPath(); ctx.arc(0, -78, 7, 0, 6.29); ctx.fillStyle = '#39415e'; ctx.fill();
  ctx.restore();
}

/* ---------------- HUD ---------------- */
function panel(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r || 12);
  ctx.fillStyle = 'rgba(10,16,36,0.58)'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,201,77,0.4)'; ctx.lineWidth = 1.2; ctx.stroke();
}
function bar(ctx, x, y, w, h, frac, col, label, value) {
  ctx.font = '800 12px sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = 'rgba(255,247,234,0.92)';
  ctx.fillText(label, x, y - 4);
  if (value) { ctx.textAlign = 'right'; ctx.fillText(value, x + w, y - 4); ctx.textAlign = 'left'; }
  ctx.beginPath(); ctx.roundRect(x, y, w, h, h / 2);
  ctx.fillStyle = 'rgba(255,255,255,0.16)'; ctx.fill();
  const fw = Math.max(0, Math.min(1, frac)) * w;
  if (fw > 2) {
    ctx.beginPath(); ctx.roundRect(x, y, fw, h, h / 2);
    ctx.fillStyle = col; ctx.fill();
  }
}

function drawHUD(ctx, W, H, st, t) {
  const p = st.plane, S = H / 720;
  ctx.save(); ctx.scale(S, S);
  const w = W / S, h = 720;
  ctx.textBaseline = 'alphabetic';

  /* Compass tape, top centre. */
  const headingDeg = ((p.yaw * 180 / Math.PI) % 360 + 360) % 360;
  panel(ctx, w / 2 - 210, 14, 420, 44, 12);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(w / 2 - 204, 18, 408, 36, 9); ctx.clip();
  ctx.font = '800 15px sans-serif'; ctx.textAlign = 'center';
  const names = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
  for (let d = -70; d <= 70; d += 5) {
    const deg = Math.round((headingDeg + d) / 5) * 5;
    const off = (deg - headingDeg) * 2.9;
    const norm = ((deg % 360) + 360) % 360;
    const x = w / 2 + off;
    if (norm % 45 === 0) {
      ctx.fillStyle = norm === 0 ? '#ffc94d' : '#fff7ea';
      ctx.fillText(names[norm], x, 42);
    } else if (norm % 30 === 0) {
      ctx.fillStyle = 'rgba(255,247,234,0.75)';
      ctx.fillText(String(norm / 10), x, 42);
    } else {
      ctx.fillStyle = 'rgba(255,247,234,0.5)';
      ctx.fillRect(x - 1, 34, 2, 9);
    }
  }
  ctx.restore();
  ctx.fillStyle = '#ffc94d';
  ctx.beginPath();
  ctx.moveTo(w / 2 - 8, 12); ctx.lineTo(w / 2 + 8, 12); ctx.lineTo(w / 2, 24);
  ctx.closePath(); ctx.fill();
  ctx.font = '900 15px sans-serif'; ctx.textAlign = 'center';
  ctx.fillStyle = '#fff';
  ctx.fillText(String(Math.round(headingDeg)).padStart(3, '0') + '°', w / 2, 76);

  /* Timer + score, top corners. */
  panel(ctx, 18, 14, 238, 78);
  ctx.textAlign = 'left';
  ctx.font = '800 12px sans-serif'; ctx.fillStyle = '#ffd9a8';
  ctx.fillText('⏱ STORM CLOCK', 34, 38);
  const tl = Math.max(0, st.timeLeft);
  ctx.font = '900 34px sans-serif';
  ctx.fillStyle = tl < 15 && Math.sin(t * 8) > 0 ? '#ff6b5c' : '#fff';
  ctx.fillText(`${Math.floor(tl / 60)}:${String(Math.floor(tl % 60)).padStart(2, '0')}`, 34, 76);
  ctx.font = '800 12px sans-serif'; ctx.fillStyle = '#37e0c8';
  ctx.fillText(st.world.course.icon + ' ' + st.world.course.name, 118, 72);

  panel(ctx, w - 226, 14, 208, 78);
  ctx.textAlign = 'right';
  ctx.font = '800 12px sans-serif'; ctx.fillStyle = '#ffd9a8';
  ctx.fillText('SCORE ✦', w - 34, 38);
  ctx.font = '900 32px sans-serif'; ctx.fillStyle = '#ffc94d';
  ctx.fillText(st.score.toLocaleString('en-US'), w - 34, 72);
  if (st.combo > 1) {
    ctx.font = '900 15px sans-serif'; ctx.fillStyle = '#37e0c8';
    ctx.fillText(`COMBO ×${st.combo}`, w - 34, 112);
  }
  ctx.textAlign = 'left';

  /* Airspeed + altitude tapes, left / right of centre. */
  const knots = Math.round(p.speed * 1.55);
  const feet = Math.round(p.y * 9.5);
  const tape = (x, label, value, unit, frac, col) => {
    panel(ctx, x, 240, 104, 210);
    ctx.font = '800 11.5px sans-serif'; ctx.fillStyle = '#ffd9a8'; ctx.textAlign = 'center';
    ctx.fillText(label, x + 52, 264);
    ctx.font = '900 31px sans-serif'; ctx.fillStyle = '#fff';
    ctx.fillText(String(value), x + 52, 300);
    ctx.font = '800 12px sans-serif'; ctx.fillStyle = col;
    ctx.fillText(unit, x + 52, 320);
    // vertical gauge
    ctx.beginPath(); ctx.roundRect(x + 40, 334, 24, 96, 8);
    ctx.fillStyle = 'rgba(255,255,255,0.15)'; ctx.fill();
    const fh = clampR(frac, 0, 1) * 96;
    ctx.beginPath(); ctx.roundRect(x + 40, 334 + 96 - fh, 24, fh, 8);
    ctx.fillStyle = col; ctx.fill();
    ctx.textAlign = 'left';
  };
  tape(18, 'AIRSPEED', knots, 'KNOTS', knots / 340, p.speed < 52 ? '#ff6b5c' : '#37e0c8');
  tape(w - 122, 'ALTITUDE', feet.toLocaleString('en-US'), 'FEET', p.y / 560, '#ffc94d');

  /* Objective panel, bottom left. */
  const total = st.world.rings.length;
  panel(ctx, 18, h - 196, 252, 178);
  ctx.font = '800 12px sans-serif'; ctx.fillStyle = '#ffd9a8';
  ctx.fillText('📬 DELIVERY ROUTE', 34, h - 168);
  ctx.font = '900 26px sans-serif'; ctx.fillStyle = '#fff';
  ctx.fillText(st.nextIdx < total ? `Ring ${st.nextIdx + 1} / ${total}` : '★ BEACON ★', 34, h - 136);
  // ring pips
  for (let i = 0; i < total; i++) {
    const x = 40 + i * (216 / Math.max(1, total - 1 || 1));
    ctx.beginPath(); ctx.arc(x, h - 112, i === st.nextIdx ? 8 : 6, 0, 6.29);
    ctx.fillStyle = i < st.nextIdx ? '#37e0c8' : i === st.nextIdx ? '#ffc94d' : 'rgba(255,255,255,0.3)';
    ctx.fill();
    if (i === st.nextIdx) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke(); }
  }
  ctx.font = '700 14px sans-serif'; ctx.fillStyle = 'rgba(255,247,234,0.9)';
  const windTxt = st.windNow >= 0 ? `→ ${Math.abs(Math.round(st.windNow))} kt` : `← ${Math.abs(Math.round(st.windNow))} kt`;
  ctx.fillText(`Wind ${windTxt}   Cargo 📦 ${st.cargo}`, 34, h - 82);
  ctx.fillText(`Best ${Math.max(st.best, st.score).toLocaleString('en-US')}`, 34, h - 58);
  ctx.font = '700 12px sans-serif'; ctx.fillStyle = 'rgba(255,247,234,0.6)';
  ctx.fillText('P pause · M mute · Space boost', 34, h - 34);

  /* Gauges, bottom centre. */
  panel(ctx, w / 2 - 235, h - 118, 470, 100);
  bar(ctx, w / 2 - 215, h - 76, 200, 13, p.throttle, '#ffc94d', 'THROTTLE', Math.round(p.throttle * 100) + '%');
  bar(ctx, w / 2 + 15, h - 76, 200, 13, st.boost, '#4fc3ff', 'BOOST ⚡', st.boosting ? 'BURNING' : '');
  bar(ctx, w / 2 - 215, h - 36, 200, 13, st.hull / st.hullMax,
    st.hull / st.hullMax < 0.3 ? '#ff6b5c' : '#5fd68a', 'HULL', Math.ceil(st.hull) + '');
  bar(ctx, w / 2 + 15, h - 36, 200, 13, st.fuel,
    st.fuel < 0.22 ? '#ff6b5c' : '#ffb04d', 'FUEL', Math.round(st.fuel * 100) + '%');

  /* Radar, bottom right. */
  const rx = w - 118, ry = h - 118, rr = 92;
  ctx.beginPath(); ctx.arc(rx, ry, rr, 0, 6.29);
  ctx.fillStyle = 'rgba(8,26,34,0.72)'; ctx.fill();
  ctx.strokeStyle = 'rgba(55,224,200,0.65)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.strokeStyle = 'rgba(55,224,200,0.25)'; ctx.lineWidth = 1;
  for (const f of [0.33, 0.66]) { ctx.beginPath(); ctx.arc(rx, ry, rr * f, 0, 6.29); ctx.stroke(); }
  ctx.beginPath(); ctx.moveTo(rx - rr, ry); ctx.lineTo(rx + rr, ry);
  ctx.moveTo(rx, ry - rr); ctx.lineTo(rx, ry + rr); ctx.stroke();
  const sweep = (t * 1.4) % 6.28;
  const sg = ctx.createConicGradient ? null : null;
  ctx.beginPath(); ctx.moveTo(rx, ry);
  ctx.arc(rx, ry, rr, sweep - 0.7, sweep); ctx.closePath();
  ctx.fillStyle = 'rgba(55,224,200,0.13)'; ctx.fill();
  const blip = (wx, wz, col, size) => {
    // Rotate world offset into heading-up radar space.
    const dx = wx - p.x, dz = wz - p.z;
    const fwd = dx * Math.sin(p.yaw) + dz * Math.cos(p.yaw);
    const side = dx * Math.cos(p.yaw) - dz * Math.sin(p.yaw);
    const range = 2400;
    let bx = side / range * rr, by = -fwd / range * rr;
    const d = Math.hypot(bx, by);
    if (d > rr - 5) { bx *= (rr - 5) / d; by *= (rr - 5) / d; }
    ctx.beginPath(); ctx.arc(rx + bx, ry + by, size, 0, 6.29);
    ctx.fillStyle = col; ctx.fill();
  };
  for (const isl of st.world.islands) blip(isl.x, isl.z, 'rgba(120,200,140,0.5)', 3);
  for (const m of st.world.mines) if (m.alive) blip(m.x, m.z, '#ff5555', 3);
  st.world.rings.forEach((r, i) => {
    if (!r.done) blip(r.x, r.z, i === st.nextIdx ? '#ffc94d' : 'rgba(55,224,200,0.8)', i === st.nextIdx ? 5 : 3.5);
  });
  if (st.nextIdx >= total) blip(st.world.beacon.x, st.world.beacon.z, '#ffd24d', 6);
  // Own ship wedge.
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.moveTo(rx, ry - 10); ctx.lineTo(rx + 7, ry + 8); ctx.lineTo(rx, ry + 3); ctx.lineTo(rx - 7, ry + 8);
  ctx.closePath(); ctx.fill();
  ctx.font = '800 11px sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#37e0c8';
  ctx.fillText('RADAR', rx, ry - rr - 8);
  ctx.textAlign = 'left';

  /* Centre reticle + warnings. */
  ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(w / 2, h * 0.44, 17, 0, 6.29); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(w / 2 - 30, h * 0.44); ctx.lineTo(w / 2 - 21, h * 0.44);
  ctx.moveTo(w / 2 + 21, h * 0.44); ctx.lineTo(w / 2 + 30, h * 0.44);
  ctx.moveTo(w / 2, h * 0.44 - 30); ctx.lineTo(w / 2, h * 0.44 - 21);
  ctx.moveTo(w / 2, h * 0.44 + 21); ctx.lineTo(w / 2, h * 0.44 + 30);
  ctx.stroke();

  const warn = [];
  if (st.stalled) warn.push(['⚠ STALL — NOSE DOWN, ADD POWER', '#ff6b5c']);
  else if (st.fuel <= 0) warn.push(['⛽ TANKS DRY — GLIDING', '#ff6b5c']);
  else if (st.fuel < 0.2) warn.push(['⛽ LOW FUEL', '#ffb04d']);
  if (st.hull / st.hullMax < 0.3 && st.hull > 0) warn.push(['🔥 HULL CRITICAL', '#ff6b5c']);
  if (Math.abs(st.windNow) > 14) warn.push([`💨 CROSSWIND ${Math.abs(Math.round(st.windNow))} KT`, '#ffd9a8']);
  ctx.textAlign = 'center';
  warn.slice(0, 2).forEach(([txt, col], i) => {
    if (Math.sin(t * 7) > -0.35) {
      ctx.font = '900 24px sans-serif';
      ctx.fillStyle = 'rgba(10,10,20,0.55)';
      const tw = ctx.measureText(txt).width;
      ctx.fillRect(w / 2 - tw / 2 - 16, 104 + i * 38, tw + 32, 34);
      ctx.fillStyle = col;
      ctx.fillText(txt, w / 2, 129 + i * 38);
    }
  });
  ctx.textAlign = 'left';
  ctx.restore();
}

/* Off-screen / on-screen objective marker. */
function drawObjectiveMarker(ctx, W, H, st, project, t) {
  const target = st.nextIdx < st.world.rings.length
    ? st.world.rings[st.nextIdx] : st.world.beacon;
  const p = st.plane;
  const dist = Math.round(Math.hypot(target.x - p.x, target.y - p.y, target.z - p.z));
  const pt = project(target.x, target.y, target.z);
  const S = H / 720;
  ctx.save();
  let mx, my, onScreen = false;
  if (pt && pt.x > 70 && pt.x < W - 70 && pt.y > 90 && pt.y < H - 130) {
    mx = pt.x; my = pt.y; onScreen = true;
  } else {
    // Clamp to a ring around screen centre, pointing the way to turn.
    let dx, dy;
    if (pt) { dx = pt.x - W / 2; dy = pt.y - H * 0.44; }
    else {
      const want = Math.atan2(target.x - p.x, target.z - p.z);
      let rel = want - p.yaw;
      while (rel > Math.PI) rel -= Math.PI * 2;
      while (rel < -Math.PI) rel += Math.PI * 2;
      dx = Math.sin(rel) * 600; dy = (p.y - target.y) * 1.4;
    }
    const d = Math.hypot(dx, dy) || 1;
    mx = W / 2 + dx / d * W * 0.34;
    my = H * 0.44 + dy / d * H * 0.3;
    const ang = Math.atan2(dy, dx);
    ctx.translate(mx, my); ctx.rotate(ang); ctx.scale(S, S);
    ctx.fillStyle = '#ffc94d';
    ctx.beginPath();
    ctx.moveTo(26, 0); ctx.lineTo(-12, -15); ctx.lineTo(-4, 0); ctx.lineTo(-12, 15);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.restore(); ctx.save();
  }
  if (!onScreen) { /* label under arrow */ }
  ctx.font = `900 ${17 * S}px sans-serif`;
  ctx.textAlign = 'center';
  const label = `${target.beacon ? '★ BEACON' : 'RING ' + (st.nextIdx + 1)} · ${dist} m`;
  const tw = ctx.measureText(label).width;
  const ly = onScreen ? my - Math.max(46, 64 * S) - Math.sin(t * 5) * 4 : my + 44 * S;
  ctx.fillStyle = 'rgba(10,16,36,0.66)';
  ctx.beginPath(); ctx.roundRect(mx - tw / 2 - 12, ly - 20 * S, tw + 24, 28 * S, 9 * S); ctx.fill();
  ctx.strokeStyle = 'rgba(255,201,77,0.7)'; ctx.lineWidth = 1.2; ctx.stroke();
  ctx.fillStyle = '#ffc94d';
  ctx.fillText(label, mx, ly);
  ctx.restore();
}

GC.render = function (ctx, W, H, st, t) {
  const p = st.plane;
  const cam = GC.makeCamera(p);
  const project = projector(cam, W, H);
  const storm = st.world.course.id / 2;
  drawSky(ctx, W, H, cam, t, storm);
  drawSea(ctx, W, H, cam, project, p, t);

  // Painter-sorted world objects.
  const items = [];
  const push = (x, y, z, fn) => {
    const dx = x - cam.x, dy = y - cam.y, dz = z - cam.z;
    const depth = dx * cam.f.x + dy * cam.f.y + dz * cam.f.z;
    if (depth > 6 && depth < 5200) items.push({ depth, fn });
  };
  for (const isl of st.world.islands) push(isl.x, isl.h / 2, isl.z, () => drawIsland(ctx, isl, project));
  for (const tw of st.world.towers) push(tw.x, tw.h / 2, tw.z, () => drawTower(ctx, tw, project, t));
  for (const m of st.world.mines) if (m.alive) push(m.x, m.y, m.z, () => drawMine(ctx, m, project, t));
  for (const pk of st.world.pickups) if (!pk.taken) push(pk.x, pk.y, pk.z, () => drawPickup(ctx, pk, project, t));
  for (const cl of st.world.clouds) push(cl.x, cl.y, cl.z, () => drawCloud(ctx, cl, project, 0.34));
  for (const fl of st.world.birds) push(fl.x, fl.y, fl.z, () => drawBirds(ctx, fl, project, t));
  st.world.rings.forEach((r, i) => {
    if (r.done) return; // threaded rings vanish in a burst of sparks
    push(r.x, r.y, r.z, () => drawRing(ctx, r, project, t, i === st.nextIdx, false));
  });
  if (st.nextIdx >= st.world.rings.length - 1) {
    const b = st.world.beacon;
    push(b.x, b.y, b.z, () => drawRing(ctx, b, project, t, st.nextIdx >= st.world.rings.length, true));
  }
  items.sort((a, b) => b.depth - a.depth);
  for (const it of items) it.fn();

  // Particles (smoke, sparks, ring confetti, splash).
  for (const pt of st.particles) {
    const c = project(pt.x, pt.y, pt.z);
    if (!c) continue;
    ctx.globalAlpha = clampR(pt.life, 0, 1) * 0.85;
    ctx.fillStyle = pt.col;
    ctx.beginPath();
    ctx.arc(c.x, c.y, Math.min(24, Math.max(1, pt.size * c.s * (pt.grow ? (1.6 - pt.life) : 1))), 0, 6.29);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Speed streaks while boosting.
  if (st.boosting && st.mode === 'play') {
    ctx.strokeStyle = 'rgba(200,240,255,0.55)'; ctx.lineWidth = 2.4;
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * 6.28 + Math.sin(i * 9.1) * 0.2;
      const r0 = H * (0.34 + ((i * 37 + (t * 900 | 0)) % 40) / 160);
      const x0 = W / 2 + Math.cos(a) * r0 * 1.5, y0 = H * 0.46 + Math.sin(a) * r0;
      ctx.beginPath(); ctx.moveTo(x0, y0);
      ctx.lineTo(x0 + Math.cos(a) * 46, y0 + Math.sin(a) * 30); ctx.stroke();
    }
  }

  drawPlane(ctx, W, H, st, t);

  if (st.mode === 'play' || st.mode === 'pause') {
    drawObjectiveMarker(ctx, W, H, st, project, t);
    drawHUD(ctx, W, H, st, t);
  }

  // Damage vignette.
  if (st.damageFlash > 0) {
    const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.32, W / 2, H / 2, H * 0.85);
    g.addColorStop(0, 'rgba(255,40,30,0)');
    g.addColorStop(1, `rgba(255,40,30,${0.5 * st.damageFlash})`);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }
  // Soft cinematic vignette always.
  const v = ctx.createRadialGradient(W / 2, H / 2, H * 0.55, W / 2, H / 2, H * 1.05);
  v.addColorStop(0, 'rgba(6,8,24,0)'); v.addColorStop(1, 'rgba(6,8,24,0.34)');
  ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
};
