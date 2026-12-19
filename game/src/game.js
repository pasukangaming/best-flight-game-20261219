'use strict';
/* Gale Courier — game state, flight model, input and screens. */
(function () {
  const $ = (id) => document.getElementById(id);
  const canvas = $('sky'), ctx = canvas.getContext('2d');
  const clamp = GC.clamp;
  const params = new URLSearchParams(location.search);
  const shot = params.get('shot') || '';

  const st = {
    mode: 'title',           // title | play | pause | win | loss
    courseId: 0, difficulty: 'pilot',
    world: null,
    plane: { x: 0, y: 225, z: -60, yaw: 0.1, pitch: 0.02, roll: -0.16, speed: 105, throttle: 0.72 },
    nextIdx: 0, score: 0, campaign: 0, combo: 1, comboTimer: 0, cargo: 0,
    hull: 100, hullMax: 100, fuel: 1, boost: 0.7, boosting: false,
    timeLeft: 95, elapsed: 0, windNow: 0, stalled: false,
    shake: 0, damageFlash: 0, invuln: 0, aimX: 0,
    particles: [], best: 0, ringsHit: 0, centreHits: 0, stallBeep: 0,
    prevSigned: null, finished: false
  };
  try { st.best = parseInt(localStorage.getItem('gale-courier-best') || '0', 10) || 0; } catch (e) { /* private mode */ }

  const keys = new Set();
  const mouse = { x: 0, y: 0, active: false, down: false, lastMove: -9 };
  let toastTimer = 0;

  function toast(main, sub) {
    const el = $('toast');
    el.innerHTML = main + (sub ? `<small>${sub}</small>` : '');
    el.classList.remove('hidden');
    el.style.opacity = '1';
    toastTimer = 2.1;
  }

  function show(id) {
    for (const s of ['screen-title', 'screen-pause', 'screen-win', 'screen-loss']) {
      $(s).classList.toggle('hidden', s !== id);
    }
  }

  function loadWorld() {
    st.world = GC.buildCourse(st.courseId, st.difficulty);
  }

  function resetPlaneToSpawn() {
    const s = st.world.spawn;
    Object.assign(st.plane, {
      x: s.x, y: s.y, z: s.z, yaw: s.heading, pitch: 0.03, roll: 0,
      speed: 108, throttle: 0.74
    });
  }

  function startCourse(courseId, keepCampaign) {
    st.courseId = courseId;
    loadWorld();
    resetPlaneToSpawn();
    st.nextIdx = 0; st.score = 0; st.combo = 1; st.comboTimer = 0; st.cargo = 0;
    st.hullMax = st.world.diff.hull; st.hull = st.hullMax;
    st.fuel = 1; st.boost = 0.7; st.boosting = false;
    st.timeLeft = st.world.timeLimit; st.elapsed = 0;
    st.shake = 0; st.damageFlash = 0; st.invuln = 0; st.stalled = false;
    st.particles = []; st.ringsHit = 0; st.centreHits = 0; st.prevSigned = null;
    st.finished = false;
    if (!keepCampaign) st.campaign = 0;
    st.mode = 'play';
    show(null);
    GC.Sound.unlock(); GC.Sound.startEngine();
    toast(`${st.world.course.icon} ${st.world.course.name}`,
      `THREAD ${st.world.rings.length} RINGS · THEN THE BEACON`);
  }

  function saveBest() {
    const total = st.campaign + st.score;
    if (total > st.best) {
      st.best = total;
      try { localStorage.setItem('gale-courier-best', String(st.best)); } catch (e) { /* ignore */ }
    }
    $('best-line').textContent = st.best > 0
      ? `🏆 Best campaign score ${st.best.toLocaleString('en-US')}` : 'No deliveries yet — the sky is yours, courier.';
  }

  function burst(x, y, z, col, n, speed, size, life) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.28, b = Math.random() * 6.28;
      st.particles.push({
        x, y, z,
        vx: Math.cos(a) * Math.cos(b) * speed * (0.4 + Math.random()),
        vy: Math.sin(b) * speed * 0.8 + 12,
        vz: Math.sin(a) * Math.cos(b) * speed * (0.4 + Math.random()),
        col, size: size * (0.6 + Math.random()), life: life * (0.6 + Math.random() * 0.7),
        maxLife: life, grow: col.indexOf('90,90') >= 0
      });
    }
  }

  function damage(amount, why) {
    if (st.invuln > 0 || st.mode !== 'play') return;
    st.hull -= amount;
    st.invuln = 1.25; st.shake = 1; st.damageFlash = 1;
    st.combo = 1; st.comboTimer = 0;
    GC.Sound.thud();
    toast('💥 ' + why, `HULL ${Math.max(0, Math.ceil(st.hull))}`);
    burst(st.plane.x, st.plane.y, st.plane.z, 'rgba(255,150,60,1)', 22, 46, 5, 0.8);
    if (st.hull <= 0) lose('Your courier plane broke apart mid-route. The mail is confetti now.', '💥 Shot out of the sky');
  }

  function lose(reason, title) {
    if (st.mode !== 'play') return;
    st.mode = 'loss'; st.finished = true;
    st.hull = Math.max(0, st.hull);
    GC.Sound.boom(); GC.Sound.stopEngine(); GC.Sound.sad();
    burst(st.plane.x, Math.max(16, st.plane.y), st.plane.z, 'rgba(255,120,50,1)', 60, 70, 7, 1.4);
    burst(st.plane.x, Math.max(10, st.plane.y), st.plane.z, 'rgba(90,90,110,0.9)', 40, 34, 10, 2.2);
    if (st.plane.y < 40) burst(st.plane.x, 6, st.plane.z, 'rgba(190,240,255,1)', 70, 55, 6, 1.3);
    saveBest();
    $('loss-title').textContent = title || '💥 Down in the drink';
    $('loss-reason').textContent = reason;
    $('loss-stats').innerHTML =
      `Course <b>${st.world.course.name}</b> · rings <b>${st.ringsHit}/${st.world.rings.length}</b>\n` +
      `Score <b>${(st.campaign + st.score).toLocaleString('en-US')}</b> · cargo 📦 <b>${st.cargo}</b> · best <b>${st.best.toLocaleString('en-US')}</b>`;
    show('screen-loss');
  }

  function winCourse() {
    st.mode = 'win'; st.finished = true;
    const timeBonus = Math.round(st.timeLeft) * 25;
    const hullBonus = Math.round(st.hull) * 8;
    st.score += timeBonus + hullBonus;
    st.campaign += st.score;
    const campaignDone = st.courseId >= GC.COURSES.length - 1;
    const stars = st.hull / st.hullMax > 0.72 && st.centreHits >= 3 ? 3
      : st.hull / st.hullMax > 0.42 ? 2 : 1;
    GC.Sound.fanfare(); GC.Sound.stopEngine();
    const b = st.world.beacon;
    burst(b.x, b.y, b.z, 'rgba(255,201,77,1)', 70, 80, 6, 1.6);
    burst(b.x, b.y, b.z, 'rgba(55,224,200,1)', 50, 62, 5, 1.4);
    saveBest();
    $('win-kicker').textContent = campaignDone ? 'CAMPAIGN COMPLETE · ALL MAIL DELIVERED' : 'DELIVERY COMPLETE';
    $('win-title').textContent = campaignDone ? '🏆 Postmaster of the Ember Isles!' : '📬 Mail delivered!';
    $('win-stars').textContent = '★★★'.slice(0, stars) + '☆☆☆'.slice(0, 3 - stars);
    $('win-stats').innerHTML =
      `<b>${st.world.course.name}</b> cleared in <b>${st.elapsed.toFixed(1)}s</b> · rings <b>${st.ringsHit}/${st.world.rings.length}</b> · dead-centre <b>${st.centreHits}</b>\n` +
      `Time bonus <b>+${timeBonus.toLocaleString('en-US')}</b> · hull bonus <b>+${hullBonus.toLocaleString('en-US')}</b> · cargo 📦 <b>${st.cargo}</b>\n` +
      `Campaign score <b>${st.campaign.toLocaleString('en-US')}</b> · best <b>${st.best.toLocaleString('en-US')}</b>`;
    $('btn-next').textContent = campaignDone ? '↻ Fly the campaign again' : `▶ Next: ${GC.COURSES[st.courseId + 1].name}`;
    show('screen-win');
  }

  /* ---------------- flight model ---------------- */
  function step(dt, t) {
    const p = st.plane;
    if (st.mode === 'title' || st.mode === 'win' || st.mode === 'loss') {
      // Cinematic drift behind the menus: gentle banked cruise.
      p.yaw += Math.sin(t * 0.07) * 0.02 * dt;
      p.roll += ((-0.16 + Math.sin(t * 0.23) * 0.1) - p.roll) * dt * 0.8;
      p.pitch += ((0.02 + Math.sin(t * 0.31) * 0.02) - p.pitch) * dt;
      const sp = st.mode === 'loss' ? 26 : 88;
      p.x += Math.sin(p.yaw) * sp * dt;
      p.z += Math.cos(p.yaw) * sp * dt;
      p.y += Math.sin(p.pitch) * sp * dt;
      p.y = clamp(p.y, 150, 330);
      if (p.z > 2600 || Math.abs(p.x) > 2400) { p.x = -40; p.y = 232; p.z = -140; p.yaw = 0.12; }
      updateParticles(dt);
      if (st.mode === 'loss' && Math.random() < 0.5) {
        burst(p.x, p.y - 4, p.z, 'rgba(90,90,110,0.9)', 2, 8, 9, 1.8);
      }
      return;
    }
    if (st.mode !== 'play') return;

    st.elapsed += dt;
    st.timeLeft -= dt;
    if (st.timeLeft <= 0) {
      st.timeLeft = 0;
      lose('The storm clock hit zero and the sky-lanes closed. The mail never arrived.', '⏱ Out of time');
      return;
    }
    st.invuln = Math.max(0, st.invuln - dt);
    st.shake = Math.max(0, st.shake - dt * 2.4);
    st.damageFlash = Math.max(0, st.damageFlash - dt * 1.8);
    if (st.comboTimer > 0) { st.comboTimer -= dt; if (st.comboTimer <= 0) st.combo = 1; }

    /* Inputs → desired pitch / roll. */
    let pitchIn = 0, rollIn = 0;
    if (keys.has('KeyW') || keys.has('ArrowUp')) pitchIn += 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) pitchIn -= 1;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) rollIn -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) rollIn += 1;
    if (mouse.active && t - mouse.lastMove < 4 && pitchIn === 0 && rollIn === 0) {
      rollIn = clamp(mouse.x * 1.5, -1, 1);
      pitchIn = clamp(-mouse.y * 1.35, -1, 1);
      if (Math.abs(rollIn) < 0.07) rollIn = 0;
      if (Math.abs(pitchIn) < 0.07) pitchIn = 0;
    }
    st.aimX += (rollIn - st.aimX) * Math.min(1, dt * 6);

    if (keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('Equal')) {
      p.throttle = clamp(p.throttle + dt * 0.55, 0, 1);
    }
    if (keys.has('ControlLeft') || keys.has('ControlRight') || keys.has('Minus')) {
      p.throttle = clamp(p.throttle - dt * 0.55, 0, 1);
    }

    const wantBoost = (keys.has('Space') || mouse.down) && st.boost > 0.01 && st.fuel > 0;
    st.boosting = !!wantBoost;
    if (st.boosting) st.boost = clamp(st.boost - dt * 0.3, 0, 1);
    else st.boost = clamp(st.boost + dt * 0.045, 0, 1);

    /* Attitude. Banking turns the nose; pitch eases back toward level. */
    const targetRoll = rollIn * 1.02;
    p.roll += (targetRoll - p.roll) * Math.min(1, dt * 4.6);
    p.yaw += Math.sin(p.roll) * 0.92 * dt * clamp(p.speed / 115, 0.55, 1.35);
    p.pitch = clamp(p.pitch + pitchIn * dt * 0.95 - p.pitch * dt * (pitchIn === 0 ? 0.55 : 0.06), -0.64, 0.56);

    /* Speed: throttle + boost − gravity of the climb. */
    const targetSpeed = st.fuel > 0
      ? 34 + p.throttle * 98 + (st.boosting ? 58 : 0)
      : 30;
    p.speed += (targetSpeed - p.speed) * Math.min(1, dt * 0.75);
    p.speed = clamp(p.speed - Math.sin(p.pitch) * 30 * dt, 16, 222);

    st.stalled = p.speed < 54 && p.pitch > 0.12;
    if (st.stalled) {
      p.pitch -= dt * 0.85;               // nose drops on its own
      p.y -= dt * 26;
      st.shake = Math.max(st.shake, 0.35);
      st.stallBeep -= dt;
      if (st.stallBeep <= 0) { GC.Sound.stall(); st.stallBeep = 0.85; }
    }

    /* Crosswind: steady push + gusts, stronger on later courses. */
    st.windNow = Math.sin(t * 0.21 + st.courseId * 2.1) * st.world.windBase
      + Math.sin(t * 0.83 + 1.7) * st.world.windBase * 0.45;

    const prev = { x: p.x, y: p.y, z: p.z };
    const cp = Math.cos(p.pitch);
    p.x += (Math.sin(p.yaw) * cp * p.speed + st.windNow * 2.1) * dt;
    p.y += Math.sin(p.pitch) * p.speed * dt - (p.speed < 46 ? (46 - p.speed) * 0.55 * dt : 0);
    p.z += Math.cos(p.yaw) * cp * p.speed * dt;
    if (p.y > 640) { p.y = 640; p.pitch = Math.min(p.pitch, -0.05); }

    /* Fuel. */
    if (st.fuel > 0) {
      st.fuel = clamp(st.fuel - dt * (0.0028 + p.throttle * 0.0038 + (st.boosting ? 0.006 : 0)), 0, 1);
    }

    checkObjective(prev);
    checkHazards(dt);
    checkPickups();
    updateParticles(dt);

    if (st.hull / st.hullMax < 0.45 && Math.random() < 0.65) {
      burst(p.x, p.y - 3, p.z, 'rgba(90,90,110,0.9)', 1, 6, 8, 1.5);
    }
    GC.Sound.engine(p.throttle, p.speed, st.boosting);

    if (p.y <= 13) {
      p.y = 13;
      lose(st.fuel <= 0
        ? 'Tanks dry and nowhere to glide but the sea. Splash — the Ember Post sends its regrets.'
        : 'You clipped the waves at full chat. The lantern fish are reading your mail now.');
    }
  }

  function updateParticles(dt) {
    for (let i = st.particles.length - 1; i >= 0; i--) {
      const pt = st.particles[i];
      pt.life -= dt / (pt.maxLife || 1);
      pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.z += pt.vz * dt;
      pt.vy -= 22 * dt;
      if (pt.life <= 0) st.particles.splice(i, 1);
    }
  }

  function checkObjective(prev) {
    const target = st.nextIdx < st.world.rings.length
      ? st.world.rings[st.nextIdx] : st.world.beacon;
    const signed = (q) => (q.x - target.x) * target.nx + (q.z - target.z) * target.nz;
    const s0 = signed(prev), s1 = signed(st.plane);
    if ((s0 < 0 && s1 >= 0) || (s0 > 0 && s1 <= 0)) {
      const dx = st.plane.x - target.x, dy = st.plane.y - target.y, dz = st.plane.z - target.z;
      const along = dx * target.nx + dz * target.nz;
      const radial = Math.hypot(dx - target.nx * along, dy, dz - target.nz * along);
      if (radial <= target.r) {
        if (target.beacon) { winCourse(); return; }
        target.done = true;
        st.nextIdx++;
        st.ringsHit++;
        const centre = radial <= target.r * 0.36;
        if (centre) st.centreHits++;
        st.combo = Math.min(8, st.combo + (centre ? 1 : 0));
        st.comboTimer = 12;
        const gained = Math.round((500 + (centre ? 300 : 0)) * st.combo * st.world.diff.score);
        st.score += gained;
        st.boost = clamp(st.boost + (centre ? 0.34 : 0.14), 0, 1);
        st.timeLeft += centre ? 4 : 2;
        GC.Sound.ring(st.combo);
        if (centre) GC.Sound.centre();
        burst(target.x, target.y, target.z, centre ? 'rgba(255,201,77,1)' : 'rgba(55,224,200,1)', centre ? 46 : 28, 58, 5.5, 1.1);
        toast(centre ? '🎯 DEAD CENTRE!' : '✦ RING THREADED',
          `+${gained.toLocaleString('en-US')} · COMBO ×${st.combo}${st.nextIdx >= st.world.rings.length ? ' · BEACON AHEAD ★' : ''}`);
        st.prevSigned = null;
        return;
      }
      if (radial <= target.r * 1.9) {
        toast('😬 SO CLOSE — CIRCLE BACK', 'THE GOLD RING IS STILL YOUR TARGET');
        GC.Sound.count();
      }
    }
  }

  function checkHazards(dt) {
    const p = st.plane;
    for (const m of st.world.mines) {
      if (!m.alive) continue;
      const d = Math.hypot(p.x - m.x, p.y - m.y, p.z - m.z);
      if (d < 30) {
        m.alive = false;
        burst(m.x, m.y, m.z, 'rgba(255,110,50,1)', 46, 78, 7, 1.2);
        GC.Sound.boom();
        st.invuln = 0; // a mine always bites
        damage(24, 'SKY-MINE!');
        p.speed = Math.max(52, p.speed * 0.72);
        return;
      }
    }
    if (st.invuln > 0) return;
    for (const tw of st.world.towers) {
      if (Math.hypot(p.x - tw.x, p.z - tw.z) < 27 && p.y < tw.h + 8) {
        damage(18, 'LIGHTHOUSE CLIP!');
        p.yaw += 0.5; p.y = tw.h + 26;
        return;
      }
    }
    for (const isl of st.world.islands) {
      const d = Math.hypot(p.x - isl.x, p.z - isl.z);
      if (d < isl.r * 0.82) {
        const groundY = isl.h * (1 - d / isl.r) + 9;
        if (p.y < groundY) {
          if (isl.h > 240 && p.y < groundY - 46) {
            st.invuln = 0;
            damage(999, 'INTO THE PEAK!');
          } else {
            damage(16, 'ISLAND SCRAPE!');
            p.y = groundY + 30; p.pitch = Math.max(p.pitch, 0.22);
          }
          return;
        }
      }
    }
  }

  function checkPickups() {
    const p = st.plane;
    for (const pk of st.world.pickups) {
      if (pk.taken) continue;
      if (Math.hypot(p.x - pk.x, p.y - pk.y, p.z - pk.z) < 40) {
        pk.taken = true;
        GC.Sound.pickup();
        let msg = '';
        if (pk.kind === 'fuel') { st.fuel = clamp(st.fuel + 0.42, 0, 1); msg = '⛽ +FUEL'; }
        if (pk.kind === 'repair') { st.hull = clamp(st.hull + 30, 0, st.hullMax); msg = '🔧 HULL PATCHED +30'; }
        if (pk.kind === 'boost') { st.boost = 1; msg = '⚡ BOOST FULL'; }
        if (pk.kind === 'cargo') {
          st.cargo++;
          const gained = Math.round(750 * st.world.diff.score);
          st.score += gained; msg = `📦 BONUS CARGO +${gained}`;
        }
        burst(pk.x, pk.y, pk.z, 'rgba(255,240,190,1)', 26, 48, 5, 0.9);
        toast(msg, '');
      }
    }
  }

  /* ---------------- UI wiring ---------------- */
  function buildCourseCards() {
    const wrap = $('course-cards');
    wrap.innerHTML = '';
    GC.COURSES.forEach((c, i) => {
      const b = document.createElement('button');
      b.className = 'course' + (i === st.courseId ? ' on' : '');
      b.innerHTML = `<span class="no">COURSE ${i + 1}</span><h3>${c.icon} ${c.name}</h3>` +
        `<p>${c.blurb}</p><p class="meta">${c.rings} rings · par ${c.par}s · wind ${c.wind} kt</p>`;
      b.addEventListener('click', () => {
        st.courseId = i; GC.Sound.click();
        loadWorld(); resetScenic();
        buildCourseCards();
      });
      wrap.appendChild(b);
    });
  }

  function resetScenic() {
    Object.assign(st.plane, { x: -40, y: 232, z: -140, yaw: 0.12, pitch: 0.02, roll: -0.16, speed: 105, throttle: 0.72 });
    st.nextIdx = 0;
  }

  document.querySelectorAll('#difficulty button').forEach((b) => {
    b.addEventListener('click', () => {
      st.difficulty = b.dataset.diff;
      document.querySelectorAll('#difficulty button').forEach((x) =>
        x.classList.toggle('on', x === b));
      GC.Sound.click(); loadWorld();
    });
  });
  $('btn-start').addEventListener('click', () => { GC.Sound.click(); startCourse(st.courseId, false); });
  $('btn-how').addEventListener('click', () => { $('howto').classList.remove('hidden'); GC.Sound.click(); });
  $('btn-how-close').addEventListener('click', () => { $('howto').classList.add('hidden'); GC.Sound.click(); });
  $('btn-sound').addEventListener('click', (e) => {
    GC.Sound.unlock();
    e.target.textContent = GC.Sound.toggle() ? '🔇 Sound off' : '🔊 Sound on';
  });
  $('btn-resume').addEventListener('click', resume);
  $('btn-restart').addEventListener('click', () => startCourse(st.courseId, st.campaign > 0));
  $('btn-quit').addEventListener('click', toTitle);
  $('btn-next').addEventListener('click', () => {
    if (st.courseId >= GC.COURSES.length - 1) startCourse(0, false);
    else startCourse(st.courseId + 1, true);
  });
  $('btn-win-title').addEventListener('click', toTitle);
  $('btn-retry').addEventListener('click', () => startCourse(st.courseId, st.campaign > 0));
  $('btn-loss-title').addEventListener('click', toTitle);

  function pause() {
    if (st.mode !== 'play') return;
    st.mode = 'pause';
    GC.Sound.stopEngine();
    $('pause-stats').innerHTML =
      `<b>${st.world.course.name}</b> · ring <b>${Math.min(st.nextIdx + 1, st.world.rings.length)}/${st.world.rings.length}</b>\n` +
      `Score <b>${(st.campaign + st.score).toLocaleString('en-US')}</b> · hull <b>${Math.ceil(st.hull)}</b> · clock <b>${Math.ceil(st.timeLeft)}s</b>`;
    show('screen-pause');
  }
  function resume() {
    if (st.mode !== 'pause') return;
    st.mode = 'play'; show(null);
    GC.Sound.startEngine();
  }
  function toTitle() {
    st.mode = 'title';
    GC.Sound.stopEngine();
    loadWorld(); resetScenic(); buildCourseCards(); saveBest();
    show('screen-title');
  }

  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    keys.add(e.code);
    if (e.code === 'KeyM') {
      GC.Sound.unlock();
      $('btn-sound').textContent = GC.Sound.toggle() ? '🔇 Sound off' : '🔊 Sound on';
    }
    if (e.code === 'KeyP' || e.code === 'Escape') {
      if (st.mode === 'play') pause(); else if (st.mode === 'pause') resume();
    }
    if (e.code === 'Enter') {
      if (st.mode === 'title') startCourse(st.courseId, false);
      else if (st.mode === 'win') $('btn-next').click();
      else if (st.mode === 'loss') startCourse(st.courseId, st.campaign > 0);
    }
    if (e.code === 'KeyR' && (st.mode === 'play' || st.mode === 'pause' || st.mode === 'loss')) {
      startCourse(st.courseId, st.campaign > 0);
    }
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  window.addEventListener('blur', () => { keys.clear(); mouse.down = false; if (st.mode === 'play') pause(); });

  canvas.addEventListener('mousemove', (e) => {
    const r = canvas.getBoundingClientRect();
    mouse.x = ((e.clientX - r.left) / r.width) * 2 - 1;
    mouse.y = ((e.clientY - r.top) / r.height) * 2 - 1;
    mouse.active = true;
    mouse.lastMove = performance.now() / 1000;
  });
  canvas.addEventListener('mousedown', () => { mouse.down = true; GC.Sound.unlock(); });
  window.addEventListener('mouseup', () => { mouse.down = false; });

  /* ---------------- screenshot staging ---------------- */
  function stageShot() {
    if (shot === 'play') {
      startCourse(0, false);
      const ring = st.world.rings[2];
      st.world.rings[0].done = true; st.world.rings[1].done = true;
      st.nextIdx = 2; st.ringsHit = 2; st.centreHits = 1;
      const sx = ring.x - ring.nx * 400 + ring.nz * 80;
      const sz = ring.z - ring.nz * 400 - ring.nx * 80;
      Object.assign(st.plane, {
        x: sx, y: ring.y + 30, z: sz,
        yaw: Math.atan2(ring.x - sx, ring.z - sz), pitch: 0.0, roll: -0.2, speed: 122, throttle: 0.8
      });
      st.score = 2850; st.combo = 3; st.comboTimer = 9; st.cargo = 1;
      st.hull = 86; st.fuel = 0.74; st.boost = 0.62; st.timeLeft = 72;
      toast('🎯 DEAD CENTRE!', '+2,400 · COMBO ×3');
    } else if (shot === 'win') {
      st.courseId = 2; loadWorld(); resetScenic();
      st.mode = 'win'; st.campaign = 18450; st.score = 0;
      st.ringsHit = 16; st.centreHits = 7; st.cargo = 3; st.elapsed = 148.2;
      st.hull = 78; st.hullMax = 100; st.nextIdx = 16;
      st.world.rings.forEach((r) => { r.done = true; });
      $('win-kicker').textContent = 'CAMPAIGN COMPLETE · ALL MAIL DELIVERED';
      $('win-title').textContent = '🏆 Postmaster of the Ember Isles!';
      $('win-stars').textContent = '★★★';
      $('win-stats').innerHTML =
        `<b>Stormgate Run</b> cleared in <b>148.2s</b> · rings <b>16/16</b> · dead-centre <b>7</b>\n` +
        `Time bonus <b>+425</b> · hull bonus <b>+624</b> · cargo 📦 <b>3</b>\n` +
        `Campaign score <b>18,450</b> · best <b>${Math.max(st.best, 18450).toLocaleString('en-US')}</b>`;
      $('btn-next').textContent = '↻ Fly the campaign again';
      show('screen-win');
    } else if (shot === 'loss') {
      st.courseId = 1; loadWorld();
      Object.assign(st.plane, { x: -30, y: 205, z: -120, yaw: 0.16, pitch: -0.18, roll: 0.62, speed: 60, throttle: 0.2 });
      st.mode = 'loss'; st.hull = 0; st.ringsHit = 7; st.cargo = 2; st.score = 6420;
      st.world.rings.forEach((r, i) => { r.done = i < 7; });
      st.nextIdx = 7;
      for (let i = 0; i < 26; i++) {
        burst(st.plane.x + (Math.random() - 0.5) * 60, st.plane.y + Math.random() * 40,
          st.plane.z - Math.random() * 160, 'rgba(90,90,110,0.9)', 1, 5, 11, 2.4);
      }
      $('loss-title').textContent = '💥 Down in the drink';
      $('loss-reason').textContent = 'A sky-mine took the wing clean off over The Broken Crown. The lantern fish are reading your mail now.';
      $('loss-stats').innerHTML =
        `Course <b>The Broken Crown</b> · rings <b>7/12</b>\n` +
        `Score <b>6,420</b> · cargo 📦 <b>2</b> · best <b>${Math.max(st.best, 6420).toLocaleString('en-US')}</b>`;
      show('screen-loss');
    }
  }

  /* ---------------- main loop ---------------- */
  loadWorld();
  resetScenic();
  buildCourseCards();
  saveBest();
  show('screen-title');
  if (shot) stageShot();

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const t = now / 1000;
    if (toastTimer > 0) {
      toastTimer -= dt;
      if (toastTimer <= 0) $('toast').style.opacity = '0';
    }
    step(dt, t);
    GC.render(ctx, canvas.width, canvas.height, st, t);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  window.__game = { state: st, startCourse, version: '1.0.0' };
})();
