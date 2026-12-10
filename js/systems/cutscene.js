(function (global) {
  'use strict';

  // ============================================================================
  // CINEMATIC 2D COMIC-NOIR INTRO CUTSCENE — «01:47 → 02:17 • ШОССЕ 41»
  // - 5 bespoke animated 2D comic-noir plates matching Hero Alex, Patrol Cruiser,
  //   and the EXACT Highway 41 burning city skyline (bg_sky_city.jpg)
  // - Live 2D motion overlays: suspension bounce, windshield wipers, passing
  //   streetlights, vibrating glowing phone, flashing red/blue roof siren,
  //   rising city smoke & embers, rain streaks, letterbox bars & crisp subtitles
  // - Shot 6 transitions SEAMLESSLY into the live WebGL2 Highway 41 stage:
  //   the actual patrol cruiser drives in from off-screen left, brakes to a stop
  //   under "ШОССЕ 41 / АЗС 200м", engine stops, car door opens & slams, and
  //   Officer Alex steps out into the headlights & draws his service 9mm!
  // ============================================================================

  const VER = '?v=s15';
  const PLATE_PATHS = {
    s1: './assets/cutscene/cs_01_cabin_drive.webp',
    s2: './assets/cutscene/cs_02_cabin_phone.webp',
    s3: './assets/cutscene/cs_03_uturn.webp',
    s4: './assets/cutscene/cs_04_windshield_pov.webp',
    s5: './assets/cutscene/cs_05_highway_arrival.webp'
  };

  // Timeline cue points (seconds)
  const T_S2_START   = 5.2;   // Answer phone call
  const T_S3_START   = 11.4;  // Sharp U-turn + roof siren
  const T_CARD_START = 15.2;  // "30 МИНУТ СПУСТЯ"
  const T_S4_START   = 17.6;  // Driving approaching Highway 41 + distant burning skyline
  const T_S5_START   = 21.1;  // Establishing Highway 41 sign + cruiser + burning horizon
  const T_LIVE_START = 24.5;  // Live WebGL2 Highway 41: real cruiser drives in & Alex exits!
  const T_END        = 28.5;  // Seamless handoff to player control

  const SUBTITLES = [
    { t0: 5.5,  t1: 9.0,  speaker: 'ДИСПЕТЧЕР 911', color: '#38bdf8', text: '«Алекс, срочный вызов. Шоссе 41 у «АЗС 24» — тревога и ДТП… Напарник Орлов ушёл туда и пропал со связи.»' },
    { t0: 9.1,  t1: 11.3, speaker: 'АЛЕКС',         color: '#f59e0b', text: '«Принял. Разворачиваюсь — уже еду на 41-е шоссе.»' },
    { t0: 18.0, t1: 21.0, speaker: 'АЛЕКС',         color: '#f59e0b', text: '«Что там, чёрт возьми, происходит?.. Город на горизонте горит, а на трассе ни одной души…»' },
    { t0: 21.3, t1: 24.3, speaker: 'АЛЕКС',         color: '#f59e0b', text: '«Ничего не понятно… Знак «АЗС 200м». Приехали — надо осмотреться.»' }
  ];

  const CutsceneSys = {
    active: false,
    t: 0,
    imgs: {},
    loaded: false,
    _cuesFired: {},
    _rain: [],
    _smoke: [],
    _onFinish: null,

    preload() {
      const keys = Object.keys(PLATE_PATHS);
      const proms = keys.map((k) => new Promise((resolve) => {
        const img = new Image();
        img.onload = () => { this.imgs[k] = img; resolve(); };
        img.onerror = () => resolve();
        img.src = PLATE_PATHS[k] + VER;
      }));
      this._initParticles();
      return Promise.all(proms).then(() => { this.loaded = true; });
    },

    _initParticles() {
      this._rain = [];
      for (let i = 0; i < 95; i++) {
        this._rain.push({
          x: Math.random(),
          y: Math.random(),
          len: 0.025 + Math.random() * 0.045,
          spd: 0.75 + Math.random() * 0.65,
          a: 0.14 + Math.random() * 0.22
        });
      }
      this._smoke = [];
      for (let i = 0; i < 10; i++) {
        this._smoke.push({
          bx: 0.56 + (i % 5) * 0.065 + (Math.random() - 0.5) * 0.02,
          life: Math.random(),
          spd: 0.09 + Math.random() * 0.05,
          r: 22 + Math.random() * 24
        });
      }
    },

    start(game, onFinish) {
      this.active = true;
      this.t = 0;
      this._cuesFired = {};
      this._onFinish = onFinish || null;

      // Prepare live world behind the scenes so Shot 6 rolls straight into real Highway 41!
      game.cutsceneCruiserOffsetX = -430;
      game.cutsceneHideHero = true;
      game.cameraX = 0;
      game.fadeAlpha = 0;

      const skipBtn = document.getElementById('btn-skip-cutscene');
      if (skipBtn) skipBtn.classList.remove('hidden');
      const hud = document.getElementById('hud');
      if (hud) hud.classList.add('hidden');

      if (global.AudioSys) {
        global.AudioSys.unlock();
        global.AudioSys.startAmbience();
        global.AudioSys.setInteriorMuffle(true);
        global.AudioSys.startCarEngine();
        global.AudioSys.setCarEngineRpm(0.95);
      }
    },

    skip(game) {
      if (!this.active) return;
      this._finish(game);
    },

    _finish(game) {
      this.active = false;
      game.cutsceneCruiserOffsetX = 0;
      game.cutsceneHideHero = false;
      if (game.player) {
        game.player.x = global.WorldData.wx(0, 0.26);
        game.player.vx = 0;
        game.player.facing = 1;
        game.player.weaponReady = true;
      }
      const skipBtn = document.getElementById('btn-skip-cutscene');
      if (skipBtn) skipBtn.classList.add('hidden');
      if (global.AudioSys) {
        global.AudioSys.stopCarEngine();
        global.AudioSys.setInteriorMuffle(false);
      }
      const cb = this._onFinish;
      this._onFinish = null;
      if (cb) cb();
    },

    _cue(key, cond, fn) {
      if (cond && !this._cuesFired[key]) {
        this._cuesFired[key] = true;
        fn();
      }
    },

    isLiveStagePhase() {
      return this.active && this.t >= T_LIVE_START;
    },

    update(dt, game) {
      if (!this.active) return;
      const inp = global.InputSys;
      if (inp && (inp.consume('Escape') || inp.consume('Space') || inp.consume('Enter'))) {
        this.skip(game);
        return;
      }

      this.t += dt;
      const t = this.t;
      const aud = global.AudioSys;
      const wd = global.WorldData;

      // Update rain & rising smoke particles
      for (let i = 0; i < this._rain.length; i++) {
        const r = this._rain[i];
        r.y += r.spd * dt;
        r.x -= r.spd * 0.22 * dt;
        if (r.y > 1.05) { r.y = -0.05; r.x = Math.random() * 1.2; }
        if (r.x < -0.1) r.x = 1.08;
      }
      for (let i = 0; i < this._smoke.length; i++) {
        this._smoke[i].life = (this._smoke[i].life + dt * this._smoke[i].spd) % 1.0;
      }

      // Timed Foley & Audio Cues
      this._cue('wiper1', t >= 0.9, () => aud && aud.playWiperSwish());
      this._cue('ring1',  t >= 2.0, () => aud && aud.playPhoneRing());
      this._cue('wiper2', t >= 3.2, () => aud && aud.playWiperSwish());
      this._cue('ring2',  t >= 3.7, () => aud && aud.playPhoneRing());
      this._cue('pickup', t >= T_S2_START + 0.15, () => aud && aud.playPhonePickup());
      this._cue('uturn',  t >= T_S3_START, () => {
        if (!aud) return;
        aud.setInteriorMuffle(false);
        aud.setCarEngineRpm(1.85);
        aud.playTireScreechAndSiren();
      });
      this._cue('card_thunder', t >= T_CARD_START + 0.25, () => {
        if (!aud) return;
        aud.setInteriorMuffle(true);
        aud.setCarEngineRpm(1.05);
        aud.playThunder();
      });
      this._cue('s4_wiper', t >= T_S4_START + 1.0, () => aud && aud.playWiperSwish());
      this._cue('s5_ext',   t >= T_S5_START, () => {
        if (!aud) return;
        aud.setInteriorMuffle(false);
        aud.setCarEngineRpm(0.76);
      });
      this._cue('live_brake', t >= T_LIVE_START + 0.15, () => {
        if (!aud) return;
        aud.setCarEngineRpm(0.62);
        aud.playCarBrakeStop();
      });
      this._cue('live_eng_off', t >= T_LIVE_START + 1.55, () => aud && aud.stopCarEngine());
      this._cue('live_door_open', t >= T_LIVE_START + 1.75, () => aud && aud.playCarDoorOpen());
      this._cue('live_door_slam', t >= T_LIVE_START + 2.55, () => aud && aud.playCarDoorSlam());

      // Shot 6: Live In-Engine Cruiser Drive-In & Alex Exiting the Car!
      if (t >= T_LIVE_START) {
        const lt = t - T_LIVE_START;
        // 0.0 -> 1.65s: Cruiser smoothly decelerates from -430px into exact resting spot (0px)!
        const driveU = Math.max(0, Math.min(1, lt / 1.65));
        const easeOut = 1 - Math.pow(1 - driveU, 3);
        game.cutsceneCruiserOffsetX = Math.round(-430 * (1 - easeOut));
        game.cameraX = 0;

        // Keep patrol zombies safely still until intro finishes
        if (lt < 1.85) {
          game.cutsceneHideHero = true;
        } else {
          game.cutsceneHideHero = false;
          const p = game.player;
          if (p) {
            const exitStartX = wd.wx(0, 0.165);
            const exitEndX = wd.wx(0, 0.26);
            const walkU = Math.max(0, Math.min(1, (lt - 1.85) / 1.05));
            const smoothW = walkU * walkU * (3 - 2 * walkU);
            p.x = exitStartX + (exitEndX - exitStartX) * smoothW;
            p.y = wd.groundY;
            p.facing = 1;
            p.crouching = false;
            p.vx = walkU < 0.96 ? 105 : 0;
            // Draw service 9mm once he clears the cruiser door into the headlights!
            p.weaponReady = lt >= 2.75;
            p.aimPitchDeg = 0;
            p.aimRad = 0;
          }
        }
      }

      if (t >= T_END) {
        this._finish(game);
      }
    },

    _drawCoverImage(ctx, img, w, h, zoom, offX, offY, alpha) {
      if (!img || !img.complete || !img.naturalWidth) return;
      const imgAsp = img.naturalWidth / img.naturalHeight;
      const viewAsp = w / Math.max(1, h);
      let dw, dh;
      if (viewAsp > imgAsp) {
        dw = w * zoom;
        dh = dw / imgAsp;
      } else {
        dh = h * zoom;
        dw = dh * imgAsp;
      }
      const dx = (w - dw) * 0.5 + (offX || 0);
      const dy = (h - dh) * 0.5 + (offY || 0);
      ctx.save();
      if (alpha !== undefined && alpha < 1) ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
      ctx.drawImage(img, dx, dy, dw, dh);
      ctx.restore();
      return { dx, dy, dw, dh };
    },

    _drawRain(ctx, w, h, alphaMult) {
      ctx.save();
      ctx.strokeStyle = 'rgba(196, 222, 255, ' + (0.28 * (alphaMult || 1)).toFixed(3) + ')';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      for (let i = 0; i < this._rain.length; i++) {
        const r = this._rain[i];
        const rx = r.x * w;
        const ry = r.y * h;
        const rl = r.len * h;
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - rl * 0.22, ry + rl);
      }
      ctx.stroke();
      ctx.restore();
    },

    _drawSmokeOverHorizon(ctx, rect, t) {
      if (!rect) return;
      ctx.save();
      for (let i = 0; i < this._smoke.length; i++) {
        const sm = this._smoke[i];
        const sx = rect.dx + (sm.bx + sm.life * 0.04) * rect.dw;
        const sy = rect.dy + (0.48 - sm.life * 0.24) * rect.dh;
        const rr = sm.r * (0.7 + sm.life * 1.4);
        const a = Math.sin(sm.life * Math.PI) * 0.34;
        const g = ctx.createRadialGradient(sx, sy, 2, sx, sy, rr);
        g.addColorStop(0, 'rgba(12, 16, 26, ' + a.toFixed(3) + ')');
        g.addColorStop(1, 'rgba(12, 16, 26, 0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(sx, sy, rr, 0, Math.PI * 2); ctx.fill();
      }
      // Subtle flickering orange fire glow behind ruined skyline
      const pulse = 0.72 + Math.sin(t * 4.2) * 0.16 + Math.sin(t * 9.1) * 0.10;
      const fx = rect.dx + 0.68 * rect.dw;
      const fy = rect.dy + 0.45 * rect.dh;
      const fg = ctx.createRadialGradient(fx, fy, 4, fx, fy, rect.dw * 0.22);
      fg.addColorStop(0, 'rgba(234, 88, 12, ' + (0.24 * pulse).toFixed(3) + ')');
      fg.addColorStop(1, 'rgba(234, 88, 12, 0)');
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = fg;
      ctx.beginPath(); ctx.arc(fx, fy, rect.dw * 0.22, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    },

    renderOverlay(ctx, game) {
      if (!this.active) return;
      const w = game.viewW;
      const h = game.viewH;
      const t = this.t;

      ctx.save();

      // SHOTS 1–5: Full-screen animated 2D graphic-novel cutscene!
      if (t < T_LIVE_START) {
        ctx.fillStyle = '#04060c';
        ctx.fillRect(0, 0, w, h);

        if (t < T_S2_START) {
          // SHOT 1: Inside Patrol Cabin — driving under rain, wipers, streetlights, phone starts ringing!
          const u = t / T_S2_START;
          const bobY = Math.sin(t * 7.2) * 1.6 + Math.sin(t * 13.5) * 0.6;
          const steerX = Math.sin(t * 1.8) * 3.5;
          const rect = this._drawCoverImage(ctx, this.imgs.s1, w, h, 1.03 + u * 0.055, steerX, bobY, 1.0);

          // Passing warm sodium streetlight sweep across cabin
          const sweepPhase = (t * 0.55) % 1.0;
          const swX = w * (1.25 - sweepPhase * 1.65);
          const sg = ctx.createRadialGradient(swX, h * 0.28, 10, swX, h * 0.28, w * 0.40);
          sg.addColorStop(0, 'rgba(251, 178, 86, 0.16)');
          sg.addColorStop(1, 'rgba(251, 178, 86, 0)');
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.fillStyle = sg;
          ctx.fillRect(0, 0, w, h);
          ctx.restore();

          // Live windshield rain outside glass
          this._drawRain(ctx, w, h, 0.72);

          // Vibrating glowing mounted phone screen from t = 1.95s!
          if (t >= 1.95 && rect) {
            const vib = Math.sin(t * 58) * (Math.sin(t * 5.2) > -0.2 ? 2.6 : 0);
            const px = rect.dx + 0.774 * rect.dw + vib;
            const py = rect.dy + 0.678 * rect.dh;
            const pulse = 0.65 + 0.35 * Math.sin(t * 14);
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            const pg = ctx.createRadialGradient(px, py, 4, px, py, rect.dw * 0.11);
            pg.addColorStop(0, 'rgba(56, 189, 248, ' + (0.72 * pulse).toFixed(2) + ')');
            pg.addColorStop(0.45, 'rgba(37, 99, 235, ' + (0.28 * pulse).toFixed(2) + ')');
            pg.addColorStop(1, 'rgba(37, 99, 235, 0)');
            ctx.fillStyle = pg;
            ctx.beginPath(); ctx.arc(px, py, rect.dw * 0.11, 0, Math.PI * 2); ctx.fill();
            ctx.restore();

            // Small pulsing call badge next to phone
            ctx.save();
            ctx.font = '700 11px Consolas, monospace';
            ctx.fillStyle = 'rgba(12, 19, 32, 0.90)';
            ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
            ctx.lineWidth = 1.3;
            const bx = Math.min(w - 150, px - 62);
            const by = py - rect.dh * 0.14;
            ctx.beginPath();
            if (ctx.roundRect) ctx.roundRect(bx, by, 134, 24, 4);
            else ctx.rect(bx, by, 134, 24);
            ctx.fill(); ctx.stroke();
            ctx.fillStyle = '#7dd3fc';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('📞 ВХОДЯЩИЙ 911', bx + 67, by + 12.5);
            ctx.restore();
          }

          // Top-left cinema timecode tag
          this._drawTimeTag(ctx, '01:47 • НОЧНОЙ ПАТРУЛЬ', w, h);

        } else if (t < T_S3_START) {
          // SHOT 2: Close-up answering phone call inside dark car
          const u = (t - T_S2_START) / (T_S3_START - T_S2_START);
          const bobY = Math.sin(t * 6.8) * 1.3;
          const rect = this._drawCoverImage(ctx, this.imgs.s2, w, h, 1.03 + u * 0.065, -u * 16, bobY, 1.0);
          // Cool phone glow pulsing gently on Alex's face
          if (rect) {
            const pGlow = 0.55 + 0.25 * Math.sin(t * 8.0);
            const gx = rect.dx + 0.35 * rect.dw;
            const gy = rect.dy + 0.42 * rect.dh;
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            const g = ctx.createRadialGradient(gx, gy, 8, gx, gy, rect.dw * 0.22);
            g.addColorStop(0, 'rgba(56, 189, 248, ' + (0.16 * pGlow).toFixed(3) + ')');
            g.addColorStop(1, 'rgba(56, 189, 248, 0)');
            ctx.fillStyle = g;
            ctx.fillRect(0, 0, w, h);
            ctx.restore();
          }
          // Passing warm window streetlight streaks
          const sw = (t * 0.72) % 1.0;
          const sx = w * (1.2 - sw * 1.5);
          const lg = ctx.createRadialGradient(sx, h * 0.22, 8, sx, h * 0.22, w * 0.34);
          lg.addColorStop(0, 'rgba(245, 158, 11, 0.14)');
          lg.addColorStop(1, 'rgba(245, 158, 11, 0)');
          ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = lg; ctx.fillRect(0, 0, w, h); ctx.restore();
          this._drawRain(ctx, w, h, 0.65);

        } else if (t < T_CARD_START) {
          // SHOT 3: Sharp U-turn on wet highway + blazing alternating red/blue roof siren!
          const lt = t - T_S3_START;
          const u = lt / (T_CARD_START - T_S3_START);
          const shake = lt < 0.85 ? (1 - lt / 0.85) * 4.5 : 0;
          const ox = (Math.random() - 0.5) * shake - u * 26;
          const oy = (Math.random() - 0.5) * shake;
          const rect = this._drawCoverImage(ctx, this.imgs.s3, w, h, 1.09 - u * 0.05, ox, oy, 1.0);
          // Flashing live alternating Crimson / Cobalt roof siren light!
          if (rect) {
            const red = Math.sin(t * 13.0) > 0;
            const lx = rect.dx + (red ? 0.38 : 0.48) * rect.dw;
            const ly = rect.dy + 0.22 * rect.dh;
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            const sg = ctx.createRadialGradient(lx, ly, 4, lx, ly, rect.dw * 0.28);
            sg.addColorStop(0, red ? 'rgba(239, 68, 68, 0.72)' : 'rgba(59, 130, 246, 0.78)');
            sg.addColorStop(0.42, red ? 'rgba(220, 38, 38, 0.24)' : 'rgba(37, 99, 235, 0.28)');
            sg.addColorStop(1, 'rgba(0, 0, 0, 0)');
            ctx.fillStyle = sg;
            ctx.fillRect(0, 0, w, h);
            ctx.restore();
          }
          this._drawRain(ctx, w, h, 1.15);

        } else if (t < T_S4_START) {
          // INTERTITLE CARD: "30 МИНУТ СПУСТЯ"
          const lt = t - T_CARD_START;
          const dur = T_S4_START - T_CARD_START;
          const fade = Math.min(1, lt / 0.45) * Math.min(1, (dur - lt) / 0.45);
          ctx.save();
          ctx.globalAlpha = Math.max(0, fade);
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.font = '800 ' + Math.round(Math.max(22, Math.min(38, w * 0.032))) + 'px Consolas, "Courier New", monospace';
          ctx.fillStyle = '#f8fafc';
          ctx.fillText('30 МИНУТ СПУСТЯ', w * 0.5, h * 0.46);
          ctx.font = '700 ' + Math.round(Math.max(12, Math.min(16, w * 0.014))) + 'px Consolas, "Courier New", monospace';
          ctx.fillStyle = '#e69a42';
          ctx.fillText('02:17  •  ШОССЕ 41  •  СЕКТОР 4', w * 0.5, h * 0.54);
          ctx.restore();

        } else if (t < T_S5_START) {
          // SHOT 4: Driver POV through windshield — different highway, distant burning city matching bg_sky_city.jpg!
          const u = (t - T_S4_START) / (T_S5_START - T_S4_START);
          const bobY = Math.sin(t * 6.4) * 1.4;
          const rect = this._drawCoverImage(ctx, this.imgs.s4, w, h, 1.02 + u * 0.075, 0, bobY, 1.0);
          this._drawSmokeOverHorizon(ctx, rect, t);
          this._drawRain(ctx, w, h, 0.95);
          this._drawTimeTag(ctx, '02:17 • ШОССЕ 41', w, h);

        } else {
          // SHOT 5: Wide establishing view — our exact cruiser arriving under "ШОССЕ 41 / АЗС 200м" + burning horizon!
          const u = (t - T_S5_START) / (T_LIVE_START - T_S5_START);
          const rect = this._drawCoverImage(ctx, this.imgs.s5, w, h, 1.05 + u * 0.04, -u * 22, 0, 1.0);
          this._drawSmokeOverHorizon(ctx, rect, t);
          if (rect) {
            const red = Math.sin(t * 9.5) > 0;
            const lx = rect.dx + (red ? 0.28 : 0.23) * rect.dw;
            const ly = rect.dy + 0.54 * rect.dh;
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            const sg = ctx.createRadialGradient(lx, ly, 2, lx, ly, rect.dw * 0.16);
            sg.addColorStop(0, red ? 'rgba(239, 68, 68, 0.65)' : 'rgba(59, 130, 246, 0.72)');
            sg.addColorStop(1, 'rgba(0, 0, 0, 0)');
            ctx.fillStyle = sg;
            ctx.fillRect(0, 0, w, h);
            ctx.restore();
          }
          this._drawRain(ctx, w, h, 1.0);
        }

        // Smooth cinema transitions at cut points
        const fadeOutEnds = [T_S2_START, T_S3_START, T_CARD_START, T_S5_START, T_LIVE_START];
        let blackA = 0;
        if (t < 0.45) blackA = Math.max(blackA, 1 - t / 0.45);
        for (let i = 0; i < fadeOutEnds.length; i++) {
          const cut = fadeOutEnds[i];
          const d = Math.abs(t - cut);
          if (d < 0.24) blackA = Math.max(blackA, 1 - d / 0.24);
        }
        if (blackA > 0.01) {
          ctx.fillStyle = 'rgba(3, 5, 10, ' + Math.min(1, blackA).toFixed(3) + ')';
          ctx.fillRect(0, 0, w, h);
        }
      } else {
        // SHOT 6 (LIVE IN-ENGINE): Smooth fade-in from Shot 5 right onto real Highway 41!
        const lt = t - T_LIVE_START;
        if (lt < 0.45) {
          ctx.fillStyle = 'rgba(3, 5, 10, ' + (1 - lt / 0.45).toFixed(3) + ')';
          ctx.fillRect(0, 0, w, h);
        }
      }

      // CINEMA LETTERBOX BARS (retract smoothly at the end of Shot 6 straight into gameplay!)
      let barFrac = 1.0;
      if (t >= T_END - 0.85) {
        barFrac = Math.max(0, (T_END - t) / 0.85);
        barFrac = barFrac * barFrac * (3 - 2 * barFrac);
      }
      const barH = Math.round(h * 0.085 * barFrac);
      if (barH > 0) {
        ctx.fillStyle = '#03050a';
        ctx.fillRect(0, 0, w, barH);
        ctx.fillRect(0, h - barH, w, barH);
      }

      // NOIR DIALOGUE SUBTITLES
      for (let i = 0; i < SUBTITLES.length; i++) {
        const sub = SUBTITLES[i];
        if (t >= sub.t0 && t <= sub.t1) {
          const fade = Math.min(1, (t - sub.t0) / 0.22) * Math.min(1, (sub.t1 - t) / 0.22);
          this._drawSubtitle(ctx, w, h, sub, fade, barH);
          break;
        }
      }

      ctx.restore();
    },

    _drawTimeTag(ctx, text, w, h) {
      const topY = Math.round(h * 0.085) + 14;
      ctx.save();
      ctx.font = '700 11.5px Consolas, "Courier New", monospace';
      const tw = ctx.measureText(text).width + 20;
      ctx.fillStyle = 'rgba(8, 12, 20, 0.82)';
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.34)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(18, topY, tw, 24, 3);
      else ctx.rect(18, topY, tw, 24);
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#cbd5e1';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, 28, topY + 12.5);
      ctx.restore();
    },

    _drawSubtitle(ctx, w, h, sub, fade, barH) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, fade));
      const fontSize = Math.round(Math.max(12.5, Math.min(16, w * 0.0145)));
      ctx.font = '600 ' + fontSize + 'px "Segoe UI", system-ui, sans-serif';
      const maxBoxW = Math.min(680, w - 48);
      // Wrap lines cleanly
      const words = sub.text.split(' ');
      const lines = [];
      let cur = '';
      for (let i = 0; i < words.length; i++) {
        const test = cur ? (cur + ' ' + words[i]) : words[i];
        if (ctx.measureText(test).width > maxBoxW - 36 && cur) {
          lines.push(cur);
          cur = words[i];
        } else {
          cur = test;
        }
      }
      if (cur) lines.push(cur);

      const lineH = Math.round(fontSize * 1.38);
      const boxH = 24 + lines.length * lineH + 10;
      const boxW = Math.min(maxBoxW, Math.max(260, Math.max(...lines.map((l) => ctx.measureText(l).width)) + 44));
      const bx = (w - boxW) * 0.5;
      const by = h - barH - boxH - 14;

      ctx.fillStyle = 'rgba(7, 10, 17, 0.90)';
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.30)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(bx, by, boxW, boxH, 5);
      else ctx.rect(bx, by, boxW, boxH);
      ctx.fill(); ctx.stroke();

      ctx.fillStyle = sub.color || '#e69a42';
      ctx.fillRect(bx, by + 2, 3.5, boxH - 4);

      ctx.font = '800 10.5px Consolas, "Courier New", monospace';
      ctx.fillStyle = sub.color || '#e69a42';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(sub.speaker, bx + 14, by + 7);

      ctx.font = '600 ' + fontSize + 'px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = '#f8fafc';
      for (let i = 0; i < lines.length; i++) {
        ctx.fillText(lines[i], bx + 14, by + 23 + i * lineH);
      }
      ctx.restore();
    }
  };

  global.CutsceneSys = CutsceneSys;
})(window);
