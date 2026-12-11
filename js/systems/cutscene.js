(function (global) {
  'use strict';

  // ============================================================================
  // CINEMATIC 2D INTRO CUTSCENE ENGINE — «01:47 → 02:17 • ШОССЕ 41»
  // - Plays mastered cinema MP3 soundtrack (Russian Silero TTS voice acting +
  //   loud smartphone ring, wet rain, cruiser V6 engine, tire screech, police
  //   siren, thunder, wet brake stop & heavy steel car door slam — 100% loud &
  //   crystal clear on iPhone Safari and PC!)
  // - Pure movie subtitles (ZERO clunky UI boxes!)
  // - ZERO fake doubled Canvas rain over hand-painted artwork!
  // - Shot 6 transitions seamlessly into live WebGL2 Highway 41 with Officer Alex
  //   visibly driving behind the wheel, braking, opening/slamming the door &
  //   stepping out into the headlights!
  // ============================================================================

  const VER = '?v=s16';
  const AUDIO_URL = './assets/cutscene/intro_audio.mp3' + VER;

  const PLATE_PATHS = {
    s1: './assets/cutscene/cs_01_cabin_drive.webp',
    s2: './assets/cutscene/cs_02_cabin_phone.webp',
    s3: './assets/cutscene/cs_03_uturn.webp',
    s4: './assets/cutscene/cs_04_windshield_pov.webp',
    s5: './assets/cutscene/cs_05_highway_arrival.webp'
  };

  // Exact timeline synced 1:1 with intro_audio.mp3!
  const T_S2_START   = 5.20;   // Answers ringing phone
  const T_S3_START   = 16.48;  // Sharp U-turn + tire screech + roof siren
  const T_CARD_START = 20.03;  // "30 МИНУТ СПУСТЯ" + thunder
  const T_S4_START   = 22.28;  // Driving approaching Highway 41 + distant burning city
  const T_S5_START   = 28.07;  // Wide Highway 41 establishing + cruiser + burning horizon
  const T_LIVE_START = 33.35;  // Live WebGL2 Highway 41: cruiser with Alex inside drives in & exits!
  const T_END        = 37.35;  // Seamless handoff to live gameplay

  const SUBTITLES = [
    { t0: 5.38,  t1: 13.85, speaker: 'ДИСПЕТЧЕР 911', color: '#7dd3fc', text: '«Алекс, срочный вызов! 41-е шоссе, у «АЗС 24» — тревога и авария. Орлов ушёл туда и пропал со связи.»' },
    { t0: 13.98, t1: 16.35, speaker: 'АЛЕКС',         color: '#fcd34d', text: '«Принял. Разворачиваюсь — уже еду.»' },
    { t0: 22.52, t1: 27.80, speaker: 'АЛЕКС',         color: '#fcd34d', text: '«Что там, чёрт возьми, происходит?.. Город на горизонте горит, а на трассе ни души…»' },
    { t0: 28.28, t1: 33.08, speaker: 'АЛЕКС',         color: '#fcd34d', text: '«Ничего не понятно… Знак «АЗС 200м». Пора осмотреться.»' }
  ];

  const CutsceneSys = {
    active: false,
    t: 0,
    imgs: {},
    loaded: false,
    _audio: null,
    _audioPlaying: false,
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
      // Pre-create HTML5 Audio element for instant iOS Safari gesture playback!
      if (!this._audio) {
        const a = new Audio();
        a.preload = 'auto';
        a.src = AUDIO_URL;
        a.setAttribute('playsinline', '');
        this._audio = a;
      }
      this._initSmoke();
      return Promise.all(proms).then(() => { this.loaded = true; });
    },

    _initSmoke() {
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

    setMuted(m) {
      if (this._audio) this._audio.muted = !!m;
    },

    start(game, onFinish) {
      this.active = true;
      this.t = 0;
      this._audioPlaying = false;
      this._onFinish = onFinish || null;

      game.cutsceneCruiserOffsetX = -430;
      game.cutsceneHideHero = true;
      game.cameraX = 0;
      game.fadeAlpha = 0;

      const skipBtn = document.getElementById('btn-skip-cutscene');
      if (skipBtn) skipBtn.classList.remove('hidden');
      const hud = document.getElementById('hud');
      if (hud) hud.classList.add('hidden');

      // Start mastered movie MP3 soundtrack synchronously inside user click gesture (works 100% on iPhone Safari!)
      if (this._audio) {
        try {
          this._audio.pause();
          this._audio.currentTime = 0;
          this._audio.muted = !!(global.AudioSys && global.AudioSys.muted);
          this._audio.volume = 1.0;
          const pr = this._audio.play();
          if (pr && pr.then) {
            pr.then(() => { this._audioPlaying = true; }).catch(() => { this._audioPlaying = false; });
          } else {
            this._audioPlaying = true;
          }
        } catch (_) {
          this._audioPlaying = false;
        }
      }
      // Keep ambient Web Audio rain muted during cutscene MP3 (MP3 has its own cinema rain/engine/voice mix!)
      if (global.AudioSys && global.AudioSys.ambGain && global.AudioSys.ctx) {
        global.AudioSys.ambGain.gain.setTargetAtTime(0.0, global.AudioSys.ctx.currentTime, 0.08);
      }
    },

    skip(game) {
      if (!this.active) return;
      this._finish(game);
    },

    _finish(game) {
      this.active = false;
      this._audioPlaying = false;
      if (this._audio) {
        try { this._audio.pause(); this._audio.currentTime = 0; } catch (_) {}
      }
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
      // Restore full live gameplay ambient rain immediately!
      if (global.AudioSys) {
        global.AudioSys.setInteriorMuffle(false);
        if (global.AudioSys.ambGain && global.AudioSys.ctx) {
          global.AudioSys.ambGain.gain.setTargetAtTime(0.78, global.AudioSys.ctx.currentTime, 0.25);
        }
      }
      const cb = this._onFinish;
      this._onFinish = null;
      if (cb) cb();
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

      // Lock cutscene clock tightly to mastered MP3 audio playback so voice & SFX never drift!
      if (this._audio && this._audioPlaying && !this._audio.paused && this._audio.currentTime > 0.02) {
        const aTime = this._audio.currentTime;
        if (Math.abs(aTime - this.t) < 0.8) {
          this.t = aTime;
        } else {
          this.t += dt;
        }
      } else {
        this.t += dt;
      }

      const t = this.t;
      const wd = global.WorldData;

      for (let i = 0; i < this._smoke.length; i++) {
        this._smoke[i].life = (this._smoke[i].life + dt * this._smoke[i].spd) % 1.0;
      }

      // Shot 6: Live In-Engine Cruiser Drive-In (with Alex VISIBLY behind the wheel!) & Stepping Out!
      if (t >= T_LIVE_START) {
        const lt = t - T_LIVE_START;
        const driveU = Math.max(0, Math.min(1, lt / 1.65));
        const easeOut = 1 - Math.pow(1 - driveU, 3);
        game.cutsceneCruiserOffsetX = Math.round(-430 * (1 - easeOut));
        game.cameraX = 0;

        if (lt < 1.82) {
          game.cutsceneHideHero = true; // Cruiser renders prop_police_cruiser_driver.webp with Alex at wheel!
        } else {
          game.cutsceneHideHero = false; // Door opens -> Alex steps out from driver seat into headlights!
          const p = game.player;
          if (p) {
            const exitStartX = wd.wx(0, 0.180);
            const exitEndX = wd.wx(0, 0.26);
            const walkU = Math.max(0, Math.min(1, (lt - 1.82) / 1.05));
            const smoothW = walkU * walkU * (3 - 2 * walkU);
            p.x = exitStartX + (exitEndX - exitStartX) * smoothW;
            p.y = wd.groundY;
            p.facing = 1;
            p.crouching = false;
            p.vx = walkU < 0.96 ? 102 : 0;
            p.weaponReady = lt >= 2.85;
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
      if (!img || !img.complete || !img.naturalWidth) return null;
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

    _drawSmokeOverHorizon(ctx, rect, t) {
      if (!rect) return;
      ctx.save();
      for (let i = 0; i < this._smoke.length; i++) {
        const sm = this._smoke[i];
        const sx = rect.dx + (sm.bx + sm.life * 0.04) * rect.dw;
        const sy = rect.dy + (0.48 - sm.life * 0.24) * rect.dh;
        const rr = sm.r * (0.7 + sm.life * 1.4);
        const a = Math.sin(sm.life * Math.PI) * 0.30;
        const g = ctx.createRadialGradient(sx, sy, 2, sx, sy, rr);
        g.addColorStop(0, 'rgba(12, 16, 26, ' + a.toFixed(3) + ')');
        g.addColorStop(1, 'rgba(12, 16, 26, 0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(sx, sy, rr, 0, Math.PI * 2); ctx.fill();
      }
      const pulse = 0.72 + Math.sin(t * 4.2) * 0.16 + Math.sin(t * 9.1) * 0.10;
      const fx = rect.dx + 0.68 * rect.dw;
      const fy = rect.dy + 0.45 * rect.dh;
      const fg = ctx.createRadialGradient(fx, fy, 4, fx, fy, rect.dw * 0.22);
      fg.addColorStop(0, 'rgba(234, 88, 12, ' + (0.22 * pulse).toFixed(3) + ')');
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

      // SHOTS 1–5: Clean full-bleed comic-noir art (ZERO doubled fake Canvas rain!)
      if (t < T_LIVE_START) {
        ctx.fillStyle = '#04060c';
        ctx.fillRect(0, 0, w, h);

        if (t < T_S2_START) {
          const u = t / T_S2_START;
          const bobY = Math.sin(t * 7.2) * 1.6 + Math.sin(t * 13.5) * 0.6;
          const steerX = Math.sin(t * 1.8) * 3.5;
          const rect = this._drawCoverImage(ctx, this.imgs.s1, w, h, 1.03 + u * 0.055, steerX, bobY, 1.0);

          // Passing warm streetlight glow sweep across cabin
          const sweepPhase = (t * 0.55) % 1.0;
          const swX = w * (1.25 - sweepPhase * 1.65);
          const sg = ctx.createRadialGradient(swX, h * 0.28, 10, swX, h * 0.28, w * 0.40);
          sg.addColorStop(0, 'rgba(251, 178, 86, 0.15)');
          sg.addColorStop(1, 'rgba(251, 178, 86, 0)');
          ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = sg; ctx.fillRect(0, 0, w, h); ctx.restore();

          // Vibrating glowing mounted phone screen starting at 1.95s (matches loud ringtone!)
          if (t >= 1.95 && rect) {
            const vib = Math.sin(t * 58) * (Math.sin(t * 5.2) > -0.2 ? 2.6 : 0);
            const px = rect.dx + 0.774 * rect.dw + vib;
            const py = rect.dy + 0.678 * rect.dh;
            const pulse = 0.65 + 0.35 * Math.sin(t * 14);
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            const pg = ctx.createRadialGradient(px, py, 4, px, py, rect.dw * 0.11);
            pg.addColorStop(0, 'rgba(56, 189, 248, ' + (0.76 * pulse).toFixed(2) + ')');
            pg.addColorStop(0.45, 'rgba(37, 99, 235, ' + (0.28 * pulse).toFixed(2) + ')');
            pg.addColorStop(1, 'rgba(37, 99, 235, 0)');
            ctx.fillStyle = pg;
            ctx.beginPath(); ctx.arc(px, py, rect.dw * 0.11, 0, Math.PI * 2); ctx.fill();
            ctx.restore();
          }
          this._drawTimeTag(ctx, '01:47 • НОЧНОЙ ПАТРУЛЬ', w, h);

        } else if (t < T_S3_START) {
          const u = (t - T_S2_START) / (T_S3_START - T_S2_START);
          const bobY = Math.sin(t * 6.8) * 1.2;
          const rect = this._drawCoverImage(ctx, this.imgs.s2, w, h, 1.03 + u * 0.06, -u * 14, bobY, 1.0);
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
          const sw = (t * 0.68) % 1.0;
          const sx = w * (1.2 - sw * 1.5);
          const lg = ctx.createRadialGradient(sx, h * 0.22, 8, sx, h * 0.22, w * 0.34);
          lg.addColorStop(0, 'rgba(245, 158, 11, 0.13)');
          lg.addColorStop(1, 'rgba(245, 158, 11, 0)');
          ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = lg; ctx.fillRect(0, 0, w, h); ctx.restore();

        } else if (t < T_CARD_START) {
          const lt = t - T_S3_START;
          const u = lt / (T_CARD_START - T_S3_START);
          const shake = lt < 0.85 ? (1 - lt / 0.85) * 4.2 : 0;
          const ox = (Math.random() - 0.5) * shake - u * 26;
          const oy = (Math.random() - 0.5) * shake;
          const rect = this._drawCoverImage(ctx, this.imgs.s3, w, h, 1.09 - u * 0.05, ox, oy, 1.0);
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

        } else if (t < T_S4_START) {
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
          const u = (t - T_S4_START) / (T_S5_START - T_S4_START);
          const bobY = Math.sin(t * 6.4) * 1.4;
          const rect = this._drawCoverImage(ctx, this.imgs.s4, w, h, 1.02 + u * 0.075, 0, bobY, 1.0);
          this._drawSmokeOverHorizon(ctx, rect, t);
          this._drawTimeTag(ctx, '02:17 • ШОССЕ 41', w, h);

        } else {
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
        }

        // Smooth cinema fades between shots
        const cuts = [T_S2_START, T_S3_START, T_CARD_START, T_S5_START, T_LIVE_START];
        let blackA = 0;
        if (t < 0.45) blackA = Math.max(blackA, 1 - t / 0.45);
        for (let i = 0; i < cuts.length; i++) {
          const d = Math.abs(t - cuts[i]);
          if (d < 0.24) blackA = Math.max(blackA, 1 - d / 0.24);
        }
        if (blackA > 0.01) {
          ctx.fillStyle = 'rgba(3, 5, 10, ' + Math.min(1, blackA).toFixed(3) + ')';
          ctx.fillRect(0, 0, w, h);
        }
      } else {
        const lt = t - T_LIVE_START;
        if (lt < 0.45) {
          ctx.fillStyle = 'rgba(3, 5, 10, ' + (1 - lt / 0.45).toFixed(3) + ')';
          ctx.fillRect(0, 0, w, h);
        }
      }

      // CINEMA LETTERBOX BARS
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

      // PURE CINEMA MOVIE SUBTITLES (ZERO boxes / windows / borders!)
      for (let i = 0; i < SUBTITLES.length; i++) {
        const sub = SUBTITLES[i];
        if (t >= sub.t0 && t <= sub.t1) {
          const fade = Math.min(1, (t - sub.t0) / 0.22) * Math.min(1, (sub.t1 - t) / 0.22);
          this._drawMovieSubtitle(ctx, w, h, sub, fade, barH);
          break;
        }
      }

      ctx.restore();
    },

    _drawTimeTag(ctx, text, w, h) {
      const topY = Math.round(h * 0.085) + 18;
      ctx.save();
      ctx.font = '700 12px Consolas, "Courier New", monospace';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.shadowColor = 'rgba(0, 0, 0, 0.96)';
      ctx.shadowBlur = 8;
      ctx.fillStyle = 'rgba(226, 232, 240, 0.86)';
      ctx.fillText(text, 22, topY);
      ctx.restore();
    },

    _drawMovieSubtitle(ctx, w, h, sub, fade, barH) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, fade));
      const fontSize = Math.round(Math.max(14, Math.min(18.5, w * 0.017)));
      ctx.font = '600 ' + fontSize + 'px "Segoe UI", system-ui, sans-serif';
      const maxTextW = Math.min(760, w - 56);
      const words = sub.text.split(' ');
      const lines = [];
      let cur = '';
      for (let i = 0; i < words.length; i++) {
        const test = cur ? (cur + ' ' + words[i]) : words[i];
        if (ctx.measureText(test).width > maxTextW && cur) {
          lines.push(cur);
          cur = words[i];
        } else {
          cur = test;
        }
      }
      if (cur) lines.push(cur);

      const lineH = Math.round(fontSize * 1.38);
      const totalH = lines.length * lineH;
      const baseY = h - barH - totalH - 18;

      // Soft bottom readability gradient ONLY (invisible edge, NO box or UI border!)
      const bgGrad = ctx.createLinearGradient(0, baseY - 38, 0, h - barH + 2);
      bgGrad.addColorStop(0, 'rgba(3, 5, 10, 0)');
      bgGrad.addColorStop(0.55, 'rgba(3, 5, 10, 0.52)');
      bgGrad.addColorStop(1, 'rgba(3, 5, 10, 0.78)');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, baseY - 38, w, (h - barH + 2) - (baseY - 38));

      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.shadowColor = 'rgba(0, 0, 0, 0.98)';
      ctx.shadowBlur = 10;
      ctx.lineWidth = 3.2;
      ctx.strokeStyle = 'rgba(3, 5, 10, 0.92)';

      // Subtle speaker tag right above line
      ctx.font = '700 ' + Math.round(Math.max(10.5, fontSize * 0.68)) + 'px Consolas, monospace';
      ctx.strokeText(sub.speaker, w * 0.5, baseY - 17);
      ctx.fillStyle = sub.color || '#fcd34d';
      ctx.fillText(sub.speaker, w * 0.5, baseY - 17);

      // Clean pure cinema subtitle text
      ctx.font = '600 ' + fontSize + 'px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = '#f8fafc';
      for (let i = 0; i < lines.length; i++) {
        const ly = baseY + i * lineH;
        ctx.strokeText(lines[i], w * 0.5, ly);
        ctx.fillText(lines[i], w * 0.5, ly);
      }
      ctx.restore();
    }
  };

  global.CutsceneSys = CutsceneSys;
})(window);
