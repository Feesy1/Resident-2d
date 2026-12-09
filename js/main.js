(function (global) {
  'use strict';

  // ============================================================================
  // STANDALONE HTML5 SURVIVAL ENGINE — «911: ПОСЛЕДНЯЯ СМЕНА»
  // ============================================================================

  const Game = {
    viewW: 1280,
    viewH: 720,
    cameraX: 0,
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
    _doorTrans: null,

    _bgCanvas: null,
    _bgCtx: null,
    _fxCanvas: null,
    _fxCtx: null,
    _lastTs: 0,

    init() {
      this._bgCanvas = document.getElementById('bg-canvas');
      this._bgCtx = this._bgCanvas.getContext('2d', { alpha: false });
      this._fxCanvas = document.getElementById('fx-canvas');
      this._fxCtx = this._fxCanvas.getContext('2d');

      global.StageWebGL.init(document.getElementById('puppet-canvas'));
      global.InputSys.init(this._bgCanvas);
      global.HudSys.init();

      this._resize();
      window.addEventListener('resize', () => this._resize());

      const progEl = document.getElementById('load-progress');
      const startBtn = document.getElementById('btn-start-game');
      if (startBtn) startBtn.disabled = true;

      Promise.all([
        global.DQSRig.preloadAll((u) => {
          if (progEl) progEl.textContent = 'Загрузка персонажей и мира: ' + Math.round(u * 50) + '%';
        }),
        global.WorldRender.preloadAll((u) => {
          if (progEl) progEl.textContent = 'Загрузка персонажей и мира: ' + Math.round(50 + u * 50) + '%';
        })
      ]).then(() => {
        if (progEl) progEl.textContent = 'Готово к выходу на смену.';
        if (startBtn) startBtn.disabled = false;
        // Render moody idle rainy highway behind title screen!
        global.WorldData.reset(this.viewH);
        this.player = global.PlayerSys.create();
        global.ZombieSys.reset();
      });

      this._lastTs = performance.now();
      requestAnimationFrame((ts) => this._loop(ts));
    },

    _resize() {
      const rw = Math.max(640, window.innerWidth || 1280);
      const rh = Math.max(360, window.innerHeight || 720);
      // Maintain crisp 720p virtual height so proportions match 1:1 on all monitors
      this.viewH = 720;
      this.viewW = Math.round(720 * (rw / rh));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      [this._bgCanvas, this._fxCanvas].forEach((c) => {
        c.width = Math.round(this.viewW * dpr);
        c.height = Math.round(this.viewH * dpr);
      });
      this._bgCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      this._fxCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

      global.WorldData.syncMetrics(this.viewH);
      global.StageWebGL.resize(this.viewW, this.viewH);
    },

    startNew() {
      global.AudioSys.unlock();
      global.AudioSys.startAmbience();
      global.AudioSys.setInteriorMuffle(false);

      document.getElementById('screen-title').classList.add('hidden');
      document.getElementById('modal-debrief').classList.add('hidden');
      document.getElementById('hud').classList.remove('hidden');
      global.HudSys.closeModals();

      global.WorldData.reset(this.viewH);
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
      this._doorTrans = null;
      global.HudSys._syncCursor();
      global.HudSys.showWhisper('Связь мертва. Загляни в багажник патрульной и двигай к трассе…', 4.6);
    },

    isUiBlocked() {
      return !this.running || this.ended || global.HudSys.isModalOpen();
    },

    isTransitioning() {
      return !!this._doorTrans;
    },

    addShake(mag, dur) {
      this.shakeMag = Math.max(this.shakeMag, mag);
      this.shakeTime = Math.max(this.shakeTime, dur);
    },

    toggleBreaker(idx) {
      const wd = global.WorldData;
      wd.breakerSwitches[idx] = !wd.breakerSwitches[idx];
      if (global.AudioSys) global.AudioSys.playFlashlight();
      global.HudSys.renderBreaker();
      const v = (wd.breakerSwitches[0] ? 80 : 0) + (wd.breakerSwitches[1] ? 60 : 0) + (wd.breakerSwitches[2] ? 140 : 0);
      if (v === 220 && !wd.powerRestored) {
        wd.powerRestored = true;
        if (global.AudioSys) global.AudioSys.playPickup();
        setTimeout(() => {
          global.HudSys.closeModals();
          this.addShake(3.5, 0.14);
          global.VfxSys.addCue(wd.ix(0.96), wd.intGasGroundY - 170, '220V ПОДАНО — ДВЕРЬ ПОДСОБКИ РАЗБЛОКИРОВАНА', '#4ade80', 'int_gas');
        }, 260);
      }
    },

    tryInteract() {
      const it = this.activeInteract;
      const p = this.player;
      const wd = global.WorldData;
      if (!it || !p) return false;
      const ix = wd.getInteractableX(it);

      if (it.kind === 'cruiser_trunk' && !it.used) {
        it.used = true;
        wd.cruiserTrunkOpen = true;
        p.reserve.pistol += 6;
        p.medkits += 1;
        p.shells += 2;
        if (global.AudioSys) global.AudioSys.playDoor(false);
        global.VfxSys.addCue(ix, p.y - 135, '+6 ПАТР. 9ММ • АПТЕЧКА', '#e2e8f0', wd.scene);
        return true;
      }

      if (it.kind === 'sedan') {
        if (!it.used && p.hasCrowbar) {
          it.used = true;
          wd.sedanTrunkOpen = true;
          p.reserve.pistol += 5;
          if (!p.trophies.includes('incasso_case')) p.trophies.push('incasso_case');
          if (global.AudioSys) global.AudioSys.playCrowbar();
          global.VfxSys.addCue(ix, p.y - 140, 'КЕЙС ИНКАССАТОРА • +5 ПАТР.', '#fde047', wd.scene);
          return true;
        }
        wd.carAlarmTimer = 5.5;
        if (global.AudioSys) global.AudioSys.playDoor(true);
        global.ZombieSys.alertBySound(ix, 0, 520, 'exterior', false);
        global.VfxSys.addCue(ix, p.y - 135, it.used ? 'СИГНАЛКА!' : 'БАГАЖНИК ЗАКЛИНИЛО — НУЖЕН ЛОМ', '#fbbf24', wd.scene);
        return true;
      }

      if (it.kind === 'gas_counter' && !it.used) {
        it.used = true;
        p.hasCrowbar = true;
        p.reserve.pistol += 6;
        if (global.AudioSys) global.AudioSys.playCrowbar();
        global.VfxSys.addCue(ix, p.y - 175, 'НАЙДЕН ЛОМ • +6 ПАТР. 9ММ', '#fde047', wd.scene);
        return true;
      }

      if (it.kind === 'breaker') {
        if (!wd.powerRestored) global.HudSys.openBreaker();
        return true;
      }

      if (it.kind === 'gas_back_door') {
        if (!wd.powerRestored) {
          if (global.AudioSys) global.AudioSys.playDoor(true);
          global.VfxSys.addCue(ix, p.y - 170, 'МАГНИТНЫЙ ЗАМОК — НЕТ 220V', '#f87171', wd.scene);
          return false;
        }
        if (!wd.gasBackroomOpen) {
          wd.gasBackroomOpen = true;
          if (global.AudioSys) global.AudioSys.playDoor(false);
          global.VfxSys.addCue(ix, p.y - 175, 'ДВЕРЬ ПОДСОБКИ ОТКРЫТА', '#4ade80', wd.scene);
          return true;
        }
        return false;
      }

      if (it.kind === 'gas_locker' && !it.used) {
        it.used = true;
        wd.gasLockerOpen = true;
        p.hasSilencer = true;
        p.silencerAttached = true;
        p.reserve.pistol += 6;
        p.medkits += 1;
        if (!p.trophies.includes('cdc_drive')) p.trophies.push('cdc_drive');
        if (global.AudioSys) global.AudioSys.playPickup();
        global.VfxSys.addCue(ix, p.y - 180, 'ГЛУШИТЕЛЬ 9ММ • ФЛЕШКА ЦКЗ', '#4ade80', wd.scene);
        return true;
      }

      if (it.kind === 'motel_reception' && !it.used) {
        it.used = true;
        p.reserve.pistol += 5;
        p.medkits += 1;
        if (global.AudioSys) global.AudioSys.playPickup();
        global.VfxSys.addCue(ix, p.y - 135, '+5 ПАТР. 9ММ • АПТЕЧКА', '#e2e8f0', wd.scene);
        return true;
      }

      if (it.kind === 'stairs_l') {
        p.onStairs = 'left'; p.crouching = false; p.x = wd.wx(3, 0.27); p.facing = 1; return true;
      }
      if (it.kind === 'stairs_r') {
        p.onStairs = 'right'; p.crouching = false; p.x = wd.wx(3, 0.92); p.facing = -1; return true;
      }

      if (it.kind === 'door_204') {
        if (!wd.room204BrokenIn) {
          if (!p.hasCrowbar) {
            p.doorReach = 0.8;
            if (global.AudioSys) global.AudioSys.playDoor(true);
            global.VfxSys.addCue(ix, p.y - 135, 'ЗАКЛИНИЛО — НУЖЕН ЛОМ', '#f87171', wd.scene);
            return false;
          }
          wd.room204BrokenIn = true;
          if (global.AudioSys) global.AudioSys.playCrowbar();
          global.VfxSys.spawnSparks(ix, p.y - 75, 0, 10, '#facc15', wd.scene);
          global.VfxSys.addCue(ix, p.y - 138, 'ДВЕРЬ ВЗЛОМАНА ЛОМОМ', '#4ade80', wd.scene);
          return true;
        }
        this._startDoorTrans(it.targetScene, wd.ix(it.entryU), 0, 1);
        return true;
      }

      if (it.kind === 'door') {
        const destX = it.targetScene === 'exterior' ? wd.wx(it.returnZone, it.returnU) : wd.ix(it.entryU);
        const destFl = it.targetScene === 'exterior' ? (it.returnFloor || 0) : 0;
        this._startDoorTrans(it.targetScene, destX, destFl, it.stepDir || 0);
        return true;
      }

      if (it.kind === 'motel_board' && !it.used) {
        it.used = true;
        p.hasKeycard = true;
        p.armor = p.maxArmor;
        if (global.AudioSys) global.AudioSys.playPickup();
        global.VfxSys.addCue(ix, p.y - 175, 'КАРТА КПП-7 • БРОНЕЖИЛЕТ +60', '#38bdf8', wd.scene);
        return true;
      }

      if (it.kind === 'motel_guncase' && !it.used) {
        it.used = true;
        wd.motelCaseOpen = true;
        if (!p.ownedWeapons.includes('doublebarrel')) p.ownedWeapons.push('doublebarrel');
        p.mag.doublebarrel = 2;
        p.reserve.doublebarrel += 4;
        if (!p.trophies.includes('volkov_blueprint')) p.trophies.push('volkov_blueprint');
        if (global.AudioSys) global.AudioSys.playPickup();
        global.VfxSys.addCue(ix, p.y - 180, 'ДВУСТВОЛКА 12К • ПАПКА ВОЛКОВА', '#fde047', wd.scene);
        return true;
      }

      if (it.kind === 'kpp_terminal' && !wd.kppUnlocked) {
        if (!p.hasKeycard) {
          if (global.AudioSys) global.AudioSys.playDoor(true);
          global.VfxSys.addCue(ix, p.y - 140, 'НУЖНА КЛЮЧ-КАРТА КПП-7', '#f87171', wd.scene);
          return false;
        }
        wd.kppUnlocked = true;
        wd.kppSirenTimer = 9.0;
        if (global.AudioSys) global.AudioSys.playGateMotor();
        this.addShake(6, 0.25);
        global.ZombieSys.spawnKppDefenseWave();
        global.HudSys.showWhisper('Сирена подняла заражённых с трассы — держись, пока ворота поднимаются!', 5.0);
        return true;
      }

      if (it.kind === 'exit' && !wd.isGateBlocking()) {
        this.finish(true);
        return true;
      }
      return false;
    },

    _startDoorTrans(targetScene, destX, destFloor, stepDir) {
      if (this._doorTrans) return;
      if (global.AudioSys) global.AudioSys.playDoor(false);
      this._doorTrans = { phase: 'out', t: 0, targetScene, destX, destFloor, stepDir, startStepX: destX };
    },

    finish(victory) {
      if (this.ended) return;
      this.ended = true;
      global.HudSys.closeModals();
      global.HudSys.showDebrief(victory, this);
    },

    _update(dt) {
      const inp = global.InputSys;
      const wd = global.WorldData;
      const p = this.player;

      if (this.running && !this.ended) {
        if (inp.consume('Tab') || inp.consume('KeyI')) global.HudSys.toggleBackpack();
        if (inp.consume('Escape') && global.HudSys.isModalOpen()) global.HudSys.closeModals();
      }

      this.time += dt;
      global.WorldRender.updateWeather(dt, this);

      if (!this.running || this.ended) {
        inp.endFrame();
        return;
      }

      if (this.hitstop > 0) {
        this.hitstop = Math.max(0, this.hitstop - dt);
        inp.endFrame();
        return;
      }

      if (!global.HudSys.isModalOpen()) {
        this.elapsed += dt;
      }

      // Smooth animated door transition state machine
      if (this._doorTrans) {
        const tr = this._doorTrans;
        tr.t += dt;
        if (tr.phase === 'out') {
          p.doorReach = Math.min(1, tr.t / 0.14);
          this.fadeAlpha = Math.min(1, tr.t / 0.26);
          if (tr.t >= 0.28) {
            wd.scene = tr.targetScene;
            wd.worldWidth = wd.getSceneWidth(wd.scene);
            if (global.AudioSys) global.AudioSys.setInteriorMuffle(wd.scene !== 'exterior');
            p.x = tr.destX;
            p.floor = tr.destFloor;
            p.onStairs = null;
            p.y = p.floor === 1 ? wd.balconyY : wd.getActiveGroundY(wd.scene);
            p.vx = 0;
            p.crouching = false;
            p.crouchToggled = false;
            if (wd.scene !== 'exterior') { p.facing = 1; p.flashlightOn = true; }
            global.VfxSys.clearRoomTransients();
            this.cameraX = Math.max(0, Math.min(wd.worldWidth - this.viewW, p.x - this.viewW * 0.42));
            tr.phase = 'in';
            tr.t = 0;
            tr.startStepX = p.x;
            p.doorReach = 0;
          }
        } else {
          this.fadeAlpha = Math.max(0, 1 - tr.t / 0.32);
          if (tr.stepDir && tr.t < 0.26) {
            p.x = tr.startStepX + tr.stepDir * 30 * (tr.t / 0.26);
            p.vx = tr.stepDir * 95;
          } else {
            p.vx = 0;
          }
          if (tr.t >= 0.34) {
            this.fadeAlpha = 0;
            p.vx = 0;
            this._doorTrans = null;
          }
        }
      } else if (this.fadeAlpha > 0) {
        this.fadeAlpha = Math.max(0, this.fadeAlpha - dt * 2.2);
      }

      if (!global.HudSys.isModalOpen()) {
        global.PlayerSys.update(dt, this);
        global.ZombieSys.update(dt, this);
        global.VfxSys.update(dt);

        // Update thrown brass decoys
        for (let i = wd.decoys.length - 1; i >= 0; i--) {
          const d = wd.decoys[i];
          d.t += dt;
          const u = Math.min(1, d.t / d.dur);
          d.x = d.sx + (d.tx - d.sx) * u;
          d.y = d.sy + (d.ty - d.sy) * u - Math.sin(u * Math.PI) * 80;
          if (u >= 1) {
            if (global.AudioSys) global.AudioSys.playShellDrop();
            global.VfxSys.spawnRing(d.tx, d.ty - 6, 90, 'rgba(148, 163, 184, 0.55)', d.scene);
            global.ZombieSys.alertBySound(d.tx, d.floor, 430, d.scene, false);
            wd.decoys.splice(i, 1);
          }
        }

        // Gas fire ongoing burn
        if (wd.gasFireTimer > 0) {
          wd.gasFireTimer = Math.max(0, wd.gasFireTimer - dt);
          wd.gasFireTick -= dt;
          if (wd.gasFireTick <= 0 && wd.scene === 'exterior') {
            wd.gasFireTick = 0.4;
            global.ZombieSys.damageInRadius(wd.wx(2, 0.28), wd.groundY, 170, 22, 'exterior', 0, true);
          }
        }

        if (wd.carAlarmTimer > 0) wd.carAlarmTimer = Math.max(0, wd.carAlarmTimer - dt);
        if (wd.kppSirenTimer > 0) wd.kppSirenTimer = Math.max(0, wd.kppSirenTimer - dt);

        // Rising KPP-7 riveted steel gate
        if (wd.kppUnlocked && wd.kppGateAnim < 1) {
          const prevOpen = wd.kppGateAnim >= 0.56;
          wd.kppGateAnim = Math.min(1, wd.kppGateAnim + dt / 7.5);
          if (wd.scene === 'exterior' && Math.random() < dt * 7) {
            global.VfxSys.spawnSparks(wd.wx(5, 0.742), Math.round(this.viewH * 0.30), -1, 2, '#fde047', 'exterior');
          }
          if (!prevOpen && wd.kppGateAnim >= 0.56) {
            global.VfxSys.addCue(wd.wx(5, 0.80), wd.groundY - 145, 'ПРОХОД ОТКРЫТ!', '#4ade80', 'exterior');
          }
        }

        // Auto-extract past raised KPP-7 gate
        if (wd.scene === 'exterior' && !wd.isGateBlocking() && p.x >= wd.wx(5, 0.89)) {
          this.finish(true);
        }

        // Nearest interactive world point
        let best = null, bestD = 1e9;
        if (!this.isTransitioning() && !p.onStairs) {
          for (let i = 0; i < wd.interactables.length; i++) {
            const it = wd.interactables[i];
            if (it.scene !== wd.scene || (it.floor || 0) !== (p.floor || 0)) continue;
            if (it.used && !it.reusable) continue;
            if (it.kind === 'breaker' && wd.powerRestored) continue;
            if (it.kind === 'gas_back_door' && wd.gasBackroomOpen) continue;
            if (it.kind === 'kpp_terminal' && wd.kppUnlocked) continue;
            if (it.kind === 'exit' && wd.isGateBlocking()) continue;
            const d = Math.abs(p.x - wd.getInteractableX(it));
            if (d <= it.radius && d < bestD) { best = it; bestD = d; }
          }
        }
        this.activeInteract = best;
      }

      // Smooth camera tracking with slight look-ahead toward mouse aim!
      const lookAhead = p ? Math.max(-110, Math.min(110, (p.aimWorldX - p.x) * 0.16)) : 0;
      const targetCam = Math.max(0, Math.min(Math.max(0, wd.worldWidth - this.viewW), (p ? p.x : 0) + lookAhead - this.viewW * 0.44));
      this.cameraX += (targetCam - this.cameraX) * Math.min(1, dt * 6.5);

      // Screen shake decay
      if (this.shakeTime > 0) {
        this.shakeTime = Math.max(0, this.shakeTime - dt);
        const k = this.shakeTime > 0 ? this.shakeMag : 0;
        this.shakeX = (Math.random() - 0.5) * 2 * k;
        this.shakeY = (Math.random() - 0.5) * 2 * k;
        this.shakeMag *= Math.pow(0.05, dt);
      } else {
        this.shakeX = 0; this.shakeY = 0;
      }

      global.HudSys.update(dt, this);
      inp.endFrame();
    },

    _render() {
      const wd = global.WorldData;
      const wr = global.WorldRender;
      const sp = global.StageWebGL;
      const dqs = global.DQSRig;
      const p = this.player;

      wr.renderBackground(this._bgCtx, this);

      if (sp.ready && dqs.ready) {
        sp.beginFrame(this.viewW, this.viewH, this.cameraX, this.shakeX, this.shakeY);
        const sc = wd.getEntityScaleMult(wd.scene);
        const isInt = wd.scene !== 'exterior';

        // Zombies first (dead bodies behind living)
        const zs = global.ZombieSys.zombies;
        for (let pass = 0; pass < 2; pass++) {
          for (let i = 0; i < zs.length; i++) {
            const z = zs[i];
            if (z.scene !== wd.scene) continue;
            if ((pass === 0) !== z.dead) continue;
            if (z.x + 220 < this.cameraX || z.x - 220 > this.cameraX + this.viewW) continue;
            const L = wr.sampleWorldLight(z.x, z.y, this, true);
            dqs.queueZombie(z, { time: this.time, scaleMult: sc, light: { r: L.r, g: L.g, b: L.b }, heroX: p ? p.x : 0, isInterior: isInt });
          }
        }

        // Hero
        if (p) {
          const Lh = wr.sampleWorldLight(p.x, p.y, this, false);
          dqs.queueHero(p, { time: this.time, scaleMult: sc, light: { r: Lh.r, g: Lh.g, b: Lh.b }, isInterior: isInt });
        }
        sp.endFrame();
      }

      wr.renderForeground(this._fxCtx, this);
      global.HudSys.renderCrosshair(this._fxCtx, this);
    },

    _loop(ts) {
      const dt = Math.min(0.05, Math.max(0.001, (ts - this._lastTs) / 1000));
      this._lastTs = ts;
      this._update(dt);
      this._render();
      requestAnimationFrame((t) => this._loop(t));
    }
  };

  global.Game = Game;
  window.addEventListener('DOMContentLoaded', () => Game.init());
})(window);
