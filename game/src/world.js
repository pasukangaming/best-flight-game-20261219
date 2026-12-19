'use strict';
/* Gale Courier — course generation. Everything is seeded, so a course is
   identical on every load (and screenshot staging is deterministic). */
window.GC = window.GC || {};

GC.mulberry32 = function (seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

GC.DIFFICULTY = {
  cadet: { label: 'Cadet', time: 1.35, hull: 130, wind: 0.45, score: 0.8, ringR: 1.18 },
  pilot: { label: 'Pilot', time: 1.0, hull: 100, wind: 1.0, score: 1.0, ringR: 1.0 },
  ace:   { label: 'Ace',   time: 0.78, hull: 80, wind: 1.7, score: 1.6, ringR: 0.86 }
};

GC.COURSES = [
  {
    id: 0, name: 'Lantern Shoals', icon: '🏮', seed: 1912, rings: 8, par: 95,
    wind: 3, mines: 5, towers: 3, ringR: 46, spacing: 330,
    blurb: 'A gentle dawn run over fishing lanterns and low green islets. Learn the ropes, courier.'
  },
  {
    id: 1, name: 'The Broken Crown', icon: '👑', seed: 4242, rings: 12, par: 130,
    wind: 7, mines: 13, towers: 7, ringR: 40, spacing: 340,
    blurb: 'Jagged peaks, lighthouse towers and a crosswind with opinions. Mind the sky-mines.'
  },
  {
    id: 2, name: 'Stormgate Run', icon: '⛈️', seed: 777, rings: 16, par: 165,
    wind: 12, mines: 24, towers: 11, ringR: 34, spacing: 350,
    blurb: 'The last mail before the storm. Tight rings, thick mines, wind that shoves back.'
  }
];

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
GC.clamp = clamp;

/* Build one course. Rings snake forward (+Z is "north" at spawn); each ring
   stores a unit normal pointing along the intended flight direction so the
   game can detect a clean pass through its plane. */
GC.buildCourse = function (courseId, difficultyKey) {
  const c = GC.COURSES[courseId];
  const diff = GC.DIFFICULTY[difficultyKey] || GC.DIFFICULTY.pilot;
  const rnd = GC.mulberry32(c.seed * 1000 + courseId * 77 + 13);

  const rings = [];
  let x = 0, y = 210, z = 420, heading = 0;
  for (let i = 0; i < c.rings; i++) {
    const turn = (rnd() - 0.5) * (0.55 + courseId * 0.16);
    heading = clamp(heading + turn, -0.85, 0.85);
    const step = c.spacing * (0.9 + rnd() * 0.25);
    x += Math.sin(heading) * step;
    z += Math.cos(heading) * step;
    y = clamp(y + (rnd() - 0.48) * 150, 105, 430);
    rings.push({
      i, x, y, z, r: c.ringR * diff.ringR, heading,
      nx: Math.sin(heading), ny: 0, nz: Math.cos(heading),
      done: false, spin: rnd() * Math.PI * 2
    });
  }
  // Delivery beacon: one final, larger golden gate past the last ring.
  const last = rings[rings.length - 1];
  const beacon = {
    i: c.rings, x: last.x + Math.sin(last.heading) * 430,
    y: clamp(last.y + 30, 130, 420), z: last.z + Math.cos(last.heading) * 430,
    r: 62 * diff.ringR, heading: last.heading,
    nx: Math.sin(last.heading), ny: 0, nz: Math.cos(last.heading),
    done: false, spin: 0, beacon: true
  };

  const spanZ = beacon.z + 900;
  const islands = [];
  for (let i = 0; i < 46 + courseId * 14; i++) {
    const ix = (rnd() - 0.5) * 5200;
    const iz = -500 + rnd() * (spanZ + 1200);
    // Keep the immediate ring line mostly clear; a peak near a ring is a
    // deliberate hazard, a peak *inside* a ring would be unfair.
    let nearRing = false;
    for (const r of rings) {
      const dx = ix - r.x, dz = iz - r.z;
      if (dx * dx + dz * dz < 190 * 190) { nearRing = true; break; }
    }
    const tall = rnd() < 0.3 + courseId * 0.12;
    islands.push({
      x: ix, z: iz, r: 130 + rnd() * 250,
      h: nearRing ? 40 + rnd() * 60 : (tall ? 190 + rnd() * 300 : 45 + rnd() * 130),
      hue: rnd(), seed: rnd() * 100, palms: 2 + (rnd() * 5 | 0)
    });
  }

  const towers = [];
  for (let i = 0; i < c.towers; i++) {
    const anchor = rings[1 + (rnd() * (rings.length - 1) | 0)];
    const side = rnd() < 0.5 ? -1 : 1;
    towers.push({
      x: anchor.x + side * (150 + rnd() * 160),
      z: anchor.z + (rnd() - 0.5) * 260,
      h: 150 + rnd() * 190, r: 17, blink: rnd() * 6.28
    });
  }

  const mines = [];
  for (let i = 0; i < c.mines; i++) {
    const anchor = rings[(rnd() * rings.length) | 0];
    const ang = rnd() * Math.PI * 2, dist = 120 + rnd() * 190;
    mines.push({
      x: anchor.x + Math.cos(ang) * dist,
      y: clamp(anchor.y + (rnd() - 0.5) * 170, 70, 480),
      z: anchor.z + Math.sin(ang) * dist,
      r: 15, bob: rnd() * 6.28, alive: true
    });
  }

  const pickups = [];
  const kinds = ['fuel', 'cargo', 'repair', 'fuel', 'cargo', 'boost'];
  for (let i = 0; i < kinds.length + courseId * 2; i++) {
    const a = rings[(rnd() * rings.length) | 0];
    const b = rings[Math.min(rings.length - 1, a.i + 1)];
    const t = 0.35 + rnd() * 0.4;
    pickups.push({
      kind: kinds[i % kinds.length],
      x: a.x + (b.x - a.x) * t + (rnd() - 0.5) * 90,
      y: clamp(a.y + (b.y - a.y) * t + (rnd() - 0.5) * 70, 80, 460),
      z: a.z + (b.z - a.z) * t,
      taken: false, spin: rnd() * 6.28
    });
  }

  const clouds = [];
  for (let i = 0; i < 90; i++) {
    clouds.push({
      x: (rnd() - 0.5) * 6000, y: 300 + rnd() * 420,
      z: -600 + rnd() * (spanZ + 1600), s: 60 + rnd() * 150, seed: rnd() * 100
    });
  }

  const birds = [];
  for (let i = 0; i < 7; i++) {
    birds.push({
      x: (rnd() - 0.5) * 1600, y: 240 + rnd() * 200,
      z: 600 + rnd() * spanZ * 0.7, ph: rnd() * 6.28, n: 3 + (rnd() * 4 | 0)
    });
  }

  return {
    course: c, diff, rings, beacon, islands, towers, mines, pickups, clouds, birds,
    windBase: c.wind * diff.wind,
    timeLimit: Math.round(c.par * diff.time),
    spawn: { x: 0, y: 215, z: 0, heading: 0 }
  };
};
