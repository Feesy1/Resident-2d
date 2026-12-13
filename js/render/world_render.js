(function (global) {
  'use strict';

  // ============================================================================
  // UNIFIED WEBGL2 + PARALLAX HIGHWAY RENDERER — «ШОССЕ 41 • 02:17»
  // - #bg-canvas: Far stormy sky + burning city smoke/embers + NEW detailed forest
  // - #puppet-canvas (StageWebGL): ALL foreground world sprites rendered through
  //   TRUE 2D Normal + Wetness + Multi-Channel Emissive GPU shaders sharing the
  //   EXACT SAME 8 dynamic lights as the razor-sharp DQS characters!
  // - ZERO flat Canvas light triangles! ZERO dead glowing lamp lenses!
  // - Headlight GPU SpotLight shoots dead-center from actual headlight glass!
  // - Modern compact diegetic [E] keycap badge (zero 2010 black banners!)
  // ============================================================================

  const VER = '?v=s25';

  const BG_2D_PATHS = {};

  // Zone 0 critical startup textures (Sky + Pines + Road A + Props — ALL on GPU, zero #bg-canvas!)
  const GL_TEX_PATHS = {
    sky_city:      './assets/slice/bg_sky_city.jpg',
    mid_pines:     './assets/slice/bg_mid_pines.webp',
    road_a:        './assets/slice/bg_road_a.webp',
    road_a_nrm:    './assets/slice/bg_road_a_nrm.webp',
    road_a_ems:    './assets/slice/bg_road_a_ems.webp',
    cruiser:       './assets/world/prop_police_cruiser.webp',
    cruiser_nrm:   './assets/slice/prop_cruiser_nrm.webp',
    cruiser_ems:   './assets/slice/prop_cruiser_ems.webp',
    barrier:       './assets/slice/prop_jersey_barrier.webp',
    barrier_nrm:   './assets/slice/prop_jersey_barrier_nrm.webp',
    sawhorse:      './assets/slice/prop_police_sawhorse.webp',
    sawhorse_nrm:  './assets/slice/prop_police_sawhorse_nrm.webp',
    blood_0:       './assets/slice/blood_splat_0.webp',
    blood_1:       './assets/slice/blood_splat_1.webp',
    blood_2:       './assets/slice/blood_splat_2.webp'
  };

  // Streamed silently in background IMMEDIATELY after boot unlocks the Play button!
  // (Zone 1 Highway + Real KPP-41 Guardhouse Booth + Open Trunk + Safe Room KPP-41!)
  const DEFERRED_GL_TEX_PATHS = {
    road_b:        './assets/slice/bg_road_b.webp',
    road_b_nrm:    './assets/slice/bg_road_b_nrm.webp',
    road_b_ems:    './assets/slice/bg_road_b_ems.webp',
    cruiser_o:     './assets/slice/prop_cruiser_open.webp',
    cruiser_o_nrm: './assets/slice/prop_cruiser_open_nrm.webp',
    cruiser_o_ems: './assets/slice/prop_cruiser_open_ems.webp',
    sedan:         './assets/world/prop_crashed_sedan.webp',
    sedan_nrm:     './assets/slice/prop_sedan_nrm.webp',
    sedan_ems:     './assets/slice/prop_sedan_ems.webp',
    flare:         './assets/slice/prop_road_flare.webp',
    flare_nrm:     './assets/slice/prop_road_flare_nrm.webp',
    flare_ems:     './assets/slice/prop_road_flare_ems.webp',
    kpp_booth:     './assets/slice/prop_kpp_booth.webp',
    kpp_booth_nrm: './assets/slice/prop_kpp_booth_nrm.webp',
    kpp_booth_ems: './assets/slice/prop_kpp_booth_ems.webp',
    gate:          './assets/slice/prop_quarantine_gate.webp',
    gate_nrm:      './assets/slice/prop_quarantine_gate_nrm.webp',
    gate_ems:      './assets/slice/prop_quarantine_gate_ems.webp',
    safe_kpp:      './assets/slice/bg_safe_kpp.webp',
    safe_kpp_nrm:  './assets/slice/bg_safe_kpp_nrm.webp',
    safe_kpp_ems:  './assets/slice/bg_safe_kpp_ems.webp',
    azs_yard:      './assets/slice/bg_azs_yard.webp',
    azs_yard_nrm:  './assets/slice/bg_azs_yard_nrm.webp',
    azs_yard_ems:  './assets/slice/bg_azs_yard_ems.webp',
    azs_shop:      './assets/slice/bg_azs_shop.webp',
    azs_shop_nrm:  './assets/slice/bg_azs_shop_nrm.webp',
    azs_shop_ems:  './assets/slice/bg_azs_shop_ems.webp',
    azs_back:      './assets/slice/bg_azs_backroom.webp',
    azs_back_nrm:  './assets/slice/bg_azs_backroom_nrm.webp',
    azs_back_ems:  './assets/slice/bg_azs_backroom_ems.webp',
    npc_kira:      './assets/slice/npc_kira.webp',
    npc_kira_nrm:  './assets/slice/npc_kira_nrm.webp'
  };

  const WorldRender = {
    imgs: {},
    glTex: {},
    glMeta: {},
    meshes: {},
    bloodMeshes: [],
    ready: false,
    _glowCache: {},
    _sprites: null,
    _sharedQuad: null,
    _interiorLazyProm: null,
    _maxRainSplashes: 20,

    rainDrops: [],
    rainSplashes: [],
    citySmoke: [],
    cityEmbers: [],
    fogWisps: [],
    flareSmoke: [],
    hoodSteam: [],
    lightningTimer: 11.0,
    lightningAlpha: 0,
    thunderPending: 0,

    preloadAll(onProgress) {
      const T = global.THREE;
      const bgKeys = Object.keys(BG_2D_PATHS);
      const glKeys = Object.keys(GL_TEX_PATHS);
      const total = bgKeys.length + glKeys.length;
      let done = 0;
      const tick = () => { done++; if (onProgress) onProgress(done / total); };

      const bgProms = bgKeys.map((k) => new Promise((resolve) => {
        const img = new Image();
        img.onload = () => { this.imgs[k] = img; tick(); resolve(); };
        img.onerror = () => { tick(); resolve(); };
        img.src = BG_2D_PATHS[k] + VER;
      }));

      const glProms = glKeys.map((k) => new Promise((resolve) => {
        const img = new Image();
        img.onload = () => {
          const tex = new T.Texture(img);
          tex.minFilter = T.LinearFilter;
          tex.magFilter = T.LinearFilter;
          tex.generateMipmaps = false;
          tex.needsUpdate = true;
          this.glTex[k] = tex;
          this.glMeta[k] = { w: img.naturalWidth, h: img.naturalHeight };
          tick(); resolve();
        };
        img.onerror = () => { tick(); resolve(); };
        img.src = GL_TEX_PATHS[k] + VER;
      }));

      this._initAtmosphere();
      return Promise.all(bgProms.concat(glProms)).then(() => {
        this._buildWebGLWorldMeshes();
        this.ready = true;
      });
    },

    preloadDeferred() {
      if (this._interiorLazyProm) return this._interiorLazyProm;
      const T = global.THREE;
      const keys = Object.keys(DEFERRED_GL_TEX_PATHS);
      this._interiorLazyProm = Promise.all(keys.map((k) => new Promise((resolve) => {
        if (this.glTex[k]) { resolve(); return; }
        const img = new Image();
        img.onload = () => {
          const tex = new T.Texture(img);
          tex.minFilter = T.LinearFilter;
          tex.magFilter = T.LinearFilter;
          tex.generateMipmaps = false;
          tex.needsUpdate = true;
          this.glTex[k] = tex;
          this.glMeta[k] = { w: img.naturalWidth, h: img.naturalHeight };
          resolve();
        };
        img.onerror = () => resolve();
        img.src = DEFERRED_GL_TEX_PATHS[k] + VER;
      }))).then(() => {
        this._buildDeferredWorldMeshes();
      });
      return this._interiorLazyProm;
    },

    preloadInteriorLazy() {
      return this.preloadDeferred();
    },

    _makeWorldMesh(key, albedoKey, nrmKey, emsKey, order, wetBoost) {
      const T = global.THREE;
      const sp = global.StageWebGL;
      if (!sp || !sp.scene || !this.glTex[albedoKey]) return null;
      if (!this._sharedQuad) this._sharedQuad = new T.PlaneGeometry(1, 1);
      if (this.meshes[key]) {
        const u = this.meshes[key].material.uniforms;
        u.uMap.value = this.glTex[albedoKey];
        if (nrmKey && this.glTex[nrmKey]) { u.uNormalMap.value = this.glTex[nrmKey]; u.uHasNormal.value = 1.0; }
        if (emsKey && this.glTex[emsKey]) { u.uEmissiveMap.value = this.glTex[emsKey]; u.uHasEmissive.value = 1.0; }
        return this.meshes[key];
      }
      const meta = this.glMeta[albedoKey] || { w: 1280, h: 720 };
      const mat = sp.createWorldMaterial(
        this.glTex[albedoKey],
        nrmKey ? (this.glTex[nrmKey] || null) : null,
        emsKey ? (this.glTex[emsKey] || null) : null,
        wetBoost,
        0.0,
        meta.w,
        meta.h
      );
      const m = new T.Mesh(this._sharedQuad, mat);
      m.frustumCulled = false;
      m.renderOrder = order;
      m.visible = false;
      sp.scene.add(m);
      this.meshes[key] = m;
      return m;
    },

    _buildDeferredWorldMeshes() {
      this._makeWorldMesh('roadB',     'road_b',    'road_b_nrm',    'road_b_ems',    11,  1.05);
      this._makeWorldMesh('cruiserO',  'cruiser_o', 'cruiser_o_nrm', 'cruiser_o_ems', 55,  1.10);
      this._makeWorldMesh('kppBooth',  'kpp_booth', 'kpp_booth_nrm', 'kpp_booth_ems', 642, 0.72);
      this._makeWorldMesh('sedan',     'sedan',     'sedan_nrm',     'sedan_ems',     650, 1.00);
      this._makeWorldMesh('gate',      'gate',      'gate_nrm',      'gate_ems',      655, 1.05);
      this._makeWorldMesh('roadFlare', 'flare',     'flare_nrm',     'flare_ems',     680, 0.95);
      this._makeWorldMesh('safeKpp',   'safe_kpp',  'safe_kpp_nrm',  'safe_kpp_ems',  12,  0.42);
      this._makeWorldMesh('azsYard',   'azs_yard',  'azs_yard_nrm',  'azs_yard_ems',  12,  1.02);
      this._makeWorldMesh('azsShop',   'azs_shop',  'azs_shop_nrm',  'azs_shop_ems',  12,  0.42);
      this._makeWorldMesh('azsBack',   'azs_back',  'azs_back_nrm',  'azs_back_ems',  12,  0.55);
      this._makeWorldMesh('npcKira',   'npc_kira',  'npc_kira_nrm',  null,            1180, 0.25);
    },

    _makeBackdropMesh(key, texKey, order, isOpaque, sharpAmt) {
      const T = global.THREE;
      const sp = global.StageWebGL;
      if (!sp || !sp.scene || !this.glTex[texKey]) return null;
      if (!this._sharedQuad) this._sharedQuad = new T.PlaneGeometry(1, 1);
      const meta = this.glMeta[texKey] || { w: 1280, h: 720 };
      const mat = sp.createBackdropMaterial(this.glTex[texKey], isOpaque, sharpAmt, meta.w, meta.h);
      const m = new T.Mesh(this._sharedQuad, mat);
      m.frustumCulled = false;
      m.renderOrder = order;
      m.visible = false;
      sp.scene.add(m);
      this.meshes[key] = m;
      return m;
    },

    _buildWebGLWorldMeshes() {
      const T = global.THREE;
      const sp = global.StageWebGL;
      if (!sp || !sp.scene) return;
      if (!this._sharedQuad) this._sharedQuad = new T.PlaneGeometry(1, 1);

      // Far parallax sky & pine forest directly on GPU (eliminates #bg-canvas!)
      this._makeBackdropMesh('sky0',  'sky_city',  1, true,  0.0);
      this._makeBackdropMesh('sky1',  'sky_city',  1, true,  0.0);
      this._makeBackdropMesh('pine0', 'mid_pines', 3, false, 0.0);
      this._makeBackdropMesh('pine1', 'mid_pines', 3, false, 0.0);
      this._makeBackdropMesh('pine2', 'mid_pines', 3, false, 0.0);

      this._makeWorldMesh('roadA',       'road_a',   'road_a_nrm',   'road_a_ems',  10, 1.05);
      this._makeWorldMesh('cruiser',     'cruiser',  'cruiser_nrm',  'cruiser_ems', 55, 1.10);
      this._makeWorldMesh('sawhorse',    'sawhorse', 'sawhorse_nrm', null,          52, 0.85);
      this._makeWorldMesh('barrier',     'barrier',  'barrier_nrm',  null,          56, 0.80);
      this._buildDeferredWorldMeshes();

      // Wet specular GPU blood pool meshes (24 pooled quads!)
      this.bloodMeshes = [];
      for (let i = 0; i < 24; i++) {
        const mat = sp.createWorldMaterial(this.glTex.blood_0, null, null, 1.2);
        const m = new T.Mesh(this._sharedQuad, mat);
        m.frustumCulled = false;
        m.renderOrder = 26 + i;
        m.visible = false;
        sp.scene.add(m);
        this.bloodMeshes.push(m);
      }
    },

    _placeQuad(mesh, worldCenterX, worldBottomY, drawW, drawH, camX, viewH, flipX, viewW) {
      const sx = worldCenterX - camX;
      if (viewW && (sx + drawW * 0.5 < -36 || sx - drawW * 0.5 > viewW + 36)) {
        mesh.visible = false;
        return;
      }
      const sy = (viewH - worldBottomY) + drawH * 0.5;
      mesh.position.set(sx, sy, 0);
      // Keep positive scale (strict FrontSide single-pass!) — horizontal flip is applied in WORLD_VERT via uFlipX!
      mesh.scale.set(drawW, drawH, 1);
      if (mesh.material && mesh.material.uniforms && mesh.material.uniforms.uFlipX) {
        mesh.material.uniforms.uFlipX.value = flipX ? -1.0 : 1.0;
      }
      mesh.visible = true;
    },

    _buildSpriteCaches() {
      if (this._sprites) return;
      const makeRadial = (w, h, stops) => {
        const c = document.createElement('canvas');
        c.width = w; c.height = h;
        const g = c.getContext('2d');
        g.save();
        g.translate(w * 0.5, h * 0.5);
        g.scale(w * 0.5, h * 0.5);
        const gr = g.createRadialGradient(0, 0, 0.05, 0, 0, 1);
        for (let i = 0; i < stops.length; i++) gr.addColorStop(stops[i][0], stops[i][1]);
        g.fillStyle = gr;
        g.beginPath(); g.arc(0, 0, 1, 0, Math.PI * 2); g.fill();
        g.restore();
        return c;
      };
      const makeVig = (r0, r1, rgba1) => {
        const vw = 256, vh = 144;
        const c = document.createElement('canvas');
        c.width = vw; c.height = vh;
        const g = c.getContext('2d');
        const gr = g.createRadialGradient(vw * 0.5, vh * 0.48, vw * r0, vw * 0.5, vh * 0.5, vw * r1);
        gr.addColorStop(0, 'rgba(0,0,0,0)');
        gr.addColorStop(1, rgba1);
        g.fillStyle = gr;
        g.fillRect(0, 0, vw, vh);
        return c;
      };
      this._sprites = {
        smokeDark: makeRadial(64, 64, [
          [0, 'rgba(10, 14, 24, 1)'],
          [0.65, 'rgba(16, 22, 36, 0.62)'],
          [1, 'rgba(10, 14, 24, 0)']
        ]),
        fog: makeRadial(64, 64, [
          [0, 'rgba(148, 175, 206, 1)'],
          [0.60, 'rgba(148, 175, 206, 0.36)'],
          [1, 'rgba(148, 175, 206, 0)']
        ]),
        steam: makeRadial(64, 64, [
          [0, 'rgba(186, 204, 226, 1)'],
          [1, 'rgba(186, 204, 226, 0)']
        ]),
        flareSmoke: makeRadial(64, 64, [
          [0, 'rgba(248, 113, 113, 0.78)'],
          [0.55, 'rgba(110, 38, 44, 0.52)'],
          [1, 'rgba(20, 12, 16, 0)']
        ]),
        shadow: makeRadial(64, 32, [
          [0, 'rgba(2, 4, 9, 1)'],
          [0.66, 'rgba(2, 4, 9, 0.46)'],
          [1, 'rgba(2, 4, 9, 0)']
        ]),
        vigDark: makeVig(0.34, 0.76, 'rgba(2, 4, 9, 0.50)'),
        vigRed: makeVig(0.24, 0.65, 'rgba(153, 27, 27, 1.0)')
      };
    },

    _initAtmosphere() {
      this._buildSpriteCaches();
      const lite = !!(global.StageWebGL && global.StageWebGL.isSoftwareGPU);
      this._maxRainSplashes = lite ? 12 : 20;

      const rainCount = lite ? 68 : 104;
      const nearSplit = Math.round(rainCount * 0.56);
      this.rainDrops = [];
      for (let i = 0; i < rainCount; i++) {
        const near = i >= nearSplit;
        this.rainDrops.push({
          x: Math.random() * 1440,
          y: Math.random() * 760,
          len: near ? (14 + Math.random() * 11) : (8 + Math.random() * 6),
          spd: near ? (640 + Math.random() * 200) : (400 + Math.random() * 120),
          near
        });
      }
      this.rainSplashes = [];
      const smokeCount = lite ? 8 : 11;
      this.citySmoke = [];
      for (let i = 0; i < smokeCount; i++) {
        this.citySmoke.push({
          baseX: 0.56 + (i % 5) * 0.082 + (Math.random() - 0.5) * 0.03,
          life: Math.random(),
          speed: 0.040 + Math.random() * 0.026,
          rad: 26 + Math.random() * 24,
          drift: 0.035 + Math.random() * 0.025
        });
      }
      const emberCount = lite ? 14 : 20;
      this.cityEmbers = [];
      for (let i = 0; i < emberCount; i++) {
        this.cityEmbers.push({
          x: 0.48 + Math.random() * 0.48,
          y: 0.20 + Math.random() * 0.42,
          vy: 0.022 + Math.random() * 0.030,
          vx: 0.008 + Math.random() * 0.015,
          size: 1.1 + Math.random() * 1.4,
          phase: Math.random() * 6.28
        });
      }
      const fogCount = lite ? 5 : 7;
      this.fogWisps = [];
      for (let i = 0; i < fogCount; i++) {
        this.fogWisps.push({
          x: Math.random() * 2800,
          y: 0.68 + Math.random() * 0.22,
          w: 240 + Math.random() * 240,
          h: 34 + Math.random() * 30,
          spd: 11 + Math.random() * 15,
          alpha: 0.05 + Math.random() * 0.04
        });
      }
      const flareCount = lite ? 6 : 8;
      this.flareSmoke = [];
      for (let i = 0; i < flareCount; i++) {
        this.flareSmoke.push({ u: i / flareCount, drift: (Math.random() - 0.3) * 26, r: 8 + Math.random() * 11 });
      }
      const steamCount = lite ? 4 : 5;
      this.hoodSteam = [];
      for (let i = 0; i < steamCount; i++) {
        this.hoodSteam.push({ u: i / steamCount, drift: (Math.random() - 0.5) * 18, r: 9 + Math.random() * 13 });
      }
    },

    _getGlow(rgb) {
      if (this._glowCache[rgb]) return this._glowCache[rgb];
      const c = document.createElement('canvas');
      c.width = 128; c.height = 128;
      const g = c.getContext('2d');
      const gr = g.createRadialGradient(64, 64, 2, 64, 64, 64);
      gr.addColorStop(0, 'rgba(' + rgb + ', 0.90)');
      gr.addColorStop(0.36, 'rgba(' + rgb + ', 0.34)');
      gr.addColorStop(0.75, 'rgba(' + rgb + ', 0.08)');
      gr.addColorStop(1, 'rgba(' + rgb + ', 0)');
      g.fillStyle = gr;
      g.fillRect(0, 0, 128, 128);
      this._glowCache[rgb] = c;
      return c;
    },

    updateWeather(dt, game) {
      const wd = global.WorldData;
      const vw = game.viewW || 1280;
      const vh = game.viewH || 720;
      const wh = game.worldH || 720;

      for (let i = 0; i < this.rainDrops.length; i++) {
        const r = this.rainDrops[i];
        r.y += r.spd * dt;
        r.x -= r.spd * 0.20 * dt;
        if (r.y > vh + 20) { r.y = -20; r.x = Math.random() * (vw + 220); }
        if (r.x < -40) r.x = vw + Math.random() * 140;
      }
      if (this.rainSplashes.length < this._maxRainSplashes && Math.random() < dt * 20) {
        this.rainSplashes.push({
          x: game.cameraX + Math.random() * vw,
          y: wd.groundY + 2 + Math.random() * Math.max(18, wh - wd.groundY - 12),
          t: 0, dur: 0.36 + Math.random() * 0.18, maxR: 7 + Math.random() * 8
        });
      }
      for (let i = this.rainSplashes.length - 1; i >= 0; i--) {
        const s = this.rainSplashes[i];
        s.t += dt;
        if (s.t >= s.dur) this.rainSplashes.splice(i, 1);
      }
      for (let i = 0; i < this.citySmoke.length; i++) {
        this.citySmoke[i].life = (this.citySmoke[i].life + dt * this.citySmoke[i].speed) % 1.0;
      }
      for (let i = 0; i < this.cityEmbers.length; i++) {
        const em = this.cityEmbers[i];
        em.y -= em.vy * dt;
        em.x += em.vx * dt;
        if (em.y < 0.08 || em.x > 1.02) { em.y = 0.50 + Math.random() * 0.14; em.x = 0.48 + Math.random() * 0.44; }
      }
      for (let i = 0; i < this.fogWisps.length; i++) {
        const f = this.fogWisps[i];
        f.x -= f.spd * dt;
        if (f.x + f.w < -120) f.x = wd.worldWidth + 140;
      }
      for (let i = 0; i < this.flareSmoke.length; i++) this.flareSmoke[i].u = (this.flareSmoke[i].u + dt * 0.36) % 1.0;
      for (let i = 0; i < this.hoodSteam.length; i++) this.hoodSteam[i].u = (this.hoodSteam[i].u + dt * 0.24) % 1.0;

      this.lightningTimer -= dt;
      if (this.lightningTimer <= 0) {
        this.lightningTimer = 17 + Math.random() * 14;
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
    // 1. FAR PARALLAX SKY & DETAILED FOREST PASS (#bg-canvas)
    // ========================================================================
    renderFarSkyAndForest(ctx, game) {
      const wd = global.WorldData;
      const w = game.viewW;
      const vh = game.viewH;
      const h = game.worldH || 720;
      const camX = game.cameraX;
      const camY = game.cameraY || 0;
      const t = game.time || 0;

      ctx.save();
      ctx.fillStyle = '#060a14';
      ctx.fillRect(0, 0, w, vh);
      if (wd.isInterior) {
        ctx.restore();
        return;
      }
      ctx.translate(0, -camY);

      // Layer 0 (Parallax 0.14x): Storm Clouds + Ruined Burning City Skyline
      // Alternating mirrored tiles guarantee ZERO vertical cloud seam at any width or camera position!
      const sky = this.imgs.sky_city;
      const skyTileW = Math.round(h * (16 / 9) * 1.18);
      const skyW = Math.max(w * 1.16, skyTileW);
      const skyShift = -Math.round(camX * 0.14);
      if (sky && sky.complete && sky.naturalWidth) {
        const natAspect = sky.naturalWidth / Math.max(1, sky.naturalHeight);
        const drawH = Math.max(h + 40, Math.round(skyTileW / natAspect));
        let tileIdx = 0;
        for (let sxTile = skyShift; sxTile < w + 64; sxTile += skyTileW, tileIdx++) {
          ctx.save();
          if (tileIdx % 2 === 1) {
            ctx.translate(sxTile + skyTileW + 2, -36);
            ctx.scale(-1, 1);
            ctx.drawImage(sky, 0, 0, skyTileW + 2, drawH);
          } else {
            ctx.drawImage(sky, sxTile, -36, skyTileW + 2, drawH);
          }
          ctx.restore();
        }
      }

      // Subtle living fire glow on the clouds above distant city skyline
      ctx.save();
      const cityX = skyShift + skyW * 0.72;
      const cityY = h * 0.48;
      const firePulse = 0.78 + Math.sin(t * 2.8) * 0.12 + Math.sin(t * 7.3) * 0.08;
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.22 * firePulse;
      ctx.drawImage(this._getGlow('234, 88, 12'), cityX - 300, cityY - 180, 600, 300);
      ctx.restore();

      // Rising dark smoke billows & floating orange embers above distant burning city (pre-baked sprite!)
      ctx.save();
      const sprSmoke = this._sprites && this._sprites.smokeDark;
      if (sprSmoke) {
        for (let i = 0; i < this.citySmoke.length; i++) {
          const sm = this.citySmoke[i];
          const sx = skyShift + (sm.baseX + sm.life * sm.drift) * skyW;
          const sy = h * (0.52 - sm.life * 0.34);
          const rr = sm.rad * (0.65 + sm.life * 1.50);
          if (sx + rr < -20 || sx - rr > w + 20) continue;
          ctx.globalAlpha = Math.sin(sm.life * Math.PI) * 0.32;
          ctx.drawImage(sprSmoke, sx - rr, sy - rr, rr * 2, rr * 2);
        }
        ctx.globalAlpha = 1;
      }
      for (let i = 0; i < this.cityEmbers.length; i++) {
        const em = this.cityEmbers[i];
        const ex = skyShift + em.x * skyW + Math.sin(t * 2.2 + em.phase) * 7;
        if (ex < -10 || ex > w + 10) continue;
        const ey = em.y * h;
        const ea = 0.32 + Math.sin(t * 5.0 + em.phase) * 0.26;
        ctx.fillStyle = 'rgba(251, 146, 60, ' + Math.max(0.06, ea).toFixed(2) + ')';
        ctx.fillRect(ex, ey, em.size, em.size);
      }
      ctx.restore();

      if (this.lightningAlpha > 0.02) {
        ctx.fillStyle = 'rgba(198, 224, 255, ' + (this.lightningAlpha * 0.26).toFixed(3) + ')';
        ctx.fillRect(0, 0, w, h * 0.66);
      }

      // Layer 1 (Parallax 0.42x): NEW Detailed Nocturnal Spruce/Pine Forest!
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
            ctx.translate(tx + pw, 42);
            ctx.scale(-1, 1);
            ctx.drawImage(pines, 0, 0, pw, h);
          } else {
            ctx.drawImage(pines, tx, 42, pw, h);
          }
          ctx.restore();
        }
      }

      // Subtle valley mist ribbon drifting behind highway fence (pre-baked sprite!)
      const sprFog = this._sprites && this._sprites.fog;
      if (sprFog) {
        ctx.save();
        ctx.translate(-camX * 0.62, 0);
        for (let i = 0; i < this.fogWisps.length; i++) {
          const f = this.fogWisps[i];
          const fx = f.x * 0.62;
          if (fx + f.w < camX * 0.62 - 200 || fx - f.w > camX * 0.62 + w + 200) continue;
          const fy = f.y * h * 0.78;
          ctx.globalAlpha = f.alpha;
          ctx.drawImage(sprFog, fx - f.w * 0.5, fy - f.h, f.w, f.h * 2);
        }
        ctx.restore();
      }

      ctx.restore();
    },

    // ========================================================================
    // 2. UNIFIED WEBGL2 WORLD + LIGHTS QUEUE (Runs inside StageWebGL frame!)
    // ========================================================================
    syncWebGLWorldAndLights(game) {
      const sp = global.StageWebGL;
      const wd = global.WorldData;
      const p = game.player;
      if (!sp || !sp.ready || !this.ready || !wd) return;

      const w = game.viewW || 1280;
      const h = game.worldH || 720;
      const camX = game.cameraX;
      const gy = wd.groundY;
      const t = game.time || 0;

      // Hide scene-specific meshes cleanly every frame before activating the current scene
      const sceneSpecific = ['safeKpp', 'azsYard', 'azsShop', 'azsBack', 'npcKira'];
      for (let i = 0; i < sceneSpecific.length; i++) {
        if (this.meshes[sceneSpecific[i]]) this.meshes[sceneSpecific[i]].visible = false;
      }

      // ----------------------------------------------------------------------
      // INTERIOR SCENE RENDERING (KPP-41 Safe Room, AZS 24 Shop, AZS Backroom!)
      // ----------------------------------------------------------------------
      if (wd.isInterior) {
        const extKeys = ['sky0', 'sky1', 'pine0', 'pine1', 'pine2', 'roadA', 'roadB', 'cruiser', 'cruiserO', 'kppBooth', 'sawhorse', 'barrier', 'sedan', 'gate', 'roadFlare'];
        for (let i = 0; i < extKeys.length; i++) {
          if (this.meshes[extKeys[i]]) this.meshes[extKeys[i]].visible = false;
        }
        if (!this.meshes.safeKpp && !this._interiorLazyProm) {
          this.preloadInteriorLazy();
        }
        sp.clearLights();
        const r = wd.getInteriorRect();
        const lampPulse = 0.94 + Math.sin(t * 2.1) * 0.04 + Math.sin(t * 6.3) * 0.02;

        if (wd.sceneId === 'azs_shop') {
          if (sp.sharedUniforms) sp.sharedUniforms.uAmbient.value.set(0.20, 0.21, 0.24);
          const fluoFlk = Math.sin(t * 17) * Math.sin(t * 4.3) > 0.78 ? 0.45 : 0.92;
          // Light 0: Warm amber desk lamp on checkout counter
          sp.setLight(0, wd.wx(0, 0.72), Math.round(r.y + r.h * 0.62), 380, 82, 1.0, 0.72, 0.34, 1.38 * lampPulse, 0, 1, 0, -2, 0.22, 16.0, 2.0);
          // Light 1: Green «ВЫХОД» sign over left door
          sp.setLight(1, wd.wx(0, 0.13), Math.round(r.y + r.h * 0.31), 250, 68, 0.24, 0.94, 0.56, 0.85, 0, 1, 0, -2, 0.20, 14.0, 1.5);
          // Light 2: Flickering cool overhead fluorescent tube
          sp.setLight(2, wd.wx(0, 0.50), Math.round(r.y + r.h * 0.14), 480, 95, 0.76, 0.88, 0.96, 0.64 * fluoFlk, 0, 1, 0, -2, 0.16, 16.0, 1.5);
          // Light 3: Burning city fire spill through shattered store window
          sp.setLight(3, wd.wx(0, 0.44), Math.round(r.y + r.h * 0.40), 290, 72, 1.0, 0.48, 0.18, 0.52 * (0.86 + Math.sin(t * 4.1) * 0.14), 0, 1, 0, -2, 0.18, 12.0, 1.0);
          const mShop = this.meshes.azsShop;
          if (mShop) {
            this._placeQuad(mShop, r.x + r.w * 0.5, r.bottomY, r.w, r.h, camX, h, false, w);
            mShop.material.uniforms.uEmsColR.value.set(1.40 * lampPulse, 0.95 * lampPulse, 0.44 * lampPulse);
            mShop.material.uniforms.uEmsColG.value.set(0.20, 0.92, 0.50);
          }
          // Live Survivor Kira standing cautiously by the checkout counter (until escorted to KPP-41!)
          const mKira = this.meshes.npcKira;
          const kiraMoved = !!(wd.choices && wd.choices.saved_kira === 'saved');
          if (mKira && !kiraMoved) {
            const km = this.glMeta.npc_kira || { w: 190, h: 440 };
            const kh = Math.round(156 * wd.getEntityScaleMult() / 0.908);
            const kw = Math.round(kh * (km.w / km.h));
            const bob = Math.sin(t * 2.2) * 1.2;
            this._placeQuad(mKira, wd.wx(0, 0.655), r.groundY + 2 + bob, kw, kh, camX, h, false, w);
          }
        } else if (wd.sceneId === 'azs_backroom') {
          const genOn = !!wd.azsGeneratorOn;
          if (sp.sharedUniforms) {
            if (genOn) sp.sharedUniforms.uAmbient.value.set(0.22, 0.22, 0.24);
            else sp.sharedUniforms.uAmbient.value.set(0.065, 0.075, 0.095);
          }
          // Light 0: Dim dangling bulb over workbench/gun cabinet (brightens dramatically when generator starts!)
          sp.setLight(0, wd.wx(0, 0.375), Math.round(r.y + r.h * 0.38), genOn ? 520 : 230, 72, 1.0, 0.78, 0.42, (genOn ? 1.55 : 0.72) * lampPulse, 0, 1, 0, -2, 0.22, 16.0, 2.0);
          // Light 1: Green bulkhead light over left shop door
          sp.setLight(1, wd.wx(0, 0.165), Math.round(r.y + r.h * 0.39), 180, 62, 0.24, 0.92, 0.54, 0.52, 0, 1, 0, -2, 0.18, 12.0, 1.2);
          // Light 2: Blinking red standby LED (or warm green power-on glow) on electrical fusebox above generator
          const ledBlink = genOn ? 1.0 : (Math.sin(t * 4.5) > -0.2 ? 0.85 : 0.20);
          sp.setLight(2, wd.wx(0, 0.555), Math.round(r.y + r.h * 0.50), genOn ? 380 : 155, 58, genOn ? 0.95 : 1.0, genOn ? 0.80 : 0.18, genOn ? 0.45 : 0.16, (genOn ? 1.15 : 0.55) * ledBlink, 0, 1, 0, -2, 0.20, 12.0, 1.2);
          const mBack = this.meshes.azsBack;
          if (mBack) {
            this._placeQuad(mBack, r.x + r.w * 0.5, r.bottomY, r.w, r.h, camX, h, false, w);
            mBack.material.uniforms.uEmsColR.value.set((genOn ? 1.65 : 1.05) * lampPulse, (genOn ? 1.15 : 0.65) * lampPulse, 0.36 * lampPulse);
            mBack.material.uniforms.uEmsColG.value.set(0.20, 0.90, 0.50);
          }
        } else {
          // Safe Room KPP-41
          if (sp.sharedUniforms) sp.sharedUniforms.uAmbient.value.set(0.24, 0.23, 0.25);
          sp.setLight(0, wd.wx(0, 0.440), Math.round(r.y + r.h * 0.545), 430, 90, 1.0, 0.72, 0.34, 1.48 * lampPulse, 0, 1, 0, -2, 0.24, 18.0, 2.0);
          sp.setLight(1, wd.wx(0, 0.202), Math.round(r.y + r.h * 0.275), 240, 68, 0.26, 0.92, 0.56, 0.78, 0, 1, 0, -2, 0.20, 14.0, 1.5);
          sp.setLight(2, wd.wx(0, 0.575), Math.round(r.y + r.h * 0.415), 310, 75, 0.40, 0.62, 0.96, 0.68, 0, 1, 0, -2, 0.22, 16.0, 1.5);
          sp.setLight(3, wd.wx(0, 0.625), Math.round(r.y + r.h * 0.495), 210, 58, 1.0, 0.48, 0.18, 0.36 * (0.85 + Math.sin(t * 3.8) * 0.15), 0, 1, 0, -2, 0.18, 12.0, 1.0);
          const mSafe = this.meshes.safeKpp;
          if (mSafe) {
            this._placeQuad(mSafe, r.x + r.w * 0.5, r.bottomY, r.w, r.h, camX, h, false, w);
            mSafe.material.uniforms.uEmsColR.value.set(1.42 * lampPulse, 0.98 * lampPulse, 0.42 * lampPulse);
            mSafe.material.uniforms.uEmsColG.value.set(0.20, 0.88, 0.46);
          }
          // If Alex helped Kira escape to KPP-41, she stands safely beside the warm desk!
          const mKira = this.meshes.npcKira;
          if (mKira && wd.choices && wd.choices.saved_kira === 'saved') {
            const km = this.glMeta.npc_kira || { w: 190, h: 440 };
            const kh = Math.round(156 * wd.getEntityScaleMult() / 0.908);
            const kw = Math.round(kh * (km.w / km.h));
            const bob = Math.sin(t * 2.0) * 1.0;
            this._placeQuad(mKira, wd.wx(0, 0.320), r.groundY + 2 + bob, kw, kh, camX, h, true, w);
          }
        }

        // Light 5: Burning Thrown Road Flare inside dark backroom/interior!
        const thrownFl = global.VfxSys && global.VfxSys.getBrightestFlare ? global.VfxSys.getBrightestFlare() : null;
        if (thrownFl) {
          const ff = 0.85 + Math.sin(t * 22.0) * 0.10 + Math.sin(t * 37.0) * 0.05;
          sp.setLight(5, thrownFl.x, thrownFl.y - 6, 360, 62, 1.0, 0.22, 0.16, 1.85 * ff, 0, 1, 0, -2, 0.30, 16.0, 1.0);
        }
        // Light 6: Alex's aimable tactical flashlight [F] (from hand if drawn, or chest clip if holstered!)
        if (p && p.flashlightOn) {
          const muz = sp.lastHeroMuzzle;
          const sc = wd.getEntityScaleMult();
          const useMuz = !!(muz && muz.drawn);
          const fx = useMuz ? muz.worldX : (p.x + p.facing * 20 * sc);
          const fy = useMuz ? muz.worldY : (p.y - (p.crouching ? 62 : 98) * sc);
          const ang = useMuz ? muz.aimRad : p.aimRad;
          sp.setLight(6, fx, fy, 480, 68, 0.92, 0.96, 1.0, 1.48, Math.cos(ang), Math.sin(ang), 0.945, 0.82, 0.24, 0.0, 14.0);
        }
        // Light 7: Muzzle flash if fired
        if (p && p.muzzleFlash > 0) {
          const muz = sp.lastHeroMuzzle;
          const mx = muz ? muz.worldX : (p.x + p.facing * 42);
          const my = muz ? muz.worldY : (p.y - 96);
          const mf = Math.min(1, p.muzzleFlash * 14);
          sp.setLight(7, mx, my, 420, 80, 1.0, 0.76, 0.34, 2.0 * mf, 0, 1, 0, -2, 0.32, 18.0, 1.0);
        }

        const poolsIn = global.VfxSys ? global.VfxSys.bloodPools : [];
        for (let i = 0; i < this.bloodMeshes.length; i++) {
          const bm = this.bloodMeshes[i];
          if (i < poolsIn.length) {
            const b = poolsIn[i];
            const ease = 1 - Math.pow(1 - b.grow, 3);
            const wDraw = b.targetW * ease * 0.75;
            const tk = 'blood_' + (b.variant % 3);
            const tex = this.glTex[tk] || this.glTex.blood_0;
            const meta = this.glMeta[tk] || { w: 280, h: 115 };
            const hDraw = wDraw * (meta.h / meta.w);
            bm.material.uniforms.uMap.value = tex;
            bm.material.uniforms.uOpacity.value = b.alpha;
            bm.renderOrder = 740;
            this._placeQuad(bm, b.x, b.y + hDraw * 0.48, wDraw, hDraw, camX, h, b.flipX, w);
          } else {
            bm.visible = false;
          }
        }
        return;
      }

      // ----------------------------------------------------------------------
      // EXTERIOR LOCATION 2: «АЗС 24 • ДВОР И ЗАВАЛ НА ТРАССЕ»
      // ----------------------------------------------------------------------
      if (wd.sceneId === 'azs_yard') {
        const h41Keys = ['sky0', 'sky1', 'pine0', 'pine1', 'pine2', 'roadA', 'roadB', 'cruiser', 'cruiserO', 'kppBooth', 'sawhorse', 'barrier', 'sedan', 'gate', 'roadFlare'];
        for (let i = 0; i < h41Keys.length; i++) {
          if (this.meshes[h41Keys[i]]) this.meshes[h41Keys[i]].visible = false;
        }
        if (!this.meshes.azsYard && !this._interiorLazyProm) {
          this.preloadInteriorLazy();
        }
        sp.clearLights();
        if (sp.sharedUniforms) sp.sharedUniforms.uAmbient.value.set(0.14, 0.17, 0.24);
        const signPulse = 0.92 + Math.sin(t * 2.5) * 0.05 + (Math.sin(t * 29) > 0.88 ? -0.18 : 0);
        const firePulse = 0.86 + Math.sin(t * 5.4) * 0.10 + Math.sin(t * 13.0) * 0.04;
        const sirenAmb = Math.sin(t * 6.5) > 0;
        // Light 0: Warm red-amber «АЗС 24» gas station canopy illumination
        sp.setLight(0, wd.wx(0, 0.34), Math.round(h * 0.36), 540, 105, 1.0, 0.56, 0.30, 1.32 * signPulse, 0, 1, 0, -2, 0.24, 18.0, 2.0);
        // Light 1: Warm amber «МАГАЗИН 24» facade & barred window light
        sp.setLight(1, wd.wx(0, 0.64), Math.round(h * 0.50), 480, 96, 1.0, 0.72, 0.38, 1.36, 0, 1, 0, -2, 0.22, 18.0, 2.0);
        // Light 2: Orlov's abandoned police cruiser #4-12 flashing hazard/beacon
        sp.setLight(2, wd.wx(0, 0.435), Math.round(h * 0.57), 380, 80, sirenAmb ? 1.0 : 0.25, sirenAmb ? 0.62 : 0.56, sirenAmb ? 0.18 : 1.0, 1.15, 0, 1, 0, -2, 0.26, 16.0, 1.2);
        // Light 3: Burning overturned truck blockade orange fire glow on far right
        sp.setLight(3, wd.wx(0, 0.92), Math.round(h * 0.52), 520, 92, 1.0, 0.42, 0.14, 1.48 * firePulse, 0, 1, 0, -2, 0.24, 16.0, 1.5);
        // Light 5: Live Thrown Road Flare crimson GPU light!
        const thrownAzs = global.VfxSys && global.VfxSys.getBrightestFlare ? global.VfxSys.getBrightestFlare() : null;
        if (thrownAzs) {
          const ff = 0.85 + Math.sin(t * 21.0) * 0.10;
          sp.setLight(5, thrownAzs.x, thrownAzs.y - 6, 400, 65, 1.0, 0.20, 0.14, 1.95 * ff, 0, 1, 0, -2, 0.32, 18.0, 1.0);
        }
        // Light 6: Alex's aimable tactical flashlight [F]
        if (p && p.flashlightOn) {
          const muz = sp.lastHeroMuzzle;
          const sc = wd.getEntityScaleMult();
          const useMuz = !!(muz && muz.drawn);
          const fx = useMuz ? muz.worldX : (p.x + p.facing * 20 * sc);
          const fy = useMuz ? muz.worldY : (p.y - (p.crouching ? 62 : 98) * sc);
          const ang = useMuz ? muz.aimRad : p.aimRad;
          sp.setLight(6, fx, fy, 560, 72, 0.90, 0.95, 1.0, 1.50, Math.cos(ang), Math.sin(ang), 0.945, 0.82, 0.24, 0.0, 14.0);
        }
        // Light 7: Muzzle flash
        if (p && p.muzzleFlash > 0) {
          const muz = sp.lastHeroMuzzle;
          const mx = muz ? muz.worldX : (p.x + p.facing * 42);
          const my = muz ? muz.worldY : (p.y - 96);
          const mf = Math.min(1, p.muzzleFlash * 14);
          sp.setLight(7, mx, my, 460, 82, 1.0, 0.76, 0.34, 2.3 * mf, 0, 1, 0, -2, 0.36, 18.0, 1.0);
        }

        const mYard = this.meshes.azsYard;
        if (mYard) {
          this._placeQuad(mYard, wd.panelW * 0.5, h, wd.panelW, h, camX, h, false, w);
          mYard.material.uniforms.uEmsColR.value.set(1.55 * signPulse, 0.96 * signPulse, 0.45 * signPulse);
          mYard.material.uniforms.uEmsColG.value.set(sirenAmb ? 1.65 : 0.35, sirenAmb ? 1.05 : 0.85, sirenAmb ? 0.30 : 1.85);
        }
        const poolsY = global.VfxSys ? global.VfxSys.bloodPools : [];
        for (let i = 0; i < this.bloodMeshes.length; i++) {
          const bm = this.bloodMeshes[i];
          if (i < poolsY.length) {
            const b = poolsY[i];
            const ease = 1 - Math.pow(1 - b.grow, 3);
            const wDraw = b.targetW * ease;
            const tk = 'blood_' + (b.variant % 3);
            const tex = this.glTex[tk] || this.glTex.blood_0;
            const meta = this.glMeta[tk] || { w: 280, h: 115 };
            const hDraw = wDraw * (meta.h / meta.w);
            bm.material.uniforms.uMap.value = tex;
            bm.material.uniforms.uOpacity.value = b.alpha;
            bm.renderOrder = 740;
            this._placeQuad(bm, b.x, b.y + hDraw * 0.48, wDraw, hDraw, camX, h, b.flipX, w);
          } else {
            bm.visible = false;
          }
        }
        return;
      }

      // ----------------------------------------------------------------------
      // 0. GPU PARALLAX SKY & PINE FOREST (replaces #bg-canvas completely!)
      // ----------------------------------------------------------------------
      const skyMeta = this.glMeta.sky_city || { w: 1280, h: 720 };
      const skyTileW = Math.round(h * (16 / 9) * 1.18);
      const skyDrawH = Math.max(h + 40, Math.round(skyTileW / (skyMeta.w / Math.max(1, skyMeta.h))));
      const skyShift = -Math.round(camX * 0.14);
      const skyMeshes = [this.meshes.sky0, this.meshes.sky1];
      for (let i = 0; i < skyMeshes.length; i++) if (skyMeshes[i]) skyMeshes[i].visible = false;
      let sSlot = 0;
      for (let tileIdx = 0, sxTile = skyShift; sxTile < w + 64 && sSlot < skyMeshes.length; sxTile += skyTileW, tileIdx++) {
        if (sxTile + skyTileW + 4 < -32) continue;
        const sm = skyMeshes[sSlot++];
        if (!sm) continue;
        sm.position.set(sxTile + (skyTileW + 2) * 0.5, h + 36 - skyDrawH * 0.5, 0);
        sm.scale.set(skyTileW + 2, skyDrawH, 1);
        sm.material.uniforms.uFlipX.value = (tileIdx % 2 === 1) ? -1.0 : 1.0;
        sm.visible = true;
      }

      const pineMeshes = [this.meshes.pine0, this.meshes.pine1, this.meshes.pine2];
      for (let i = 0; i < pineMeshes.length; i++) if (pineMeshes[i]) pineMeshes[i].visible = false;
      const pw = wd.panelW;
      const pOff = -(camX * 0.42);
      const firstPine = Math.floor(-pOff / pw) - 1;
      let pSlot = 0;
      for (let ti = firstPine; ti <= firstPine + 3 && pSlot < pineMeshes.length; ti++) {
        const tx = Math.round(pOff + ti * pw);
        if (tx + pw < -40 || tx > w + 40) continue;
        const pm = pineMeshes[pSlot++];
        if (!pm) continue;
        pm.position.set(tx + pw * 0.5, h * 0.5 - 42, 0);
        pm.scale.set(pw + 1, h, 1);
        pm.material.uniforms.uFlipX.value = (Math.abs(ti) % 2 === 1) ? -1.0 : 1.0;
        pm.visible = true;
      }

      // ----------------------------------------------------------------------
      // A. UPDATE ALL 8 REAL GPU LIGHTS (shared by Road, Props, Blood & DQS!)
      // ----------------------------------------------------------------------
      sp.clearLights();
      if (sp.sharedUniforms) {
        // Genuine horror night darkness in unlit dead-lamp gaps so [F] Flashlight truly matters!
        // Lit zones (Lamps 1/2/4, Siren, Headlight, Flare) stay richly illuminated!
        sp.sharedUniforms.uAmbient.value.set(0.11, 0.15, 0.23);
      }

      const lp0 = wd.streetlamps[0];
      const lp1 = wd.streetlamps[1];
      const lp3 = wd.streetlamps[3];
      const p0 = wd.getLampPower(lp0, t);
      const p1 = wd.getLampPower(lp1, t);
      const p3 = wd.getLampPower(lp3, t);

      // Light 0: Lamp 1 (steady warm sodium amber, dead-center on actual glowing glass!)
      sp.setLight(0, lp0.x, lp0.y + 4, lp0.rad, 110, lp0.rgb[0], lp0.rgb[1], lp0.rgb[2], lp0.intensity * p0, 0, 1, 0.72, 0.22, 0.24, 24.0, 5.2);
      // Light 1: Lamp 2 (dying flickering sodium — bulb + surface light + haze sync 100%!)
      sp.setLight(1, lp1.x, lp1.y + 4, lp1.rad, 110, lp1.rgb[0], lp1.rgb[1], lp1.rgb[2], lp1.intensity * p1, 0, 1, 0.72, 0.22, 0.24, 24.0, 5.2);
      // Light 2: Lamp 4 (cold pale halogen over Quarantine AЗС 24 barrier!)
      sp.setLight(2, lp3.x, lp3.y + 4, lp3.rad, 110, lp3.rgb[0], lp3.rgb[1], lp3.rgb[2], lp3.intensity * p3, 0, 1, 0.72, 0.24, 0.22, 22.0, 5.5);

      // Light 3: Patrol Cruiser Roof Siren (scaled to weighty real-world proportions next to 160px Alex!)
      const pcX = wd.wx(0, 0.195) + (game.cutsceneCruiserOffsetX || 0);
      const crH = Math.round(h * 0.285);
      const crMeta = this.glMeta.cruiser || { w: 640, h: 361 };
      const crW = Math.round(crH * (crMeta.w / crMeta.h));
      const redPhase = Math.sin(t * 7.2) > 0;
      const sirX = pcX + (redPhase ? -crW * 0.06 : -crW * 0.01);
      const sirY = gy - crH * 0.92;
      sp.setLight(3, sirX, sirY, 560, 88, redPhase ? 1.0 : 0.18, redPhase ? 0.14 : 0.52, redPhase ? 0.14 : 1.0, 1.65, 0, 1, 0, -2, 0.30, 22.0, 1.0);

      // Light 4: Patrol Cruiser Headlight — DEAD-CENTER ON ACTUAL HEADLIGHT GLASS LENS!
      const hlX = pcX + crW * 0.452;
      const hlY = gy - crH * 0.420;
      sp.setLight(4, hlX, hlY, 440, 82, 1.0, 0.90, 0.68, 1.25, 0.96, 0.26, 0.92, 0.56, 0.24, 16.0, 12.0);

      // Light 5: Thrown Tactical Road Flare (if active) OR Burning Emergency Crimson Road Flare at Torn Breach!
      const flareX = wd.wx(1, 0.505);
      const flk = 0.86 + Math.sin(t * 19.0) * 0.09 + Math.sin(t * 35.0) * 0.05;
      const thrownHw = global.VfxSys && global.VfxSys.getBrightestFlare ? global.VfxSys.getBrightestFlare() : null;
      if (thrownHw) {
        sp.setLight(5, thrownHw.x, thrownHw.y - 6, 400, 64, 1.0, 0.20, 0.14, 1.95 * flk, 0, 1, 0, -2, 0.34, 18.0, 1.0);
      } else {
        sp.setLight(5, flareX - 16, gy - 2, 370, 58, 1.0, 0.20, 0.14, 1.90 * flk, 0, 1, 0, -2, 0.34, 18.0, 1.0);
      }

      // Light 6: Officer Alex's Aimable Tactical Flashlight [F] (from muzzle when drawn, chest/shoulder clip when holstered!)
      if (p && p.flashlightOn) {
        const muz = sp.lastHeroMuzzle;
        const sc = wd.getEntityScaleMult();
        const useMuz = !!(muz && muz.drawn);
        const fx = useMuz ? muz.worldX : (p.x + p.facing * 20 * sc);
        const fy = useMuz ? muz.worldY : (p.y - (p.crouching ? 62 : 98) * sc);
        const ang = useMuz ? muz.aimRad : p.aimRad;
        sp.setLight(6, fx, fy, 560, 72, 0.90, 0.95, 1.0, 1.50, Math.cos(ang), Math.sin(ang), 0.945, 0.82, 0.24, 0.0, 14.0);
      }

      // Light 7: Muzzle Flash OR Subtle Warm Safe-Room Lamp Spill in front of KPP-41 Guardhouse Door!
      const sedX = wd.wx(1, 0.255);
      if (p && p.muzzleFlash > 0) {
        const muz = sp.lastHeroMuzzle;
        const mx = muz ? muz.worldX : (p.x + p.facing * 42);
        const my = muz ? muz.worldY : (p.y - 96);
        const mf = Math.min(1, p.muzzleFlash * 14);
        sp.setLight(7, mx, my, 420, 80, 1.0, 0.76, 0.34, 2.2 * mf, 0, 1, 0, -2, 0.36, 18.0, 1.0);
      } else {
        const kppX = wd.wx(1, 0.675);
        const pulse = 0.94 + 0.06 * Math.sin(t * 2.4);
        sp.setLight(7, kppX, gy - 155, 340, 75, 1.0, 0.80, 0.48, 0.88 * pulse, 0, 1, 0, -2, 0.16, 14.0, 1.0);
      }

      // ----------------------------------------------------------------------
      // B. POSITION & CONFIGURE ALL NORMAL-MAPPED + EMISSIVE WORLD MESHES!
      //    (With automatic horizontal frustum culling -> skips off-screen draw calls!)
      // ----------------------------------------------------------------------
      const roadA = this.meshes.roadA;
      const roadB = this.meshes.roadB;
      if (roadA) {
        this._placeQuad(roadA, wd.panelW * 0.5, h, wd.panelW, h, camX, h, false, w);
        if (roadA.visible) {
          roadA.material.uniforms.uEmsColR.value.set(1.55 * p0, 1.12 * p0, 0.56 * p0);
          roadA.material.uniforms.uEmsColG.value.set(1.50 * p1, 1.06 * p1, 0.50 * p1);
        }
      }
      if (roadB) {
        this._placeQuad(roadB, wd.panelW * 1.5, h, wd.panelW, h, camX, h, false, w);
        if (roadB.visible) {
          roadB.material.uniforms.uEmsColR.value.set(1.25 * p3, 1.42 * p3, 1.60 * p3);
        }
      }

      // Patrol Cruiser — FIXED Z-Order (650); falls back cleanly to closed cruiser until open texture finishes streaming!
      const mCr = this.meshes.cruiser;
      const mCrO = this.meshes.cruiserO;
      const useOpen = !!(wd.cruiserTrunkOpen && mCrO);
      if (mCr) mCr.visible = false;
      if (mCrO) mCrO.visible = false;
      const activeCr = useOpen ? mCrO : mCr;
      if (activeCr) {
        const meta = useOpen ? (this.glMeta.cruiser_o || crMeta) : crMeta;
        const dw = Math.round(crH * (meta.w / meta.h));
        const cx = (pcX + crW * 0.5) - dw * 0.5;
        this._placeQuad(activeCr, cx, gy, dw, crH, camX, h, false, w);
        if (activeCr.visible) {
          activeCr.renderOrder = 650;
          activeCr.material.uniforms.uEmsColR.value.set(redPhase ? 1.85 : 0.24, redPhase ? 0.20 : 0.03, redPhase ? 0.16 : 0.02);
          activeCr.material.uniforms.uEmsColB.value.set(!redPhase ? 0.22 : 0.03, !redPhase ? 0.65 : 0.08, !redPhase ? 1.95 : 0.18);
          activeCr.material.uniforms.uEmsColG.value.set(1.50, 1.28, 0.85);
        }
      }

      // Crashed Red Sedan — weighty real-world scale matching Patrol Cruiser & 160px Alex!
      const mSed = this.meshes.sedan;
      if (mSed) {
        const sMeta = this.glMeta.sedan || { w: 640, h: 298 };
        const sh = Math.round(h * 0.268);
        const sw = Math.round(sh * (sMeta.w / sMeta.h));
        this._placeQuad(mSed, sedX, gy, sw, sh, camX, h, false, w);
        if (mSed.visible) {
          mSed.renderOrder = 650;
          mSed.material.uniforms.uEmsColG.value.set(0.0, 0.0, 0.0);
        }
      }

      // Flat Orthographic Concrete Jersey Barrier + Police Sawhorse (640 / 660)
      const barX = wd.wx(0, 0.930);
      const mSaw = this.meshes.sawhorse;
      if (mSaw) {
        const sm = this.glMeta.sawhorse || { w: 420, h: 312 };
        const sh = Math.round(h * 0.125);
        const sw = Math.round(sh * (sm.w / sm.h));
        this._placeQuad(mSaw, barX + 58, gy - 2, sw, sh, camX, h, false, w);
        mSaw.renderOrder = 640;
      }
      const mBar = this.meshes.barrier;
      if (mBar) {
        const bm = this.glMeta.barrier || { w: 480, h: 136 };
        const bh = Math.round(h * 0.102);
        const bw = Math.round(bh * (bm.w / bm.h));
        this._placeQuad(mBar, barX, gy + 1, bw, bh, camX, h, false, w);
        mBar.renderOrder = 660;
      }

      // Real Standalone Concrete Guardhouse «КПП-41» sitting flush on sidewalk beside Quarantine Gate!
      // Steel entrance door sits at u = 0.655 (314px away from Gate lock at u = 0.905 -> ZERO overlapping prompts!)
      const mBooth = this.meshes.kppBooth;
      if (mBooth) {
        const bm = this.glMeta.kpp_booth || { w: 640, h: 428 };
        const bh = Math.round(h * 0.435);
        const bw = Math.round(bh * (bm.w / bm.h));
        this._placeQuad(mBooth, wd.wx(1, 0.696), gy - 14, bw, bh, camX, h, false, w);
        if (mBooth.visible) {
          mBooth.renderOrder = 642;
          const bPulse = 0.94 + Math.sin(t * 2.1) * 0.04;
          mBooth.material.uniforms.uEmsColR.value.set(1.55 * bPulse, 1.08 * bPulse, 0.50 * bPulse);
          mBooth.material.uniforms.uEmsColG.value.set(0.22, 1.55, 0.68);
        }
      }

      // Locked Quarantine Checkpoint Steel Gate (strictly right of KPP-41 Booth!)
      const mGate = this.meshes.gate;
      if (mGate) {
        const gMeta = this.glMeta.gate || { w: 472, h: 384 };
        const gh = Math.round(h * 0.258);
        const gw = Math.round(gh * (gMeta.w / gMeta.h));
        const gx = wd.wx(1, 0.942);
        this._placeQuad(mGate, gx, gy + 3, gw, gh, camX, h, false, w);
        if (mGate.visible) {
          mGate.renderOrder = 655;
          if (wd.gateUnlocked) {
            mGate.material.uniforms.uEmsColR.value.set(0.20, 2.25, 0.72);
          } else {
            const blink = Math.sin(t * 5.2) > -0.25 ? 1.0 : 0.25;
            mGate.material.uniforms.uEmsColR.value.set(2.2 * blink, 0.18 * blink, 0.15 * blink);
          }
        }
      }

      // Burning Emergency Road Flare
      const mFl = this.meshes.roadFlare;
      if (mFl) {
        const fm = this.glMeta.flare || { w: 321, h: 159 };
        const fh = 19;
        const fw = Math.round(fh * (fm.w / fm.h));
        this._placeQuad(mFl, flareX, gy + 7, fw, fh, camX, h, false, w);
        if (mFl.visible) {
          mFl.renderOrder = 680;
          mFl.material.uniforms.uEmsColR.value.set(2.2 * flk, 0.72 * flk, 0.55 * flk);
        }
      }

      // Wet GPU-Lit Blood Splatter Decals (740: on asphalt in front of car tires, below corpses 820+!)
      const pools = global.VfxSys ? global.VfxSys.bloodPools : [];
      for (let i = 0; i < this.bloodMeshes.length; i++) {
        const bm = this.bloodMeshes[i];
        if (i < pools.length) {
          const b = pools[i];
          const ease = 1 - Math.pow(1 - b.grow, 3);
          const wDraw = b.targetW * ease;
          const tk = 'blood_' + (b.variant % 3);
          const tex = this.glTex[tk] || this.glTex.blood_0;
          const meta = this.glMeta[tk] || { w: 280, h: 115 };
          const hDraw = wDraw * (meta.h / meta.w);
          bm.material.uniforms.uMap.value = tex;
          bm.material.uniforms.uOpacity.value = b.alpha;
          bm.renderOrder = 740;
          this._placeQuad(bm, b.x, b.y + hDraw * 0.48, wDraw, hDraw, camX, h, b.flipX, w);
        } else {
          bm.visible = false;
        }
      }
    },

    // ========================================================================
    // 3. LIGHTWEIGHT ATMOSPHERE & COMPACT DIEGETIC PROMPTS (#fx-canvas)
    //    (ZERO fake light cones! ZERO 2010 black ribbons! ZERO white dots!)
    // ========================================================================
    renderOverlayFx(oc, game) {
      const wd = global.WorldData;
      const w = game.viewW;
      const h = game.viewH;
      const camX = game.cameraX;
      const camY = game.cameraY || 0;
      const camL = camX - 180;
      const camR = camX + w + 180;
      const t = game.time || 0;
      const p = game.player;
      const gy = wd.groundY;

      oc.clearRect(0, 0, w, h);

      oc.save();
      oc.translate(-camX + game.shakeX, -camY + game.shakeY);

      // Subtle cutaway concrete framing for interior rooms (This War of Mine / Signalis bunker cross-section!)
      if (wd.isInterior) {
        const r = wd.getInteriorRect();
        oc.save();
        // Thick reinforced concrete cutaway frame around the interior room
        oc.strokeStyle = '#020408';
        oc.lineWidth = 10;
        oc.strokeRect(r.x - 5, r.y - 5, r.w + 10, r.h + 10);
        oc.strokeStyle = 'rgba(71, 85, 105, 0.34)';
        oc.lineWidth = 1.5;
        oc.strokeRect(r.x - 1, r.y - 1, r.w + 2, r.h + 2);
        // Subtle concrete floor slab edge underneath room floor
        oc.fillStyle = '#090c12';
        oc.fillRect(r.x - 10, r.bottomY, r.w + 20, 14);
        oc.strokeStyle = 'rgba(148, 163, 184, 0.16)';
        oc.lineWidth = 1;
        oc.beginPath();
        oc.moveTo(r.x - 10, r.bottomY);
        oc.lineTo(r.x + r.w + 10, r.bottomY);
        oc.stroke();
        oc.restore();
      }

      // Highway 41 specific exterior effects (fallen victim beside sedan, hood steam, breach flare smoke!)
      const spr = this._sprites;
      if (!wd.isInterior && wd.sceneId === 'highway_41') {
      const sedX = wd.wx(1, 0.255);
      // Grounded fallen victim silhouette on wet asphalt right in front of the hunched first infected!
      // Matches Alex's First Encounter line: "Он склонился над человеком."
      const vicX = wd.wx(1, 0.468);
      if (vicX + 120 >= camL && vicX - 120 <= camR) {
        oc.save();
        // Dark wet blood stain seeping around fallen victim
        oc.fillStyle = 'rgba(54, 9, 12, 0.72)';
        oc.beginPath();
        oc.ellipse(vicX + 4, gy + 5, 42, 7.5, 0, 0, Math.PI * 2);
        oc.fill();
        // Fallen dark coat & slumped torso silhouette (comic-noir ink outline)
        oc.fillStyle = '#151a24';
        oc.strokeStyle = '#05070c';
        oc.lineWidth = 2;
        oc.beginPath();
        oc.moveTo(vicX - 34, gy + 4);
        oc.quadraticCurveTo(vicX - 16, gy - 14, vicX + 6, gy - 10);
        oc.quadraticCurveTo(vicX + 24, gy - 8, vicX + 36, gy + 4);
        oc.closePath();
        oc.fill();
        oc.stroke();
        // Slumped head & dark outstretched arm on asphalt
        oc.fillStyle = '#1e2430';
        oc.beginPath();
        oc.ellipse(vicX - 24, gy - 3, 9, 7, -0.2, 0, Math.PI * 2);
        oc.fill();
        oc.stroke();
        oc.strokeStyle = '#191f2a';
        oc.lineWidth = 5;
        oc.lineCap = 'round';
        oc.beginPath();
        oc.moveTo(vicX + 2, gy - 3);
        oc.lineTo(vicX + 26, gy + 3);
        oc.stroke();
        oc.restore();
      }
      if (spr && sedX + 200 >= camL && sedX - 200 <= camR) {
        const hoodX = sedX + 124;
        const hoodY = gy - 108;
        for (let i = 0; i < this.hoodSteam.length; i++) {
          const st = this.hoodSteam[i];
          const sx = hoodX + st.drift * st.u + Math.sin(t * 1.8 + i) * 5;
          const sy = hoodY - st.u * 58;
          const rr = st.r * (0.6 + st.u * 1.4);
          oc.globalAlpha = Math.sin(st.u * Math.PI) * 0.13;
          oc.drawImage(spr.steam, sx - rr, sy - rr, rr * 2, rr * 2);
        }
        oc.globalAlpha = 1;
      }

      // Crimson-lit rising chemical smoke curls from Burning Road Flare (pre-baked sprite!)
      const flareX = wd.wx(1, 0.505);
      if (spr && flareX + 180 >= camL && flareX - 180 <= camR) {
        const tipX = flareX - 16;
        const tipY = gy - 2;
        for (let i = 0; i < this.flareSmoke.length; i++) {
          const fs = this.flareSmoke[i];
          const sx = tipX + fs.drift * fs.u - fs.u * 16 + Math.sin(t * 3.1 + i) * 5;
          const sy = tipY - fs.u * 74;
          const rr = fs.r * (0.55 + fs.u * 1.6);
          oc.globalAlpha = Math.sin(fs.u * Math.PI) * 0.22;
          oc.drawImage(spr.flareSmoke, sx - rr, sy - rr, rr * 2, rr * 2);
        }
        oc.globalAlpha = 1;
      }
      }

      // Wet asphalt puddle splash ripples (ALL exterior scenes: Highway 41 + AZS 24 Yard!)
      if (!wd.isInterior) {
        oc.save();
        oc.lineWidth = 1.0;
        for (let i = 0; i < this.rainSplashes.length; i++) {
          const s = this.rainSplashes[i];
          if (s.x < camL || s.x > camR) continue;
          const u = s.t / s.dur;
          const rr = 2 + u * s.maxR;
          oc.strokeStyle = 'rgba(186, 214, 255, ' + ((1 - u) * 0.24).toFixed(3) + ')';
          oc.beginPath(); oc.ellipse(s.x, s.y, rr, rr * 0.24, 0, 0, Math.PI * 2); oc.stroke();
        }
        oc.restore();
      }

      // Grounded Contact Shadows (pre-baked AO oval sprite — ZERO per-frame gradients!)
      if (spr && spr.shadow) {
        if (p && !game.cutsceneHideHero) {
          const prx = p.crouching ? 28 : 24;
          oc.globalAlpha = 0.72;
          oc.drawImage(spr.shadow, p.x - prx, gy + 3 - 6.5, prx * 2, 13);
        }
        if (this.meshes.npcKira && this.meshes.npcKira.visible) {
          const kx = wd.sceneId === 'kpp_safe_room' ? wd.wx(0, 0.320) : wd.wx(0, 0.655);
          oc.globalAlpha = 0.66;
          oc.drawImage(spr.shadow, kx - 22, gy + 3 - 6.0, 44, 12);
        }
        const zsAll = global.ZombieSys ? global.ZombieSys.zombies : [];
        for (let i = 0; i < zsAll.length; i++) {
          const z = zsAll[i];
          if (z.x < camL || z.x > camR) continue;
          const jumpFrac = Math.min(1, (z.jumpY || 0) / 42);
          const rx = z.dead ? 46 : ((z.arch === 'brute' ? 32 : 24) * (1 - jumpFrac * 0.35));
          const ry = z.dead ? 8.5 : (6.5 * (1 - jumpFrac * 0.35));
          const sa = z.dead ? 0.56 : (0.72 * (1 - jumpFrac * 0.45));
          const zsx = z.x + (z.dead ? (z.deadDir || 1) * 14 : 0);
          oc.globalAlpha = sa;
          oc.drawImage(spr.shadow, zsx - rx, gy + 3 - ry, rx * 2, ry * 2);
        }
        oc.globalAlpha = 1;
      }

      // Bullet tracers, blood droplets & ejecting brass shell casings
      if (global.VfxSys) global.VfxSys.renderOverlay(oc, camX, w);

      // SUBTLE GROUNDED MOBILE AIMING LINE WHILE HOLDING «ОГОНЬ» (ZERO cyborg lock-on ring!)
      const inp = global.InputSys;
      if (inp && inp.touchAiming && !inp.touchAimCancel && p && game.running && !game.ended && !global.HudSys.isModalOpen() && !p.reloading) {
        const muz = global.StageWebGL && global.StageWebGL.lastHeroMuzzle;
        const sc = wd.getEntityScaleMult();
        const muzOk = !!(muz && ((muz.worldX - p.x) * p.facing >= -6));
        const ox = muzOk ? muz.worldX : (p.x + p.facing * 42 * sc);
        const oy = muzOk ? muz.worldY : (p.y - (p.crouching ? 62 : 98) * sc);
        const ang = Math.atan2(p.aimWorldY - oy, p.aimWorldX - ox);
        const ldx = Math.cos(ang);
        const ldy = Math.sin(ang);
        const wallHit = wd.raycastSolidBlocker(ox, oy, ldx, ldy, 740);
        let endT = wallHit.t;
        let endX = wallHit.x;
        let endY = wallHit.y;
        const zHit = global.ZombieSys ? global.ZombieSys.raycastHit(ox, oy, ldx, ldy, endT) : null;
        if (zHit) { endT = zHit.t; endX = zHit.x; endY = zHit.y; }

        oc.save();
        // Clean, subtle dashed trajectory guide — NO sci-fi cyborg targeting circles!
        const grad = oc.createLinearGradient(ox, oy, endX, endY);
        grad.addColorStop(0, 'rgba(248, 113, 113, 0.42)');
        grad.addColorStop(0.7, 'rgba(248, 113, 113, 0.20)');
        grad.addColorStop(1, 'rgba(248, 113, 113, 0.08)');
        oc.strokeStyle = grad;
        oc.lineWidth = 1.25;
        oc.setLineDash([7, 7]);
        oc.beginPath(); oc.moveTo(ox, oy); oc.lineTo(endX, endY); oc.stroke();
        oc.setLineDash([]);

        // Tiny restrained impact dot (subtle, natural iron-sight feel)
        oc.fillStyle = zHit ? 'rgba(248, 113, 113, 0.72)' : 'rgba(248, 250, 252, 0.36)';
        oc.beginPath(); oc.arc(endX, endY, 2.2, 0, Math.PI * 2); oc.fill();
        oc.restore();
      }

      // Subtle low foreground mist wisps passing ankles (exterior only! pre-baked sprite!)
      if (!wd.isInterior && spr && spr.fog) {
        for (let i = 0; i < this.fogWisps.length; i++) {
          const f = this.fogWisps[i];
          if (f.x + f.w < camL || f.x - f.w > camR) continue;
          const fy = gy + 12 + (i % 3) * 18;
          oc.globalAlpha = f.alpha * 0.65;
          oc.drawImage(spr.fog, f.x - f.w * 0.5, fy - f.h * 0.60, f.w, f.h * 1.20);
        }
        oc.globalAlpha = 1;
      }

      // DIEGETIC INTERACTION PROMPT & CIRCULAR RADIAL PROGRESS RING (Resident Evil / Signalis style!)
      const isTouch = !!(inp && inp.isTouch);
      if (p && game.running && !game.ended && !global.HudSys.isModalOpen()) {
        const act = p.actionTask;
        if (act) {
          const frac = Math.max(0, Math.min(1, act.t / Math.max(0.1, act.dur)));
          const ax = act.targetX !== undefined ? act.targetX : p.x;
          const ay = (act.targetIt && act.targetIt.pyOff) ? (gy + act.targetIt.pyOff) : (p.y - 122);
          const cx = Math.max(camX + 54, Math.min(camX + w - 54, ax));
          const rad = 17;
          oc.save();
          // Dark riveted steel ring backdrop
          oc.fillStyle = 'rgba(7, 10, 16, 0.90)';
          oc.beginPath(); oc.arc(cx, ay, rad + 3, 0, Math.PI * 2); oc.fill();
          oc.strokeStyle = 'rgba(148, 163, 184, 0.28)';
          oc.lineWidth = 3.0;
          oc.beginPath(); oc.arc(cx, ay, rad, 0, Math.PI * 2); oc.stroke();
          // Crisp amber completion arc
          oc.strokeStyle = '#e69a42';
          oc.lineWidth = 3.2;
          oc.lineCap = 'round';
          oc.beginPath();
          oc.arc(cx, ay, rad, -Math.PI * 0.5, -Math.PI * 0.5 + frac * Math.PI * 2);
          oc.stroke();
          // Percentage / dot in center
          oc.font = '700 9.5px Consolas, monospace';
          oc.fillStyle = '#fef3c7';
          oc.textAlign = 'center';
          oc.textBaseline = 'middle';
          oc.fillText(Math.round(frac * 100) + '%', cx, ay + 0.5);
          // Crisp label pill below ring
          oc.font = '700 10.5px "Segoe UI", system-ui, sans-serif';
          oc.textBaseline = 'top';
          oc.shadowColor = 'rgba(0, 0, 0, 0.96)';
          oc.shadowBlur = 5;
          oc.fillStyle = '#fde68a';
          oc.fillText(act.label, cx, ay + rad + 8);
          oc.restore();
        } else if (p.reloading) {
          const frac = Math.max(0, Math.min(1, 1 - (p.reloadTimer / Math.max(0.1, p.reloadTotal))));
          const bx = p.x;
          const by = p.y - (p.crouching ? 110 : 146);
          const bw = 72;
          const bh = 4.5;
          oc.save();
          oc.fillStyle = 'rgba(7, 10, 16, 0.85)';
          oc.fillRect(bx - bw * 0.5, by, bw, bh);
          oc.fillStyle = '#cbd5e1';
          oc.fillRect(bx - bw * 0.5 + 1, by + 1, Math.max(0, (bw - 2) * frac), bh - 2);
          oc.restore();
        }
      }

      // Gritty comic-noir riveted steel [E] interaction tag on Desktop; pulsing amber diamond on Mobile
      // STRICTLY HIDDEN during active StoryDirector dialogues/choices & door transitions!
      const it = game.activeInteract;
      const inStoryNow = !!(global.StoryDirector && global.StoryDirector.active);
      const inDoorNow = !!(global.SceneManager && global.SceneManager.isTransitioning());
      if (it && !(p && p.actionTask) && !inStoryNow && !inDoorNow && game.running && !game.ended && !global.HudSys.isModalOpen()) {
        const ix = wd.getInteractableX(it);
        const py = gy + (it.pyOff || -88) + Math.sin(t * 3.2) * 1.4;
        oc.save();
        if (isTouch) {
          const cx = Math.max(camX + 36, Math.min(camX + w - 36, ix));
          const cy = Math.min(py, gy - 118);
          oc.fillStyle = '#d9822b';
          oc.strokeStyle = '#040508';
          oc.lineWidth = 2.2;
          oc.beginPath();
          oc.moveTo(cx, cy - 8); oc.lineTo(cx + 8, cy); oc.lineTo(cx, cy + 8); oc.lineTo(cx - 8, cy);
          oc.closePath();
          oc.fill(); oc.stroke();
        } else {
          oc.font = '700 11px "Segoe UI", system-ui, sans-serif';
          const textW = Math.ceil(oc.measureText(it.label).width);
          const leadW = 24;
          const padX = 9;
          const pillW = leadW + textW + padX * 2 + 8;
          const pillH = 26;
          const clampedX = Math.max(camX + pillW * 0.5 + 12, Math.min(camX + w - pillW * 0.5 - 12, ix));
          const px0 = Math.round(clampedX - pillW * 0.5);
          const py0 = Math.round(py - pillH * 0.5);

          // Heavy comic-noir dark iron plate with thick ink border (matches world art!)
          oc.fillStyle = 'rgba(13, 15, 20, 0.94)';
          oc.strokeStyle = '#040508';
          oc.lineWidth = 2.4;
          oc.fillRect(px0, py0, pillW, pillH);
          oc.strokeRect(px0, py0, pillW, pillH);

          // Subtle worn steel inner edge
          oc.strokeStyle = 'rgba(156, 163, 175, 0.24)';
          oc.lineWidth = 1;
          oc.strokeRect(px0 + 1.5, py0 + 1.5, pillW - 3, pillH - 3);

          // Warm amber left indicator strip
          oc.fillStyle = '#d9822b';
          oc.fillRect(px0 + 1.5, py0 + 1.5, 3, pillH - 3);

          // Stamped dark brass [E] keycap
          const kx = px0 + 8;
          const ky = py0 + 4;
          oc.fillStyle = '#201c17';
          oc.strokeStyle = '#040508';
          oc.lineWidth = 1.4;
          oc.fillRect(kx, ky, 18, 18);
          oc.strokeRect(kx, ky, 18, 18);
          oc.strokeStyle = 'rgba(214, 163, 84, 0.68)';
          oc.lineWidth = 0.9;
          oc.strokeRect(kx + 1, ky + 1, 16, 16);

          oc.font = '800 11px Consolas, monospace';
          oc.fillStyle = '#f3d7a3';
          oc.textAlign = 'center';
          oc.textBaseline = 'middle';
          oc.fillText('E', kx + 9, ky + 9.5);

          oc.font = '700 11px "Segoe UI", system-ui, sans-serif';
          oc.fillStyle = '#ede7da';
          oc.textAlign = 'left';
          oc.textBaseline = 'middle';
          oc.fillText(it.label, px0 + leadW + 9, py + 0.5);
        }
        oc.restore();
      }

      oc.restore(); // Back to Screen Space!

      // 2-Layer Slanted Wind-Driven Rain + Roadside Foreground Parallax (exterior only!)
      if (!wd.isInterior) {
      oc.save();
      oc.strokeStyle = 'rgba(176, 206, 248, 0.13)';
      oc.lineWidth = 0.85;
      oc.beginPath();
      for (let i = 0; i < this.rainDrops.length; i++) {
        const r = this.rainDrops[i];
        if (r.near) continue;
        oc.moveTo(r.x, r.y); oc.lineTo(r.x - r.len * 0.20, r.y + r.len);
      }
      oc.stroke();
      oc.strokeStyle = 'rgba(205, 226, 255, 0.22)';
      oc.lineWidth = 1.15;
      oc.beginPath();
      for (let i = 0; i < this.rainDrops.length; i++) {
        const r = this.rainDrops[i];
        if (!r.near) continue;
        oc.moveTo(r.x, r.y); oc.lineTo(r.x - r.len * 0.20, r.y + r.len);
      }
      oc.stroke();
      oc.restore();

      // FOREGROUND DEPTH PARALLAX LAYER (1.18x speed — subtle cinematic dark edge silhouettes like Inside!)
      oc.save();
      const fgShift = -(camX * 1.18);
      const fgItems = [
        { x: 420,  kind: 'bollard', h: 64 },
        { x: 1180, kind: 'cone',    h: 48 },
        { x: 1860, kind: 'bollard', h: 68 },
        { x: 2560, kind: 'debris',  h: 52 }
      ];
      for (let i = 0; i < fgItems.length; i++) {
        const fg = fgItems[i];
        const fx = fgShift + fg.x;
        if (fx < -120 || fx > w + 120) continue;
        oc.fillStyle = 'rgba(4, 6, 12, 0.86)';
        if (fg.kind === 'bollard') {
          oc.fillRect(fx - 8, h - fg.h, 16, fg.h + 10);
          oc.fillStyle = 'rgba(148, 163, 184, 0.16)';
          oc.fillRect(fx - 7, h - fg.h + 10, 14, 7);
        } else if (fg.kind === 'cone') {
          oc.beginPath();
          oc.moveTo(fx - 20, h + 4);
          oc.lineTo(fx - 5, h - fg.h);
          oc.lineTo(fx + 5, h - fg.h);
          oc.lineTo(fx + 20, h + 4);
          oc.closePath();
          oc.fill();
          oc.fillStyle = 'rgba(230, 154, 66, 0.18)';
          oc.fillRect(fx - 9, h - fg.h * 0.58, 18, 6);
        } else {
          oc.beginPath();
          oc.moveTo(fx - 34, h + 4);
          oc.lineTo(fx - 14, h - fg.h * 0.72);
          oc.lineTo(fx + 18, h - fg.h * 0.45);
          oc.lineTo(fx + 38, h + 4);
          oc.closePath();
          oc.fill();
        }
      }
      // Subtle top-corner dark wet pine silhouettes scrolling gently in foreground
      const bShift = -(camX * 1.12);
      oc.fillStyle = 'rgba(3, 6, 11, 0.72)';
      const bAnchors = [140, 1080, 2120];
      for (let i = 0; i < bAnchors.length; i++) {
        const bx = bShift + bAnchors[i];
        if (bx < -220 || bx > w + 220) continue;
        oc.beginPath();
        oc.moveTo(bx - 110, -4);
        oc.lineTo(bx - 42, 34);
        oc.lineTo(bx - 10, 18);
        oc.lineTo(bx + 36, 42);
        oc.lineTo(bx + 120, -4);
        oc.closePath();
        oc.fill();
      }
      oc.restore();
      }

      // Low-HP heartbeat danger pulse + smooth scene fade (static dark vignette moved to GPU CSS #vignette-layer!)
      const lowHpPulse = (p && p.hp <= 42 && !game.ended)
        ? ((1 - p.hp / 42) * (0.20 + 0.16 * Math.pow(Math.max(0, Math.sin(t * 4.4)), 2)))
        : 0;
      const redEdge = Math.max(lowHpPulse, p ? (p.hurtFlash * 0.46) : 0);
      if (redEdge > 0.02 && spr && spr.vigRed) {
        oc.globalAlpha = Math.min(0.60, redEdge);
        oc.drawImage(spr.vigRed, 0, 0, w, h);
        oc.globalAlpha = 1;
      }
      if (game.fadeAlpha > 0.01) {
        oc.fillStyle = 'rgba(3, 5, 10, ' + game.fadeAlpha.toFixed(3) + ')';
        oc.fillRect(0, 0, w, h);
      }
    }
  };

  global.WorldRender = WorldRender;
})(window);
