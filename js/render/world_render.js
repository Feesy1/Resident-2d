(function (global) {
  'use strict';

  // ============================================================================
  // UNIFIED WEBGL2 2.5D WORLD RENDERER — «ШОССЕ 41 • 02:17»
  // - 100% FULL-SCREEN interiors (ZERO 58% black-box margins!)
  // - Unified dynamic 2.5D Y-Sorting for ALL props, hero, Kira & infected
  // - Real GPU hand-inked Fallen Motorist prop (ZERO crude Canvas blob!)
  // - Flashlight GPU spotlight originates from exact held Maglite lens tip!
  // - Grounded wet-asphalt shadows + subtle reflection anchors characters to road
  // - Subpixel float coordinates -> liquid-smooth at 144-240Hz!
  // ============================================================================

  const VER = '?v=s26';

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
    victim:        './assets/slice/prop_fallen_victim.webp',
    victim_nrm:    './assets/slice/prop_fallen_victim_nrm.webp',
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
    glTex: {},
    glMeta: {},
    meshes: {},
    bloodMeshes: [],
    ready: false,
    _sprites: null,
    _sharedQuad: null,
    _interiorLazyProm: null,
    _maxRainSplashes: 20,

    rainDrops: [],
    rainSplashes: [],
    fogWisps: [],
    flareSmoke: [],
    hoodSteam: [],
    lightningTimer: 13.0,
    lightningAlpha: 0,
    thunderPending: 0,

    preloadAll(onProgress) {
      const T = global.THREE;
      const glKeys = Object.keys(GL_TEX_PATHS);
      const total = glKeys.length;
      let done = 0;
      const tick = () => { done++; if (onProgress) onProgress(done / total); };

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
      return Promise.all(glProms).then(() => {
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
      this._makeWorldMesh('roadB',        'road_b',    'road_b_nrm',    'road_b_ems',    11,  1.05);
      this._makeWorldMesh('cruiserO',     'cruiser_o', 'cruiser_o_nrm', 'cruiser_o_ems', 55,  1.10);
      this._makeWorldMesh('kppBooth',     'kpp_booth', 'kpp_booth_nrm', 'kpp_booth_ems', 60,  0.70);
      this._makeWorldMesh('sedan',        'sedan',     'sedan_nrm',     'sedan_ems',     65,  1.00);
      this._makeWorldMesh('fallenVictim', 'victim',    'victim_nrm',    null,            70,  0.55);
      this._makeWorldMesh('gate',         'gate',      'gate_nrm',      'gate_ems',      75,  1.02);
      this._makeWorldMesh('roadFlare',    'flare',     'flare_nrm',     'flare_ems',     80,  0.95);
      this._makeWorldMesh('safeKpp',      'safe_kpp',  'safe_kpp_nrm',  'safe_kpp_ems',  12,  0.40);
      this._makeWorldMesh('azsYard',      'azs_yard',  'azs_yard_nrm',  'azs_yard_ems',  12,  1.00);
      this._makeWorldMesh('azsShop',      'azs_shop',  'azs_shop_nrm',  'azs_shop_ems',  12,  0.40);
      this._makeWorldMesh('azsBack',      'azs_back',  'azs_back_nrm',  'azs_back_ems',  12,  0.52);
      this._makeWorldMesh('npcKira',      'npc_kira',  'npc_kira_nrm',  null,            1180, 0.25);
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

      this._makeBackdropMesh('sky0',  'sky_city',  1, true,  0.0);
      this._makeBackdropMesh('sky1',  'sky_city',  1, true,  0.0);
      this._makeBackdropMesh('pine0', 'mid_pines', 3, false, 0.0);
      this._makeBackdropMesh('pine1', 'mid_pines', 3, false, 0.0);
      this._makeBackdropMesh('pine2', 'mid_pines', 3, false, 0.0);

      this._makeWorldMesh('roadA',    'road_a',   'road_a_nrm',   'road_a_ems',  10, 1.05);
      this._makeWorldMesh('cruiser',  'cruiser',  'cruiser_nrm',  'cruiser_ems', 55, 1.10);
      this._makeWorldMesh('sawhorse', 'sawhorse', 'sawhorse_nrm', null,          52, 0.85);
      this._makeWorldMesh('barrier',  'barrier',  'barrier_nrm',  null,          56, 0.80);
      this._buildDeferredWorldMeshes();

      this.bloodMeshes = [];
      for (let i = 0; i < 24; i++) {
        const mat = sp.createWorldMaterial(this.glTex.blood_0, null, null, 1.2);
        const m = new T.Mesh(this._sharedQuad, mat);
        m.frustumCulled = false;
        m.renderOrder = 500 + i;
        m.visible = false;
        sp.scene.add(m);
        this.bloodMeshes.push(m);
      }
    },

    _placeQuad(mesh, worldCenterX, worldBottomY, drawW, drawH, camX, viewH, flipX, viewW) {
      const sx = worldCenterX - camX;
      if (viewW && (sx + drawW * 0.5 < -40 || sx - drawW * 0.5 > viewW + 40)) {
        mesh.visible = false;
        return;
      }
      const sy = (viewH - worldBottomY) + drawH * 0.5;
      mesh.position.set(sx, sy, 0);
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
        fog: makeRadial(64, 64, [
          [0, 'rgba(148, 175, 206, 1)'],
          [0.60, 'rgba(148, 175, 206, 0.34)'],
          [1, 'rgba(148, 175, 206, 0)']
        ]),
        steam: makeRadial(64, 64, [
          [0, 'rgba(186, 204, 226, 1)'],
          [1, 'rgba(186, 204, 226, 0)']
        ]),
        flareSmoke: makeRadial(64, 64, [
          [0, 'rgba(248, 113, 113, 0.72)'],
          [0.55, 'rgba(110, 38, 44, 0.46)'],
          [1, 'rgba(20, 12, 16, 0)']
        ]),
        shadow: makeRadial(64, 32, [
          [0, 'rgba(2, 4, 9, 1)'],
          [0.64, 'rgba(2, 4, 9, 0.48)'],
          [1, 'rgba(2, 4, 9, 0)']
        ]),
        wetRefl: makeRadial(48, 64, [
          [0, 'rgba(4, 7, 13, 0.55)'],
          [0.65, 'rgba(4, 7, 13, 0.22)'],
          [1, 'rgba(4, 7, 13, 0)']
        ]),
        vigRed: makeVig(0.24, 0.65, 'rgba(153, 27, 27, 1.0)')
      };
    },

    _initAtmosphere() {
      this._buildSpriteCaches();
      const lite = !!(global.StageWebGL && global.StageWebGL.isSoftwareGPU);
      this._maxRainSplashes = lite ? 12 : 22;

      const rainCount = lite ? 68 : 108;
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
      const fogCount = lite ? 5 : 7;
      this.fogWisps = [];
      for (let i = 0; i < fogCount; i++) {
        this.fogWisps.push({
          x: Math.random() * 2800,
          y: 0.68 + Math.random() * 0.22,
          w: 240 + Math.random() * 240,
          h: 34 + Math.random() * 30,
          spd: 11 + Math.random() * 15,
          alpha: 0.045 + Math.random() * 0.035
        });
      }
      const flareCount = lite ? 6 : 8;
      this.flareSmoke = [];
      for (let i = 0; i < flareCount; i++) {
        this.flareSmoke.push({ u: i / flareCount, drift: (Math.random() - 0.3) * 24, r: 8 + Math.random() * 11 });
      }
      const steamCount = lite ? 4 : 5;
      this.hoodSteam = [];
      for (let i = 0; i < steamCount; i++) {
        this.hoodSteam.push({ u: i / steamCount, drift: (Math.random() - 0.5) * 18, r: 9 + Math.random() * 13 });
      }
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
      if (!wd.isInterior && this.rainSplashes.length < this._maxRainSplashes && Math.random() < dt * 20) {
        this.rainSplashes.push({
          x: game.cameraX + Math.random() * vw,
          y: wd.walkYMin + Math.random() * Math.max(24, wh - wd.walkYMin - 8),
          t: 0, dur: 0.36 + Math.random() * 0.18, maxR: 7 + Math.random() * 8
        });
      }
      for (let i = this.rainSplashes.length - 1; i >= 0; i--) {
        const s = this.rainSplashes[i];
        s.t += dt;
        if (s.t >= s.dur) this.rainSplashes.splice(i, 1);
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
        this.lightningTimer = 18 + Math.random() * 15;
        this.lightningAlpha = 0.80;
        this.thunderPending = 0.55;
      }
      if (this.lightningAlpha > 0) this.lightningAlpha = Math.max(0, this.lightningAlpha - dt * 3.2);
      if (this.thunderPending > 0) {
        this.thunderPending -= dt;
        if (this.thunderPending <= 0 && global.AudioSys) global.AudioSys.playThunder();
      }
    },

    _applyHeroFlashlightLight(sp, p, wd, maxRange) {
      if (!p || !p.flashlightOn) return;
      const fl = sp.lastHeroFlashlight;
      // During ground struggle, cast beam from dropped flashlight on asphalt toward the struggle!
      if (p.strugglePose) {
        sp.setLight(6, p.x - 16, p.y - 10, 420, 44, 0.94, 0.96, 1.0, 1.45, 0.97, -0.22, 0.90, 0.72, 0.24, 0.0, 10.0);
        return;
      }
      if (!fl || !fl.active || fl.gain <= 0.02) return;
      const sc = wd.getScaleAtY(p.y);
      sp.setLight(
        6,
        fl.worldX, fl.worldY,
        (maxRange || 540) * Math.max(0.75, Math.min(1.25, sc)),
        70,
        0.94, 0.96, 1.0,
        1.48 * fl.gain,
        Math.cos(fl.aimRad), Math.sin(fl.aimRad),
        0.945, 0.82,
        0.22 * fl.gain, 0.0, 14.0
      );
    },

    syncWebGLWorldAndLights(game) {
      const sp = global.StageWebGL;
      const wd = global.WorldData;
      const p = game.player;
      if (!sp || !sp.ready || !this.ready || !wd) return;

      const w = game.viewW || 1280;
      const h = game.worldH || 720;
      const camX = game.cameraX;
      const t = game.time || 0;

      const sceneSpecific = ['safeKpp', 'azsYard', 'azsShop', 'azsBack', 'npcKira', 'fallenVictim'];
      for (let i = 0; i < sceneSpecific.length; i++) {
        if (this.meshes[sceneSpecific[i]]) this.meshes[sceneSpecific[i]].visible = false;
      }

      // ----------------------------------------------------------------------
      // 100% FULL-SCREEN INTERIOR RENDERING (ZERO BLACK CUTAWAY MARGINS!)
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
        const r = wd.getInteriorRect(); // Full-screen 0..panelW, 0..h!
        const lampPulse = 0.95 + Math.sin(t * 2.1) * 0.03 + Math.sin(t * 6.3) * 0.015;

        if (wd.sceneId === 'azs_shop') {
          if (sp.sharedUniforms) sp.sharedUniforms.uAmbient.value.set(0.21, 0.22, 0.25);
          const fluoFlk = Math.sin(t * 17) * Math.sin(t * 4.3) > 0.78 ? 0.52 : 0.92;
          sp.setLight(0, wd.wx(0, 0.72), h * 0.62, 520, 100, 1.0, 0.74, 0.36, 1.32 * lampPulse, 0, 1, 0, -2, 0.16, 12.0, 2.0);
          sp.setLight(1, wd.wx(0, 0.13), h * 0.31, 320, 82, 0.24, 0.92, 0.56, 0.72, 0, 1, 0, -2, 0.14, 10.0, 1.5);
          sp.setLight(2, wd.wx(0, 0.50), h * 0.14, 640, 115, 0.76, 0.88, 0.96, 0.58 * fluoFlk, 0, 1, 0, -2, 0.12, 12.0, 1.5);
          sp.setLight(3, wd.wx(0, 0.44), h * 0.40, 380, 90, 1.0, 0.48, 0.18, 0.46 * (0.86 + Math.sin(t * 4.1) * 0.14), 0, 1, 0, -2, 0.14, 10.0, 1.0);
          const mShop = this.meshes.azsShop;
          if (mShop) {
            this._placeQuad(mShop, r.w * 0.5, r.h, r.w, r.h, camX, h, false, w);
            mShop.material.uniforms.uEmsColR.value.set(1.15 * lampPulse, 0.80 * lampPulse, 0.38 * lampPulse);
            mShop.material.uniforms.uEmsColG.value.set(0.18, 0.78, 0.42);
          }
          const mKira = this.meshes.npcKira;
          const kiraMoved = !!(wd.choices && wd.choices.saved_kira === 'saved');
          if (mKira && !kiraMoved) {
            const km = this.glMeta.npc_kira || { w: 190, h: 440 };
            const kiraY = h * 0.872;
            const kSc = wd.getScaleAtY(kiraY);
            const kh = 166 * kSc;
            const kw = kh * (km.w / km.h);
            const bob = Math.sin(t * 2.1) * 1.1;
            this._placeQuad(mKira, wd.wx(0, 0.655), kiraY + 2 + bob, kw, kh, camX, h, false, w);
            mKira.renderOrder = wd.getDepthOrder(kiraY);
          }
        } else if (wd.sceneId === 'azs_backroom') {
          const genOn = !!wd.azsGeneratorOn;
          if (sp.sharedUniforms) {
            if (genOn) sp.sharedUniforms.uAmbient.value.set(0.22, 0.22, 0.24);
            else sp.sharedUniforms.uAmbient.value.set(0.065, 0.075, 0.095);
          }
          sp.setLight(0, wd.wx(0, 0.375), h * 0.38, genOn ? 680 : 320, 92, 1.0, 0.78, 0.42, (genOn ? 1.48 : 0.72) * lampPulse, 0, 1, 0, -2, 0.16, 12.0, 2.0);
          sp.setLight(1, wd.wx(0, 0.165), h * 0.39, 250, 74, 0.24, 0.92, 0.54, 0.48, 0, 1, 0, -2, 0.14, 10.0, 1.2);
          const ledBlink = genOn ? 1.0 : (Math.sin(t * 4.5) > -0.2 ? 0.78 : 0.22);
          sp.setLight(2, wd.wx(0, 0.555), h * 0.50, genOn ? 500 : 190, 72, genOn ? 0.95 : 1.0, genOn ? 0.80 : 0.20, genOn ? 0.45 : 0.18, (genOn ? 1.05 : 0.42) * ledBlink, 0, 1, 0, -2, 0.14, 8.0, 1.2);
          const mBack = this.meshes.azsBack;
          if (mBack) {
            this._placeQuad(mBack, r.w * 0.5, r.h, r.w, r.h, camX, h, false, w);
            mBack.material.uniforms.uEmsColR.value.set((genOn ? 1.35 : 0.88) * lampPulse, (genOn ? 0.95 : 0.56) * lampPulse, 0.32 * lampPulse);
            mBack.material.uniforms.uEmsColG.value.set(0.18, 0.76, 0.42);
          }
        } else {
          // Safe Room KPP-41 — 100% FULL-SCREEN!
          if (sp.sharedUniforms) sp.sharedUniforms.uAmbient.value.set(0.24, 0.23, 0.25);
          sp.setLight(0, wd.wx(0, 0.440), h * 0.545, 580, 105, 1.0, 0.72, 0.34, 1.40 * lampPulse, 0, 1, 0, -2, 0.16, 12.0, 2.0);
          sp.setLight(1, wd.wx(0, 0.202), h * 0.275, 320, 80, 0.26, 0.90, 0.54, 0.68, 0, 1, 0, -2, 0.14, 10.0, 1.5);
          sp.setLight(2, wd.wx(0, 0.575), h * 0.415, 420, 90, 0.40, 0.62, 0.96, 0.62, 0, 1, 0, -2, 0.14, 10.0, 1.5);
          sp.setLight(3, wd.wx(0, 0.625), h * 0.495, 290, 72, 1.0, 0.48, 0.18, 0.34 * (0.85 + Math.sin(t * 3.8) * 0.15), 0, 1, 0, -2, 0.12, 8.0, 1.0);
          const mSafe = this.meshes.safeKpp;
          if (mSafe) {
            this._placeQuad(mSafe, r.w * 0.5, r.h, r.w, r.h, camX, h, false, w);
            mSafe.material.uniforms.uEmsColR.value.set(1.18 * lampPulse, 0.84 * lampPulse, 0.38 * lampPulse);
            mSafe.material.uniforms.uEmsColG.value.set(0.18, 0.76, 0.40);
          }
          const mKira = this.meshes.npcKira;
          if (mKira && wd.choices && wd.choices.saved_kira === 'saved') {
            const km = this.glMeta.npc_kira || { w: 190, h: 440 };
            const kiraY = h * 0.835;
            const kSc = wd.getScaleAtY(kiraY);
            const kh = 166 * kSc;
            const kw = kh * (km.w / km.h);
            const bob = Math.sin(t * 2.0) * 1.0;
            this._placeQuad(mKira, wd.wx(0, 0.320), kiraY + 2 + bob, kw, kh, camX, h, true, w);
            mKira.renderOrder = wd.getDepthOrder(kiraY);
          }
        }

        const thrownFl = global.VfxSys && global.VfxSys.getBrightestFlare ? global.VfxSys.getBrightestFlare() : null;
        if (thrownFl) {
          const ff = 0.85 + Math.sin(t * 22.0) * 0.10 + Math.sin(t * 37.0) * 0.05;
          sp.setLight(5, thrownFl.x, thrownFl.y - 6, 420, 72, 1.0, 0.22, 0.16, 1.75 * ff, 0, 1, 0, -2, 0.26, 14.0, 1.0);
        }
        this._applyHeroFlashlightLight(sp, p, wd, 520);
        if (p && p.muzzleFlash > 0) {
          const muz = sp.lastHeroMuzzle;
          const mx = muz ? muz.worldX : (p.x + p.facing * 42);
          const my = muz ? muz.worldY : (p.y - 96);
          const mf = Math.min(1, p.muzzleFlash * 14);
          sp.setLight(7, mx, my, 460, 85, 1.0, 0.76, 0.34, 2.0 * mf, 0, 1, 0, -2, 0.28, 16.0, 1.0);
        }

        this._syncBloodPools(camX, h, w);
        return;
      }

      // ----------------------------------------------------------------------
      // EXTERIOR LOCATION 2: «АЗС 24 • ДВОР» (Full 2.5D walkable depth!)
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
        const signPulse = 0.93 + Math.sin(t * 2.5) * 0.04 + (Math.sin(t * 29) > 0.89 ? -0.15 : 0);
        const firePulse = 0.88 + Math.sin(t * 5.4) * 0.08 + Math.sin(t * 13.0) * 0.04;
        const sirenAmb = Math.sin(t * 6.5) > 0;
        sp.setLight(0, wd.wx(0, 0.34), h * 0.36, 540, 105, 1.0, 0.56, 0.30, 1.24 * signPulse, 0, 1, 0, -2, 0.18, 14.0, 2.0);
        sp.setLight(1, wd.wx(0, 0.64), h * 0.50, 480, 96, 1.0, 0.72, 0.38, 1.28, 0, 1, 0, -2, 0.18, 14.0, 2.0);
        sp.setLight(2, wd.wx(0, 0.435), h * 0.57, 360, 80, sirenAmb ? 1.0 : 0.25, sirenAmb ? 0.62 : 0.56, sirenAmb ? 0.18 : 1.0, 1.05, 0, 1, 0, -2, 0.20, 12.0, 1.2);
        sp.setLight(3, wd.wx(0, 0.92), h * 0.52, 520, 92, 1.0, 0.42, 0.14, 1.38 * firePulse, 0, 1, 0, -2, 0.20, 14.0, 1.5);
        const thrownAzs = global.VfxSys && global.VfxSys.getBrightestFlare ? global.VfxSys.getBrightestFlare() : null;
        if (thrownAzs) {
          const ff = 0.85 + Math.sin(t * 21.0) * 0.10;
          sp.setLight(5, thrownAzs.x, thrownAzs.y - 6, 400, 65, 1.0, 0.20, 0.14, 1.85 * ff, 0, 1, 0, -2, 0.28, 14.0, 1.0);
        }
        this._applyHeroFlashlightLight(sp, p, wd, 540);
        if (p && p.muzzleFlash > 0) {
          const muz = sp.lastHeroMuzzle;
          const mx = muz ? muz.worldX : (p.x + p.facing * 42);
          const my = muz ? muz.worldY : (p.y - 96);
          const mf = Math.min(1, p.muzzleFlash * 14);
          sp.setLight(7, mx, my, 440, 82, 1.0, 0.76, 0.34, 2.2 * mf, 0, 1, 0, -2, 0.30, 14.0, 1.0);
        }

        const mYard = this.meshes.azsYard;
        if (mYard) {
          this._placeQuad(mYard, wd.panelW * 0.5, h, wd.panelW, h, camX, h, false, w);
          mYard.material.uniforms.uEmsColR.value.set(1.22 * signPulse, 0.78 * signPulse, 0.36 * signPulse);
          mYard.material.uniforms.uEmsColG.value.set(sirenAmb ? 1.25 : 0.28, sirenAmb ? 0.82 : 0.68, sirenAmb ? 0.24 : 1.40);
        }
        this._syncBloodPools(camX, h, w);
        return;
      }

      // ----------------------------------------------------------------------
      // EXTERIOR LOCATION 1: «ШОССЕ 41» — GPU PARALLAX SKY + PINES + 2.5D PROPS
      // ----------------------------------------------------------------------
      const skyMeta = this.glMeta.sky_city || { w: 1280, h: 720 };
      const skyTileW = h * (16 / 9) * 1.18;
      const skyDrawH = Math.max(h + 40, skyTileW / (skyMeta.w / Math.max(1, skyMeta.h)));
      const skyShift = -(camX * 0.14); // Subpixel float — ZERO 1px judder!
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
      const pOff = -(camX * 0.42); // Subpixel float!
      const firstPine = Math.floor(-pOff / pw) - 1;
      let pSlot = 0;
      for (let ti = firstPine; ti <= firstPine + 3 && pSlot < pineMeshes.length; ti++) {
        const tx = pOff + ti * pw;
        if (tx + pw < -40 || tx > w + 40) continue;
        const pm = pineMeshes[pSlot++];
        if (!pm) continue;
        pm.position.set(tx + pw * 0.5, h * 0.5 - 42, 0);
        pm.scale.set(pw + 1, h, 1);
        pm.material.uniforms.uFlipX.value = (Math.abs(ti) % 2 === 1) ? -1.0 : 1.0;
        pm.visible = true;
      }

      // ---- 8 UNIFIED REAL GPU LIGHTS ----
      sp.clearLights();
      if (sp.sharedUniforms) {
        sp.sharedUniforms.uAmbient.value.set(0.11, 0.14, 0.22);
      }

      const lp0 = wd.streetlamps[0];
      const lp1 = wd.streetlamps[1];
      const lp3 = wd.streetlamps[3];
      const p0 = wd.getLampPower(lp0, t);
      const p1 = wd.getLampPower(lp1, t);
      const p3 = wd.getLampPower(lp3, t);

      sp.setLight(0, lp0.x, lp0.y + 4, lp0.rad, 110, lp0.rgb[0], lp0.rgb[1], lp0.rgb[2], lp0.intensity * p0, 0, 1, 0.72, 0.22, 0.16, 16.0, 5.2);
      sp.setLight(1, lp1.x, lp1.y + 4, lp1.rad, 110, lp1.rgb[0], lp1.rgb[1], lp1.rgb[2], lp1.intensity * p1, 0, 1, 0.72, 0.22, 0.16, 16.0, 5.2);
      sp.setLight(2, lp3.x, lp3.y + 4, lp3.rad, 110, lp3.rgb[0], lp3.rgb[1], lp3.rgb[2], lp3.intensity * p3, 0, 1, 0.72, 0.24, 0.15, 15.0, 5.5);

      const crY = h * 0.872; // 628px — Cruiser parked along curb
      const pcX = wd.wx(0, 0.195) + (game.cutsceneCruiserOffsetX || 0);
      const crH = h * 0.285;
      const crMeta = this.glMeta.cruiser || { w: 640, h: 361 };
      const crW = crH * (crMeta.w / crMeta.h);
      const redPhase = Math.sin(t * 7.2) > 0;
      const sirX = pcX + (redPhase ? -crW * 0.06 : -crW * 0.01);
      const sirY = crY - crH * 0.92;
      sp.setLight(3, sirX, sirY, 540, 88, redPhase ? 1.0 : 0.18, redPhase ? 0.16 : 0.52, redPhase ? 0.16 : 1.0, 1.45, 0, 1, 0, -2, 0.22, 14.0, 1.0);

      const hlX = pcX + crW * 0.452;
      const hlY = crY - crH * 0.420;
      sp.setLight(4, hlX, hlY, 440, 82, 1.0, 0.90, 0.68, 1.18, 0.96, 0.26, 0.92, 0.56, 0.18, 12.0, 12.0);

      const flareX = wd.wx(1, 0.515);
      const flareY = h * 0.896; // 645px
      const flk = 0.86 + Math.sin(t * 19.0) * 0.09 + Math.sin(t * 35.0) * 0.05;
      const thrownHw = global.VfxSys && global.VfxSys.getBrightestFlare ? global.VfxSys.getBrightestFlare() : null;
      if (thrownHw) {
        sp.setLight(5, thrownHw.x, thrownHw.y - 6, 400, 64, 1.0, 0.20, 0.14, 1.85 * flk, 0, 1, 0, -2, 0.28, 14.0, 1.0);
      } else {
        sp.setLight(5, flareX - 16, flareY - 2, 360, 58, 1.0, 0.20, 0.14, 1.75 * flk, 0, 1, 0, -2, 0.26, 14.0, 1.0);
      }

      this._applyHeroFlashlightLight(sp, p, wd, 560);

      if (p && p.muzzleFlash > 0) {
        const muz = sp.lastHeroMuzzle;
        const mx = muz ? muz.worldX : (p.x + p.facing * 42);
        const my = muz ? muz.worldY : (p.y - 96);
        const mf = Math.min(1, p.muzzleFlash * 14);
        sp.setLight(7, mx, my, 420, 80, 1.0, 0.76, 0.34, 2.2 * mf, 0, 1, 0, -2, 0.30, 14.0, 1.0);
      } else {
        const kppX = wd.wx(1, 0.680);
        const pulse = 0.95 + 0.05 * Math.sin(t * 2.4);
        sp.setLight(7, kppX, h * 0.835 - 145, 340, 75, 1.0, 0.80, 0.48, 0.82 * pulse, 0, 1, 0, -2, 0.12, 10.0, 1.0);
      }

      // ---- ROAD PANELS ----
      const roadA = this.meshes.roadA;
      const roadB = this.meshes.roadB;
      if (roadA) {
        this._placeQuad(roadA, wd.panelW * 0.5, h, wd.panelW, h, camX, h, false, w);
        if (roadA.visible) {
          roadA.material.uniforms.uEmsColR.value.set(1.20 * p0, 0.88 * p0, 0.44 * p0);
          roadA.material.uniforms.uEmsColG.value.set(1.16 * p1, 0.82 * p1, 0.40 * p1);
        }
      }
      if (roadB) {
        this._placeQuad(roadB, wd.panelW * 1.5, h, wd.panelW, h, camX, h, false, w);
        if (roadB.visible) {
          roadB.material.uniforms.uEmsColR.value.set(1.05 * p3, 1.18 * p3, 1.32 * p3);
        }
      }

      // ---- DYNAMICALLY Y-SORTED 2.5D WORLD PROPS ----
      // Patrol Cruiser (y = 628 -> walk behind at y < 628, in front at y > 628!)
      const mCr = this.meshes.cruiser;
      const mCrO = this.meshes.cruiserO;
      const useOpen = !!(wd.cruiserTrunkOpen && mCrO);
      if (mCr) mCr.visible = false;
      if (mCrO) mCrO.visible = false;
      const activeCr = useOpen ? mCrO : mCr;
      if (activeCr) {
        const meta = useOpen ? (this.glMeta.cruiser_o || crMeta) : crMeta;
        const dw = crH * (meta.w / meta.h);
        const cx = (pcX + crW * 0.5) - dw * 0.5;
        this._placeQuad(activeCr, cx, crY, dw, crH, camX, h, false, w);
        if (activeCr.visible) {
          activeCr.renderOrder = wd.getDepthOrder(crY);
          activeCr.material.uniforms.uEmsColR.value.set(redPhase ? 1.40 : 0.16, redPhase ? 0.16 : 0.02, redPhase ? 0.14 : 0.02);
          activeCr.material.uniforms.uEmsColB.value.set(!redPhase ? 0.18 : 0.02, !redPhase ? 0.52 : 0.06, !redPhase ? 1.48 : 0.14);
          activeCr.material.uniforms.uEmsColG.value.set(1.25, 1.06, 0.72);
        }
      }

      // Crashed Red Sedan (y = 632)
      const sedX = wd.wx(1, 0.255);
      const sedY = h * 0.878;
      const mSed = this.meshes.sedan;
      if (mSed) {
        const sMeta = this.glMeta.sedan || { w: 640, h: 298 };
        const sh = h * 0.268;
        const sw = sh * (sMeta.w / sMeta.h);
        this._placeQuad(mSed, sedX, sedY, sw, sh, camX, h, false, w);
        if (mSed.visible) {
          mSed.renderOrder = wd.getDepthOrder(sedY);
          mSed.material.uniforms.uEmsColG.value.set(0.0, 0.0, 0.0);
        }
      }

      // Real GPU Hand-Inked Fallen Motorist lying on open wet asphalt just past the Red Sedan's hood!
      const mVic = this.meshes.fallenVictim;
      if (mVic) {
        const vm = this.glMeta.victim || { w: 520, h: 128 };
        const vw = 156;
        const vh = vw * (vm.h / vm.w);
        const vicX = wd.wx(1, 0.468);
        const vicY = h * 0.904;
        this._placeQuad(mVic, vicX, vicY, vw, vh, camX, h, false, w);
        mVic.renderOrder = wd.getDepthOrder(vicY - 12);
      }

      // Concrete Jersey Barrier + Police Sawhorse
      const barX = wd.wx(0, 0.930);
      const mSaw = this.meshes.sawhorse;
      if (mSaw) {
        const sm = this.glMeta.sawhorse || { w: 420, h: 312 };
        const sh = h * 0.125;
        const sw = sh * (sm.w / sm.h);
        const sawY = h * 0.864;
        this._placeQuad(mSaw, barX + 58, sawY, sw, sh, camX, h, false, w);
        mSaw.renderOrder = wd.getDepthOrder(sawY);
      }
      const mBar = this.meshes.barrier;
      if (mBar) {
        const bm = this.glMeta.barrier || { w: 480, h: 136 };
        const bh = h * 0.102;
        const bw = bh * (bm.w / bm.h);
        const barY = h * 0.888;
        this._placeQuad(mBar, barX, barY, bw, bh, camX, h, false, w);
        mBar.renderOrder = wd.getDepthOrder(barY);
      }

      // Standalone Concrete Guardhouse «КПП-41» flush on back sidewalk (y = 600 -> Alex walks RIGHT UP to door!)
      const mBooth = this.meshes.kppBooth;
      if (mBooth) {
        const bm = this.glMeta.kpp_booth || { w: 640, h: 428 };
        const bh = h * 0.435;
        const bw = bh * (bm.w / bm.h);
        const boothY = h * 0.833;
        this._placeQuad(mBooth, wd.wx(1, 0.696), boothY, bw, bh, camX, h, false, w);
        if (mBooth.visible) {
          mBooth.renderOrder = wd.getDepthOrder(boothY - 6);
          const bPulse = 0.95 + Math.sin(t * 2.1) * 0.03;
          mBooth.material.uniforms.uEmsColR.value.set(1.18 * bPulse, 0.84 * bPulse, 0.42 * bPulse);
          mBooth.material.uniforms.uEmsColG.value.set(0.18, 1.05, 0.48);
        }
      }

      // Locked Quarantine Checkpoint Steel Gate (restrained realistic LED — ZERO blinding red blob!)
      const mGate = this.meshes.gate;
      if (mGate) {
        const gMeta = this.glMeta.gate || { w: 472, h: 384 };
        const gh = h * 0.258;
        const gw = gh * (gMeta.w / gMeta.h);
        const gx = wd.wx(1, 0.942);
        const gateY = h * 0.874;
        this._placeQuad(mGate, gx, gateY, gw, gh, camX, h, false, w);
        if (mGate.visible) {
          mGate.renderOrder = wd.getDepthOrder(gateY);
          if (wd.gateUnlocked) {
            mGate.material.uniforms.uEmsColR.value.set(0.14, 0.92, 0.36);
          } else {
            const blink = Math.sin(t * 3.8) > -0.15 ? 0.90 : 0.22;
            mGate.material.uniforms.uEmsColR.value.set(0.95 * blink, 0.12 * blink, 0.10 * blink);
          }
        }
      }

      // Burning Emergency Road Flare
      const mFl = this.meshes.roadFlare;
      if (mFl) {
        const fm = this.glMeta.flare || { w: 321, h: 159 };
        const fh = 19;
        const fw = fh * (fm.w / fm.h);
        this._placeQuad(mFl, flareX, flareY, fw, fh, camX, h, false, w);
        if (mFl.visible) {
          mFl.renderOrder = wd.getDepthOrder(flareY);
          mFl.material.uniforms.uEmsColR.value.set(1.65 * flk, 0.56 * flk, 0.44 * flk);
        }
      }

      this._syncBloodPools(camX, h, w);
    },

    _syncBloodPools(camX, h, w) {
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
          bm.renderOrder = 500 + i;
          this._placeQuad(bm, b.x, b.y + hDraw * 0.45, wDraw, hDraw, camX, h, b.flipX, w);
        } else {
          bm.visible = false;
        }
      }
    },

    // ========================================================================
    // OVERLAY FX PASS (#fx-canvas — Rain, Grounding Shadows, Smoke, Tracers)
    // All text prompts & progress bars moved to razor-sharp native DOM!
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

      oc.clearRect(0, 0, w, h);

      oc.save();
      oc.translate(-camX + game.shakeX, -camY + game.shakeY);

      const spr = this._sprites;
      if (!wd.isInterior && wd.sceneId === 'highway_41') {
        const sedX = wd.wx(1, 0.255);
        const sedY = (game.worldH || 720) * 0.878;
        if (spr && sedX + 200 >= camL && sedX - 200 <= camR) {
          const hoodX = sedX + 124;
          const hoodY = sedY - 106;
          for (let i = 0; i < this.hoodSteam.length; i++) {
            const st = this.hoodSteam[i];
            const sx = hoodX + st.drift * st.u + Math.sin(t * 1.8 + i) * 5;
            const sy = hoodY - st.u * 58;
            const rr = st.r * (0.6 + st.u * 1.4);
            oc.globalAlpha = Math.sin(st.u * Math.PI) * 0.14;
            oc.drawImage(spr.steam, sx - rr, sy - rr, rr * 2, rr * 2);
          }
          oc.globalAlpha = 1;
        }

        const flareX = wd.wx(1, 0.515);
        const flareY = (game.worldH || 720) * 0.896;
        if (spr && flareX + 180 >= camL && flareX - 180 <= camR) {
          const tipX = flareX - 16;
          const tipY = flareY - 4;
          for (let i = 0; i < this.flareSmoke.length; i++) {
            const fs = this.flareSmoke[i];
            const sx = tipX + fs.drift * fs.u - fs.u * 16 + Math.sin(t * 3.1 + i) * 5;
            const sy = tipY - fs.u * 74;
            const rr = fs.r * (0.55 + fs.u * 1.6);
            oc.globalAlpha = Math.sin(fs.u * Math.PI) * 0.20;
            oc.drawImage(spr.flareSmoke, sx - rr, sy - rr, rr * 2, rr * 2);
          }
          oc.globalAlpha = 1;
        }
      }

      // Wet asphalt puddle splash ripples
      if (!wd.isInterior) {
        oc.save();
        oc.lineWidth = 1.0;
        for (let i = 0; i < this.rainSplashes.length; i++) {
          const s = this.rainSplashes[i];
          if (s.x < camL || s.x > camR) continue;
          const u = s.t / s.dur;
          const rr = 2 + u * s.maxR;
          oc.strokeStyle = 'rgba(186, 214, 255, ' + ((1 - u) * 0.22).toFixed(3) + ')';
          oc.beginPath(); oc.ellipse(s.x, s.y, rr, rr * 0.24, 0, 0, Math.PI * 2); oc.stroke();
        }
        oc.restore();
      }

      // Grounded Contact Shadows + Subtle Wet Asphalt Reflection (anchors characters into road!)
      if (spr && spr.shadow) {
        const drawGroundedShadow = (ex, ey, sc, rxBase, isDead, jumpFrac) => {
          const rx = rxBase * sc * (1 - jumpFrac * 0.35);
          const ry = (isDead ? 8.5 : 6.5) * sc * (1 - jumpFrac * 0.35);
          oc.globalAlpha = (isDead ? 0.56 : 0.78) * (1 - jumpFrac * 0.45);
          oc.drawImage(spr.shadow, ex - rx, ey + 2 - ry, rx * 2, ry * 2);
          if (!wd.isInterior && !isDead && spr.wetRefl) {
            oc.globalAlpha = 0.28 * (1 - jumpFrac * 0.6);
            oc.drawImage(spr.wetRefl, ex - rx * 0.72, ey + 2, rx * 1.44, 34 * sc);
          }
        };

        if (p && !game.cutsceneHideHero) {
          const pSc = wd.getScaleAtY(p.y);
          drawGroundedShadow(p.x, p.y, pSc, p.crouching ? 29 : 25, false, 0);
        }
        if (this.meshes.npcKira && this.meshes.npcKira.visible) {
          const kx = wd.sceneId === 'kpp_safe_room' ? wd.wx(0, 0.320) : wd.wx(0, 0.655);
          const ky = wd.sceneId === 'kpp_safe_room' ? ((game.worldH || 720) * 0.835) : ((game.worldH || 720) * 0.872);
          drawGroundedShadow(kx, ky, wd.getScaleAtY(ky), 22, false, 0);
        }
        const zsAll = global.ZombieSys ? global.ZombieSys.zombies : [];
        for (let i = 0; i < zsAll.length; i++) {
          const z = zsAll[i];
          if (z.x < camL || z.x > camR) continue;
          const zSc = wd.getScaleAtY(z.y) * (z.scaleVar || 1);
          const jf = Math.min(1, (z.jumpY || 0) / 42);
          const zsx = z.x + (z.dead ? (z.deadDir || 1) * 14 * zSc : 0);
          drawGroundedShadow(zsx, z.y, zSc, z.dead ? 46 : (z.arch === 'brute' ? 30 : 24), z.dead, jf);
        }
        oc.globalAlpha = 1;
      }

      // Bullet tracers, blood droplets & ejecting brass shell casings
      if (global.VfxSys) global.VfxSys.renderOverlay(oc, camX, w);

      // Subtle grounded mobile aiming line while holding «ОГОНЬ»
      const inp = global.InputSys;
      if (inp && inp.touchAiming && !inp.touchAimCancel && p && game.running && !game.ended && !global.HudSys.isModalOpen() && !p.reloading) {
        const muz = global.StageWebGL && global.StageWebGL.lastHeroMuzzle;
        const sc = wd.getScaleAtY(p.y);
        const muzOk = !!(muz && ((muz.worldX - p.x) * p.facing >= -6));
        const ox = muzOk ? muz.worldX : (p.x + p.facing * 42 * sc);
        const oy = muzOk ? muz.worldY : (p.y - (p.crouching ? 62 : 98) * sc);
        const ang = Math.atan2(p.aimWorldY - oy, p.aimWorldX - ox);
        const ldx = Math.cos(ang);
        const ldy = Math.sin(ang);
        const wallHit = wd.raycastSolidBlocker(ox, oy, ldx, ldy, 740, p.y);
        let endT = wallHit.t;
        let endX = wallHit.x;
        let endY = wallHit.y;
        const zHit = global.ZombieSys ? global.ZombieSys.raycastHit(ox, oy, ldx, ldy, endT) : null;
        if (zHit) { endT = zHit.t; endX = zHit.x; endY = zHit.y; }

        oc.save();
        const grad = oc.createLinearGradient(ox, oy, endX, endY);
        grad.addColorStop(0, 'rgba(248, 113, 113, 0.40)');
        grad.addColorStop(0.7, 'rgba(248, 113, 113, 0.18)');
        grad.addColorStop(1, 'rgba(248, 113, 113, 0.06)');
        oc.strokeStyle = grad;
        oc.lineWidth = 1.25;
        oc.setLineDash([7, 7]);
        oc.beginPath(); oc.moveTo(ox, oy); oc.lineTo(endX, endY); oc.stroke();
        oc.setLineDash([]);
        oc.fillStyle = zHit ? 'rgba(248, 113, 113, 0.72)' : 'rgba(248, 250, 252, 0.36)';
        oc.beginPath(); oc.arc(endX, endY, 2.2, 0, Math.PI * 2); oc.fill();
        oc.restore();
      }

      // Subtle low foreground mist wisps passing ankles
      if (!wd.isInterior && spr && spr.fog) {
        const fyBase = wd.walkYMax - 12;
        for (let i = 0; i < this.fogWisps.length; i++) {
          const f = this.fogWisps[i];
          if (f.x + f.w < camL || f.x - f.w > camR) continue;
          const fy = fyBase + (i % 3) * 14;
          oc.globalAlpha = f.alpha * 0.58;
          oc.drawImage(spr.fog, f.x - f.w * 0.5, fy - f.h * 0.60, f.w, f.h * 1.20);
        }
        oc.globalAlpha = 1;
      }

      // Subtle reload hairline bar directly above hero (clean minimal 3px line)
      if (p && p.reloading && game.running && !game.ended && !global.HudSys.isModalOpen()) {
        const frac = Math.max(0, Math.min(1, 1 - (p.reloadTimer / Math.max(0.1, p.reloadTotal))));
        const sc = wd.getScaleAtY(p.y);
        const bx = p.x;
        const by = p.y - (p.crouching ? 105 : 148) * sc;
        const bw = 64;
        oc.save();
        oc.fillStyle = 'rgba(8, 10, 15, 0.72)';
        oc.fillRect(bx - bw * 0.5, by, bw, 3.5);
        oc.fillStyle = '#e2e8f0';
        oc.fillRect(bx - bw * 0.5, by, bw * frac, 3.5);
        oc.restore();
      }

      oc.restore(); // Back to Screen Space!

      // 2-Layer Slanted Wind-Driven Rain
      if (!wd.isInterior) {
        oc.save();
        oc.strokeStyle = 'rgba(176, 206, 248, 0.12)';
        oc.lineWidth = 0.85;
        oc.beginPath();
        for (let i = 0; i < this.rainDrops.length; i++) {
          const r = this.rainDrops[i];
          if (r.near) continue;
          oc.moveTo(r.x, r.y); oc.lineTo(r.x - r.len * 0.20, r.y + r.len);
        }
        oc.stroke();
        oc.strokeStyle = 'rgba(205, 226, 255, 0.20)';
        oc.lineWidth = 1.1;
        oc.beginPath();
        for (let i = 0; i < this.rainDrops.length; i++) {
          const r = this.rainDrops[i];
          if (!r.near) continue;
          oc.moveTo(r.x, r.y); oc.lineTo(r.x - r.len * 0.20, r.y + r.len);
        }
        oc.stroke();
        oc.restore();
      }

      // Low-HP danger vignette + smooth fade
      const lowHpPulse = (p && p.hp <= 42 && !game.ended)
        ? ((1 - p.hp / 42) * (0.18 + 0.15 * Math.pow(Math.max(0, Math.sin(t * 4.4)), 2)))
        : 0;
      const redEdge = Math.max(lowHpPulse, p ? (p.hurtFlash * 0.44) : 0);
      if (redEdge > 0.02 && spr && spr.vigRed) {
        oc.globalAlpha = Math.min(0.56, redEdge);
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
