// Everything alive in the pond besides the simulation: koi drawing, turtles, butterflies, petals, weather.
(function (root) {
  'use strict';
  const { PALETTES, fishPalette, BODY, clamp, wrap, fishPose } = root.PondCore;
  const { halfWidth, girthOf } = root.PondArt;
  const TAU = Math.PI * 2;
  const rgb = h => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];

  // Things above the water in the painted pond (assets/pond.webp, 1672×941), fitted to the painting's edges:
  // [x, y, rx, kind, ry, rotation]; l = lotus/pennywort leaf, f = flower or petal, b = lotus bud, r = rock breaking the surface.
  const FLOATERS = [[1419,10,73,'l'],[1450,120,60,'l',52],[1504,231,55,'l',45],[1609,267,66,'l'],[1645,452,66,'l',64],[1565,147,48,'f',40],[1538,41,17,'b',22],[1579,395,30,'f',26],[1635,351,14,'b',17],[1398,202,14,'f',20,-.3],[1550,503,21,'f',13,.35],
    [1352,161,18,'l'],[1373,131,16,'l'],[1310,103,15,'l'],[1284,121,14,'l'],[1311,148,13,'l'],[1332,39,14,'l'],[1293,11,10,'l'],[1503,52,15,'l'],[1539,83,28,'l'],[1513,139,13,'l'],[1628,201,22,'l'],[1657,183,13,'l'],[1653,217,17,'l'],[1518,289,15,'l'],[1526,299,14,'l'],[1544,318,14,'l'],[1503,339,17,'l'],[1534,356,15,'l'],[1471,363,19,'l'],[1508,377,18,'l'],[1523,413,18,'l'],[1654,376,17,'l'],[1663,322,12,'l'],[1570,539,15,'l'],[1596,529,14,'l'],[1586,567,12,'l'],
    [1654,791,17,'l'],[1622,806,13,'l'],[1641,820,13,'l'],[1606,838,25,'l'],[1663,859,15,'l'],[1624,885,22,'l'],[1663,893,15,'l'],[1536,740,59,'r',47],[1639,628,51,'r',55],
    [36,550,50,'l',54],[175,732,71,'l',65],[11,741,50,'l'],[65,848,81,'l'],[196,921,91,'l'],[267,810,43,'l',40],[67,655,49,'f',42],[139,547,17,'b',20,.5],[71,734,14,'b',17],[201,826,30,'f',27],[355,773,21,'f',13,.3],[52,397,16,'f',11],
    [67,463,16,'l'],[104,451,17,'l'],[115,483,17,'l'],[78,497,16,'l'],[101,535,17,'l'],[17,480,16,'l'],[98,603,18,'l'],[145,609,19,'l'],[13,629,13,'l'],[129,643,20,'l'],[165,643,16,'l'],[226,654,14,'l'],[256,653,14,'l'],[251,686,14,'l'],[287,680,16,'l'],[313,704,16,'l'],[259,716,14,'l'],[287,719,15,'l'],[343,725,16,'l'],[310,746,17,'l'],
    [324,892,20,'l'],[357,902,18,'l'],[304,923,17,'l'],[398,888,15,'l'],[393,931,11,'l'],[432,797,14,'l'],[448,826,14,'l'],[59,152,23,'l'],[120,131,17,'l'],[124,166,15,'l'],[102,82,16,'l'],[81,59,17,'l'],[376,80,15,'l'],[224,87,69,'r',56],[432,41,40,'r']];
  const LOTUS = FLOATERS.filter(f => f[3] === 'f' && f[2] > 25);
  // Flowers, buds and petals have pointed tips, so their ellipses are grown a little to take the tips in.
  const grow = f => f[3] === 'f' || f[3] === 'b' ? 1.1 : f[3] === 'l' ? 1.02 : 1;
  // Mask in image space: red = above water (no refraction or caustics), green = casts a shadow on the bed,
  // blue = rests on the water and leaves a wet line (flowers on stalks do not).
  function floatMask(width, height) {
    const k = .5, c = document.createElement('canvas'); c.width = Math.round(width * k); c.height = Math.round(height * k);
    const ctx = c.getContext('2d');
    for (const f of FLOATERS) {
      const [x, y, rx, kind, ry = rx, rot = 0] = f, g = grow(f), stalk = kind === 'b' || (kind === 'f' && rx > 25);
      ctx.fillStyle = kind === 'r' ? 'rgb(215,0,215)' : stalk ? 'rgb(255,255,0)' : 'rgb(255,255,255)';
      ctx.beginPath(); ctx.ellipse(x * k, y * k, rx * g * k, ry * g * k, rot, 0, TAU); ctx.fill();
    }
    return c;
  }

  // Weather looks; night multiplies on top. Arrays are RGB.
  // cloudCover: share of the pond under drifting cloud shadow (1 = overcast); cloudShade: how much a cloud's shadow dims.
  // Caustics, glints, fish highlights and crisp shadows belong to sunlit water only; the renderer takes them away under cloud.
  const LOOKS = {
    sunny: { sunK: 1, bright: 1.02, sat: 1, tint: [1.02, 1, .96], caustic: .26, causticTint: [1, .97, .84], glint: 1, glintColor: [1, .96, .84], sky: [.86, .93, .94], skyK: .025, cloudCover: .14, cloudShade: .3, wave: .6, refract: 14, ripple: 9, shade: .3, shadow: .8, vignette: .5, water: [.34, .47, .4], moon: 0, mist: 0 },
    cloudy: { sunK: .95, bright: .98, sat: .9, tint: [1, 1, 1.01], caustic: .22, causticTint: [1, .97, .88], glint: .8, glintColor: [1, .96, .86], sky: [.82, .87, .88], skyK: .05, cloudCover: .56, cloudShade: .46, wave: .7, refract: 14, ripple: 9, shade: .26, shadow: .78, vignette: .55, water: [.35, .46, .42], moon: 0, mist: 0 },
    rain: { sunK: .4, bright: .76, sat: .66, tint: [.93, .98, 1.04], caustic: .035, causticTint: [.9, .95, 1], glint: .12, glintColor: [.9, .95, 1], sky: [.68, .74, .78], skyK: .13, cloudCover: 1, cloudShade: .08, wave: 1, refract: 15, ripple: 10, shade: .3, shadow: .5, vignette: .65, water: [.3, .39, .38], moon: 0, mist: .1 },
    snow: { sunK: .55, bright: .94, sat: .66, tint: [.99, 1.02, 1.07], caustic: .06, causticTint: [.95, .98, 1], glint: .28, glintColor: [.95, .98, 1], sky: [.9, .93, .96], skyK: .11, cloudCover: .75, cloudShade: .2, wave: .42, refract: 13, ripple: 8, shade: .22, shadow: .5, vignette: .5, water: [.4, .48, .48], moon: 0, mist: .04 }
  };
  // 白昼四时段：同一片水面，光的角度、冷暖与影子长短不同。数值叠在天气之上（夜间不叠）。
  const DAY_PHASES = {
    dawn:  { bright: .82, sat: .84, tint: [.9, .99, 1.12], sky: [.88, .9, .95], skyK: .05, shadow: .55, caustic: .68, glint: .55, sun: [-.6, .3, .74] },
    noon:  { bright: 1, sat: 1, tint: [1, 1, 1], sky: null, skyK: 0, shadow: 1, caustic: 1, glint: 1, sun: [-.45, .45, .77] },
    slant: { bright: .95, sat: 1.02, tint: [1.07, .99, .9], sky: [.93, .89, .82], skyK: .015, shadow: .9, caustic: .85, glint: 1.1, sun: [.55, .34, .76] },
    dusk:  { bright: .78, sat: .88, tint: [1.12, .9, .8], sky: [.86, .72, .72], skyK: .04, shadow: .5, caustic: .45, glint: .6, sun: [.62, .18, .76] }
  };
  function lookFor(weather, night, rain = .5, snow = .5, dayPhase = 'noon') {
    const l = JSON.parse(JSON.stringify(LOOKS[weather] || LOOKS.sunny));
    if (weather === 'rain') Object.assign(l, { bright: .86 - .16 * rain, sat: .74 - .12 * rain, wave: .72 + .55 * rain, skyK: .09 + .07 * rain, mist: .04 + .12 * rain });
    if (weather === 'snow') Object.assign(l, { bright: .9 + .08 * snow, sat: .72 - .18 * snow, cloudCover: .6 + .4 * snow, skyK: .08 + .09 * snow, caustic: .07 * (1 - snow * .6), wave: .5 - .12 * snow, mist: .02 + .06 * snow });
    if (!night) {
      const p = DAY_PHASES[dayPhase] || DAY_PHASES.noon;
      l.bright *= p.bright; l.sat *= p.sat;
      for (let i = 0; i < 3; i++) l.tint[i] *= p.tint[i];
      if (p.sky) for (let i = 0; i < 3; i++) l.sky[i] = l.sky[i] * .4 + p.sky[i] * .6;
      l.skyK += p.skyK; l.shadow *= p.shadow; l.caustic *= p.caustic; l.glint *= p.glint;
      l.sun = p.sun;
    }
    if (night) Object.assign(l, { sunK: l.sunK * .45, bright: l.bright * .46, sat: l.sat * .72, tint: [.64, .8, 1.14], caustic: l.caustic * .25, glint: .55, glintColor: [.7, .82, 1], sky: [.22, .3, .44], skyK: l.skyK * 1.3 + .04, wave: l.wave * 1.1, shadow: l.shadow * .35, cloudShade: l.cloudShade * .5, moon: weather === 'sunny' || weather === 'snow' ? 1 : .35, water: [.2, .3, .36], mist: l.mist * .6, sun: [-.45, .45, .77] });
    return l;
  }
  // Age of the moon from a known new moon, so the reflection shows tonight's real phase.
  function moonPhase(date = new Date()) {
    const month = 29.530588853, age = (((date - Date.UTC(2000, 0, 6, 18, 14)) / 864e5) % month + month) % month, angle = age / month * TAU;
    return { age, angle, illum: (1 - Math.cos(angle)) / 2, name: ['新月', '蛾眉月', '上弦月', '盈凸月', '满月', '亏凸月', '下弦月', '残月'][Math.round(age / month * 8) % 8] };
  }
  // Three phases you can pick in the panel; an unknown value falls back to tonight's real age.
  const MOON_PRESETS = { new: .8, quarter: Math.PI / 2, full: Math.PI };
  // 星夜：没有月亮，只剩星光——倒影整体隐去，星星仍留在水面。
  const MOON_LABELS = { new: '新月', quarter: '弦月', full: '满月', none: '星夜' };
  function moonAngle(preset, date = new Date()) {
    const angle = MOON_PRESETS[preset];
    return Number.isFinite(angle) ? angle : moonPhase(date).angle;
  }
  function lerpLook(a, b, t) { for (const k in b) { if (Array.isArray(b[k])) for (let i = 0; i < b[k].length; i++) a[k][i] += (b[k][i] - a[k][i]) * t; else a[k] += (b[k] - a[k]) * t; } }

  class Turtle {
    constructor(variant, rnd) {
      Object.assign(this, { variant, rnd, x: .25 + rnd() * .5, y: .3 + rnd() * .45, angle: rnd() * TAU, v: 0, turn: 0, stroke: rnd() * TAU, depth: .5, depthGoal: .5, goal: null, goalTime: 0, rest: 2 + rnd() * 4, breath: 20 + rnd() * 30, surfaced: 0, look: 0, lookGoal: 0, neck: 1, size: 1.08 + rnd() * .14, bubble: 0, hide: 0 });
    }
    // 1.3.6 位置撩拨：缩头、短暂下潜并朝远离触点的方向加速游开；稍后 hide 归零自然恢复。
    startle(x, y, radius, w, h, scale) {
      const dx = this.x * w - x, dy = this.y * h - y, d = Math.hypot(dx, dy);
      if (d > radius) return false;
      const a = d > 1 ? Math.atan2(dy, dx) : this.angle, run = 120 * scale;
      this.goal = [clamp((this.x * w + Math.cos(a) * run) / w, .1, .9), clamp((this.y * h + Math.sin(a) * run) / h, .12, .88)];
      this.goalTime = 3.4; this.hide = .9; this.surfaced = 0; this.depthGoal = .86; this.rest = 0; this.neck = Math.min(this.neck, .55);
      this.v = Math.max(this.v, 58 * scale);
      return true;
    }
    update(dt, w, h, scale, scene) {
      const r = this.rnd, s = scale * this.size, L = 60 * s;
      let x = this.x * w, y = this.y * h;
      this.hide = Math.max(0, this.hide - dt);
      this.breath -= dt;
      if (this.breath <= 0 && this.surfaced <= 0) {
        this.depthGoal = 0;
        if (this.depth < .05) { this.surfaced = 4 + r() * 4; this.breath = 40 + r() * 40; scene.drop(...this.headPos(w, h, scale), 6 * scale, .45); }
      }
      if (this.surfaced > 0) {
        this.surfaced -= dt; this.bubble -= dt;
        if (this.bubble <= 0) { this.bubble = .8 + r() * 1.4; scene.drop(...this.headPos(w, h, scale), 3.5 * scale, .12); }
        if (this.surfaced <= 0) { this.depthGoal = .4 + r() * .35; scene.drop(x, y, 12 * scale, .35); }
      }
      this.rest -= dt;
      if (this.rest < -8 - r() * 10) this.rest = 3 + r() * 6;
      const resting = this.rest > 0 || this.surfaced > 0;
      this.goalTime -= dt;
      if (!this.goal || this.goalTime <= 0 || Math.hypot(this.goal[0] * w - x, this.goal[1] * h - y) < L) { this.goal = [.18 + r() * .64, .2 + r() * .6]; this.goalTime = 15 + r() * 15; }
      let gx = this.goal[0] * w - x, gy = this.goal[1] * h - y;
      const m = Math.min(w, h) * .1, lx = x + Math.cos(this.angle) * L, ly = y + Math.sin(this.angle) * L;
      if (lx < m || lx > w - m) gx += (w / 2 - x) * 2; if (ly < m || ly > h - m) gy += (h / 2 - y) * 2;
      for (const o of scene.turtles) if (o !== this) { const dx = x - o.x * w, dy = y - o.y * h, d = Math.hypot(dx, dy); if (d < L * 1.3 && d > 0) { gx += dx / d * L * 3; gy += dy / d * L * 3; } }
      const want = Math.atan2(gy, gx) + Math.sin(scene.time * .13 + this.variant * 3) * .3;
      this.turn += (clamp(wrap(want - this.angle) * .8, -.45, .45) * (resting ? .15 : 1) - this.turn) * Math.min(1, dt * 2);
      this.angle = wrap(this.angle + this.turn * dt);
      // Power stroke on the down-sweep, gliding in between.
      const rate = resting ? .12 : .62;
      this.stroke += dt * TAU * rate;
      this.v += Math.max(0, Math.sin(this.stroke)) * (resting ? 0 : L * .5) * dt;
      this.v *= Math.exp(-dt * .9);
      x += Math.cos(this.angle) * this.v * dt; y += Math.sin(this.angle) * this.v * dt;
      this.x = clamp(x / w, .05, .95); this.y = clamp(y / h, .06, .94);
      this.depth += (this.depthGoal - this.depth) * Math.min(1, dt * .45);
      if (r() < dt * .25) this.lookGoal = (r() - .5) * (resting ? 1.1 : .5);
      this.look += (this.lookGoal - this.look) * Math.min(1, dt * 1.5);
      this.neck += ((this.hide > 0 ? .16 : this.surfaced > 0 ? 1.25 : resting ? .75 : 1) - this.neck) * Math.min(1, dt * (this.hide > 0 ? 9 : 1.5));
    }
    headPos(w, h, scale) { const s = scale * this.size, d = (20 + 10 * this.neck) * s; return [this.x * w + Math.cos(this.angle) * d, this.y * h + Math.sin(this.angle) * d]; }
    draw(R, w, h, scale, look) {
      const S = R.sprites, v = this.variant, s = scale * this.size * (1 + (.5 - this.depth) * .08), x = this.x * w, y = this.y * h, a = this.angle, c = Math.cos(a), si = Math.sin(a);
      const fogA = .03 + this.depth * .3, fog = [look.water[0], look.water[1], look.water[2], fogA];
      const at = (lx, ly) => [x + (lx * c - ly * si) * s, y + (lx * si + ly * c) * s];
      const off = (6 + (1 - this.depth) * 26) * scale, dx = look.shadowDir[0] * off, dy = look.shadowDir[1] * off, sh = [0, 0, 0, .86 - (1 - this.depth) * .2], blur = [(1 - this.depth) * 1.1, 0, 0, 0];
      const part = (name, lx, ly, ang, flip) => {
        const [px, py] = at(lx, ly);
        R.sprite('under', S[`turtle${v}_${name}`], px, py, a + ang, s, flip ? -s : s, undefined, fog);
        R.sprite('shadow', S[`turtle${v}_${name}`], px + dx, py + dy, a + ang, s, flip ? -s : s, sh, blur);
      };
      const swim = this.rest > 0 || this.surfaced > 0 ? .25 : 1, st = this.stroke;
      for (const side of [1, -1]) {
        const ph = side > 0 ? 0 : Math.PI;
        part('back', -13, side * 11, side * (2.3 + Math.sin(st + ph + Math.PI) * .38 * swim), side < 0);
        part('front', 11, side * 12.8, side * (.85 + (.5 - .5 * Math.cos(st + ph)) * .95 * swim), side < 0);
      }
      part('tail', -20.5, 0, Math.PI + Math.sin(st * .5) * .25, false);
      part('head', 16 + 3.5 * this.neck, 0, this.look, false);
      part('shell', 0, 0, 0, false);
    }
  }

  class Butterfly {
    constructor(species, rnd) {
      Object.assign(this, { species, rnd, x: -1, y: -1, vx: 0, vy: 0, heading: rnd() * TAU, alt: .8, flap: 0, phase: rnd() * TAU, state: 'fly', target: null, timer: 0, glide: 0, wander: rnd() * TAU, open: .5 });
    }
    pickTarget(w, h, spots) {
      const r = this.rnd;
      if (spots.length && r() < .45) { const s = spots[Math.floor(r() * spots.length)]; this.target = { x: s[0] + (r() - .5) * 8, y: s[1] + (r() - .5) * 8, land: true }; }
      else this.target = { x: w * (.12 + r() * .76), y: h * (.14 + r() * .72), land: false };
      this.timer = 6 + r() * 8;
    }
    // 1.3.6 位置撩拨：从叶/花上惊起飞离，绕开一段后按原逻辑重新寻找落脚点（缓慢落回）。
    startle(x, y, radius, w, h, scale) {
      const dx = this.x - x, dy = this.y - y, d = Math.hypot(dx, dy);
      if (d > radius) return false;
      const a = d > 1 ? Math.atan2(dy, dx) : this.rnd() * TAU, dist = (85 + this.rnd() * 70) * scale;
      this.state = 'fly';
      this.target = { x: clamp(this.x + Math.cos(a) * dist, 12, w - 12), y: clamp(this.y + Math.sin(a) * dist - 24 * scale, 12, h * .82), land: false };
      this.timer = 4.5 + this.rnd() * 3;
      this.alt = Math.max(this.alt, .32); this.vy -= 26 * scale;
      return true;
    }
    update(dt, w, h, scale, spots, time) {
      const r = this.rnd;
      if (!this.target) this.pickTarget(w, h, spots);
      if (this.state === 'rest') {
        this.timer -= dt; this.alt += (0 - this.alt) * Math.min(1, dt * 3);
        // Resting wings open and close slowly, sometimes staying spread to bask.
        this.open += ((Math.sin(time * 1.3 + this.phase) > -.2 ? .05 : 1.2) - this.open) * Math.min(1, dt * 1.8);
        this.flap = this.open; this.heading += Math.sin(time * .7 + this.phase) * dt * .15;
        if (this.timer <= 0) { this.state = 'fly'; this.pickTarget(w, h, spots); this.vy -= 30; }
        return;
      }
      const t = this.target, dx = t.x - this.x, dy = t.y - this.y, d = Math.hypot(dx, dy);
      this.timer -= dt;
      if (t.land && d < 10) { this.state = 'rest'; this.timer = 4 + r() * 8; this.vx = this.vy = 0; return; }
      if ((!t.land && d < 40) || this.timer <= 0) this.pickTarget(w, h, spots);
      this.wander += (r() - .5) * dt * 9;
      const sp = (t.land ? clamp(d / 70, .35, 1) : 1) * 95 * scale;
      const ax = dx / (d || 1) * sp + Math.cos(this.wander) * 45 * scale, ay = dy / (d || 1) * sp + Math.sin(this.wander) * 45 * scale;
      this.vx += (ax - this.vx) * Math.min(1, dt * 2.2); this.vy += (ay - this.vy) * Math.min(1, dt * 2.2);
      this.x += this.vx * dt; this.y += this.vy * dt;
      const want = Math.atan2(this.vy, this.vx);
      this.heading += clamp(wrap(want - this.heading), -dt * 6, dt * 6);
      // Quick flaps with the odd glide; a downstroke lifts the body a little.
      this.glide -= dt;
      if (this.glide <= 0 && r() < dt * .35) this.glide = .25 + r() * .45;
      if (this.glide > 0) this.flap += (.05 - this.flap) * Math.min(1, dt * 10);
      else { this.phase += dt * TAU * (this.species === 2 ? 6.5 : 9); const s = .5 + .5 * Math.sin(this.phase); this.flap = -.12 + 1.45 * Math.pow(s, .7); }
      const altGoal = t.land ? clamp(d / 120, .05, .8) : .75 + .12 * Math.sin(time * 1.1 + this.phase * .1);
      this.alt += (altGoal - this.alt) * Math.min(1, dt * 1.5);
      this.x = clamp(this.x, -20, w + 20); this.y = clamp(this.y, -20, h + 20);
    }
    draw(R, scale, look) {
      const S = R.sprites, s = scale * .55 * (.9 + this.alt * .35), a = this.heading + Math.PI / 2, wing = S[`bf${this.species}_wing`], body = S[`bf${this.species}_body`];
      const k = Math.cos(clamp(this.flap, -.3, 1.5)), shade = .82 + .18 * k, col = [shade, shade, shade, 1], bob = this.state === 'rest' ? 0 : Math.sin(this.phase) * 1.2;
      const off = (3 + this.alt * 70) * scale, dx = look.shadowDir[0] * off, dy = look.shadowDir[1] * off + bob, sa = [0, 0, 0, (.28 - this.alt * .12) * look.shadow * 2];
      for (const side of [1, -1]) {
        R.sprite('airShadow', wing, this.x + dx, this.y + dy, a, side * s * Math.max(.08, k), s, sa);
        R.sprite('air', wing, this.x, this.y + bob, a, side * s * Math.max(.06, k), s, col);
      }
      R.sprite('airShadow', body, this.x + dx, this.y + dy, a, s * .9, s * .9, sa);
      R.sprite('air', body, this.x, this.y + bob, a, s * .9, s * .9);
    }
  }

  // Dragonfly: quick straight darts between hovers, rests on buds, and now and then dips to the water (蜻蜓点水).
  class Dragonfly {
    constructor(species, rnd) { Object.assign(this, { species, rnd, x: -1, y: -1, vx: 0, vy: 0, heading: rnd() * TAU, alt: .7, state: 'hover', timer: 1, target: null, flap: 0, touched: false }); }
    choose(w, h, scale, perches) {
      const r = this.rnd, roll = r(), a = r() * TAU;
      if (roll < .22 && perches.length) { const p = perches[Math.floor(r() * perches.length)]; this.state = 'perch'; this.target = { x: p[0], y: p[1] }; this.timer = 4 + r() * 9; }
      else if (roll < .45) { const d = (50 + r() * 130) * scale; this.state = 'dip'; this.touched = false; this.target = { x: clamp(this.x + Math.cos(a) * d, w * .15, w * .85), y: clamp(this.y + Math.sin(a) * d, h * .15, h * .85) }; }
      else { const d = (120 + r() * 260) * scale; this.state = 'dart'; this.target = { x: clamp(this.x + Math.cos(a) * d, w * .08, w * .92), y: clamp(this.y + Math.sin(a) * d, h * .1, h * .9) }; }
    }
    // 1.3.6 位置撩拨：从荷尖/花苞振翅飞起绕开，之后仍按既有节奏落回荷尖或水面。
    startle(x, y, radius, w, h, scale) {
      const dx = this.x - x, dy = this.y - y, d = Math.hypot(dx, dy);
      if (d > radius) return false;
      const a = d > 1 ? Math.atan2(dy, dx) : this.rnd() * TAU, dist = (80 + this.rnd() * 80) * scale;
      this.state = 'dart'; this.touched = false;
      this.target = { x: clamp(this.x + Math.cos(a) * dist, w * .08, w * .92), y: clamp(this.y + Math.sin(a) * dist, h * .1, h * .88) };
      this.timer = 2.6 + this.rnd() * 1.8; this.alt = Math.max(this.alt, .35);
      return true;
    }
    update(dt, w, h, scale, scene, perches, time) {
      const r = this.rnd;
      if (this.x < 0) { this.x = w * (.2 + r() * .6); this.y = h * (.2 + r() * .6); }
      this.flap += dt;
      if (this.state === 'hover' || this.state === 'rest') {
        this.timer -= dt; this.vx *= Math.exp(-dt * 6); this.vy *= Math.exp(-dt * 6);
        if (this.state === 'hover') { this.x += this.vx * dt + Math.sin(time * 2.3 + this.species) * 5 * scale * dt; this.y += this.vy * dt + Math.cos(time * 3.1) * 4 * scale * dt; this.alt += (.6 - this.alt) * Math.min(1, dt * 2); }
        if (this.timer <= 0) this.choose(w, h, scale, perches);
        return;
      }
      const t = this.target, dx = t.x - this.x, dy = t.y - this.y, d = Math.hypot(dx, dy), want = Math.min((this.state === 'dart' ? 320 : 170) * scale, d * 5);
      this.vx += ((dx / (d || 1)) * want - this.vx) * Math.min(1, dt * 8); this.vy += ((dy / (d || 1)) * want - this.vy) * Math.min(1, dt * 8);
      this.x += this.vx * dt; this.y += this.vy * dt;
      if (d > 4) this.heading += clamp(wrap(Math.atan2(dy, dx) - this.heading), -dt * 14, dt * 14);
      if (this.state === 'dip') {
        this.alt += ((d < 25 * scale ? .02 : .45) - this.alt) * Math.min(1, dt * 5);
        if (d < 4 && !this.touched) { this.touched = true; scene.drop(this.x, this.y, 3.5 * scale, .5); this.state = 'hover'; this.timer = .4 + r() * .8; }
      } else if (this.state === 'perch') {
        this.alt += ((d < 30 * scale ? 0 : .5) - this.alt) * Math.min(1, dt * 3);
        if (d < 2) { this.state = 'rest'; this.vx = this.vy = 0; this.alt = 0; }
      } else { this.alt += (.7 - this.alt) * Math.min(1, dt * 2); if (d < 6) { this.state = 'hover'; this.timer = .5 + r() * 2.2; } }
    }
    draw(R, scale, look) {
      const S = R.sprites, s = scale * .7 * (.9 + this.alt * .3), wing = S[`df${this.species}_wing`], body = S[`df${this.species}_body`], c = Math.cos(this.heading), si = Math.sin(this.heading);
      const off = (3 + this.alt * 60) * scale, dx = look.shadowDir[0] * off, dy = look.shadowDir[1] * off, sa = [0, 0, 0, (.3 - this.alt * .12) * look.shadow * 2], resting = this.state === 'rest';
      // Four wings off the thorax; in flight they beat too fast to see, so draw two faint blurred positions.
      for (const [fwd, sweep] of [[1.2, -.16], [-.6, .2]]) for (const side of [1, -1]) {
        const x = this.x + c * fwd * s, y = this.y + si * fwd * s, ang = this.heading + side * (Math.PI / 2 + sweep);
        R.sprite('airShadow', wing, x + dx, y + dy, ang, s, side * s, sa);
        if (resting) R.sprite('air', wing, x, y, ang, s, side * s, [1, 1, 1, .95]);
        else for (const k of [-1, 1]) R.sprite('air', wing, x, y, ang + side * k * .18, s * (.8 + .2 * Math.sin(this.flap * 60 + k)), side * s, [1, 1, 1, .45]);
      }
      R.sprite('airShadow', body, this.x + dx, this.y + dy, this.heading + Math.PI / 2, s, s, sa);
      R.sprite('air', body, this.x, this.y, this.heading + Math.PI / 2, s, s);
    }
  }

  // Where crabs live, in painting px [x, y, rx, ry]: the rocks that break the surface and the mossy banks around them.
  const CRAB_HOMES = [[224, 87, 58, 46], [432, 41, 32, 30], [1536, 740, 50, 40], [1639, 628, 42, 46], [120, 190, 58, 30], [1560, 830, 80, 40], [1262, 862, 62, 34]];
  // A small crab: it scuttles sideways about its rock or bank, rests with claws raised, now and then waves one,
  // and bolts for the water and dives when something startles it, coming up again somewhere else a while later.
  class Crab {
    constructor(variant, rnd) {
      Object.assign(this, { variant, rnd, home: 0, u: 0, v: 0, heading: rnd() * TAU, state: 'hidden', timer: 1 + rnd() * 6, walk: 0, speed: 0, target: null, side: 1, alpha: 0, wave: 0, waveT: 0, size: .85 + rnd() * .35, x: 0, y: 0 });
    }
    // Position on screen of a point (u, v in the unit disc) of home h.
    at(R, h, u, v) { const [x, y, rx, ry] = CRAB_HOMES[h]; return R.imageToScreen(x + u * rx, y + v * ry); }
    emerge(R, homes, taken = []) {
      // Surface on a rock or bank no other crab is on, if there is one.
      const free = homes.filter(h => !taken.includes(h)), pool = free.length ? free : homes, r = this.rnd; this.home = pool[Math.floor(r() * pool.length)]; const a = r() * TAU, d = Math.sqrt(r()) * .7;
      this.u = Math.cos(a) * d; this.v = Math.sin(a) * d; this.state = 'idle'; this.timer = 1 + r() * 3; this.alpha = 0;
    }
    startle(x, y, radius) {
      if (this.state === 'hidden' || this.state === 'dive' || Math.hypot(this.x - x, this.y - y) > radius) return;
      // Run for the edge of its patch that faces away from the disturbance, then dive.
      const a = Math.atan2(this.y - y, this.x - x); this.state = 'flee'; this.target = [Math.cos(a) * 1.05, Math.sin(a) * 1.05]; this.timer = 2; this.hideAfter = 3.6 + this.rnd() * 2.4;
    }
    update(dt, R, scale, homes, allowed, scene, taken) {
      const r = this.rnd;
      if (!allowed && this.state !== 'hidden' && this.state !== 'dive') { this.state = 'flee'; this.target = [this.u * 1.6 + .01, this.v * 1.6]; this.timer = 2; }
      if (this.state === 'hidden') { this.timer -= dt; if (this.timer <= 0 && allowed && homes.length) this.emerge(R, homes, taken); return; }
      if (this.state === 'dive') { this.alpha -= dt * 1.6; if (this.alpha <= 0) { this.state = 'hidden'; this.timer = this.hideAfter || (12 + r() * 25); this.hideAfter = 0; } return; }
      this.alpha = Math.min(1, this.alpha + dt * 1.2);
      const [, , rx, ry] = CRAB_HOMES[this.home], k = Math.hypot(...R.imageToScreen(1, 0).map((c, i) => c - R.imageToScreen(0, 0)[i]));
      if (this.state === 'idle') {
        this.timer -= dt; this.speed *= Math.exp(-dt * 8);
        if (this.waveT <= 0 && r() < dt * .12) this.waveT = 1.2;
        if (this.timer <= 0) {
          if (r() < .1) { this.state = 'flee'; const a = r() * TAU; this.target = [Math.cos(a) * 1.05, Math.sin(a) * 1.05]; }
          else { const a = r() * TAU, d = Math.sqrt(r()) * .8; this.target = [Math.cos(a) * d, Math.sin(a) * d]; this.state = 'walk'; this.timer = 6; }
        }
      }
      if (this.state === 'walk' || this.state === 'flee') {
        const [x0, y0] = this.at(R, this.home, this.u, this.v), [x1, y1] = this.at(R, this.home, this.target[0], this.target[1]), dx = x1 - x0, dy = y1 - y0, d = Math.hypot(dx, dy);
        // Crabs walk sideways: turn so the target lies off one flank, then scuttle.
        const dir = Math.atan2(dy, dx), want = [dir - Math.PI / 2, dir + Math.PI / 2].sort((a, b) => Math.abs(wrap(a - this.heading)) - Math.abs(wrap(b - this.heading)))[0];
        this.side = Math.sin(dir - want) > 0 ? 1 : -1;
        this.heading += clamp(wrap(want - this.heading), -dt * 2.4, dt * 2.4);
        const go = (this.state === 'flee' ? 80 : 24) * scale * this.size, aligned = Math.abs(wrap(want - this.heading)) < .6 ? 1 : .25;
        this.speed += (go * aligned - this.speed) * Math.min(1, dt * 6);
        const step = Math.min(d, this.speed * dt);
        if (d > .5) { this.u += dx / d * step / (rx * k); this.v += dy / d * step / (ry * k); }
        this.walk += this.speed * dt / (3.6 * scale);
        this.timer -= dt;
        if (d < 1.5 || this.timer <= 0) {
          if (this.state === 'flee') { this.state = 'dive'; const [x, y] = this.at(R, this.home, this.u, this.v); scene.drop(x, y, 4 * scale, .3); }
          else { this.state = 'idle'; this.timer = 2 + r() * 7; }
        }
      }
      if (this.waveT > 0) this.waveT -= dt;
      [this.x, this.y] = this.at(R, this.home, this.u, this.v);
    }
    draw(R, scale, look) {
      if (this.state === 'hidden' || this.alpha <= 0) return;
      const S = R.sprites, v = this.variant, s = scale * 1.05 * this.size, a = this.heading, c = Math.cos(a), si = Math.sin(a), A = this.alpha;
      const lit = [look.bright * look.tint[0] * A, look.bright * look.tint[1] * A, look.bright * look.tint[2] * A, A];
      const at = (lx, ly) => [this.x + (lx * c - ly * si) * s, this.y + (lx * si + ly * c) * s];
      const moving = this.speed > 2 * scale, sh = [0, 0, 0, .34 * A], od = 3.4 * scale;
      R.sprite('surface', S[`crab${v}_body`], this.x + look.shadowDir[0] * od, this.y + look.shadowDir[1] * od, a, s * 1.08, s * 1.08, sh);
      // Four walking legs a side; while scuttling they swing in two alternating sets.
      for (const side of [1, -1]) for (let i = 0; i < 4; i++) {
        const [px, py] = at(1.9 - i * 1.35, side * 3.6), swing = moving ? Math.sin(this.walk + (i % 2) * Math.PI + (side > 0 ? 0 : Math.PI / 2)) * .32 : Math.sin(scale + i) * .03;
        const ang = a + side * (Math.PI / 2 + (i - 1.3) * .36 + swing);
        R.sprite('surface', S[`crab${v}_leg`], px + look.shadowDir[0] * od * .6, py + look.shadowDir[1] * od * .6, ang, s, side * s, [0, 0, 0, .22 * A]);
        R.sprite('surface', S[`crab${v}_leg`], px, py, ang, s, side * s, lit);
      }
      // Claws held forward; one lifts and waves now and then.
      for (const side of [1, -1]) {
        const [px, py] = at(4.4, side * 2.5), raise = side > 0 && this.waveT > 0 ? Math.sin((1.2 - this.waveT) * 9) * .5 * Math.min(1, this.waveT * 3) : 0;
        R.sprite('surface', S[`crab${v}_claw`], px, py, a + side * (.55 + raise), s * (1 + Math.abs(raise) * .15), side * s, lit);
      }
      R.sprite('surface', S[`crab${v}_body`], this.x, this.y, a, s, s, lit);
    }
  }

  class PondScene {
    constructor(R, sim, rnd = Math.random) {
      this.R = R; this.sim = sim; this.rnd = rnd; this.time = 0; this.w = 1; this.h = 1; this.scale = 1;
      this.turtles = [0, 1].map(v => new Turtle(v, rnd));
      this.butterflies = [0, 1, 2].map(s => new Butterfly(s, rnd));
      this.dragonflies = [new Dragonfly(rnd() < .7 ? 0 : 1, rnd)];
      this.crabs = [0, 1, 0].map(v => new Crab(v, rnd)); this.crabHomes = [];
      // Rocks first, then leaves largest to smallest, then petals, buds and flowers on top; each sways on its own clock.
      const rank = f => ({ r: 0, l: 1, f: f[2] > 25 ? 4 : 2, b: 3 })[f[3]];
      // Each also carries a small spring (angle ja, offset ox/oy) that raindrops knock and that settles back.
      this.floaters = FLOATERS.map(f => ({ f, p: [rnd() * TAU, rnd() * TAU, rnd() * TAU, rnd() * TAU], sp: .8 + rnd() * .4, seed: rnd(), ja: 0, jv: 0, ox: 0, oy: 0, vx: 0, vy: 0, dx: 0, dy: 0 })).sort((a, b) => rank(a.f) - rank(b.f) || b.f[2] - a.f[2]);
      this.petals = []; this.flies = []; this.rain = []; this.snow = []; this.splashes = []; this.wakes = new Map();
      // 1.3.6 互动：落花（1.3.8 更名并改为俯视原位呈现）、水中捞月、延迟涟漪与位置撩拨记录（全部为一次性/有上限的瞬时状态，不写入存档）。
      this.sprinkle = []; this.sprinkleMax = 24; this.lastSprinkle = null;
      this.petalRippleMax = 36; this.petalRipples = []; this.petalImpacts = []; this.lastPetalImpact = null;
      // 安卓降载预算（app.js 按宿主置位）：落花片数/并发总数/水纹上限/生命周期低于桌面；桌面默认值不变。
      // 安卓活跃上限 16（约 4–5 次点击），达到上限时按最旧整组回收腾位，保证后续每次点击仍有新花瓣。
      this.androidBudget = false; this.androidSprinkleMax = 16; this.sprinkleBatch = 0;
      this.moonScoop = null; this.moonScoops = 0; this.kindChecked = false;
      this.pendingDrops = []; this.pendingReactions = []; this.disturbLog = []; this.lastDisturb = null; this.night = false;
      // Lightning in a downpour; each flash asks the app for the thunder that follows it.
      this.bolts = []; this.nextBolt = 15; this.events = []; this.calm = !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches);
      this.wetCover = 0;
      this.look = lookFor('sunny', false); this.look.shadowDir = [.7, .72];
      this.pose = new Float32Array((BODY.segments + 1) * 4);
      this.spots = []; this.finTint = PALETTES.map(p => [...rgb(p.fin), .9]);
    }
    dragonflyWeather(settings) { return settings.butterflies && !settings.night && (settings.weather === 'sunny' || settings.weather === 'cloudy'); }
    // Something disturbed the water at (x, y): crabs close by bolt for it and dive.
    startle(x, y) { for (const c of this.crabs) c.startle(x, y, 130 * this.scale); }
    drop(x, y, r, s) { this.R.drop(x, y, r, s); for (const p of this.petals) { const dx = p.x - x, dy = p.y - y, d = Math.hypot(dx, dy); if (d < r * 8 && d > 0) { p.vx += dx / d * s * 40; p.vy += dy / d * s * 40; } } }
    // 1.3.6 互动：延迟涟漪队列（上限 36），落花、水中捞月与位置撩拨共用。
    dropLater(x, y, r, s, delay) {
      if (this.pendingDrops.length >= 36) return;
      this.pendingDrops.push({ x, y, r, s, delay: Math.max(0, delay) });
    }
    nudgeFloater(fl, dir, k) {
      const gain = clamp(k, 0, 1), amp = .65 + .8 * gain, sgn = dir >= 0 ? 1 : -1;
      fl.jv = clamp(fl.jv * .72 + sgn * amp, -1.9, 1.9);
      fl.vx = clamp(fl.vx * .72 + sgn * 30 * amp, -42, 42);
      fl.vy = clamp(fl.vy * .72 + 10 * amp, -34, 34);
    }
    // 落花（1.3.8）：俯视池塘逻辑，选中技能后按点击坐标 (px,py) 在点击点附近的原位直接呈现 3–6 片花瓣，
    // 小范围散开、轻微旋转与缩放淡入（不从屏幕顶部纵向飘落），随即贴水面轻漂并淡出；上限 24 片，6–10 秒自然沉散。
    sprinklePetals(px, py, count) {
      if (!this.w) return { count: 0, total: 0, capped: false };
      const rnd = this.rnd, sc = this.scale, w = this.w, h = this.h;
      // 安卓预算：默认 3–4 片、活跃上限 16、水纹上限 18、生命周期 4.6–7.2 秒；桌面保持 3–6 片 / 24 / 36 / 6.4–9.8 秒。
      const budget = !!this.androidBudget;
      const max = budget ? (this.androidSprinkleMax || 16) : (this.sprinkleMax || 24);
      const rippleMax = budget ? 18 : this.petalRippleMax;
      let want = count == null ? (budget ? 3 + Math.floor(rnd() * 2) : 3 + Math.floor(rnd() * 4)) : Math.round(clamp(count, 1, 8));
      want = Math.min(want, max);
      let evicted = 0, evictedBatches = [];
      if (budget) {
        // 手机端满额不死手感：先回收最早的一整组花瓣腾位，再在本次触点原位生成新一组；
        // 不直接 return。壁纸端 350ms 次数节流保持不变，页面内快速连点也只保留硬上限内的花瓣。
        while (this.sprinkle.length + want > max && this.sprinkle.length) {
          const oldest = this.sprinkle[0].batch;
          if (oldest != null) {
            const n = this.sprinkle.length;
            this.sprinkle = this.sprinkle.filter(p => p.batch !== oldest);
            const gone = n - this.sprinkle.length;
            if (gone > 0) { evicted += gone; evictedBatches.push(oldest); continue; }
          }
          this.sprinkle.shift(); evicted++;
        }
      } else {
        want = Math.min(want, Math.max(0, max - this.sprinkle.length));
        if (want <= 0) { this.lastSprinkle = { count: 0, total: this.sprinkle.length, capped: true, x: px, y: py }; return this.lastSprinkle; }
      }
      const batch = ++this.sprinkleBatch;
      const clicked = px != null && py != null;
      const cx = clicked ? clamp(px, w * .04, w * .96) : w * (.38 + rnd() * .24);
      const cy = clicked ? clamp(py, h * .06, h * .9) : h * (.4 + rnd() * .2);
      const spreadX = clicked ? 104 * sc : w * .2, spreadY = clicked ? 68 * sc : h * .16;
      for (let i = 0; i < want; i++) {
        const tx = clamp(cx + (rnd() - .5) * spreadX, 12, w - 12);
        const ty = clamp(cy + (rnd() - .5) * spreadY, 18, h - 36);
        // 俯视原位：出生点就在落点附近（±8px 轻微散开），绝不从画布顶部落下。
        const ox = (rnd() - .5) * 16 * sc, oy = (rnd() - .5) * 12 * sc;
        const rot0 = rnd() * TAU;
        this.sprinkle.push({
          batch,
          x: clamp(tx + ox, 12, w - 12), y: clamp(ty + oy, 18, h - 36),
          tx, ty, ox, oy, phase: rnd() * TAU,
          rot: rot0, rot0, restRot: rot0 + (rnd() - .5) * .5, spin: (rnd() - .5) * 1.5,
          size: .72 + rnd() * .36, tone: rnd() < .62 ? 0 : 1,
          age: 0, delay: rnd() * .22, appear: .48 + rnd() * .3, fall: 1, state: 'appear', water: 0,
          impact: 0, impactDur: .42 + rnd() * .12,
          life: budget ? 4.6 + rnd() * 2.6 : 6.4 + rnd() * 3.4
        });
      }
      this.lastSprinkle = { count: want, total: this.sprinkle.length, capped: this.sprinkle.length >= max || evicted > 0, x: cx, y: cy, clicked, rippleMax, batch, max, evicted, evictedBatches };
      return this.lastSprinkle;
    }
    // 水中捞月（仅夜间且有月亮/月影时）：在池中月影处荡开几圈柔和涟漪，银光碎芒随水波晃动后慢慢复原；不新增常驻对象。
    scoopMoon() {
      if (!this.night || this.moonOn === false || !this.w || !this.moonAt) return null;
      const sc = this.scale, [mx, my] = this.moonAt;
      const rapid = !!(this.moonScoop && this.moonScoop.age < .45);
      this.drop(mx, my, 21 * sc, .82);
      const defs = [[.13, 20, .6, 0, 0], [.27, 27, .52, -9, 4], [.44, 34, .45, 8, -4], [.66, 43, .37, -6, 5], [.94, 53, .29, 5, -3], [1.28, 64, .21, -3, 2], [1.66, 76, .13, 0, 0]];
      this.moonScoop = {
        age: 0, life: 5.6, x: mx, y: my, seed: Math.floor(this.rnd() * 1e6), rapid,
        rings: defs.map(([t, r, s, ox, oy]) => ({ t, r: r * sc, s, x: mx + ox * sc, y: my + oy * sc, done: false }))
      };
      this.moonScoops = (this.moonScoops || 0) + 1;
      return this.moonScoop;
    }
    // 月亮/月影触控热区：仅夜间且有月（moonOn）时命中；星夜（moonPhase=none）/白天无月一律 false。
    // 半径比可见月轮略大方便手指触控；安卓预算档热区略放宽，桌面保持收紧；热区不覆盖大片水面。
    moonHit(x, y) {
      if (!this.night || this.moonOn === false || !this.w || !this.moonAt) return false;
      const sc = this.scale;
      const r = this.androidBudget ? Math.max(56, 76 * sc) : Math.max(40, 62 * sc);
      return Math.hypot(x - this.moonAt[0], y - this.moonAt[1]) <= r;
    }
    // 位置感应撩拨（桌面/网页 1.3.7，原「撩拨」更名）：按触点命中鱼群/荷叶荷花/乌龟/螃蟹/飞虫/空水面，半径内逐级衰减，多次快点有上限。
    // 夜间且有月亮时，点在月影宽容范围内直接触发「水中捞月」；白天/星夜（无月）不触发，只走普通撩拨/涟漪兜底。
    disturbAt(x, y) {
      if (!this.w) return { hits: ['water'], fallback: true };
      const sc = this.scale;
      if (this.moonHit(x, y)) {
        const ms = this.scoopMoon();
        if (ms) {
          const rec = { t: this.time, x, y, hits: ['moon'], fish: 0, leaf: 0, rapid: !!ms.rapid, fallback: false, moon: true, moonAt: [...this.moonAt], propagation: [] };
          this.lastDisturb = rec; this.disturbLog.push(rec); if (this.disturbLog.length > 12) this.disturbLog.splice(0, this.disturbLog.length - 12);
          return rec;
        }
      }
      const w = this.w, h = this.h, now = this.time;
      const rapid = this._disturbAt != null && now - this._disturbAt < .22;
      this._disturbAt = now;
      const gain = rapid ? .55 : 1;
      const hitSet = new Set();
      let leafDirect = 0, leafMax = 0, nearestLeaf = null;
      const summary = { t: +now.toFixed(2), x: +x.toFixed(1), y: +y.toFixed(1), hits: [], fish: 0, leaf: 0, rapid, fallback: false, propagation: [] };
      // 1.3.8 观感：撩拨反应按 触点涟漪 → 荷叶/水珠 → 鱼群 → 乌龟/螃蟹 → 飞虫 错开约 0.1–0.4 秒传开，不全体同时猛动。
      const later = (kind, delay, run) => {
        const planned = +Math.max(0, Math.min(.4, delay)).toFixed(2);
        if (this.pendingReactions.length >= 36) this.pendingReactions.splice(0, this.pendingReactions.length - 35);
        this.pendingReactions.push({ kind, delay: planned, planned, summary, run, done: false });
      };
      // 触点涟漪立即出现，两层延迟扩散（队列有上限）。
      this.drop(x, y, 20 * sc * (rapid ? .8 : 1), .95 * gain);
      this.dropLater(x, y, 13 * sc, .5 * gain, .12);
      this.dropLater(x, y, 8 * sc, .32 * gain, .25);
      // 第一层：荷叶/荷花直接命中与邻近轻晃（回弹阻尼），水珠/水纹略滞后溅起。
      for (const fl of this.floaters) {
        const d = Math.hypot(fl.sx - x, fl.sy - y);
        const R = Math.max(44 * sc, fl.r * .92 + 38 * sc);
        if (d >= R) continue;
        const k = Math.pow(1 - d / R, 1.35);
        if (k < .04) continue;
        const dk = .10 + .04 * clamp(d / R, 0, 1);
        if (fl.f[3] === 'r') { if (d < Math.max(20 * sc, fl.r * .8)) later('leaf', dk, () => this.drop(fl.sx, fl.sy, 4 * sc, .18 * gain)); continue; }
        const direct = d <= Math.max(26 * sc, fl.r * .78);
        later('leaf', dk, () => this.nudgeFloater(fl, fl.sx >= x ? 1 : -1, (direct ? 1 : .42) * k * gain));
        if (direct) { leafDirect++; if (k >= leafMax) { leafMax = k; nearestLeaf = fl; } }
      }
      if (leafDirect) {
        hitSet.add('leaf');
        const lx = nearestLeaf ? nearestLeaf.sx : x, ly = nearestLeaf ? nearestLeaf.sy : y;
        later('leaf', .10, () => {
          this.splash(lx, ly, .78 * sc * (rapid ? .8 : 1), true);
          this.drop(lx, ly, 8 * sc, .34 * gain);
          this.dropLater(lx + 8 * sc, ly + 2 * sc, 4 * sc, .16, .34);
        });
      }
      // 第二层：鱼群（锦鲤/青鲢）在 0.18–0.23s 后惊散，距离越近逃得越急（转向加速，不瞬移）。
      const fr = 165 * sc;
      let fishNear = 0, fishMin = fr;
      for (const f of this.sim.allFish) { const d = Math.hypot(f.x * w - x, f.y * h - y); if (d < fr) { fishNear++; if (d < fishMin) fishMin = d; } }
      if (fishNear) { hitSet.add('fish'); later('fish', .18 + .05 * clamp(fishMin / fr, 0, 1), () => this.sim.scare(x, y, fr, 1.08 * gain)); }
      // 第三层：乌龟/螃蟹在 0.26–0.31s 后缩头下潜/钻缝躲藏；旁侧荷叶被水波轻带晃动。
      const turtleR = 86 * sc;
      for (const t of this.turtles) {
        const tx = t.x * w, ty = t.y * h, d = Math.hypot(tx - x, ty - y);
        if (d > turtleR) continue;
        const k = 1 - d / turtleR;
        hitSet.add('turtle');
        later('turtle', .26 + .05 * clamp(d / turtleR, 0, 1), () => {
          if (!t.startle(x, y, turtleR, w, h, sc)) return;
          this.drop(t.x * w, t.y * h, (7 + 5 * k) * sc, (.32 + .22 * k) * gain);
          this.splash(t.x * w, t.y * h, (.28 + .18 * k) * sc, false);
          for (const fl of this.floaters) {
            if (fl.f[3] === 'r') continue;
            const R = fl.r + 95 * sc, ld = Math.hypot(fl.sx - t.x * w, fl.sy - t.y * h);
            if (ld < R) this.nudgeFloater(fl, fl.sx >= t.x * w ? 1 : -1, .32 * Math.pow(1 - ld / R, 1.3) * gain);
          }
        });
      }
      const crabR = 64 * sc;
      for (const c of this.crabs) {
        if (c.state === 'hidden' || c.state === 'dive') continue;
        const d = Math.hypot(c.x - x, c.y - y);
        if (d > crabR) continue;
        hitSet.add('crab');
        later('turtle', .27 + .04 * clamp(d / crabR, 0, 1), () => {
          c.startle(x, y, crabR);
          if (c.state === 'flee') this.drop(c.x, c.y, (5 + 3 * (1 - d / crabR)) * sc, .24 * gain);
        });
      }
      // 第四层：蜻蜓/蝴蝶在 0.34–0.40s 后振翅惊飞绕开，稍后回到合适落点恢复。
      const flyR = 78 * sc;
      for (const b of this.butterflies) {
        const d = Math.hypot(b.x - x, b.y - y);
        if (d > flyR) continue;
        hitSet.add('fly');
        later('fly', .34 + .06 * clamp(d / flyR, 0, 1), () => { if (b.startle(x, y, flyR, w, h, sc)) this.drop(b.x, b.y, 3.5 * sc, .12 * gain); });
      }
      for (const d of this.dragonflies) {
        const dd = Math.hypot(d.x - x, d.y - y);
        if (dd > flyR) continue;
        hitSet.add('fly');
        later('fly', .34 + .06 * clamp(dd / flyR, 0, 1), () => { if (d.startle(x, y, flyR, w, h, sc)) this.drop(d.x, d.y, 3.5 * sc, .12 * gain); });
      }
      // 空水面/岸边无特定生物也有主涟漪作为兜底（并保留半径内已有的轻反应）。
      if (!hitSet.size) hitSet.add('water');
      const hits = [...hitSet];
      summary.hits = hits; summary.fish = fishNear; summary.leaf = leafDirect; summary.fallback = hits.length === 1 && hits[0] === 'water';
      this.lastDisturb = summary;
      this.disturbLog.push(summary);
      if (this.disturbLog.length > 12) this.disturbLog.shift();
      return summary;
    }
    splash(x, y, s, leaf) {
      if (this.splashes.length > 260) return;
      const rnd = this.rnd, k = this.scale * s;
      this.splashes.push({ x, y, s: k, age: 0, life: leaf ? .3 : .38, ring: true, leaf });
      for (let i = 2 + Math.floor(rnd() * (leaf ? 4 : 3)); i > 0; i--) { const a = rnd() * TAU, v = (28 + rnd() * 52) * k; this.splashes.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, s: k * (.6 + rnd() * .5), age: 0, life: .16 + rnd() * .16, ring: false }); }
    }
    // A raindrop landing on a leaf, flower or rock: splash where it struck, and knock the thing (lighter things jump more).
    hit(fl, rainK) {
      const rnd = this.rnd, [x, y, rx, kind, ry = rx, rot = 0] = fl.f, a = rnd() * TAU, r = Math.sqrt(rnd()) * .85, ex = Math.cos(a) * rx * r, ey = Math.sin(a) * ry * r;
      const [sx, sy] = this.R.imageToScreen(x + ex * Math.cos(rot) - ey * Math.sin(rot), y + ex * Math.sin(rot) + ey * Math.cos(rot));
      this.splash(sx + fl.dx, sy + fl.dy, kind === 'r' ? .8 : .65 + .25 * rainK, true);
      if (kind === 'r') return;
      const light = kind === 'b' ? 3 : kind === 'f' ? (rx > 25 ? 1.2 : 2) : clamp(22 / rx, .25, 1.6), side = (rnd() < .5 ? -1 : 1) * (.4 + r);
      fl.jv += side * .045 * light * 8; fl.vx -= Math.cos(a) * r * light * 9; fl.vy -= Math.sin(a) * r * light * 9;
    }
    layout(w, h) {
      this.w = w; this.h = h; this.scale = clamp(Math.min(w, h) / 800, .62, 1.12);
      const R = this.R, inside = ([x, y]) => x > 20 && x < w - 20 && y > 20 && y < h - 20;
      // 1.3.6 位置撩拨：缓存每片荷叶/花在屏幕上的位置与半径，点击时按实际距离做命中与衰减。
      const [fx0, fy0] = R.imageToScreen(0, 0), [fx1, fy1] = R.imageToScreen(1, 0), fk = Math.hypot(fx1 - fx0, fy1 - fy0);
      for (const fl of this.floaters) {
        const [sx, sy] = R.imageToScreen(fl.f[0], fl.f[1]);
        fl.sx = sx; fl.sy = sy; fl.r = Math.max(fl.f[2], fl.f[4] || fl.f[2]) * fk;
      }
      this.spots = FLOATERS.filter(f => f[3] !== 'r' && f[2] > 25).map(([x, y]) => R.imageToScreen(x, y)).filter(inside);
      this.buds = FLOATERS.filter(f => f[3] === 'b').map(([x, y, rx, k, ry = rx, rot = 0]) => R.imageToScreen(x - Math.sin(rot) * ry * .7, y - Math.cos(rot) * ry * .7)).filter(inside);
      for (const d of this.dragonflies) { d.x = -1; d.state = 'hover'; d.timer = 1; }
      // Koi may slip under the rim of a leaf, but not through rocks.
      const [x0, y0] = R.imageToScreen(0, 0), [x1, y1] = R.imageToScreen(1, 0), k = Math.hypot(x1 - x0, y1 - y0);
      this.sim.obstacles = FLOATERS.filter(f => f[2] > 25).map(([x, y, rx, kind, ry = rx]) => { const [sx, sy] = R.imageToScreen(x, y); return { x: sx, y: sy, r: Math.min(rx, ry) * k * (kind === 'r' ? .95 : .55) }; });
      // Leaves, flowers and rocks on screen, weighted by area, for raindrops to land on.
      this.targets = []; this.targetArea = 0;
      for (const fl of this.floaters) {
        const [x, y, rx, , ry = rx] = fl.f, [sx, sy] = R.imageToScreen(x, y), r = Math.max(rx, ry) * k;
        if (sx + r < 0 || sx - r > w || sy + r < 0 || sy - r > h) continue;
        this.targetArea += Math.PI * rx * ry * k * k; this.targets.push([this.targetArea, fl]);
      }
      // Crabs only live on the rocks and banks that are on screen.
      this.crabHomes = CRAB_HOMES.map((c, i) => [i, R.imageToScreen(c[0], c[1])]).filter(([, [x, y]]) => x > 30 && x < w - 30 && y > 30 && y < h - 30).map(([i]) => i);
      for (const c of this.crabs) if (!this.crabHomes.includes(c.home)) { c.state = 'hidden'; c.timer = 1 + this.rnd() * 5; }
      this.causticCell = clamp(Math.min(w, h) / 7, 70, 150);
      const [mx, my] = R.imageToScreen(1000, 255); this.moonAt = [clamp(mx, w * .2, w * .8), clamp(my, h * .15, h * .5)]; this.phaseAt = 0;
      for (const b of this.butterflies) { if (b.x < 0) { b.x = this.rnd() * w; b.y = this.rnd() * h; } else { b.x *= w / this.prevW; b.y *= h / this.prevH; } b.target = null; b.state = 'fly'; }
      this.prevW = w; this.prevH = h;
    }
    setLook(weather, night, dt, amounts = {}) {
      // toneRate 由宿主动态调慢：昼↔夜这种大跨度的天光变化走慢一点，像日头真的落下去。
      const target = lookFor(weather, night, amounts.rainAmount, amounts.snowAmount, amounts.dayPhase);
      if (dt === undefined) { const dir = this.look.shadowDir; this.look = target; this.look.shadowDir = dir; }
      else lerpLook(this.look, target, 1 - Math.exp(-dt * (this.toneRate || 1.1)));
      // Clouds sail right and a little down the screen at a pace that reads as moving without hurrying.
      const span = Math.max(this.w, this.h);
      Object.assign(this.look, { moonOn: this.moonOn !== false, moonDisc: this.moonDisc || [0, 0, 1, 0], causticCell: this.causticCell || 80, cloudWind: [.021 * span, -.007 * span] });
    }
    update(dt, settings) {
      this.time += dt;
      if (this.time - this.phaseAt > 60 || !this.moonDisc) { this.phaseAt = this.time; this.phase = moonPhase(); }
      this.moonDisc = [this.moonAt[0], this.h - this.moonAt[1], 26 * this.scale, moonAngle(settings.moonPhase)];
      this.moonOn = settings.moonPhase !== 'none';
      const rainK = clamp(settings.rainAmount ?? .5, 0, 1), snowK = clamp(settings.snowAmount ?? .5, 0, 1);
      // Snow settles on leaves, flowers and rocks while it falls and melts away after.
      this.snowCover = settings.weather === 'snow' ? Math.min(snowK * .9, (this.snowCover || 0) + dt * (.004 + .02 * snowK)) : Math.max(0, (this.snowCover || 0) - dt * .012);
      this.look.snowCover = this.snowCover;
      // Rain soaks leaves and rocks quickly, then dries out slowly once it stops.
      this.wetCover = settings.weather === 'rain' ? Math.min(1, (this.wetCover || 0) + dt * (.04 + .1 * rainK)) : Math.max(0, (this.wetCover || 0) - dt * .02);
      this.look.wetCover = this.wetCover;
      const { w, h, scale, rnd } = this, weather = settings.weather, night = settings.night;
      this.night = !!night;
      // 1.3.7：切昼夜、四时、天气或星夜/无月时，捞月与一次性互动瞬态状态干净重置。
      const lookSig = [!!night, weather, settings.moonPhase || '', settings.dayPhase || '', settings.background || ''].join('|');
      if (this._lookSig !== undefined && this._lookSig !== lookSig) {
        this.moonScoop = null; this.pendingDrops.length = 0; this.pendingReactions.length = 0; this.sprinkle.length = 0; this.splashes.length = 0;
        this.petalRipples.length = 0; this.petalImpacts.length = 0; this.lastPetalImpact = null;
      }
      this._lookSig = lookSig;
      // 1.3.6/1.3.7/1.3.8：延迟涟漪、水中捞月与落花（全部有上限、一次生命周期后自动清空）。
      if (this.pendingDrops.length) {
        for (const d of this.pendingDrops) d.delay -= dt;
        for (const d of this.pendingDrops) if (d.delay <= 0) this.drop(d.x, d.y, d.r, d.s);
        this.pendingDrops = this.pendingDrops.filter(d => d.delay > 0);
      }
      // 1.3.8 观感：撩拨反应按 触点涟漪 → 荷叶/水珠 → 鱼群 → 乌龟/螃蟹 → 飞虫 错开 0.1–0.4s 层层传开。
      if (this.pendingReactions.length) {
        for (const q of this.pendingReactions) {
          if (q.done) continue;
          q.delay -= dt;
          if (q.delay <= 0) { q.done = true; q.run(); q.summary.propagation.push({ kind: q.kind, delay: q.planned, at: +this.time.toFixed(2) }); }
        }
        this.pendingReactions = this.pendingReactions.filter(q => !q.done);
      }
      if (!night || !this.moonOn) this.moonScoop = null;
      if (this.moonScoop) {
        const ms = this.moonScoop; ms.age += dt;
        for (const r of ms.rings) if (!r.done && ms.age >= r.t) { r.done = true; this.drop(r.x, r.y, r.r, r.s); }
        if (ms.age >= ms.life) this.moonScoop = null;
      }
      if (this.sprinkle.length) {
        for (const p of this.sprinkle) {
          if (p.delay > 0) { p.delay -= dt; continue; }
          p.age += dt;
          if (p.state === 'appear') {
            // 俯视原位落下：只在落点附近极短距离下落、轻微旋转并渐显，绝不从屏幕上边缘横飞/长距离坠落。
            const k = clamp(p.age / p.appear, 0, 1), e = 1 - Math.pow(1 - k, 3);
            p.fall = 1 - e;
            p.x = clamp(p.tx + p.ox * (1 - e), 12, w - 12);
            p.y = clamp(p.ty + p.oy * (1 - e) - 4 * scale * p.fall, 18, h - 36);
            p.rot = p.rot0 + (p.restRot - p.rot0) * e + p.spin * p.appear * .14 * Math.sin(Math.PI * k);
            if (k >= 1) {
              p.x = p.tx; p.y = p.ty; p.rot = p.restRot; p.fall = 0;
              p.state = 'impact'; p.impact = 0; p.water = 0;
              // 首片触水：每片花瓣只在各自落点起一圈小而柔的椭圆水纹，短时局部消散，不做礼花式大溅水。
              const rippleMax = this.androidBudget ? 18 : this.petalRippleMax;
              if (this.petalRipples.length >= rippleMax) this.petalRipples.shift();
              const ring = { x: p.x, y: p.y, age: 0, life: .62 + this.rnd() * .16, r0: 2.6 * scale, r1: (11 + this.rnd() * 4) * scale, squash: .64 + this.rnd() * .06, alpha: .52 + this.rnd() * .1 };
              this.petalRipples.push(ring);
              const rec = { t: +this.time.toFixed(2), x: +p.x.toFixed(1), y: +p.y.toFixed(1), ripples: this.petalRipples.length };
              this.petalImpacts.push(rec); this.lastPetalImpact = rec;
              if (this.petalImpacts.length > 48) this.petalImpacts.splice(0, this.petalImpacts.length - 48);
              if (this.sim.curious) this.sim.curious(p.x, p.y, (this.androidBudget ? 80 : 120) * scale);
            }
          } else if (p.state === 'impact') {
            // 触水瞬间：停在水面轻微下沉—回弹并颤动一下，随后过渡到稳定贴水轻漂。
            p.impact += dt;
            if (p.impact >= p.impactDur) { p.state = 'water'; p.water = 0; p.impact = p.impactDur; }
          } else {
            // 贴在水面：在落点原位随微波轻漂，不横跨屏幕飞行；末段自然渐暗/轻沉再回收。
            p.water += dt;
            const drift = Math.min(1, p.water * .4) * scale;
            p.x = clamp(p.tx + Math.sin(this.time * .55 + p.phase) * 6 * drift, 12, w - 12);
            p.y = clamp(p.ty + Math.cos(this.time * .44 + p.phase * 1.7) * 3.5 * drift, 18, h - 36);
            p.rot = p.restRot + Math.sin(this.time * .42 + p.phase) * .16;
          }
        }
        this.sprinkle = this.sprinkle.filter(p => p.state !== 'water' || p.water < p.life);
      }
      if (this.petalRipples.length) {
        for (const r of this.petalRipples) r.age += dt;
        this.petalRipples = this.petalRipples.filter(r => r.age < r.life);
      }
      if (settings.turtles) for (const t of this.turtles) t.update(dt, w, h, scale, this);
      // Crabs come out in any weather but snow.
      const crabsOut = settings.crabs !== false && weather !== 'snow';
      for (const c of this.crabs) c.update(dt, this.R, scale, this.crabHomes, crabsOut, this, this.crabs.filter(o => o !== c && o.state !== 'hidden').map(o => o.home));
      const flying = settings.butterflies && weather === 'sunny' && !night;
      if (flying) for (const b of this.butterflies) b.update(dt, w, h, scale, this.spots, this.time);
      if (this.dragonflyWeather(settings)) for (const d of this.dragonflies) d.update(dt, w, h, scale, this, this.buds.length ? this.buds : this.spots, this.time);
      // Fireflies at night.
      const wantFlies = settings.butterflies && night && weather !== 'rain' ? 14 : 0;
      while (this.flies.length < wantFlies) this.flies.push({ x: rnd() * w, y: rnd() * h, a: rnd() * TAU, p: rnd() * TAU, s: .7 + rnd() * .6 });
      if (this.flies.length > wantFlies) this.flies.length = wantFlies;
      for (const f of this.flies) { f.a += (rnd() - .5) * dt * 2; f.x += Math.cos(f.a) * 14 * dt; f.y += Math.sin(f.a) * 14 * dt; f.p += dt; if (f.x < 0 || f.x > w || f.y < 0 || f.y > h) f.a += Math.PI; }
      // Lotus petals drift on the surface and get pushed by ripples.
      if (this.petals.length < 5 && rnd() < dt * .05) {
        const lotus = LOTUS.map(([x, y]) => this.R.imageToScreen(x, y)).filter(([x, y]) => x > -40 && x < w + 40 && y > -40 && y < h + 40), p0 = lotus.length ? lotus[Math.floor(rnd() * lotus.length)] : [rnd() * w, rnd() * h];
        this.petals.push({ x: p0[0] + (rnd() - .5) * 60, y: p0[1] + (rnd() - .5) * 60, a: rnd() * TAU, spin: (rnd() - .5) * .3, vx: (w / 2 - p0[0]) * .02, vy: (h / 2 - p0[1]) * .02, life: 60 + rnd() * 60, age: 0, s: .8 + rnd() * .5 });
      }
      for (const p of this.petals) { p.age += dt; p.vx *= Math.exp(-dt * .5); p.vy *= Math.exp(-dt * .5); p.x += (p.vx + Math.sin(this.time * .1 + p.a) * 2) * dt; p.y += (p.vy + Math.cos(this.time * .08 + p.a) * 2) * dt; p.a += (p.spin + (Math.abs(p.vx) + Math.abs(p.vy)) * .004) * dt; }
      this.petals = this.petals.filter(p => p.age < p.life && p.x > -60 && p.x < w + 60 && p.y > -60 && p.y < h + 60);
      // Rain streaks and drops; snowflakes melting into the pond.
      const rainN = weather === 'rain' ? Math.round((30 + 190 * rainK) * Math.min(1, w * h / 1.2e6) + 20) : 0;
      // Streaks at different distances: far ones short, faint and slow, near ones long, bright and fast.
      while (this.rain.length < rainN) { const z = Math.pow(rnd(), 1.8); this.rain.push({ x: rnd() * w, y: rnd() * h, z, l: .5 + z * .9 + rnd() * .2, v: 600 + z * 700 + rnd() * 200 }); }
      if (this.rain.length > rainN) this.rain.length = rainN;
      for (const d of this.rain) { d.y += d.v * dt; d.x += d.v * .12 * dt; if (d.y > h + 60) { d.y = -60 - rnd() * 60; d.x = rnd() * (w + 80) - 60; } }
      if (weather === 'rain') {
        let n = dt * (10 + 80 * rainK) * Math.min(1.6, w * h / 1e6);
        while (n > 0) { if (rnd() < n) { const x = rnd() * w, y = rnd() * h; this.drop(x, y, (3 + rnd() * 3) * scale, (.2 + rnd() * .3) * (.7 + .5 * rainK)); if (rnd() < .4) this.splash(x, y, .5 + rnd() * .4, false); } n -= 1; }
        // The same rain drums on the leaves, flowers and rocks: a splash crown where it lands, and a knock that sets it trembling.
        let m = dt * (14 + 90 * rainK) * this.targetArea / 1e6;
        while (m > 0) { if (rnd() < m && this.targets.length) { const pick = rnd() * this.targetArea; this.hit(this.targets.find(t => t[0] >= pick)[1], rainK); } m -= 1; }
      }
      this.rainK = rainK; this.look.rainK = weather === 'rain' ? rainK : 0;
      for (const fl of this.floaters) {
        if (!fl.jv && !fl.ja && !fl.vx && !fl.vy && !fl.ox && !fl.oy) continue;
        const e = Math.min(dt, .05);
        fl.jv += (-60 * fl.ja - 6 * fl.jv) * e; fl.ja += fl.jv * e;
        fl.vx += (-45 * fl.ox - 5 * fl.vx) * e; fl.vy += (-45 * fl.oy - 5 * fl.vy) * e; fl.ox += fl.vx * e; fl.oy += fl.vy * e;
        if (Math.abs(fl.ja) + Math.abs(fl.jv) + Math.abs(fl.ox) + Math.abs(fl.oy) + Math.abs(fl.vx) + Math.abs(fl.vy) < 1e-3) fl.ja = fl.jv = fl.ox = fl.oy = fl.vx = fl.vy = 0;
      }
      for (const p of this.splashes) { p.age += dt; if (!p.ring) { p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= Math.exp(-dt * 7); p.vy *= Math.exp(-dt * 7); } }
      this.splashes = this.splashes.filter(p => p.age < p.life);
      // Now and then in a heavy downpour the sky flickers white, and thunder rolls in a moment later.
      if (weather === 'rain' && rainK > .6 && !this.calm) {
        this.nextBolt -= dt;
        if (this.nextBolt <= 0) {
          const k = .6 + rnd() * .4, t0 = this.time;
          this.bolts.push([t0, k], [t0 + .09 + rnd() * .06, k * .45]);
          if (rnd() < .6) this.bolts.push([t0 + .28 + rnd() * .25, k * .75]);
          this.events.push({ type: 'thunder', delay: 1 + rnd() * 2.5, strength: k });
          this.nextBolt = 22 + rnd() * 48;
        }
      } else this.nextBolt = Math.max(this.nextBolt, 8 + rnd() * 12);
      let flash = 0;
      for (const [t0, k] of this.bolts) { const t = this.time - t0; if (t >= 0) flash += k * Math.min(1, t / .025) * Math.exp(-t * 14); }
      this.bolts = this.bolts.filter(([t0]) => this.time - t0 < 1.2);
      this.look.flash = flash * .3;
      // Snow in depth: many small far flakes, fewer large soft near ones, all carried by the wind;
      // each settles on the water, shrinks as it melts and leaves a faint ring.
      const snowN = weather === 'snow' ? Math.round((50 + 330 * snowK) * Math.min(1.5, w * h / 1e6) + 20) : 0, wind = (6 + 16 * snowK) * scale;
      const flake = f => Object.assign(f, { x: rnd() * (w + 80) - 80, y: rnd() * h * .95, z: Math.pow(rnd(), 1.6), life: 2 + rnd() * 10, age: 0, melt: 0, p: rnd() * TAU });
      while (this.snow.length < snowN) this.snow.push(flake({}));
      if (this.snow.length > snowN) this.snow.length = snowN;
      for (const f of this.snow) {
        if (f.melt > 0) { f.melt -= dt; if (f.melt <= 0) flake(f); continue; }
        f.life -= dt; f.age += dt;
        f.y += (8 + f.z * 34) * (.8 + snowK * .4) * scale * dt;
        f.x += (wind * (.4 + f.z) + Math.sin(this.time * .7 + f.p) * (6 + f.z * 10) * scale) * dt;
        if (f.x > w + 30) f.x -= w + 60;
        if (f.life <= 0) { f.melt = .6; if (rnd() < .5) this.drop(f.x, f.y, (2 + f.z * 2) * scale, .04 + f.z * .05); }
      }
      // Koi cruising just under the surface leave faint wakes.
      for (const f of this.sim.allFish) {
        if (f.v === undefined) continue;
        const L = BODY.length * f.size * this.sim.scale, bl = f.v / L;
        if (f.depth < .22 && bl > .45) {
          const t = (this.wakes.get(f) || 0) - dt;
          if (t <= 0) { const s = f.size * this.sim.scale; this.drop(f.x * w + Math.cos(f.angle) * BODY.nose * s, f.y * h + Math.sin(f.angle) * BODY.nose * s, 3.2 * scale, .04 * (1 - f.depth / .22) * Math.min(2, bl)); this.wakes.set(f, .14); }
          else this.wakes.set(f, t);
        }
      }
    }
    bodyLight(f) {
      if (!f.light || f.light.seed !== f.seed || f.light.palette !== f.palette || f.light.species !== f.species) {
        const girth = girthOf(f.seed), widths = new Float32Array(BODY.segments + 1), kind = fishPalette(f).kind;
        for (let i = 0; i <= BODY.segments; i++) widths[i] = halfWidth(BODY.nose - i * BODY.length / BODY.segments, girth, kind) / BODY.half;
        f.light = { species: f.species, seed: f.seed, palette: f.palette, widths, metal: kind === 'ogon' ? 1 : 0, gloss: kind === 'ogon' ? .36 : kind === 'karasu' ? .16 : .5 };
      }
      return f.light;
    }
    koi(f, cell) {
      const R = this.R, look = this.look, s = f.size * this.sim.scale, pose = fishPose(f, s, this.pose), cx = f.x * this.w, cy = f.y * this.h;
      const k = 1 - f.depth * .09, fogA = .03 + f.depth * .28, fog = [look.water[0], look.water[1], look.water[2], fogA];
      // The shadow lies on the bed: a fish near the bottom casts a dark, sharp one right beside it;
      // one cruising at the surface casts it further off, larger in blur and a little paler.
      const off = (6 + (1 - f.depth) * 30) * this.scale, dx = look.shadowDir[0] * off, dy = look.shadowDir[1] * off, sh = [0, 0, 0, .92 - (1 - f.depth) * .22], blur = [(1 - f.depth) * 1.1, 0, 0, 0];
      // Pectoral fins spread when gliding or braking, fold back at speed, the inner one flares in a turn.
      const L = BODY.length * s, bl = f.v / L, pal = fishPalette(f), slender = pal.kind === 'silvercarp', finDef = R.sprites[pal.kind === 'utsuri' ? 'finMoto' : 'fin'];
      const tint = pal.kind === 'utsuri' ? [1, 1, 1, .92] : f.species === 'silvercarp' ? [...rgb(pal.fin), .85] : this.finTint[f.palette];
      const base = 1.05 - .6 * clamp(bl / 1.4, 0, 1) + (f.thrust < .3 ? Math.sin(this.time * 4.2 + f.seed) * .16 : 0);
      const fins = [[4, .95, 1], [8, .55, .58]];
      for (const [i, spreadK, size] of fins) {
        const px = pose[i * 4], py = pose[i * 4 + 1], nx = pose[i * 4 + 2], ny = pose[i * 4 + 3], heading = Math.atan2(-nx, ny), hw = halfWidth(BODY.nose - i * BODY.length / BODY.segments, girthOf(f.seed), pal.kind) * s * .8;
        for (const side of [1, -1]) {
          const spread = (base + clamp(side * f.turn * .35, -.3, .5)) * spreadK, ang = heading + side * (Math.PI - spread);
          const X = cx + (px + nx * hw * side - cx) * k, Y = cy + (py + ny * hw * side - cy) * k, fs = s * k * .85 * size;
          R.sprite('under', finDef, X, Y, ang, fs * (slender ? .88 : 1), side * fs * (slender ? .5 : 1), tint, fog);
          if (size === 1) R.sprite('shadow', finDef, X + dx, Y + dy, ang, fs * (slender ? .88 : 1), side * fs * (slender ? .5 : 1), [0, 0, 0, sh[3] * .6], blur);
        }
      }
      R.fish('shadow', cell, pose, s, cx, cy, k, sh, blur, dx, dy);
      R.fish('under', cell, pose, s, cx, cy, k, undefined, fog, 0, 0, this.bodyLight(f));
    }
    draw(settings) {
      const R = this.R, look = this.look, { w, h, scale } = this, sim = this.sim;
      // Underwater, deepest first.
      const items = sim.allFish.map((f, i) => ({ d: f.depth ?? .5, f, i }));
      if (settings.turtles) for (const t of this.turtles) items.push({ d: t.depth + .02, t });
      items.sort((a, b) => b.d - a.d);
      for (const it of items) { if (it.t) it.t.draw(R, w, h, scale, look); else if (it.f.spriteReady && it.f.spine) this.koi(it.f, it.i); }
      // Leaves bob, pennywort and buds sway on their stalks, flowers nod; wind and rain stir them a little more.
      const t = this.time, gust = .8 + look.wave * .45;
      for (const fl of this.floaters) {
        const { f, p, sp } = fl;
        const [x, y, rx, kind, ry = rx, rot = 0] = f;
        const gr = grow(f);
        if (kind === 'r') { R.floater(x, y, rx, ry, rot, 0, 0, 0, 0, 1, 0, 0, fl.seed); continue; }
        const big = kind === 'l' && rx > 30, petal = kind === 'f' && rx <= 25, turn = big ? .032 : kind === 'b' ? .13 : kind === 'f' && !petal ? .085 : .075, move = (big ? 1.6 : kind === 'b' ? 3.2 : 2.4) * scale * gust;
        const angle = (turn * Math.sin(t * .33 * sp + p[0]) + turn * .4 * Math.sin(t * .91 * sp + p[1])) * gust;
        fl.dx = move * Math.sin(t * .29 * sp + p[2]) + fl.ox * scale; fl.dy = move * Math.cos(t * .23 * sp + p[3]) + fl.oy * scale;
        R.floater(x, y, rx * gr, ry * gr, rot, angle + fl.ja, fl.dx, fl.dy, (big ? 1.8 : petal ? 3.5 : 2.6) * scale, big ? 1 : kind === 'l' ? .6 : .32, kind === 'l' ? 1 : .45, big ? 1 : 0, fl.seed);
      }
      // Floating: petals and food.
      for (const p of this.petals) {
        const fade = Math.min(1, p.age / 3, (p.life - p.age) / 4), s = scale * p.s;
        R.sprite('shadow', R.sprites.petal, p.x + look.shadowDir[0] * 14 * scale, p.y + look.shadowDir[1] * 14 * scale, p.a, s, s, [0, 0, 0, .35 * fade]);
        R.sprite('surface', R.sprites.petal, p.x, p.y, p.a, s, s, [look.bright * look.tint[0], look.bright * look.tint[1], look.bright * look.tint[2], fade]);
      }
      // 1.3.8 落花：俯视原位落下 → 触水一圈小椭圆水纹/水凹高光 + 轻微下沉回弹 → 贴水阴影/倒影轻漂 → 末段渐暗轻沉淡出。
      const lit = [look.bright * look.tint[0], look.bright * look.tint[1], look.bright * look.tint[2]];
      for (const r of this.petalRipples) {
        const t = clamp(r.age / r.life, 0, 1), grow = 1 - Math.pow(1 - t, 2.2), rad = r.r0 + (r.r1 - r.r0) * grow;
        const fade = Math.pow(1 - t, 1.45), a = fade * r.alpha;
        // 很浅的水凹暗影 + 各自落点的一圈椭圆细水纹 + 触水初段一抹轻高光/水珠感；不扩散成触点大涟漪。
        R.sprite('shadow', R.sprites.dot, r.x, r.y + 1 * scale, 0, rad * .95, rad * r.squash * .9, [.02, .08, .06, .1 * fade]);
        R.sprite('surface', R.sprites.ring, r.x, r.y, 0, rad, rad * r.squash, [lit[0] * a, lit[1] * a, lit[2] * a, a]);
        if (t < .55) {
          const g = (1 - t / .55) * .5;
          R.sprite('surface', R.sprites.dot, r.x + rad * .22, r.y - rad * r.squash * .24, 0, rad * .2, rad * .1, [1, .985, .93, g]);
        }
      }
      for (const p of this.sprinkle) {
        if (p.delay > 0) continue;
        const s = scale * p.size * 1.35, tone = p.tone ? [.98, .96, .91] : [1, .76, .82];
        const vis = .62 + .38 * Math.min(1, look.bright);
        const col = [tone[0] * lit[0] * vis, tone[1] * lit[1] * vis, tone[2] * lit[2] * vis];
        if (p.state === 'appear') {
          // 下落中：俯视极短距离落下，花瓣在落点近旁略放大并渐显，影子由远及近收拢到贴水。
          const k = clamp(p.age / p.appear, 0, 1), e = 1 - Math.pow(1 - k, 3), h = 1 - e;
          const gs = s * (1 + .16 * h) * (.72 + .28 * e), fade = Math.min(1, k * 2.4) * .95;
          const off = (4 + 11 * h) * scale;
          R.sprite('shadow', R.sprites.petal, p.x + look.shadowDir[0] * off, p.y + look.shadowDir[1] * off, p.rot, gs * (.95 - .12 * h), gs * (.95 - .12 * h), [0, 0, 0, .16 * fade * (.4 + .6 * e)]);
          R.sprite('surface', R.sprites.petal, p.x, p.y, p.rot, gs, gs, [...col, fade * (.72 + .22 * e)]);
        } else if (p.state === 'impact') {
          // 触水瞬间：轻微下沉再回弹、带小幅颤动，影子略分开；贴水后迅速稳定。
          const u = clamp(p.impact / (p.impactDur || .48), 0, 1);
          const down = Math.sin(Math.PI * Math.min(1, u / .62)), up = Math.sin(Math.PI * clamp((u - .5) / .5, 0, 1));
          const sink = down * .11 - up * .035, wob = Math.sin(u * Math.PI * 2.5) * .075 * (1 - u);
          const gs = s * (1 - sink), fade = .84 + .16 * Math.min(1, u * 4);
          const off = (4 + 4 * Math.max(0, sink)) * scale;
          R.sprite('shadow', R.sprites.petal, p.x + look.shadowDir[0] * off, p.y + look.shadowDir[1] * off, p.rot + wob, gs * .95, gs * .95, [0, 0, 0, .2 + .08 * Math.max(0, sink) * 9]);
          // 贴水倒影：极淡的同形水中影，随下沉略偏下，稳定后收回。
          R.sprite('surface', R.sprites.petal, p.x, p.y + (1.4 + 1.4 * Math.max(0, sink)) * scale, p.rot + wob, gs, gs, [...col.map(c => c * .55), .1 * fade]);
          R.sprite('surface', R.sprites.petal, p.x, p.y + 2 * scale * sink, p.rot + wob, gs, gs, [...col, fade * .94]);
        } else {
          // 全部贴水漂：原位随微波轻漂，末段渐暗、略沉并淡出回收。
          const end = clamp((p.life - p.water) / 2.2, 0, 1), sunk = 1 - end;
          const fade = Math.min(1, .65 + p.water * 1.4) * end, gs = s * (1 - .1 * sunk);
          R.sprite('shadow', R.sprites.petal, p.x + look.shadowDir[0] * 4 * scale, p.y + look.shadowDir[1] * (4 + 2 * sunk) * scale, p.rot, gs * .95, gs * .95, [0, 0, 0, .2 * fade]);
          R.sprite('surface', R.sprites.petal, p.x, p.y + 2.6 * scale * sunk, p.rot, gs, gs, [...col, fade * .94]);
        }
      }
      for (const p of sim.food) {
        const fade = Math.min(1, p.life / 2), pop = 1 + Math.max(0, .25 - p.age) * 1.6, s = scale * .72 * pop * (1 + Math.sin(this.time * 2 + p.drift) * .04);
        R.sprite('shadow', R.sprites.dot, p.x + look.shadowDir[0] * 9 * scale, p.y + look.shadowDir[1] * 9 * scale, 0, s * .45, s * .45, [0, 0, 0, .5 * fade]);
        R.sprite('surface', R.sprites.pellet, p.x, p.y, p.drift, s, s, [...lit, fade]);
      }
      for (const c of this.crabs) c.draw(R, scale, look);
      // Air: butterflies or fireflies, rain, snow.
      if (settings.butterflies && settings.weather === 'sunny' && !settings.night) for (const b of this.butterflies) b.draw(R, scale, look);
      if (this.dragonflyWeather(settings)) for (const d of this.dragonflies) d.draw(R, scale, look);
      for (const f of this.flies) { const glow = Math.pow(Math.max(0, Math.sin(f.p * 1.3 * f.s)), 3); R.sprite('glow', R.sprites.dot, f.x, f.y, 0, .9 * f.s, .9 * f.s, [.75 * glow, 1 * glow, .45 * glow, 1]); R.sprite('glow', R.sprites.dot, f.x, f.y, 0, .25, .25, [.9 * glow, 1 * glow, .7 * glow, 1]); }
      const rk = this.rainK || 0;
      for (const d of this.rain) { const a = (.07 + .2 * d.z) * (.75 + .5 * rk); R.sprite('air', R.sprites.streak, d.x, d.y, -.12 - rk * .06, .7 + .7 * d.z, d.l * (.4 + .25 * rk) * scale, [.9 * a, .95 * a, a, a]); }
      // Splash crowns: a quick ring where each drop lands, and a few droplets flung out from it.
      for (const p of this.splashes) {
        const t = p.age / p.life;
        if (p.ring) { const r = p.s * (.25 + .75 * Math.sqrt(t)), a = Math.pow(1 - t, 1.6) * (p.leaf ? .75 : .45); R.sprite('surface', R.sprites.ring, p.x, p.y, 0, r, r * .9, [lit[0] * a, lit[1] * a, lit[2] * a, a]); }
        else { const a = (1 - t) * .8, r = p.s * .16 * (1 - t * .4); R.sprite('air', R.sprites.dot, p.x, p.y, 0, r, r, [a, a, a, a]); }
      }
      for (const f of this.snow) {
        const m = f.melt > 0 ? f.melt / .6 : 1, s = (.28 + f.z * 1.25) * scale * (f.melt > 0 ? .4 + .6 * m : 1), a = Math.min(1, f.age * 2) * m * (.55 + .4 * f.z), near = f.z > .82;
        if (f.z > .4) R.sprite('airShadow', R.sprites.flake, f.x + (4 + 18 * f.z) * scale, f.y + (4 + 18 * f.z) * scale, 0, s, s, [0, 0, 0, .16 * a]);
        R.sprite('air', near ? R.sprites.dot : R.sprites.flake, f.x, f.y, 0, near ? s * 1.5 : s, near ? s * 1.5 : s, [1, 1, 1, near ? a * .7 : a]);
      }
      // 1.3.6/1.3.7 水中捞月：仅夜间且有月（moonOn）时在月影处叠一层克制柔光；星夜/无月不绘制月亮或月影，也不可触发捞月。
      if (settings.night && this.moonOn && this.moonAt) {
        const mx = this.moonAt[0], my = this.moonAt[1], sc = scale;
        const ms = this.moonScoop;
        let env = 0, burst = 0;
        if (ms) {
          const a = ms.age;
          env = a < .35 ? a / .35 : a < 3.2 ? 1 : Math.max(0, 1 - (a - 3.2) / (ms.life - 3.2));
          burst = Math.min(1, a / .22) * Math.exp(-Math.max(0, a - 1.25) * .55) * (a < ms.life ? 1 : 0);
        }
        const baseA = .055;
        R.sprite('glow', R.sprites.dot, mx, my, 0, (86 + 10 * env) * sc, (50 + 8 * env) * sc, [.62, .74, 1, baseA + .15 * env]);
        if (ms && burst > .01) {
          for (let i = 0; i < 28; i++) {
            const ang = i * 2.399963 + (ms.seed % 97) * .17;
            const spread = (10 + Math.min(1, ms.age / 2.2) * (36 + (i % 5) * 13)) * sc;
            const x = mx + Math.cos(ang) * spread * (.9 + .15 * Math.sin(ms.age * 3 + i));
            const y = my + Math.sin(ang) * spread * .5 + Math.sin(ms.age * 5.5 + i * 1.7) * 4 * sc;
            const tw = .55 + .45 * Math.sin(ms.age * 7.5 + i * 1.9), a = Math.min(1, burst * tw * 1.25), sz = (1.7 + (i % 4) * .75) * sc;
            R.sprite('glow', R.sprites.dot, x, y, 0, sz * 2.6, sz, [.82, .9, 1, a]);
            if (i % 4 === 0) R.sprite('glow', R.sprites.dot, x, y, 0, sz * 5.5, sz * .75, [.86, .93, 1, a * .55]);
          }
          for (let i = 0; i < 10; i++) {
            const y = my + (i - 4.5) * 4.4 * sc + Math.sin(ms.age * 4.2 + i) * 2.4 * sc;
            const x = mx + Math.sin(ms.age * 2.6 + i * 2.1) * (10 + (i % 3) * 5) * sc;
            const a = burst * (.36 + .52 * (.5 + .5 * Math.sin(ms.age * 6 + i * 2 + 1)));
            const w = (22 + (i % 4) * 8 + 6 * Math.sin(ms.age * 3.1 + i)) * sc;
            R.sprite('glow', R.sprites.dot, x, y, 0, w, (1.7 + (i % 2) * .8) * sc, [.86, .93, 1, a]);
          }
          for (let i = 0; i < 7; i++) {
            const ang = i * .9 + ms.seed * .01;
            const x = mx + Math.cos(ang) * (6 + i * 3) * sc, y = my + Math.sin(ang) * (4 + i * 2) * sc;
            const a = burst * (.55 + .35 * Math.sin(ms.age * 8 + i));
            R.sprite('glow', R.sprites.dot, x, y, 0, 11 * sc, 4 * sc, [.9, .95, 1, a * .7]);
          }
        }
      }
    }
  }

  // 2D koi for the dialog preview and thumbnails: posed strip plus tinted fins.
  const tintedFins = new Map();
  function tintedFin(def, color, solid = false) {
    const key = def.canvas.width + color + solid;
    if (!tintedFins.has(key)) { const c = document.createElement('canvas'); c.width = def.canvas.width; c.height = def.canvas.height; const x = c.getContext('2d'); x.drawImage(def.canvas, 0, 0); x.globalCompositeOperation = 'source-atop'; x.globalAlpha = solid ? 1 : .75; x.fillStyle = color; x.fillRect(0, 0, c.width, c.height); tintedFins.set(key, c); }
    return tintedFins.get(key);
  }
  function drawKoi2D(ctx, f, sprite, sprites, x, y, angle, s, amp = .4) {
    const n = BODY.segments, seg = BODY.length / n, spine = new Float32Array((n + 1) * 2), c = Math.cos(angle), si = Math.sin(angle);
    for (let i = 0; i <= n; i++) { spine[i * 2] = x + c * (BODY.nose - i * seg) * s; spine[i * 2 + 1] = y + si * (BODY.nose - i * seg) * s; }
    const pose = fishPose({ spine, amp, phase: f.phase || 0, species: f.species }, s), pal = fishPalette(f);
    const finDef = sprites[pal.kind === 'utsuri' ? 'finMoto' : 'fin'], fin = pal.kind === 'utsuri' ? finDef.canvas : tintedFin(finDef, pal.fin, pal.kind === 'benigoi' || pal.kind === 'silvercarp');
    for (const [i, spread, size] of [[8, .6, .58], [4, 1, 1]]) {
      const px = pose[i * 4], py = pose[i * 4 + 1], nx = pose[i * 4 + 2], ny = pose[i * 4 + 3], heading = Math.atan2(-nx, ny), hw = halfWidth(BODY.nose - i * seg, girthOf(f.seed), pal.kind) * s * .8;
      for (const side of [1, -1]) {
        ctx.save(); ctx.translate(px + nx * hw * side, py + ny * hw * side); ctx.rotate(heading + side * (Math.PI - spread)); ctx.scale(s * .85 * size / finDef.ppu * (pal.kind === 'silvercarp' ? .88 : 1), side * s * .85 * size / finDef.ppu * (pal.kind === 'silvercarp' ? .5 : 1));
        ctx.globalAlpha = .9; ctx.drawImage(fin, -finDef.px * fin.width, -finDef.py * fin.height); ctx.restore();
      }
    }
    ctx.globalAlpha = 1;
    root.PondGL.drawStrip2D(ctx, sprite, pose, s, x, y, 1);
  }
  root.PondScene = { PondScene, drawKoi2D, lookFor, floatMask, moonPhase, moonAngle, MOON_PRESETS, MOON_LABELS, DAY_PHASES };
})(window);
