(function (global) {
  'use strict';

  // ============================================================================
  // 5-LAYER LIVING PARALLAX HIGHWAY RENDERER — «ШОССЕ 41 • 02:17»
  // - Layer 0 (0.14x): Stormy graphic-novel sky & burning city + live rising
  //   dark smoke plumes, floating ash embers, cloud firelight & lightning
  // - Layer 1 (0.42x): Midground dark-ink pine ridge + drifting forest mist
  // - Layer 2 (1.00x): Transparent-sky & transparent-chainlink Highway A & B
  // - Grounded Vehicles & Props at EXACT 0px tire/boot contact on groundY
  // - Honest dynamic night darkness carved by real streetlamps (steady,
  //   dying/flickering, dead, halogen), patrol siren, crimson road flare,
  //   and aimable tactical flashlight (ZERO white dot on muzzle!)
  // ============================================================================

  const VER = '?v=s3';
  const ASSET_PATHS = {
    sky_city:      './assets/slice/bg_sky_city.jpg',
    mid_pines:     './assets/slice/bg_mid_pines.png',
    road_a:        './assets/slice/bg_road_a.png',
    road_b:        './assets/slice/bg_road_b.png',
    prop_cruiser:  './assets/world/prop_police_cruiser.png',
    prop_cruiser_o:'./assets/slice/prop_cruiser_open.png',
    prop_sedan:    './assets/world/prop_crashed_sedan.png',
    prop_barrier:  './assets/slice/prop_jersey_barrier.png',
    prop_sawhorse: './assets/slice/prop_police_sawhorse.png',
    prop_gear:     './assets/slice/prop_partner_gear.png',
    prop_flare:    './assets/slice/prop_road_flare.png'
  };

  const _lightOut = { r: 1, g: 1, b: 1 };

  const WorldRender = {
    imgs: {},
    ready: false,
    _glowCache: {},
    _darkCanvas: null,
    _darkCtx: null,
    rainDrops: [],
    rainSplashes: [],
    citySmoke: [],
    cityEmbers: [],
    fogWisps: [],
    flareSmoke: [],
    hoodSteam: [],
    lightningTimer: 10.0,
    lightningAlpha: 0,
    thunderPending: 0,

    preloadAll(onProgress) {
      const keys = Object.keys(ASSET_PATHS);
      let done = 0;
      const total = keys.length + 1;
      const tick = () => {
        done++;
        if (onProgress) onProgress(done / total);
      };
      const proms = keys.map((k) => new Promise((resolve) => {
        const img = new Image();
        img.onload = () => { this.imgs[k] = img; tick(); resolve(); };
        img.onerror = () => { tick(); resolve(); };
        img.src = ASSET_PATHS[k] + VER;
      }));
      const vfxProm = (global.VfxSys && global.VfxSys.preload)
        ? global.VfxSys.preload().then(tick)
        : Promise.resolve().then(tick);

      this._initAtmosphere();
      return Promise.all(proms.concat([vfxProm])).then(() => { this.ready = true; });
    },

    _initAtmosphere() {
      this.rainDrops = [];
      for (let i = 0; i < 140; i++) {
        const near = i >= 80;
        this.rainDrops.push({
          x: Math.random() * 1440,
          y: Math.random() * 760,
          len: near ? (15 + Math.random() * 12) : (8 + Math.random() * 7),
          spd: near ? (650 + Math.random() * 210) : (410 + Math.random() * 130),
          near
        });
      }
      this.rainSplashes = [];

      // Distant burning city live smoke plumes (in sky layer space!)
      this.citySmoke = [];
      for (let i = 0; i < 14; i++) {
        this.citySmoke.push({
          baseX: 0.56 + (i % 5) * 0.082 + (Math.random() - 0.5) * 0.03,
          life: Math.random(),
          speed: 0.042 + Math.random() * 0.028,
          rad: 26 + Math.random() * 26,
          drift: 0.035 + Math.random() * 0.025
        });
      }

      // Tiny drifting glowing orange embers above the burning skyline
      this.cityEmbers = [];
      for (let i = 0; i < 24; i++) {
        this.cityEmbers.push({
          x: 0.48 + Math.random() * 0.48,
          y: 0.20 + Math.random() * 0.42,
          vy: 0.024 + Math.random() * 0.032,
          vx: 0.008 + Math.random() * 0.016,
          size: 1.1 + Math.random() * 1.4,
          phase: Math.random() * 6.28
        });
      }

      // Low drifting storm mist wisps
      this.fogWisps = [];
      for (let i = 0; i < 10; i++) {
        this.fogWisps.push({
          x: Math.random() * 2800,
          y: 0.68 + Math.random() * 0.24,
          w: 240 + Math.random() * 260,
          h: 36 + Math.random() * 34,
          spd: 12 + Math.random() * 16,
          alpha: 0.055 + Math.random() * 0.05
        });
      }

      // Flare smoke & radiator steam pools
      this.flareSmoke = [];
      for (let i = 0; i < 9; i++) {
        this.flareSmoke.push({ u: i / 9, drift: (Math.random() - 0.3) * 28, r: 9 + Math.random() * 12 });
      }
      this.hoodSteam = [];
      for (let i = 0; i < 6; i++) {
        this.hoodSteam.push({ u: i / 6, drift: (Math.random() - 0.5) * 20, r: 10 + Math.random() * 14 });
      }
    },

    _getGlow(rgb) {
      if (this._glowCache[rgb]) return this._glowCache[rgb];
      const c = document.createElement('canvas');
      c.width = 128; c.height = 128;
      const g = c.getContext('2d');
      const gr = g.createRadialGradient(64, 64, 2, 64, 64, 64);
      gr.addColorStop(0, 'rgba(' + rgb + ', 0.92)');
      gr.addColorStop(0.34, 'rgba(' + rgb + ', 0.38)');
      gr.addColorStop(0.72, 'rgba(' + rgb + ', 0.10)');
      gr.addColorStop(1, 'rgba(' + rgb + ', 0)');
      g.fillStyle = gr;
      g.fillRect(0, 0, 128, 128);
      this._glowCache[rgb] = c;
      return c;
    },

    _drawSoftShadow(ctx, x, y, rx, ry) {
      ctx.save();
      ctx.fillStyle = 'rgba(3, 6, 12, 0.62)';
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry || rx * 0.20, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    },

    _drawWheelShadows(ctx, cx, groundY, drawW) {
      // Grounded tire contact shadow right under both axles + soft underbody shadow
      this._drawSoftShadow(ctx, cx, groundY + 1, drawW * 0.43, 8.5);
      this._drawSoftShadow(ctx, cx - drawW * 0.28, groundY + 1, drawW * 0.13, 4.5);
      this._drawSoftShadow(ctx, cx + drawW * 0.27, groundY + 1, drawW * 0.13, 4.5);
    },

    _drawWetRefl(ctx, img, cx, groundY, drawW, drawH, alpha) {
      if (!img || !img.complete || !img.naturalWidth) return;
      ctx.save();
      ctx.beginPath();
      ctx.rect(cx - drawW * 0.55, groundY + 1, drawW * 1.1, Math.round(drawH * 0.44));
      ctx.clip();
      ctx.translate(cx, groundY + 1);
      ctx.scale(1, -0.36);
      ctx.globalAlpha = alpha || 0.20;
      ctx.drawImage(img, -drawW * 0.5, -drawH, drawW, drawH);
      ctx.restore();
    },

    updateWeather(dt, game) {
      const wd = global.WorldData;
      const vw = game.viewW || 1280;
      const vh = game.viewH || 720;

      for (let i = 0; i < this.rainDrops.length; i++) {
        const r = this.rainDrops[i];
        r.y += r.spd * dt;
        r.x -= r.spd * 0.20 * dt;
        if (r.y > vh + 20) { r.y = -20; r.x = Math.random() * (vw + 220); }
        if (r.x < -40) r.x = vw + Math.random() * 140;
      }
      if (this.rainSplashes.length < 28 && Math.random() < dt * 24) {
        this.rainSplashes.push({
          x: game.cameraX + Math.random() * vw,
          y: wd.groundY + 2 + Math.random() * Math.max(20, vh - wd.groundY - 12),
          t: 0, dur: 0.36 + Math.random() * 0.20, maxR: 8 + Math.random() * 9
        });
      }
      for (let i = this.rainSplashes.length - 1; i >= 0; i--) {
        const s = this.rainSplashes[i];
        s.t += dt;
        if (s.t >= s.dur) this.rainSplashes.splice(i, 1);
      }

      for (let i = 0; i < this.citySmoke.length; i++) {
        const sm = this.citySmoke[i];
        sm.life = (sm.life + dt * sm.speed) % 1.0;
      }
      for (let i = 0; i < this.cityEmbers.length; i++) {
        const em = this.cityEmbers[i];
        em.y -= em.vy * dt;
        em.x += em.vx * dt;
        if (em.y < 0.08 || em.x > 1.02) {
          em.y = 0.50 + Math.random() * 0.14;
          em.x = 0.48 + Math.random() * 0.44;
        }
      }
      for (let i = 0; i < this.fogWisps.length; i++) {
        const f = this.fogWisps[i];
        f.x -= f.spd * dt;
        if (f.x + f.w < -120) f.x = wd.worldWidth + 140;
      }
      for (let i = 0; i < this.flareSmoke.length; i++) {
        this.flareSmoke[i].u = (this.flareSmoke[i].u + dt * 0.36) % 1.0;
      }
      for (let i = 0; i < this.hoodSteam.length; i++) {
        this.hoodSteam[i].u = (this.hoodSteam[i].u + dt * 0.24) % 1.0;
      }

      this.lightningTimer -= dt;
      if (this.lightningTimer <= 0) {
        this.lightningTimer = 16 + Math.random() * 14;
        this.lightningAlpha = 0.85;
        this.thunderPending = 0.55;
      }
      if (this.lightningAlpha > 0) this.lightningAlpha = Math.max(0, this.lightningAlpha - dt * 3.2);
      if (this.thunderPending > 0) {
        this.thunderPending -= dt;
        if (this.thunderPending <= 0 && global.AudioSys) global.AudioSys.playThunder();
      }
    },

    // ========================================================================
    // HONEST 2D CHARACTER LIGHTING (Reacts to live lamps, siren, flare, flashlight!)
    // ========================================================================
    sampleWorldLight(x, y, game, isZombie) {
      const wd = global.WorldData;
      const p = game.player;
      const t = game.time || 0;

      // Base stormy night ambient (deep cool indigo, darker in dead-lamp stretch!)
      let r = 0.40, g = 0.48, b = 0.66;

      const addLight = (lx, rad, lr, lg, lb) => {
        const d = Math.abs(x - lx);
        if (d < rad) {
          const k = 1 - d / rad;
          const k2 = k * k;
          r += lr * k2; g += lg * k2; b += lb * k2;
        }
      };

      // 1. Live Streetlamps (respecting flicker / blackout / dead state!)
      for (let i = 0; i < wd.streetlamps.length; i++) {
        const lp = wd.streetlamps[i];
        const pwr = wd.getLampPower(lp, t);
        if (pwr <= 0.01) continue;
        addLight(lp.x, lp.rad, (lp.rgb[0] / 255) * 0.52 * pwr, (lp.rgb[1] / 255) * 0.46 * pwr, (lp.rgb[2] / 255) * 0.34 * pwr);
      }

      // 2. Patrol Cruiser alternating siren wash
      const sirRed = Math.sin(t * 7.2) > 0;
      addLight(wd.wx(0, 0.175), 250, sirRed ? 0.38 : 0.06, 0.08, sirRed ? 0.08 : 0.44);

      // 3. Burning Crimson Road Flare at Torn Breach!
      const flPulse = 0.88 + Math.sin(t * 17.0) * 0.12;
      addLight(wd.wx(1, 0.505), 310, 0.64 * flPulse, 0.14 * flPulse, 0.10 * flPulse);

      // 4. Red Sedan Alarm pulsing amber wash (ONLY when alarm triggered!)
      if (wd.sedanAlarmTimer > 0 && Math.sin(t * 12) > 0) {
        addLight(wd.wx(1, 0.255), 240, 0.48, 0.28, 0.05);
      }

      // 5. Aimed Tactical Flashlight illuminating zombies in beam!
      if (p && p.flashlightOn && isZombie) {
        const toX = x - p.x;
        const toY = (y - 78) - (p.y - 96);
        const dist = Math.hypot(toX, toY);
        if (dist < 520) {
          const ang = Math.atan2(toY, toX);
          let diff = ang - p.aimRad;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          if (Math.abs(diff) < 0.36) {
            const cone = (1 - Math.abs(diff) / 0.36) * Math.pow(1 - dist / 520, 0.72);
            r += 0.86 * cone; g += 0.80 * cone; b += 0.64 * cone;
          }
        }
      }

      // 6. Storm Lightning + Muzzle Flash
      if (this.lightningAlpha > 0.02) {
        const la = this.lightningAlpha * 0.58;
        r += la * 0.80; g += la * 0.90; b += la * 1.15;
      }
      if (p && p.muzzleFlash > 0) {
        const d = Math.abs(x - p.x);
        if (d < 340) {
          const mf = Math.min(1, p.muzzleFlash * 13) * (1 - d / 340);
          r += 0.62 * mf; g += 0.42 * mf; b += 0.14 * mf;
        }
      }

      _lightOut.r = Math.max(0.24, Math.min(1.18, r));
      _lightOut.g = Math.max(0.26, Math.min(1.16, g));
      _lightOut.b = Math.max(0.34, Math.min(1.18, b));
      return _lightOut;
    },

    _drawPatrolCruiser(ctx, pcX, groundY, h, t, trunkOpen) {
      const imgClosed = this.imgs.prop_cruiser;
      const imgOpen = this.imgs.prop_cruiser_o;
      const useOpen = !!(trunkOpen && imgOpen && imgOpen.complete && imgOpen.naturalWidth);
      const img = useOpen ? imgOpen : imgClosed;
      const drawH = Math.round(h * 0.242);
      const closedW = (imgClosed && imgClosed.naturalWidth) ? Math.round(drawH * (imgClosed.naturalWidth / imgClosed.naturalHeight)) : Math.round(drawH * 1.77);
      const drawW = (img && img.naturalWidth) ? Math.round(drawH * (img.naturalWidth / img.naturalHeight)) : closedW;
      // Anchor right bumper 1:1 so wheels NEVER shift even 1px when trunk pops open!
      const drawX = (pcX + closedW * 0.5) - drawW;
      const drawY = groundY - drawH; // EXACT 0px tire-to-asphalt contact!

      this._drawWetRefl(ctx, img, drawX + drawW * 0.5, groundY, drawW, drawH, 0.22);
      this._drawWheelShadows(ctx, pcX, groundY, closedW);
      if (img && img.complete && img.naturalWidth) {
        ctx.drawImage(img, drawX, drawY, drawW, drawH);
      }

      // Soft volumetric low-beam headlight wash onto wet asphalt ahead of bumper (NO hard dot!)
      const hlX = pcX + closedW * 0.47;
      const hlY = groundY - drawH * 0.34;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const hg = ctx.createLinearGradient(hlX, hlY, hlX + 260, groundY + 12);
      hg.addColorStop(0, 'rgba(254, 240, 185, 0.22)');
      hg.addColorStop(0.55, 'rgba(254, 240, 185, 0.08)');
      hg.addColorStop(1, 'rgba(254, 240, 185, 0)');
      ctx.fillStyle = hg;
      ctx.beginPath();
      ctx.moveTo(hlX, hlY - 8);
      ctx.lineTo(hlX + 275, groundY - 22);
      ctx.lineTo(hlX + 275, groundY + 34);
      ctx.lineTo(hlX, hlY + 14);
      ctx.closePath();
      ctx.fill();

      // Alternating roof siren bar volumetric glow + wet road reflection
      const redOn = Math.sin(t * 7.2) > 0;
      const sX = pcX - closedW * 0.04;
      const sY = groundY - drawH * 0.90;
      const spr = this._getGlow(redOn ? '239, 68, 68' : '59, 130, 246');
      ctx.globalAlpha = 0.56;
      ctx.drawImage(spr, sX - 88, sY - 88, 176, 176);
      ctx.globalAlpha = 0.26;
      ctx.drawImage(spr, pcX - 135, groundY - 12, 270, 56);
      ctx.restore();
    },

    _drawRedSedan(ctx, sedX, groundY, h, t, wd) {
      const img = this.imgs.prop_sedan;
      const drawH = Math.round(h * 0.232);
      const drawW = (img && img.naturalWidth) ? Math.round(drawH * (img.naturalWidth / img.naturalHeight)) : Math.round(drawH * 2.15);
      const drawX = sedX - drawW * 0.5;
      const drawY = groundY - drawH; // EXACT 0px tire-to-asphalt contact!

      this._drawWetRefl(ctx, img, sedX, groundY, drawW, drawH, 0.20);
      this._drawWheelShadows(ctx, sedX, groundY, drawW);
      if (img && img.complete && img.naturalWidth) {
        ctx.drawImage(img, drawX, drawY, drawW, drawH);
      }

      // Subtle rising radiator steam from crumpled open hood!
      const hoodX = sedX + drawW * 0.30;
      const hoodY = groundY - drawH * 0.56;
      ctx.save();
      for (let i = 0; i < this.hoodSteam.length; i++) {
        const st = this.hoodSteam[i];
        const a = Math.sin(st.u * Math.PI) * 0.14;
        const sx = hoodX + st.drift * st.u + Math.sin(t * 1.8 + i) * 5;
        const sy = hoodY - st.u * 62;
        const rr = st.r * (0.6 + st.u * 1.4);
        const sg = ctx.createRadialGradient(sx, sy, 1, sx, sy, rr);
        sg.addColorStop(0, 'rgba(186, 204, 226, ' + a.toFixed(3) + ')');
        sg.addColorStop(1, 'rgba(186, 204, 226, 0)');
        ctx.fillStyle = sg;
        ctx.beginPath(); ctx.arc(sx, sy, rr, 0, Math.PI * 2); ctx.fill();
      }
      // Realistic amber hazard wash ONLY if alarm was triggered (NO fake static yellow headlight dot!)
      if (wd.sedanAlarmTimer > 0 && Math.sin(t * 12.0) > 0) {
        ctx.globalCompositeOperation = 'lighter';
        const ag = this._getGlow('251, 146, 60');
        ctx.globalAlpha = 0.42;
        ctx.drawImage(ag, sedX + drawW * 0.34 - 64, groundY - drawH * 0.44 - 64, 128, 128);
        ctx.drawImage(ag, sedX - drawW * 0.44 - 58, groundY - drawH * 0.42 - 58, 116, 116);
        ctx.globalAlpha = 0.22;
        ctx.drawImage(ag, sedX - 160, groundY - 14, 320, 56);
      }
      ctx.restore();
    },

    _drawBarrierCluster(ctx, bx, groundY, h) {
      const saw = this.imgs.prop_sawhorse;
      const bar = this.imgs.prop_barrier;
      if (saw && saw.complete && saw.naturalWidth) {
        const sh = Math.round(h * 0.132);
        const sw = Math.round(sh * (saw.naturalWidth / saw.naturalHeight));
        this._drawSoftShadow(ctx, bx + 44, groundY - 1, sw * 0.42, 5);
        ctx.drawImage(saw, bx + 44 - sw * 0.5, groundY - sh - 2, sw, sh);
      }
      if (bar && bar.complete && bar.naturalWidth) {
        const bh = Math.round(h * 0.138);
        const bw = Math.round(bh * (bar.naturalWidth / bar.naturalHeight));
        this._drawSoftShadow(ctx, bx, groundY + 1, bw * 0.45, 6);
        ctx.drawImage(bar, bx - bw * 0.5, groundY - bh + 1, bw, bh);
      }
    },

    _drawRoadFlare(ctx, fx, groundY, t) {
      const img = this.imgs.prop_flare;
      const fy = groundY + 6;
      ctx.save();
      this._drawSoftShadow(ctx, fx, fy + 3, 24, 4);
      if (img && img.complete && img.naturalWidth) {
        const fh = 19;
        const fw = Math.round(fh * (img.naturalWidth / img.naturalHeight));
        ctx.drawImage(img, fx - fw * 0.5, fy - fh * 0.72, fw, fh);
      }

      // Live crimson-tinted rising chemical smoke curls!
      const tipX = fx - 14;
      const tipY = fy - 4;
      for (let i = 0; i < this.flareSmoke.length; i++) {
        const fs = this.flareSmoke[i];
        const a = Math.sin(fs.u * Math.PI) * 0.22;
        const sx = tipX + fs.drift * fs.u - fs.u * 18 + Math.sin(t * 3.1 + i) * 5;
        const sy = tipY - fs.u * 78;
        const rr = fs.r * (0.55 + fs.u * 1.65);
        const sg = ctx.createRadialGradient(sx, sy, 1, sx, sy, rr);
        sg.addColorStop(0, 'rgba(248, 113, 113, ' + (a * 0.75).toFixed(3) + ')');
        sg.addColorStop(0.55, 'rgba(120, 42, 48, ' + (a * 0.55).toFixed(3) + ')');
        sg.addColorStop(1, 'rgba(20, 12, 16, 0)');
        ctx.fillStyle = sg;
        ctx.beginPath(); ctx.arc(sx, sy, rr, 0, Math.PI * 2); ctx.fill();
      }

      // Rich organic flickering chemical flare glow (soft wash across asphalt & fog!)
      const flk = 0.84 + Math.sin(t * 21.0) * 0.10 + Math.sin(t * 37.0) * 0.06;
      ctx.globalCompositeOperation = 'lighter';
      const redGlow = this._getGlow('239, 68, 68');
      const hotGlow = this._getGlow('254, 226, 226');
      ctx.globalAlpha = 0.42 * flk;
      ctx.drawImage(redGlow, tipX - 180, tipY - 120, 360, 210);
      ctx.globalAlpha = 0.34 * flk;
      ctx.drawImage(redGlow, tipX - 240, groundY - 22, 480, 96);
      ctx.globalAlpha = 0.85 * flk;
      ctx.drawImage(hotGlow, tipX - 22, tipY - 22, 44, 44);
      ctx.restore();
    },

    // ========================================================================
    // BACKGROUND PASS (#bg-canvas) — 5 LIVING PARALLAX LAYERS!
    // ========================================================================
    renderBackground(ctx, game) {
      const wd = global.WorldData;
      const w = game.viewW;
      const h = game.viewH;
      const camX = game.cameraX;
      const camL = camX - 220;
      const camR = camX + w + 220;
      const t = game.time || 0;
      const p = game.player;
      const gy = wd.groundY;

      ctx.save();
      ctx.fillStyle = '#060a14';
      ctx.fillRect(0, 0, w, h);

      // ----------------------------------------------------------------------
      // LAYER 0 (Parallax 0.14x): Stormy Sky + Ruined Burning City Skyline
      // ----------------------------------------------------------------------
      const sky = this.imgs.sky_city;
      const skyW = Math.max(w * 1.24, Math.round(h * (16 / 9) * 1.22));
      const skyShift = -Math.round(camX * 0.14);
      if (sky && sky.complete && sky.naturalWidth) {
        ctx.drawImage(sky, skyShift, -44, skyW, h);
      }

      // Live distant city firelight pulsing softly against storm clouds
      ctx.save();
      const cityX = skyShift + skyW * 0.72;
      const cityY = h * 0.50;
      const firePulse = 0.78 + Math.sin(t * 2.8) * 0.12 + Math.sin(t * 7.3) * 0.08;
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.24 * firePulse;
      ctx.drawImage(this._getGlow('234, 88, 12'), cityX - 310, cityY - 190, 620, 320);
      ctx.restore();

      // Live rising dark-ink billowing smoke plumes over burning skyline
      ctx.save();
      for (let i = 0; i < this.citySmoke.length; i++) {
        const sm = this.citySmoke[i];
        const sx = skyShift + (sm.baseX + sm.life * sm.drift) * skyW;
        const sy = h * (0.54 - sm.life * 0.36);
        const rr = sm.rad * (0.65 + sm.life * 1.55);
        const alpha = Math.sin(sm.life * Math.PI) * 0.34;
        const sg = ctx.createRadialGradient(sx, sy, rr * 0.1, sx, sy, rr);
        sg.addColorStop(0, 'rgba(10, 14, 24, ' + alpha.toFixed(3) + ')');
        sg.addColorStop(0.65, 'rgba(16, 22, 36, ' + (alpha * 0.65).toFixed(3) + ')');
        sg.addColorStop(1, 'rgba(10, 14, 24, 0)');
        ctx.fillStyle = sg;
        ctx.beginPath(); ctx.arc(sx, sy, rr, 0, Math.PI * 2); ctx.fill();
      }
      // Tiny glowing orange ash embers drifting up into the night clouds
      for (let i = 0; i < this.cityEmbers.length; i++) {
        const em = this.cityEmbers[i];
        const ex = skyShift + em.x * skyW + Math.sin(t * 2.2 + em.phase) * 8;
        const ey = em.y * h;
        const ea = 0.35 + Math.sin(t * 5.0 + em.phase) * 0.28;
        ctx.fillStyle = 'rgba(251, 146, 60, ' + Math.max(0.08, ea).toFixed(2) + ')';
        ctx.fillRect(ex, ey, em.size, em.size);
      }
      ctx.restore();

      // Distant thunderstorm lightning illuminating clouds
      if (this.lightningAlpha > 0.02) {
        ctx.fillStyle = 'rgba(198, 224, 255, ' + (this.lightningAlpha * 0.28).toFixed(3) + ')';
        ctx.fillRect(0, 0, w, h * 0.66);
      }

      // ----------------------------------------------------------------------
      // LAYER 1 (Parallax 0.42x): Midground Dark-Ink Pine Forest Ridge
      // ----------------------------------------------------------------------
      const pines = this.imgs.mid_pines;
      if (pines && pines.complete && pines.naturalWidth) {
        const pw = wd.panelW;
        const pOff = -(camX * 0.42);
        const firstTile = Math.floor(-pOff / pw) - 1;
        for (let ti = firstTile; ti <= firstTile + 3; ti++) {
          const tx = Math.round(pOff + ti * pw);
          if (tx + pw < -40 || tx > w + 40) continue;
          ctx.save();
          if (Math.abs(ti) % 2 === 1) {
            ctx.translate(tx + pw, 92);
            ctx.scale(-1, 1);
            ctx.drawImage(pines, 0, 0, pw, h);
          } else {
            ctx.drawImage(pines, tx, 92, pw, h);
          }
          ctx.restore();
        }
      }

      // Soft cold mist band drifting between forest ridge and highway fence
      ctx.save();
      ctx.translate(-camX * 0.62, 0);
      for (let i = 0; i < this.fogWisps.length; i++) {
        const f = this.fogWisps[i];
        const fx = f.x * 0.62;
        if (fx + f.w < camX * 0.62 - 200 || fx - f.w > camX * 0.62 + w + 200) continue;
        const fy = f.y * h * 0.78;
        const fg = ctx.createRadialGradient(fx, fy, 8, fx, fy, f.w * 0.5);
        fg.addColorStop(0, 'rgba(148, 175, 206, ' + f.alpha.toFixed(3) + ')');
        fg.addColorStop(1, 'rgba(148, 175, 206, 0)');
        ctx.fillStyle = fg;
        ctx.beginPath(); ctx.ellipse(fx, fy, f.w * 0.5, f.h, 0, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();

      // ----------------------------------------------------------------------
      // LAYER 2 (World Space 1.0x): Highway Panels A & B (Transparent Sky & Mesh!)
      // ----------------------------------------------------------------------
      ctx.save();
      ctx.translate(-camX + game.shakeX, game.shakeY);

      const roadA = this.imgs.road_a;
      const roadB = this.imgs.road_b;
      if (roadA && roadA.complete && roadA.naturalWidth && wd.panelW >= camL && 0 <= camR) {
        ctx.drawImage(roadA, 0, 0, wd.panelW, h);
      }
      if (roadB && roadB.complete && roadB.naturalWidth && wd.panelW * 2 >= camL && wd.panelW <= camR) {
        ctx.drawImage(roadB, wd.panelW, 0, wd.panelW, h);
      }

      // Warm wet-asphalt light pools directly beneath live streetlamps
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < wd.streetlamps.length; i++) {
        const lp = wd.streetlamps[i];
        const pwr = wd.getLampPower(lp, t);
        if (pwr <= 0.02 || lp.x + 320 < camL || lp.x - 320 > camR) continue;
        const sp = this._getGlow(lp.rgb[0] + ', ' + lp.rgb[1] + ', ' + lp.rgb[2]);
        ctx.globalAlpha = 0.24 * pwr;
        ctx.drawImage(sp, lp.x - 210, gy - 24, 420, 92);
      }
      ctx.restore();

      // Rain puddle splash ripples on wet asphalt
      ctx.save();
      ctx.lineWidth = 1.05;
      for (let i = 0; i < this.rainSplashes.length; i++) {
        const s = this.rainSplashes[i];
        if (s.x < camL || s.x > camR) continue;
        const u = s.t / s.dur;
        const rr = 2 + u * s.maxR;
        ctx.strokeStyle = 'rgba(186, 214, 255, ' + ((1 - u) * 0.26).toFixed(3) + ')';
        ctx.beginPath(); ctx.ellipse(s.x, s.y, rr, rr * 0.26, 0, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.restore();

      // Hand-inked growing dark crimson blood splatters & brass casings on wet asphalt!
      if (global.VfxSys) global.VfxSys.renderGroundPools(ctx, camL, camR);

      // Partner's Dropped Gear (peaked cap, flashlight & walkie-talkie beside roadblock!)
      const gearX = wd.wx(0, 0.815);
      if (!wd.partnerGearTaken && gearX + 180 >= camL && gearX - 180 <= camR) {
        const gi = this.imgs.prop_gear;
        if (gi && gi.complete && gi.naturalWidth) {
          const gh = Math.round(h * 0.068);
          const gw = Math.round(gh * (gi.naturalWidth / gi.naturalHeight));
          this._drawSoftShadow(ctx, gearX, gy - 4, gw * 0.44, 4);
          ctx.drawImage(gi, gearX - gw * 0.5, gy - gh - 2, gw, gh);
          // Subtle pale ground flashlight beam from the dropped flashlight lying on the road!
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          const bg = ctx.createLinearGradient(gearX - 18, gy - 10, gearX - 165, gy + 12);
          bg.addColorStop(0, 'rgba(224, 242, 254, 0.24)');
          bg.addColorStop(1, 'rgba(224, 242, 254, 0)');
          ctx.fillStyle = bg;
          ctx.beginPath();
          ctx.moveTo(gearX - 16, gy - 14);
          ctx.lineTo(gearX - 170, gy - 24);
          ctx.lineTo(gearX - 170, gy + 22);
          ctx.lineTo(gearX - 16, gy - 2);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
      }

      // Grounded Vehicles & Cover Props (move to foreground pass when hero crouches behind!)
      const pcX = wd.wx(0, 0.175);
      const crouchCruiser = !!(p && p.crouching && p.x >= wd.wx(0, 0.085) && p.x <= wd.wx(0, 0.265));
      if (!crouchCruiser && pcX + 340 >= camL && pcX - 340 <= camR) {
        this._drawPatrolCruiser(ctx, pcX, gy, h, t, wd.cruiserTrunkOpen);
      }

      const barX = wd.wx(0, 0.925);
      const crouchBarrier = !!(p && p.crouching && p.x >= wd.wx(0, 0.875) && p.x <= wd.wx(0, 0.975));
      if (!crouchBarrier && barX + 260 >= camL && barX - 260 <= camR) {
        this._drawBarrierCluster(ctx, barX, gy, h);
      }

      const sedX = wd.wx(1, 0.255);
      const crouchSedan = !!(p && p.crouching && p.x >= wd.wx(1, 0.175) && p.x <= wd.wx(1, 0.335));
      if (!crouchSedan && sedX + 340 >= camL && sedX - 340 <= camR) {
        this._drawRedSedan(ctx, sedX, gy, h, t, wd);
      }

      // Burning Emergency Road Flare at the Torn Fence Breach!
      const flareX = wd.wx(1, 0.505);
      if (flareX + 300 >= camL && flareX - 300 <= camR) {
        this._drawRoadFlare(ctx, flareX, gy, t);
      }

      // Subtle grounded character contact shadows (exact boot line!)
      const sc = wd.getEntityScaleMult();
      if (p) this._drawSoftShadow(ctx, p.x, p.y + 1, 34 * sc, 6.5 * sc);
      const zs = global.ZombieSys ? global.ZombieSys.zombies : [];
      for (let i = 0; i < zs.length; i++) {
        const z = zs[i];
        if (z.x < camL || z.x > camR) continue;
        this._drawSoftShadow(ctx, z.x + (z.dead ? ((z.deadDir || 1) * 14) : 0), z.y + 1, (z.dead ? 56 : 32) * sc * (z.scaleVar || 1), 6.5 * sc);
      }

      ctx.restore();
      ctx.restore();
    },

    // ========================================================================
    // FOREGROUND, DYNAMIC LIGHTING, RAIN & DIEGETIC PROMPTS (#fx-canvas)
    // ========================================================================
    renderForeground(oc, game) {
      const wd = global.WorldData;
      const w = game.viewW;
      const h = game.viewH;
      const camX = game.cameraX;
      const camL = camX - 200;
      const camR = camX + w + 200;
      const t = game.time || 0;
      const p = game.player;
      const gy = wd.groundY;

      oc.clearRect(0, 0, w, h);

      oc.save();
      oc.translate(-camX + game.shakeX, game.shakeY);

      // Foreground Cover Props when Officer Alex crouches behind them!
      if (p && p.crouching) {
        if (p.x >= wd.wx(0, 0.085) && p.x <= wd.wx(0, 0.265)) {
          this._drawPatrolCruiser(oc, wd.wx(0, 0.175), gy, h, t, wd.cruiserTrunkOpen);
        }
        if (p.x >= wd.wx(0, 0.875) && p.x <= wd.wx(0, 0.975)) {
          this._drawBarrierCluster(oc, wd.wx(0, 0.925), gy, h);
        }
        if (p.x >= wd.wx(1, 0.175) && p.x <= wd.wx(1, 0.335)) {
          this._drawRedSedan(oc, wd.wx(1, 0.255), gy, h, t, wd);
        }
      }

      // Live Soft Volumetric Streetlamp Mist Cones (feathered edges — zero hard triangle lines!)
      oc.save();
      oc.globalCompositeOperation = 'lighter';
      for (let i = 0; i < wd.streetlamps.length; i++) {
        const lp = wd.streetlamps[i];
        const pwr = wd.getLampPower(lp, t);
        if (pwr <= 0.02 || lp.x + 360 < camL || lp.x - 360 > camR) continue;
        const rgb = lp.rgb[0] + ', ' + lp.rgb[1] + ', ' + lp.rgb[2];
        const coneH = gy - lp.y + 38;
        const botHalf = coneH * lp.coneSpread;
        // Layered 3-pass soft feathered mist cone so edges melt organically into the night rain!
        const widths = [1.18, 0.88, 0.56];
        const alphas = [0.075, 0.095, 0.090];
        for (let pass = 0; pass < 3; pass++) {
          const bh = botHalf * widths[pass];
          const topW = 12 + pass * 4;
          const cg = oc.createLinearGradient(lp.x, lp.y, lp.x, gy + 36);
          cg.addColorStop(0, 'rgba(' + rgb + ', ' + (alphas[pass] * 1.45 * pwr).toFixed(3) + ')');
          cg.addColorStop(0.32, 'rgba(' + rgb + ', ' + (alphas[pass] * 0.72 * pwr).toFixed(3) + ')');
          cg.addColorStop(0.84, 'rgba(' + rgb + ', ' + (alphas[pass] * 0.28 * pwr).toFixed(3) + ')');
          cg.addColorStop(1, 'rgba(' + rgb + ', 0)');
          oc.fillStyle = cg;
          oc.beginPath();
          oc.moveTo(lp.x - topW, lp.y + 6);
          oc.lineTo(lp.x + topW, lp.y + 6);
          oc.lineTo(lp.x + bh, gy + 38);
          oc.lineTo(lp.x - bh, gy + 38);
          oc.closePath();
          oc.fill();
        }
        // Soft natural fixture bulb halo (NOT a harsh solid dot!)
        oc.globalAlpha = 0.58 * pwr;
        oc.drawImage(this._getGlow(rgb), lp.x - 44, lp.y - 24, 88, 56);
        oc.globalAlpha = 1.0;
      }
      oc.restore();

      // Gunfire Muzzle Flash (organic warm glow, ZERO hard circle!)
      if (p && p.muzzleFlash > 0) {
        const muz = global.StageWebGL && global.StageWebGL.lastHeroMuzzle;
        const mx = muz ? muz.worldX : (p.x + p.facing * 42);
        const my = muz ? muz.worldY : (p.y - 96);
        oc.save();
        oc.globalCompositeOperation = 'lighter';
        oc.globalAlpha = Math.min(1, p.muzzleFlash * 15);
        oc.drawImage(this._getGlow('254, 240, 138'), mx - 58, my - 58, 116, 116);
        oc.restore();
      }

      // Bullet Tracers & Blood Droplets
      if (global.VfxSys) global.VfxSys.renderOverlay(oc, camX, w);

      // Low foreground drifting storm fog wisps along ankles/tires
      for (let i = 0; i < this.fogWisps.length; i++) {
        const f = this.fogWisps[i];
        if (f.x + f.w < camL || f.x - f.w > camR) continue;
        const fy = gy + 12 + (i % 3) * 18;
        const fg = oc.createRadialGradient(f.x, fy, 10, f.x, fy, f.w * 0.5);
        fg.addColorStop(0, 'rgba(130, 158, 194, ' + (f.alpha * 0.72).toFixed(3) + ')');
        fg.addColorStop(1, 'rgba(130, 158, 194, 0)');
        oc.fillStyle = fg;
        oc.beginPath(); oc.ellipse(f.x, fy, f.w * 0.5, f.h * 0.62, 0, 0, Math.PI * 2); oc.fill();
      }

      // Restrained Diegetic Survival Prompt [E]
      const it = game.activeInteract;
      if (it && game.running && !game.ended && !global.HudSys.isModalOpen()) {
        const ix = wd.getInteractableX(it);
        const py = gy - 168;
        const txt = '[E]  ' + it.label;
        oc.save();
        oc.font = '600 13px "Segoe UI", system-ui, sans-serif';
        const tw = oc.measureText(txt).width + 24;
        const drawX = Math.max(camX + tw * 0.5 + 14, Math.min(camX + w - tw * 0.5 - 14, ix));
        oc.fillStyle = 'rgba(7, 11, 18, 0.84)';
        oc.strokeStyle = 'rgba(203, 213, 225, 0.42)';
        oc.lineWidth = 1.25;
        oc.beginPath();
        if (oc.roundRect) oc.roundRect(drawX - tw * 0.5, py - 16, tw, 28, 4);
        else oc.rect(drawX - tw * 0.5, py - 16, tw, 28);
        oc.fill(); oc.stroke();
        oc.fillStyle = '#f1f5f9';
        oc.textAlign = 'center';
        oc.textBaseline = 'middle';
        oc.fillText(txt, drawX, py - 2);
        oc.restore();
      }

      oc.restore(); // Back to Screen Space!

      // ======================================================================
      // HONEST SURVIVAL-HORROR NIGHT DARKNESS & ROTATING FLASHLIGHT CONE
      // (ZERO white dot on gun barrel — carved cleanly by real light sources!)
      // ======================================================================
      this._renderNightLightingMask(oc, w, h, game);

      // 2-Layer Slanted Wind-Driven Rain
      oc.save();
      oc.strokeStyle = 'rgba(176, 206, 248, 0.14)';
      oc.lineWidth = 0.85;
      oc.beginPath();
      for (let i = 0; i < this.rainDrops.length; i++) {
        const r = this.rainDrops[i];
        if (r.near) continue;
        oc.moveTo(r.x, r.y); oc.lineTo(r.x - r.len * 0.20, r.y + r.len);
      }
      oc.stroke();
      oc.strokeStyle = 'rgba(205, 226, 255, 0.24)';
      oc.lineWidth = 1.2;
      oc.beginPath();
      for (let i = 0; i < this.rainDrops.length; i++) {
        const r = this.rainDrops[i];
        if (!r.near) continue;
        oc.moveTo(r.x, r.y); oc.lineTo(r.x - r.len * 0.20, r.y + r.len);
      }
      oc.stroke();
      oc.restore();

      // Subtle atmospheric vignette + damage edge tint + fade
      oc.save();
      const vg = oc.createRadialGradient(w * 0.5, h * 0.48, w * 0.34, w * 0.5, h * 0.5, w * 0.74);
      vg.addColorStop(0, 'rgba(3, 6, 12, 0)');
      vg.addColorStop(1, 'rgba(2, 5, 11, 0.44)');
      oc.fillStyle = vg;
      oc.fillRect(0, 0, w, h);

      if (p && p.hurtFlash > 0.02) {
        const hv = oc.createRadialGradient(w * 0.5, h * 0.5, w * 0.26, w * 0.5, h * 0.5, w * 0.65);
        hv.addColorStop(0, 'rgba(153, 27, 27, 0)');
        hv.addColorStop(1, 'rgba(153, 27, 27, ' + (p.hurtFlash * 0.48).toFixed(3) + ')');
        oc.fillStyle = hv;
        oc.fillRect(0, 0, w, h);
      }

      if (game.fadeAlpha > 0.01) {
        oc.fillStyle = 'rgba(3, 5, 10, ' + game.fadeAlpha.toFixed(3) + ')';
        oc.fillRect(0, 0, w, h);
      }
      oc.restore();
    },

    _renderNightLightingMask(oc, w, h, game) {
      const wd = global.WorldData;
      const p = game.player;
      const t = game.time || 0;
      const camX = game.cameraX;
      if (!p) return;

      if (!this._darkCanvas) {
        this._darkCanvas = document.createElement('canvas');
        this._darkCtx = this._darkCanvas.getContext('2d');
      }
      const cw = 320, ch = 180;
      if (this._darkCanvas.width !== cw || this._darkCanvas.height !== ch) {
        this._darkCanvas.width = cw; this._darkCanvas.height = ch;
      }
      const dc = this._darkCtx;
      const sx = cw / w, sy = ch / h;

      // Moody night shadow veil (drops during lightning; carves cleanly under real lights!)
      const darkAlpha = Math.max(0.12, 0.48 - this.lightningAlpha * 0.36);
      dc.globalCompositeOperation = 'source-over';
      dc.clearRect(0, 0, cw, ch);
      dc.fillStyle = 'rgba(4, 7, 15, ' + darkAlpha.toFixed(3) + ')';
      dc.fillRect(0, 0, cw, ch);

      dc.globalCompositeOperation = 'destination-out';

      const carveRadial = (wx, wy, radPx, strength) => {
        const cx = (wx - camX) * sx;
        const cy = wy * sy;
        const rr = radPx * sx;
        if (cx + rr < -10 || cx - rr > cw + 10) return;
        const g = dc.createRadialGradient(cx, cy, rr * 0.06, cx, cy, rr);
        g.addColorStop(0, 'rgba(0,0,0,' + (strength || 0.92) + ')');
        g.addColorStop(0.55, 'rgba(0,0,0,' + ((strength || 0.92) * 0.52).toFixed(2) + ')');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        dc.fillStyle = g;
        dc.beginPath(); dc.arc(cx, cy, rr, 0, Math.PI * 2); dc.fill();
      };

      // Keep top burning sky horizon slightly readable
      const skyG = dc.createLinearGradient(0, 0, 0, ch * 0.56);
      skyG.addColorStop(0, 'rgba(0,0,0,0.45)');
      skyG.addColorStop(1, 'rgba(0,0,0,0)');
      dc.fillStyle = skyG;
      dc.fillRect(0, 0, cw, ch * 0.56);

      // 1. Live Streetlamp light pools (when Lamp 2 flickers off, darkness actually closes in!)
      for (let i = 0; i < wd.streetlamps.length; i++) {
        const lp = wd.streetlamps[i];
        const pwr = wd.getLampPower(lp, t);
        if (pwr <= 0.02) continue;
        carveRadial(lp.x, wd.groundY - 95, 310, 0.94 * pwr);
        carveRadial(lp.x, lp.y + 45, 190, 0.85 * pwr);
      }

      // 2. Patrol Cruiser siren + headlights
      carveRadial(wd.wx(0, 0.175), wd.groundY - 85, 220, 0.78);
      carveRadial(wd.wx(0, 0.30), wd.groundY - 35, 180, 0.58);

      // 3. Burning Crimson Road Flare at Torn Breach!
      carveRadial(wd.wx(1, 0.505), wd.groundY - 55, 290, 0.96);

      // 4. Subtle close ambient visibility around Officer Alex
      carveRadial(p.x, p.y - 82, 115, 0.65);

      // 5. Aimed Tactical Flashlight Cone [F]
      const muz = global.StageWebGL && global.StageWebGL.lastHeroMuzzle;
      const sc = wd.getEntityScaleMult();
      const bx = muz ? muz.screenX : (p.x - camX + p.facing * 38 * sc);
      const by = muz ? muz.screenY : (p.y - (p.crouching ? 62 : 96) * sc);
      const ang = muz ? muz.aimRad : p.aimRad;

      if (p.flashlightOn) {
        const fx = bx * sx, fy = by * sy;
        const beamLen = 530 * sx;
        const spread = 0.25;
        const cg = dc.createRadialGradient(fx, fy, 4, fx, fy, beamLen);
        cg.addColorStop(0, 'rgba(0,0,0,0.98)');
        cg.addColorStop(0.68, 'rgba(0,0,0,0.82)');
        cg.addColorStop(1, 'rgba(0,0,0,0)');
        dc.fillStyle = cg;
        dc.beginPath();
        dc.moveTo(fx, fy);
        dc.arc(fx, fy, beamLen, ang - spread, ang + spread);
        dc.closePath();
        dc.fill();
      }

      oc.drawImage(this._darkCanvas, 0, 0, cw, ch, 0, 0, w, h);

      // Soft volumetric dust/rain beam for Tactical Flashlight (ZERO white barrel dot!)
      if (p.flashlightOn) {
        oc.save();
        oc.globalCompositeOperation = 'lighter';
        const beamLen = 460;
        const spread = 0.21;
        const startX = bx + Math.cos(ang) * 4;
        const startY = by + Math.sin(ang) * 4;
        const endX = startX + Math.cos(ang) * beamLen;
        const endY = startY + Math.sin(ang) * beamLen;
        const lg = oc.createLinearGradient(startX, startY, endX, endY);
        lg.addColorStop(0, 'rgba(224, 242, 254, 0.16)');
        lg.addColorStop(0.45, 'rgba(224, 242, 254, 0.07)');
        lg.addColorStop(1, 'rgba(224, 242, 254, 0)');
        oc.fillStyle = lg;
        oc.beginPath();
        oc.moveTo(startX, startY);
        oc.arc(startX, startY, beamLen, ang - spread, ang + spread);
        oc.closePath();
        oc.fill();
        oc.restore();
      }
    }
  };

  global.WorldRender = WorldRender;
})(window);
