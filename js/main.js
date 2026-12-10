(function (global) {
  'use strict';

  // ============================================================================
  // GOLD-STANDARD VERTICAL SLICE ENGINE — «911: ПОСЛЕДНЯЯ СМЕНА • ШОССЕ 41»
  // ============================================================================

  const Game = {
    worldH: 720,
    viewW: 1280,
    viewH: 720,
    cameraX: 0,
    cameraY: 0,
    time: 0,
    elapsed: 0,
    running: false,
    ended: false,
    kills: 0,
    hitstop: 0,
    shakeMag: 0,
    shakeTime: 0,
    shakeX: 0,
    shakeY: 0,

    player: null,
    activeInteract: null,
    fadeAlpha: 0,

    _bgCanvas: null,
    _bgCtx: null,
    _fxCanvas: null,
    _fxCtx: null,
    _rootEl: null,
    _lastCssW: 0,
    _lastCssH: 0,
    _lastDpr: 0,
    _isPortrait: false,
    _lastTs: 0,

    init() {
      this._rootEl = document.getElementById('game-root');
      this._bgCanvas = document.getElementById('bg-canvas');
      this._bgCtx = this._bgCanvas.getContext('2d', { alpha: false });
      this._fxCanvas = document.getElementById('fx-canvas');
      this._fxCtx = this._fxCanvas.getContext('2d');

      global.StageWebGL.init(document.getElementById('puppet-canvas'));
      global.InputSys.init(this._bgCanvas);
      global.HudSys.init();

      this._resize(true);
      const scheduleResize = () => {
        this._resize(false);
        setTimeout(() => this._resize(false), 120);
        setTimeout(() => this._resize(false), 380);
      };
      window.addEventListener('resize', scheduleResize);
      window.addEventListener('orientationchange', scheduleResize);
      if (window.screen && window.screen.orientation && window.screen.orientation.addEventListener) {
        window.screen.orientation.addEventListener('change', scheduleResize);
      }
      if (window.visualViewport && window.visualViewport.addEventListener) {
        window.visualViewport.addEventListener('resize', scheduleResize);
      }
      document.addEventListener('fullscreenchange', scheduleResize);

      const progEl = document.getElementById('load-progress');
      const startBtn = document.getElementById('btn-start-game');
      if (startBtn) startBtn.disabled = true;

      Promise.all([
        global.DQSRig.preloadAll((u) => {
          if (progEl) progEl.textContent = 'Загрузка моделей и слоёв мира: ' + Math.round(u * 50) + '%';
        }),
        global.WorldRender.preloadAll((u) => {
          if (progEl) progEl.textContent = 'Загрузка моделей и слоёв мира: ' + Math.round(50 + u * 50) + '%';
        })
      ]).then(() => {
        if (progEl) progEl.textContent = 'Готово к выходу на смену.';
        if (startBtn) startBtn.disabled = false;
        global.WorldData.reset(this.worldH);
        this.player = global.PlayerSys.create();
        global.ZombieSys.reset();
      });

      this._lastTs = performance.now();
      requestAnimationFrame((ts) => this._loop(ts));
    },

    _measureCssViewport() {
      const rect = this._rootEl && this._rootEl.getBoundingClientRect ? this._rootEl.getBoundingClientRect() : null;
      const vv = window.visualViewport;
      const w = (rect && rect.width > 50) ? rect.width : ((vv && vv.width) || window.innerWidth || 1280);
      const h = (rect && rect.height > 50) ? rect.height : ((vv && vv.height) || window.innerHeight || 720);
      return { w: Math.max(160, Math.round(w)), h: Math.max(160, Math.round(h)) };
    },

    requestLandscapeFullscreen() {
      const el = document.documentElement;
      const lockOri = () => {
        try {
          if (window.screen && window.screen.orientation && window.screen.orientation.lock) {
            window.screen.orientation.lock('landscape').catch(() => {});
          }
        } catch (_) {}
      };
      try {
        const req = el.requestFullscreen || el.webkitRequestFullscreen || el.msRequestFullscreen;
        if (req && !document.fullscreenElement && !document.webkitFullscreenElement) {
          const p = req.call(el);
          if (p && p.then) p.then(() => { lockOri(); this._resize(true); }).catch(() => lockOri());
          else lockOri();
        } else {
          lockOri();
        }
      } catch (_) {
        lockOri();
      }
    },

    toggleFullscreen() {
      try {
        if (document.fullscreenElement || document.webkitFullscreenElement) {
          const ex = document.exitFullscreen || document.webkitExitFullscreen;
          if (ex) ex.call(document);
        } else {
          this.requestLandscapeFullscreen();
        }
      } catch (_) {}
    },

    _resize(force) {
      const vp = this._measureCssViewport();
      const dpr = Math.max(1, Math.min(window.devicePixelRatio || 1, 2));
      const isTouch = !!(global.InputSys && global.InputSys.isTouch);
      const isPortrait = vp.h > vp.w + 20;
      this._isPortrait = isPortrait;
      if (document.body) {
        document.body.classList.toggle('is-portrait', isPortrait);
      }

      if (!force && Math.abs(vp.w - this._lastCssW) <= 1 && Math.abs(vp.h - this._lastCssH) <= 1 && dpr === this._lastDpr && this._lastTouch === isTouch) {
        return;
      }
      this._lastCssW = vp.w;
      this._lastCssH = vp.h;
      this._lastDpr = dpr;
      this._lastTouch = isTouch;

      // Exact 1:1 aspect ratio match to rendered CSS box -> ZERO stretching!
      // On phones & ultra-wide screens (e.g. iPhone Safari 844x270 with tab bar), zoom vertically
      // into the highway action band so characters stay BIG & readable just like PC (~1040-1300px wide),
      // instead of zooming out to show the entire 2560px highway at once!
      const aspect = vp.w / Math.max(1, vp.h);
      this.worldH = 720;
      if (isTouch && !isPortrait) {
        const targetW = 1040;
        const clampedH = Math.max(418, Math.min(720, Math.round(targetW / aspect)));
        this.viewH = clampedH;
        this.viewW = Math.round(clampedH * aspect);
        this.cameraY = this.viewH < 720 ? Math.max(0, Math.round(706 - this.viewH)) : 0;
      } else if (!isPortrait && aspect > 1.92) {
        const clampedH = Math.max(500, Math.min(720, Math.round(1360 / aspect)));
        this.viewH = clampedH;
        this.viewW = Math.round(clampedH * aspect);
        this.cameraY = this.viewH < 720 ? Math.max(0, Math.round(712 - this.viewH)) : 0;
      } else {
        this.viewH = 720;
        this.viewW = Math.max(240, Math.round(720 * aspect));
        this.cameraY = 0;
      }

      [this._bgCanvas, this._fxCanvas].forEach((c) => {
        c.width = Math.round(this.viewW * dpr);
        c.height = Math.round(this.viewH * dpr);
      });
      this._bgCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      this._fxCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

      global.WorldData.syncMetrics(this.worldH);
      global.StageWebGL.resize(this.viewW, this.viewH, this.worldH, this.cameraY);
    },

    startNew() {
      global.AudioSys.unlock();
      global.AudioSys.startAmbience();
      global.AudioSys.setInteriorMuffle(false);
      if (global.InputSys && global.InputSys.isTouch) {
        this.requestLandscapeFullscreen();
      }
      this._resize(true);

      document.getElementById('screen-title').classList.add('hidden');
      document.getElementById('modal-debrief').classList.add('hidden');
      document.getElementById('hud').classList.remove('hidden');
      global.HudSys.closeModals();

      global.WorldData.reset(this.worldH);
      global.VfxSys.reset();
      global.DQSRig.resetHeroState();
      this.player = global.PlayerSys.create();
      global.ZombieSys.reset();

      this.running = true;
      this.ended = false;
      this.elapsed = 0;
      this.kills = 0;
      this.cameraX = 0;
      this.fadeAlpha = 0.85;
      global.HudSys._syncCursor();
      global.HudSys.showWhisper('02:17. Шоссе 41. В магазине пять патронов — проверь багажник патрульной.', 3.8);
    },

    isPortraitBlocked() {
      return !!(this._isPortrait && global.InputSys && global.InputSys.isTouch);
    },

    isUiBlocked() {
      return !this.running || this.ended || this.isPortraitBlocked() || global.HudSys.isModalOpen();
    },

    addShake(mag, dur) {
      this.shakeMag = Math.max(this.shakeMag, mag);
      this.shakeTime = Math.max(this.shakeTime, dur);
    },

    tryInteract() {
      const it = this.activeInteract;
      const p = this.player;
      if (!it || !p || p.actionTask) return false;

      // Locked Quarantine Checkpoint Gate — cannot sprint past without Quarantine Pass from Red Sedan!
      if (it.kind === 'checkpoint_end') {
        if (!p.evidence.includes('sedan_pass')) {
          if (global.AudioSys && global.AudioSys.playKeycardBeep) global.AudioSys.playKeycardBeep(false);
          global.HudSys.showWhisper('Калитка кордона на электронном замке! Нужен пропуск карантина — ищи в багажнике красного седана.', 4.8);
          return true;
        }
        p.reloading = false;
        p.actionTask = { kind: 'checkpoint_end', label: 'СЧИТЫВАНИЕ ПРОПУСКА...', t: 0, dur: 1.4, targetIt: it };
        if (global.AudioSys) global.AudioSys.playTrunkWork();
        return true;
      }

      // Actions with real-time survival cost (1.1-1.8s — zombies keep closing in!)
      const TIMED = {
        cruiser_trunk: { dur: 1.5, label: 'ОБЫСК БАГАЖНИКА...' },
        partner_gear:  { dur: 1.1, label: 'ОСМОТР СНАРЯЖЕНИЯ...' },
        sedan_hood:    { dur: 1.8, label: 'СБРОС КЛЕММЫ АКБ...' },
        sedan_trunk:   { dur: 1.6, label: 'ВЗЛОМ БАГАЖНИКА...' }
      };
      const spec = TIMED[it.kind];
      if (spec && !it.used) {
        p.reloading = false;
        p.actionTask = { kind: it.kind, label: spec.label, t: 0, dur: spec.dur, targetIt: it };
        if (global.AudioSys) global.AudioSys.playTrunkWork();
        return true;
      }
      return this.completeInteract(it);
    },

    completeInteract(it) {
      const p = this.player;
      const wd = global.WorldData;
      if (!it || !p) return false;
      const ix = wd.getInteractableX(it);
      p.doorReach = 0.75;

      if (it.kind === 'cruiser_radio') {
        wd.cruiserRadioHeard = true;
        wd.knowsOrlov = true;
        if (global.AudioSys) global.AudioSys.playRadioStatic();
        global.HudSys.showWhisper('РАЦИЯ 911: «…Орлов пошёл проверить красный седан три минуты назад… в лесу за сеткой кто-то есть… [помехи]»', 6.0);
        return true;
      }

      if (it.kind === 'cruiser_trunk' && !it.used) {
        it.used = true;
        wd.cruiserTrunkOpen = true;
        wd.knowsOrlov = true;
        // Strict ammo scarcity: 5 starting rounds vs 7+ enemies! Partner already took the spare ammo box.
        p.medkits += 1;
        if (!p.evidence.includes('dispatch_clipboard')) p.evidence.push('dispatch_clipboard');
        if (global.AudioSys) global.AudioSys.playDoor(false);
        global.HudSys.showWhisper('Патронов нет — Орлов забрал коробку с собой. Взял аптечку и сводку 911. Береги 5 пуль.', 5.0);
        return true;
      }

      if (it.kind === 'partner_gear' && !it.used) {
        it.used = true;
        wd.partnerGearTaken = true;
        wd.knowsOrlov = true;
        if (!p.evidence.includes('partner_radio')) p.evidence.push('partner_radio');
        if (global.AudioSys) global.AudioSys.playRadioStatic();
        if (!wd.horrorBeatTriggered) {
          wd.horrorBeatTriggered = true;
          wd.lamp2BlackoutTimer = 2.6;
        }
        global.HudSys.showWhisper('Фуражка и разбитая рация Орлова… на кассете осталась запись. Тихо — впереди кто-то идёт!', 5.4);
        return true;
      }

      if (it.kind === 'sedan_hood' && !it.used) {
        it.used = true;
        wd.sedanBatteryCut = true;
        if (global.AudioSys) global.AudioSys.playBatterySpark();
        if (global.VfxSys) global.VfxSys.spawnSparks(ix, wd.groundY - 96, 0, 14, '#7dd3fc');
        global.HudSys.showWhisper('Клемма АКБ сброшена — сигнализация седана обесточена. Багажник можно вскрыть тихо.', 4.8);
        return true;
      }

      if (it.kind === 'sedan_trunk') {
        if (!it.used) {
          it.used = true;
          wd.sedanTrunkOpen = true;
          // Scarce risky loot: ONLY +2 rounds (still fewer bullets than enemies + Brutes!)
          p.reserve.pistol += 2;
          p.medkits += 1;
          if (!p.evidence.includes('sedan_pass')) p.evidence.push('sedan_pass');
          if (!wd.sedanBatteryCut) {
            wd.sedanAlarmTimer = 6.5;
            wd.sedanAlarmTriggeredEver = true;
            if (global.AudioSys) global.AudioSys.playCarAlarmPulse();
            global.ZombieSys.alertBySound(ix, 750, true);
            global.ZombieSys.spawnBreachAmbush();
            this.addShake(4.0, 0.16);
            global.HudSys.showWhisper('СРАБОТАЛА СИГНАЛИЗАЦИЯ! Нашёл всего +2 патрона и аптечку — беги!', 5.2);
          } else {
            if (global.AudioSys) global.AudioSys.playDoor(false);
            global.HudSys.showWhisper('Багажник открыт тихо: +2 патр. 9мм, аптечка и пропуск карантина.', 4.8);
          }
          return true;
        }
        return false;
      }

      if (it.kind === 'breach_flare' && !it.used) {
        it.used = true;
        wd.breachInspected = true;
        if (global.AudioSys) global.AudioSys.playPickup();
        const msg = wd.knowsOrlov
          ? 'Отбойник выгнут наружу… шашку бросил Орлов, когда отступал к «АЗС 24».'
          : 'Отбойник выгнут наружу… свежая полицейская шашка — кто-то отступал к «АЗС 24».';
        global.HudSys.showWhisper(msg, 5.0);
        return true;
      }

      if (it.kind === 'checkpoint_end') {
        wd.gateUnlocked = true;
        if (global.AudioSys && global.AudioSys.playKeycardBeep) global.AudioSys.playKeycardBeep(true);
        if (global.AudioSys && global.AudioSys.playGateMotor) global.AudioSys.playGateMotor();
        this.finish(true);
        return true;
      }
      return false;
    },

    finish(victory) {
      if (this.ended) return;
      this.ended = true;
      global.HudSys.closeModals();
      global.HudSys.showDebrief(victory, this);
    },

    _loop(ts) {
      // Self-healing every-frame viewport sync: rotating phone or toggling URL bar NEVER stretches canvas!
      this._resize(false);
      const rawDt = Math.min(0.05, Math.max(0.001, (ts - this._lastTs) / 1000));
      this._lastTs = ts;
      this._update(rawDt);
      this._render();
      requestAnimationFrame((next) => this._loop(next));
    },

    _update(dt) {
      const inp = global.InputSys;
      const wd = global.WorldData;

      if (this.running && !this.ended) {
        if (inp.consume('Tab') || inp.consume('KeyI')) {
          global.HudSys.toggleBackpack();
        }
        if (inp.consume('Escape') && global.HudSys.isModalOpen()) {
          global.HudSys.closeModals();
        }
      }

      if (this.fadeAlpha > 0) this.fadeAlpha = Math.max(0, this.fadeAlpha - dt * 1.4);

      if (this.hitstop > 0) {
        this.hitstop -= dt;
        inp.endFrame();
        return;
      }

      this.time += dt;
      if (!this.isUiBlocked()) {
        this.elapsed += dt;
        // Organic automatic intro radio crackle after 4.2s introducing partner Orlov naturally!
        if (!wd.introRadioPlayed && this.elapsed >= 4.2) {
          wd.introRadioPlayed = true;
          wd.knowsOrlov = true;
          if (!wd.cruiserRadioHeard) {
            if (global.AudioSys) global.AudioSys.playRadioStatic();
            global.HudSys.showWhisper('РАЦИЯ 911: «…Патруль 4-12, напарник Орлов ушёл вперёд к красному седану и пропал со связи…»', 5.6);
          }
        }
      }

      if (this.shakeTime > 0) {
        this.shakeTime -= dt;
        const m = this.shakeMag * Math.min(1, this.shakeTime / 0.12);
        this.shakeX = (Math.random() - 0.5) * m * 2;
        this.shakeY = (Math.random() - 0.5) * m * 2;
      } else {
        this.shakeX = 0; this.shakeY = 0; this.shakeMag = 0;
      }

      if (wd.lamp2BlackoutTimer > 0) {
        wd.lamp2BlackoutTimer = Math.max(0, wd.lamp2BlackoutTimer - dt);
      }
      if (wd.sedanAlarmTimer > 0) {
        wd.sedanAlarmTimer = Math.max(0, wd.sedanAlarmTimer - dt);
        if (global.AudioSys) global.AudioSys.playCarAlarmPulse();
      }

      global.WorldRender.updateWeather(dt, this);

      if (!this.isUiBlocked()) {
        global.PlayerSys.update(dt, this);
        global.ZombieSys.update(dt, this);
        global.VfxSys.update(dt);

        // Closest valid interactable
        const p = this.player;
        let bestIt = null;
        let bestD = 9999;
        // Update Quarantine Gate prompt dynamically once player holds the Quarantine Pass!
        for (let i = 0; i < wd.interactables.length; i++) {
          const it = wd.interactables[i];
          if (it.kind === 'checkpoint_end') {
            it.label = p.evidence.includes('sedan_pass') ? 'Открыть кордон' : 'Замок (нужен пропуск)';
          }
          if (it.used && !it.reusable) continue;
          const d = Math.abs(p.x - wd.getInteractableX(it));
          if (d <= it.radius && d < bestD) {
            bestD = d;
            bestIt = it;
          }
        }
        this.activeInteract = bestIt;
      }

      // Smooth forward-looking camera
      if (this.player) {
        const lookAhead = this.player.facing * 95;
        const maxCam = Math.max(0, wd.worldWidth - this.viewW);
        const tgtCam = Math.max(0, Math.min(maxCam, this.player.x - this.viewW * 0.44 + lookAhead));
        this.cameraX += (tgtCam - this.cameraX) * Math.min(1, dt * 6.5);
      }

      global.HudSys.update(dt, this);
      inp.endFrame();
    },

    _render() {
      const wd = global.WorldData;
      const wr = global.WorldRender;
      const p = gamePlayer(this);

      // 1. Far parallax sky + burning city smoke + NEW detailed pine forest (#bg-canvas)
      wr.renderFarSkyAndForest(this._bgCtx, this);

      // 2. UNIFIED WEBGL2 2D NORMAL-MAPPED & EMISSIVE STAGE (#puppet-canvas)
      if (global.StageWebGL.ready && global.DQSRig.ready) {
        global.StageWebGL.beginFrame(this.viewW, this.viewH, this.cameraX, this.shakeX, this.shakeY, this.time, wr.lightningAlpha, this.worldH, this.cameraY);
        const sc = wd.getEntityScaleMult();

        // Queue Hero FIRST so live muzzle world coords are exact for Flashlight/Muzzle GPU lights!
        if (p) {
          global.DQSRig.queueHero(p, { time: this.time, scaleMult: sc, isInterior: false });
        }

        // Queue dead corpses first, then living infected
        const zs = global.ZombieSys.zombies;
        for (let pass = 0; pass < 2; pass++) {
          for (let i = 0; i < zs.length; i++) {
            const z = zs[i];
            if ((pass === 0 && !z.dead) || (pass === 1 && z.dead)) continue;
            if (z.x < this.cameraX - 240 || z.x > this.cameraX + this.viewW + 240) continue;
            global.DQSRig.queueZombie(z, { time: this.time, scaleMult: sc, heroX: p ? p.x : 0, isInterior: false });
          }
        }

        // Sync ALL 8 GPU lights + normal-mapped & emissive world meshes + wet blood pools!
        wr.syncWebGLWorldAndLights(this);
        global.StageWebGL.endFrame();
      }

      // 3. Lightweight rain, smoke, tracers, compact [E] badge & crisp crosshair (#fx-canvas)
      wr.renderOverlayFx(this._fxCtx, this);
      global.HudSys.renderCrosshair(this._fxCtx, this);
    }
  };

  function gamePlayer(g) { return g.player; }

  global.Game = Game;
  window.addEventListener('DOMContentLoaded', () => Game.init());
})(window);
