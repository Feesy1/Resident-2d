(function (global) {
  'use strict';

  // ============================================================================
  // RESIDENT 2D — 2.5D SURVIVAL HORROR CORE ENGINE («911: ПОСЛЕДНЯЯ СМЕНА»)
  // - Native-resolution WebGL2 & #fx-canvas (ZERO 720p upscale blur!)
  // - Event-driven resize ONLY (ZERO 600ms DOM reflow stalls inside RAF loop!)
  // - Subpixel frame-rate independent camera smoothing (liquid 60/144/240Hz!)
  // - True 2D (x, y) interaction proximity (must walk UP to doors & cars!)
  // - Re-directed First Encounter with police protocol & live ground grapple!
  // ============================================================================

  const Game = {
    worldH: 720,
    viewW: 1280,
    viewH: 720,
    cameraX: 0,
    cameraY: 0,
    smoothLookAhead: 0,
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
    cutsceneCruiserOffsetX: 0,
    cutsceneHideHero: false,

    _bgCanvas: null,
    _fxCanvas: null,
    _fxCtx: null,
    _rootEl: null,
    _lastCssW: 0,
    _lastCssH: 0,
    _lastDpr: 0,
    _isPortrait: false,
    _lastTs: 0,
    _fpsVisible: false,
    _fpsFrames: 0,
    _fpsAccum: 0,
    _fpsCurrent: 0,

    init() {
      this._rootEl = document.getElementById('game-root');
      this._bgCanvas = document.getElementById('bg-canvas');
      if (this._bgCanvas) this._bgCanvas.style.display = 'none';
      this._fxCanvas = document.getElementById('fx-canvas');
      this._fxCtx = this._fxCanvas.getContext('2d');

      const puppetCanvas = document.getElementById('puppet-canvas');
      global.StageWebGL.init(puppetCanvas);
      global.InputSys.init(puppetCanvas || this._rootEl);
      global.HudSys.init();
      if (global.StoryDirector) global.StoryDirector.init();
      if (global.SaveSystem) global.SaveSystem.syncTitleContinueBtn();

      this._resize(true);
      const scheduleResize = () => {
        this._resize(false);
        setTimeout(() => this._resize(false), 120);
      };
      window.addEventListener('resize', scheduleResize);
      window.addEventListener('orientationchange', scheduleResize);
      if (window.screen && window.screen.orientation && window.screen.orientation.addEventListener) {
        window.screen.orientation.addEventListener('change', scheduleResize);
      }
      if (window.visualViewport && window.visualViewport.addEventListener) {
        window.visualViewport.addEventListener('resize', scheduleResize);
      }
      document.addEventListener('fullscreenchange', () => {
        scheduleResize();
        if (global.HudSys && global.HudSys.syncFullscreenBtn) global.HudSys.syncFullscreenBtn();
      });
      document.addEventListener('webkitfullscreenchange', () => {
        scheduleResize();
        if (global.HudSys && global.HudSys.syncFullscreenBtn) global.HudSys.syncFullscreenBtn();
      });
      // Optional [F3] discreet FPS & GPU renderer diagnostic toggle
      window.addEventListener('keydown', (e) => {
        if (e.code === 'F3') {
          e.preventDefault();
          this._fpsVisible = !this._fpsVisible;
          const badge = document.getElementById('fps-badge');
          if (badge) badge.classList.toggle('hidden', !this._fpsVisible);
        }
      });

      const progEl = document.getElementById('load-progress');
      const startBtn = document.getElementById('btn-start-game');
      if (startBtn) startBtn.disabled = true;

      let pRig = 0;
      let pWorld = 0;
      const syncProg = () => {
        if (!progEl) return;
        const pct = Math.min(99, Math.round((pRig * 0.45 + pWorld * 0.55) * 100));
        progEl.textContent = 'Загрузка: ' + pct + '%';
      };

      Promise.all([
        global.DQSRig.preloadAll((u) => { pRig = u; syncProg(); }),
        global.WorldRender.preloadAll((u) => { pWorld = u; syncProg(); })
      ]).then(() => {
        if (progEl) {
          progEl.textContent = (global.StageWebGL && global.StageWebGL.isSoftwareGPU)
            ? 'Готово (встроенный просмотр без GPU — для 144/240 FPS открой в Chrome/Edge).'
            : 'Готово к выходу на смену.';
        }
        if (startBtn) startBtn.disabled = false;
        const contBtn = document.getElementById('btn-continue-game');
        if (contBtn) contBtn.disabled = false;
        global.WorldData.reset(this.worldH);
        if (global.SceneManager) global.SceneManager.resetAll();
        this.player = global.PlayerSys.create();
        if (global.SceneManager) {
          global.SceneManager.loadSceneImmediate(this, 'highway_41', 'default', { skipAutosave: true });
        } else {
          global.ZombieSys.reset();
        }
        if (global.SaveSystem) global.SaveSystem.syncTitleContinueBtn();
        setTimeout(() => {
          if (global.WorldRender && global.WorldRender.preloadDeferred) {
            global.WorldRender.preloadDeferred();
          }
        }, 120);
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
      const isTouch = !!(global.InputSys && global.InputSys.isTouch);
      const lockOri = () => {
        if (!isTouch) return;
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

      // True native monitor pixels (2048x1152 / 2560x1440) on BOTH WebGL2 and #fx-canvas -> ZERO 720p blur!
      const swGpu = !!(global.StageWebGL && global.StageWebGL.isSoftwareGPU);
      let physW = Math.max(320, Math.round(vp.w * dpr));
      let physH = Math.max(180, Math.round(vp.h * dpr));
      const maxW = swGpu ? 1280 : 2560;
      const maxH = swGpu ? 720 : 1440;
      if (physW > maxW || physH > maxH) {
        const s = Math.min(maxW / physW, maxH / physH);
        physW = Math.round(physW * s);
        physH = Math.round(physH * s);
      }

      // Crisp native resolution on #fx-canvas (capped at 1920x1080 so rain/tracers stay razor-sharp & fast!)
      const fxScale = swGpu ? 1.0 : Math.min(1.0, 1920 / Math.max(1, physW));
      const fxW = Math.max(320, Math.round(physW * fxScale));
      const fxH = Math.max(180, Math.round(physH * fxScale));
      this._fxCanvas.width = fxW;
      this._fxCanvas.height = fxH;
      this._fxCtx.setTransform(fxW / this.viewW, 0, 0, fxH / this.viewH, 0, 0);

      global.WorldData.syncMetrics(this.worldH);
      global.StageWebGL.resize(this.viewW, this.viewH, this.worldH, this.cameraY, physW, physH);
      if (global.InputSys && global.InputSys.updateRect) global.InputSys.updateRect();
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
      global.HudSys.closeModals();

      global.WorldData.reset(this.worldH);
      if (global.SceneManager) global.SceneManager.resetAll();
      if (global.StoryDirector) global.StoryDirector.stop();
      global.VfxSys.reset();
      global.DQSRig.resetHeroState();
      this.player = global.PlayerSys.create();
      if (global.SceneManager) {
        global.SceneManager.loadSceneImmediate(this, 'highway_41', 'default', { skipAutosave: true });
      } else {
        global.ZombieSys.reset();
      }

      this.running = true;
      this.ended = false;
      this.elapsed = 0;
      this.kills = 0;
      this.cameraX = 0;
      this.smoothLookAhead = 0;
      this.cutsceneCruiserOffsetX = 0;
      this.cutsceneHideHero = false;

      document.getElementById('hud').classList.remove('hidden');
      this.fadeAlpha = 0.85;
      global.HudSys._syncCursor();

      if (global.StoryDirector) {
        global.WorldData.introRadioPlayed = true;
        global.WorldData.knowsOrlov = true;
        global.StoryDirector.play([
          { type: 'wait', dur: 0.45 },
          { type: 'sfx', fn: 'playRadioStatic' },
          { type: 'say', speaker: 'АЛЕКС', text: '02:17. Шоссе 41. Диспетчер потерял связь с напарником Орловым у въезда в город.', dur: 4.4 },
          { type: 'say', speaker: 'АЛЕКС', text: 'На трассе ни души… Заберу снаряжение из багажника и пройду к КПП.', dur: 4.0 }
        ], { bars: true, lockInput: true }, () => {
          global.HudSys.showWhisper('Осмотри багажник патрульной и пройди вперёд по шоссе. [W/A/S/D] — ходьба по дороге и вглубь.', 5.2);
        });
      }
    },

    continueFromSave() {
      if (!global.SaveSystem) return;
      const data = global.SaveSystem.readRaw();
      if (!data) {
        this.startNew();
        return;
      }
      global.AudioSys.unlock();
      global.AudioSys.startAmbience();
      if (global.InputSys && global.InputSys.isTouch) {
        this.requestLandscapeFullscreen();
      }
      this._resize(true);

      document.getElementById('screen-title').classList.add('hidden');
      document.getElementById('modal-debrief').classList.add('hidden');
      global.HudSys.closeModals();
      if (global.StoryDirector) global.StoryDirector.stop();
      global.DQSRig.resetHeroState();

      global.SaveSystem.applyToGame(this, data);
      this.running = true;
      this.ended = false;
      this.cutsceneCruiserOffsetX = 0;
      this.cutsceneHideHero = false;
      this.fadeAlpha = 0.80;
      document.getElementById('hud').classList.remove('hidden');
      global.HudSys._syncCursor();
      global.HudSys.showWhisper('Загружено: ' + ((data.meta && data.meta.sceneName) || 'Шоссе 41'), 3.0);
    },

    returnToTitle() {
      this.running = false;
      this.ended = false;
      if (global.StoryDirector) global.StoryDirector.stop();
      global.HudSys.closeModals();
      document.getElementById('hud').classList.add('hidden');
      document.getElementById('modal-debrief').classList.add('hidden');
      document.getElementById('screen-title').classList.remove('hidden');
      if (global.SaveSystem) global.SaveSystem.syncTitleContinueBtn();
      global.HudSys._syncCursor();
    },

    isPortraitBlocked() {
      return !!(this._isPortrait && global.InputSys && global.InputSys.isTouch);
    },

    isUiBlocked() {
      const inDoor = !!(global.SceneManager && global.SceneManager.isTransitioning());
      const inStory = !!(global.StoryDirector && global.StoryDirector.isBlocking());
      return !this.running || this.ended || inDoor || inStory || this.isPortraitBlocked() || global.HudSys.isModalOpen();
    },

    addShake(mag, dur) {
      this.shakeMag = Math.max(this.shakeMag, mag);
      this.shakeTime = Math.max(this.shakeTime, dur);
    },

    tryInteract() {
      const it = this.activeInteract;
      const p = this.player;
      const wd = global.WorldData;
      if (!it || !p || p.actionTask) return false;
      const targetX = wd.getInteractableX(it);

      if (it.kind === 'door' && global.SceneManager) {
        return global.SceneManager.startDoorTransition(this, it);
      }

      if (it.kind === 'save_point') {
        p.reloading = false;
        p.actionTask = { kind: 'save_point', label: 'ЗАПИСЬ В ЖУРНАЛ', t: 0, dur: 0.72, targetIt: it, targetX: targetX, pose: 'stand_work' };
        if (global.AudioSys && global.AudioSys.playSaveChime) global.AudioSys.playSaveChime();
        return true;
      }

      // Safe Room Base Radio — restrained noir dialogue (ZERO robotic TTS, ZERO cliché «брат»!)
      if (it.kind === 'story_radio') {
        if (global.StoryDirector) {
          const alreadyHeard = !!(wd.storyFlags && wd.storyFlags.kpp_radio_orlov);
          if (alreadyHeard) {
            global.StoryDirector.play([
              { type: 'sfx', fn: 'playRadioStatic' },
              { type: 'say', speaker: 'РАЦИЯ КПП', radio: true, text: 'Только шипение. Орлов ушёл к участку.', dur: 3.6 }
            ], { bars: true, lockInput: true });
          } else {
            global.StoryDirector.play([
              { type: 'faceHero', dir: 1 },
              { type: 'sfx', fn: 'playRadioStatic' },
              { type: 'say', speaker: 'АЛЕКС', text: 'Борт 4-12, приём. Орлов, если слышишь — выйди на частоту.', dur: 3.8 },
              { type: 'say', speaker: 'ОРЛОВ', radio: true, text: '…Алекс?! Чёрт… не суйся напрямую — у заправки завал. И эти люди на трассе… они не в себе.', dur: 5.2 },
              { type: 'say', speaker: 'ОРЛОВ', radio: true, text: 'Я ухожу к участку. На «АЗС 24» внутри магазина кто-то заперся. Если сможешь — вытащи её.', dur: 5.0 },
              { type: 'setFlag', key: 'kpp_radio_orlov', value: true },
              {
                type: 'choice',
                prompt: 'ОТВЕТ ПО РАЦИИ',
                options: [
                  {
                    label: '«Проверю заправку и выйду к участку.»',
                    sub: 'Пообещать Орлову помочь выжившим на «АЗС 24»',
                    flag: 'promise_orlov',
                    value: 'help',
                    next: [
                      { type: 'say', speaker: 'АЛЕКС', text: 'Слышу тебя, Орлов. Пробьюсь через «АЗС 24» и встретимся в участке.', dur: 4.0 }
                    ]
                  },
                  {
                    label: '«Сначала разберусь, как выбраться живым.»',
                    sub: 'Осторожный прагматичный ответ',
                    flag: 'promise_orlov',
                    value: 'cautious',
                    next: [
                      { type: 'say', speaker: 'АЛЕКС', text: 'Связь оборвалась… Без лишнего риска. Нужно осмотреть заправку и найти выход.', dur: 4.2 }
                    ]
                  }
                ]
              }
            ], { bars: true, lockInput: true }, () => {
              if (global.SaveSystem) global.SaveSystem.save(this, { type: 'auto', label: 'Будка КПП-41' });
            });
          }
        }
        return true;
      }

      if (it.kind === 'checkpoint_end') {
        if (!wd.gateUnlocked && !p.evidence.includes('sedan_pass')) {
          if (global.AudioSys && global.AudioSys.playDoorLocked) global.AudioSys.playDoorLocked();
          global.HudSys.showWhisper('Калитка на электронном замке — нужен пропуск карантина из красного седана.', 4.4);
          return true;
        }
        if (wd.gateUnlocked && global.SceneManager) {
          return global.SceneManager.startDoorTransition(this, {
            id: 'checkpoint_end', kind: 'door', doorMat: 'metal', targetScene: 'azs_yard', targetSpawn: 'from_highway', stepDir: 1, zone: 1, u: 0.905
          });
        }
        p.reloading = false;
        p.actionTask = { kind: 'checkpoint_end', label: 'СЧИТЫВАНИЕ ПРОПУСКА', t: 0, dur: 1.25, targetIt: it, targetX: targetX, pose: 'stand_work' };
        if (global.AudioSys) global.AudioSys.playKeycardBeep(true);
        return true;
      }

      if (it.kind === 'azs_exit_gate') {
        if (!Array.isArray(p.tools) || !p.tools.includes('azs_boltcutters')) {
          if (global.AudioSys && global.AudioSys.playDoorLocked) global.AudioSys.playDoorLocked();
          global.HudSys.showWhisper('Проход замотан цепью — нужны кусачки из подсобки «АЗС 24».', 4.4);
          return true;
        }
        p.reloading = false;
        p.actionTask = { kind: 'azs_exit_gate', label: 'ПЕРЕКУСЫВАНИЕ ЦЕПИ', t: 0, dur: 1.45, targetIt: it, targetX: targetX, pose: 'stand_work' };
        if (global.AudioSys) global.AudioSys.playTrunkWork();
        return true;
      }

      if (it.kind === 'talk_kira_shop') {
        if (!(wd.storyFlags && wd.storyFlags.kira_met)) {
          this.triggerKiraEncounter();
        } else if (global.StoryDirector) {
          global.StoryDirector.play([
            { type: 'say', speaker: 'КИРА', color: '#86efac', text: 'Не оставляй меня здесь одну… пожалуйста.', dur: 3.4 }
          ], { bars: true, lockInput: true });
        }
        return true;
      }
      if (it.kind === 'talk_kira_safe') {
        if (global.StoryDirector) {
          global.StoryDirector.play([
            { type: 'say', speaker: 'КИРА', color: '#86efac', text: 'За железной дверью тихо… Спасибо, что вытащил меня. Осторожнее у завала.', dur: 4.4 }
          ], { bars: true, lockInput: true });
        }
        return true;
      }

      const TIMED = {
        cruiser_trunk:       { dur: 1.30, label: 'ОСМОТР БАГАЖНИКА',   pose: 'stand_work' },
        sedan_trunk:         { dur: 1.40, label: 'ОБЫСК СЕДАНА',       pose: 'stand_work' },
        orlov_cruiser:       { dur: 1.30, label: 'ОСМОТР БОРТА 4-12',  pose: 'stand_work' },
        azs_shop_shelves:    { dur: 1.15, label: 'ОСМОТР ПРИЛАВКА',    pose: 'stand_work' },
        azs_shotgun_rack:    { dur: 1.25, label: 'ВСКРЫТИЕ ШКАФА',     pose: 'stand_work' },
        azs_boltcutters_box: { dur: 1.10, label: 'ПОИСК ИНСТРУМЕНТА',  pose: 'stand_work' },
        azs_generator:       { dur: 1.40, label: 'ЗАПУСК ГЕНЕРАТОРА',  pose: 'stand_work' }
      };
      const spec = TIMED[it.kind];
      if (spec && !it.used) {
        p.reloading = false;
        p.actionTask = { kind: it.kind, label: spec.label, t: 0, dur: spec.dur, targetIt: it, targetX: targetX, pose: spec.pose };
        if (global.AudioSys) global.AudioSys.playTrunkWork();
        return true;
      }
      return this.completeInteract(it);
    },

    completeInteract(it) {
      const p = this.player;
      const wd = global.WorldData;
      if (!it || !p) return false;
      p.doorReach = 0.75;

      if (it.kind === 'cruiser_trunk' && !it.used) {
        it.used = true;
        wd.cruiserTrunkOpen = true;
        wd.knowsOrlov = true;
        p.medkits += 1;
        p.flares = (p.flares || 0) + 1;
        if (!p.evidence.includes('dispatch_clipboard')) p.evidence.push('dispatch_clipboard');
        if (global.AudioSys) global.AudioSys.playDoor(false, false);
        global.HudSys.showWhisper('Найдено: аптечка [H], дорожный фаер [G] и сводка вызова 911.', 4.6);
        if (global.HudSys && global.HudSys.showEvidenceCard) global.HudSys.showEvidenceCard('dispatch_clipboard');
        return true;
      }

      if (it.kind === 'sedan_trunk' && !it.used) {
        it.used = true;
        wd.sedanTrunkOpen = true;
        wd.knowsOrlov = true;
        p.reserve.pistol += 2;
        p.medkits += 1;
        if (!p.evidence.includes('sedan_pass')) p.evidence.push('sedan_pass');
        if (global.AudioSys) global.AudioSys.playDoor(false, false);
        global.HudSys.showWhisper('Найдено: пропуск карантина «АЗС 24», аптечка и +2 патр. 9мм.', 4.8);
        if (global.HudSys && global.HudSys.showEvidenceCard) global.HudSys.showEvidenceCard('sedan_pass');
        return true;
      }

      if (it.kind === 'orlov_cruiser' && !it.used) {
        it.used = true;
        p.reserve.pistol += 4;
        if (!p.evidence.includes('partner_radio')) p.evidence.push('partner_radio');
        if (global.AudioSys) global.AudioSys.playDoor(false, false);
        global.HudSys.showWhisper('В патрульной Орлова: диктофон и +4 патр. 9мм.', 4.8);
        if (global.HudSys && global.HudSys.showEvidenceCard) global.HudSys.showEvidenceCard('partner_radio');
        return true;
      }

      if (it.kind === 'azs_shop_shelves' && !it.used) {
        it.used = true;
        p.flares = (p.flares || 0) + 1;
        p.reserve.pistol += 2;
        if (!p.evidence.includes('azs_shift_log')) p.evidence.push('azs_shift_log');
        if (global.AudioSys) global.AudioSys.playPickup();
        global.HudSys.showWhisper('Найдено: журнал смены АЗС, фаер [G] и +2 патр. 9мм.', 4.6);
        if (global.HudSys && global.HudSys.showEvidenceCard) global.HudSys.showEvidenceCard('azs_shift_log');
        return true;
      }

      if (it.kind === 'azs_shotgun_rack' && !it.used) {
        it.used = true;
        if (!p.ownedWeapons.includes('doublebarrel')) p.ownedWeapons.push('doublebarrel');
        p.mag.doublebarrel = 4;
        p.magCap.doublebarrel = 4;
        p.reserve.doublebarrel = (p.reserve.doublebarrel || 0) + 2;
        p.activeWeapon = 'doublebarrel';
        p.weaponRaisedT = 4.5;
        p.weaponReady = true;
        if (global.AudioSys) global.AudioSys.playPickup();
        global.HudSys.showWhisper('Помповый дробовик 12К (4 + 2). Переключение: [1] / [2].', 4.8);
        if (global.HudSys && global.HudSys.showEvidenceCard) global.HudSys.showEvidenceCard('doublebarrel');
        return true;
      }

      if (it.kind === 'azs_boltcutters_box' && !it.used) {
        it.used = true;
        if (!p.tools.includes('azs_boltcutters')) p.tools.push('azs_boltcutters');
        if (global.AudioSys) global.AudioSys.playPickup();
        global.HudSys.showWhisper('Взяты кусачки — можно срезать цепь на КПП-41 и за завалом.', 4.8);
        if (global.HudSys && global.HudSys.showEvidenceCard) global.HudSys.showEvidenceCard('azs_boltcutters');
        return true;
      }

      if (it.kind === 'azs_generator' && !it.used) {
        it.used = true;
        wd.azsGeneratorOn = true;
        if (global.AudioSys && global.AudioSys.playGateMotor) global.AudioSys.playGateMotor();
        this.addShake(4.0, 0.22);
        if (global.ZombieSys) global.ZombieSys.alertBySound(p.x, 900, true);
        global.HudSys.showWhisper('Генератор завёлся — шум привлёк кого-то в дальнем углу.', 4.4);
        return true;
      }

      if (it.kind === 'save_point') {
        if (global.SaveSystem) {
          global.SaveSystem.save(this, { type: 'manual' });
          global.HudSys.showWhisper('Запись внесена в журнал КПП-41.', 3.2);
        }
        return true;
      }

      if (it.kind === 'checkpoint_end') {
        wd.gateUnlocked = true;
        if (global.AudioSys && global.AudioSys.playGateMotor) global.AudioSys.playGateMotor();
        if (global.SceneManager) {
          global.SceneManager.startDoorTransition(this, {
            id: 'checkpoint_end', kind: 'door', doorMat: 'metal', targetScene: 'azs_yard', targetSpawn: 'from_highway', stepDir: 1, zone: 1, u: 0.905
          });
        }
        return true;
      }

      if (it.kind === 'azs_exit_gate') {
        if (global.AudioSys && global.AudioSys.playBoltcuttersSnap) global.AudioSys.playBoltcuttersSnap();
        this.finish(true);
        return true;
      }
      return false;
    },

    triggerKiraEncounter() {
      const wd = global.WorldData;
      const p = this.player;
      if (!wd || !p || !global.StoryDirector) return;
      if (!wd.storyFlags) wd.storyFlags = {};
      if (wd.storyFlags.kira_met) return;
      wd.storyFlags.kira_met = true;
      p.vx = 0; p.vy = 0;

      const hasMed = (p.medkits || 0) > 0;
      global.StoryDirector.play([
        { type: 'faceHero', dir: 1 },
        { type: 'say', speaker: 'КИРА', color: '#86efac', text: 'Не подходите! Я не заражена… не стреляйте!', dur: 3.4 },
        { type: 'moveHero', x: wd.wx(0, 0.44), speed: 110 },
        { type: 'say', speaker: 'АЛЕКС', text: 'Тихо. Полиция. Что здесь случилось?', dur: 3.2 },
        { type: 'say', speaker: 'КИРА', color: '#86efac', text: 'Они вышли из леса, когда перевернулась фура. Я подвернула ногу. Ключ от склада у меня — там дробовик охраны и кусачки. Помоги добраться до будки КПП.', dur: 5.8 },
        {
          type: 'choice',
          prompt: 'ВЫЖИВШАЯ В МАГАЗИНЕ',
          options: [
            {
              label: hasMed ? 'Отдать аптечку и прикрыть до будки КПП-41' : 'Отдать перевязку и прикрыть до будки КПП-41',
              sub: hasMed ? 'Потратить 1 аптечку • Кира уйдёт в безопасный КПП и отдаст +2 картечи и ключ' : 'Кира уйдёт в безопасный КПП и отдаст +2 картечи и ключ',
              flag: 'saved_kira',
              value: 'saved',
              next: [
                { type: 'call', fn: (g) => {
                  const pl = g && g.player;
                  if (pl) {
                    if (pl.medkits > 0) pl.medkits -= 1;
                    if (!pl.tools.includes('azs_backroom_key')) pl.tools.push('azs_backroom_key');
                    pl.reserve.doublebarrel = (pl.reserve.doublebarrel || 0) + 2;
                  }
                }},
                { type: 'say', speaker: 'АЛЕКС', text: 'Держи бинт. Уходи в будку КПП за воротами, там крепкая дверь.', dur: 3.8 },
                { type: 'say', speaker: 'КИРА', color: '#86efac', text: 'Спасибо… Вот ключ от склада и патроны из-под прилавка.', dur: 3.8 }
              ]
            },
            {
              label: 'Забрать ключ и оставить её за стойкой',
              sub: 'Сохранить все аптечки • получить только ключ от склада',
              flag: 'saved_kira',
              value: 'abandoned',
              next: [
                { type: 'call', fn: (g) => {
                  const pl = g && g.player;
                  if (pl && !pl.tools.includes('azs_backroom_key')) pl.tools.push('azs_backroom_key');
                }},
                { type: 'say', speaker: 'АЛЕКС', text: 'Припасов в обрез. Дай ключ от склада и сиди тихо, пока не расчищу проезд.', dur: 4.0 },
                { type: 'say', speaker: 'КИРА', color: '#86efac', text: 'Нет… пожалуйста, не оставляй меня одну.', dur: 3.2 }
              ]
            }
          ]
        }
      ], { bars: true, lockInput: true }, () => {
        if (global.SaveSystem) global.SaveSystem.save(this, { type: 'auto', label: 'Магазин «АЗС 24»' });
        if (global.HudSys) global.HudSys.showWhisper('Ключ от склада получен. Открой дверь «СКЛАД» справа.', 4.4);
      });
    },

    // RE-DIRECTED FIRST ENCOUNTER:
    // Shadow behind steaming Red Sedan -> flashlight raised -> police commands ->
    // eerie non-compliance -> sudden lunge & ground struggle -> earned self-defense!
    _triggerFirstEncounter(firstZ) {
      const wd = global.WorldData;
      const p = this.player;
      if (!wd || !p || !firstZ || !global.StoryDirector) return;
      if (!wd.storyFlags) wd.storyFlags = {};
      wd.storyFlags.first_encounter_done = true;
      p.vx = 0; p.vy = 0;

      const strugglePos = { startX: firstZ.x, startY: firstZ.y };

      global.StoryDirector.play([
        { type: 'faceHero', dir: 1 },
        { type: 'cameraFocus', x: wd.wx(1, 0.40) },
        { type: 'call', fn: () => {
          p.flashlightOn = true;
          p.aimPitchDeg = -4;
          if (global.AudioSys) global.AudioSys.playFlashlight();
        }},
        { type: 'wait', dur: 0.45 },
        { type: 'say', speaker: 'АЛЕКС', text: 'Погоди… У разбитой машины кто-то лежит. Эй! Вы целы?', dur: 3.8 },
        { type: 'moveHero', x: wd.wx(1, 0.315), y: wd.wy(0.904), speed: 110 },
        { type: 'call', fn: () => {
          if (global.AudioSys) global.AudioSys.playZombieGroan();
          // Figure slowly stands off the fallen motorist, still ignoring police presence
          firstZ.aiState = 'calm';
          firstZ.beh = 'idle';
          firstZ.facing = 1;
        }},
        { type: 'wait', dur: 0.50 },
        { type: 'call', fn: () => {
          p.weaponRaisedT = 10.0;
          p.weaponReady = true;
        }},
        { type: 'say', speaker: 'АЛЕКС', text: 'Полиция! Отойди от него! Повернись медленно, руки на виду!', dur: 3.8 },
        { type: 'call', fn: () => {
          if (global.AudioSys) global.AudioSys.setSilenceDip(1.4);
        }},
        { type: 'wait', dur: 0.55 },
        // Eerie snap-turn + visceral lunge straight into Alex -> Ground Struggle!
        { type: 'call', fn: (g) => {
          firstZ.facing = -1;
          firstZ.aiState = 'aggro';
          firstZ.pouncePhase = 'leap';
          firstZ.pounceT = 0.12;
          strugglePos.startX = firstZ.x;
          strugglePos.startY = firstZ.y;
          if (global.AudioSys) {
            global.AudioSys.playZombieRoar();
            global.AudioSys.playRevealStinger();
          }
          if (g) g.addShake(6.5, 0.28);
        }},
        {
          type: 'struggle',
          maxDur: 2.2,
          onStart: () => {
            if (global.AudioSys) global.AudioSys.playBodyThud();
          },
          onTick: (dt, t, g) => {
            // Slide infected rapidly into Alex during first 0.28s, then lock into desperate asphalt grapple in open foreground!
            const lungeU = Math.min(1, t / 0.26);
            const grappleX = p.x + 56;
            firstZ.x = strugglePos.startX + (grappleX - strugglePos.startX) * lungeU;
            firstZ.y = strugglePos.startY + ((p.y + 4) - strugglePos.startY) * lungeU;
            if (lungeU >= 0.85) {
              firstZ.pouncePhase = 'none';
              firstZ.attackLunge = 0.55 + Math.sin(t * 14) * 0.35;
              p.strugglePose = true;
              if (g) g.addShake(2.2, 0.08);
              if (global.AudioSys) global.AudioSys.playHeartbeat(0.92);
            }
          },
          onEscape: (g) => {
            p.strugglePose = false;
            p.meleeSwing = 1.0;
            p.weaponRaisedT = 8.0;
            p.weaponReady = true;
            firstZ.storyFrozen = false;
            firstZ.pouncePhase = 'none';
            firstZ.attackLunge = 0;
            firstZ.x = wd.resolveEntityX(firstZ.x, p.x + 148);
            firstZ.flinch = 0.95;
            firstZ.attackCd = 0.85;
            firstZ.pounceCd = 2.6;
            if (global.AudioSys) global.AudioSys.playKnifeSlash(true);
            if (g) g.addShake(7.5, 0.22);
          }
        },
        { type: 'say', speaker: 'АЛЕКС', text: 'Чёрт… он не останавливается!', dur: 1.9 },
        { type: 'cameraFocus', x: null }
      ], { bars: true, lockInput: true });
    },

    finish(victory) {
      if (this.ended) return;
      this.ended = true;
      global.HudSys.closeModals();
      global.HudSys.showDebrief(victory, this);
    },

    _loop(ts) {
      const rawDt = Math.min(0.05, Math.max(0.001, (ts - this._lastTs) / 1000));
      this._lastTs = ts;

      // Live FPS diagnostic (zero DOM work unless F3 is enabled!)
      this._fpsFrames++;
      this._fpsAccum += rawDt;
      if (this._fpsAccum >= 0.5) {
        this._fpsCurrent = Math.round(this._fpsFrames / this._fpsAccum);
        this._fpsFrames = 0;
        this._fpsAccum = 0;
        if (this._fpsVisible) {
          const badge = document.getElementById('fps-badge');
          if (badge) {
            const gpuMode = (global.StageWebGL && global.StageWebGL.isSoftwareGPU) ? 'SW' : 'GPU';
            badge.textContent = this._fpsCurrent + ' FPS • ' + gpuMode;
          }
        }
      }

      this._update(rawDt);
      this._render();
      requestAnimationFrame((next) => this._loop(next));
    },

    _update(dt) {
      const inp = global.InputSys;
      const wd = global.WorldData;

      if (this.running && !this.ended) {
        if (global.HudSys.evidenceOpen) {
          if (inp.consume('Escape') || inp.consume('KeyE') || inp.consume('Enter') || inp.consume('Space')) {
            global.HudSys.closeEvidenceCard();
          }
          inp.endFrame();
          return;
        }
        if (inp.consume('Escape')) {
          if (global.HudSys.backpackOpen) {
            global.HudSys.closeModals();
          } else if (!(global.StoryDirector && global.StoryDirector.active) && !(global.SceneManager && global.SceneManager.isTransitioning())) {
            global.HudSys.togglePause();
          }
        }
        if ((inp.consume('Tab') || inp.consume('KeyI')) && !global.HudSys.pauseOpen && !(global.StoryDirector && global.StoryDirector.active)) {
          global.HudSys.toggleBackpack();
        }
      }

      if (global.HudSys && global.HudSys.pauseOpen) {
        inp.endFrame();
        return;
      }

      if (global.SceneManager && global.SceneManager.isTransitioning()) {
        this.time += dt;
        global.SceneManager.updateTransition(dt, this);
        global.WorldRender.updateWeather(dt, this);
        if (global.HudSys && global.HudSys.updateWorldUi) global.HudSys.updateWorldUi(this);
        inp.endFrame();
        return;
      }

      if (this.fadeAlpha > 0) this.fadeAlpha = Math.max(0, this.fadeAlpha - dt * 1.4);

      if (global.StoryDirector) {
        global.StoryDirector.update(dt, this);
      }

      if (this.hitstop > 0) {
        this.hitstop -= dt;
        inp.endFrame();
        return;
      }

      this.time += dt;
      if (!this.isUiBlocked()) {
        this.elapsed += dt;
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

      global.WorldRender.updateWeather(dt, this);

      if (!this.isUiBlocked()) {
        global.PlayerSys.update(dt, this);
        global.ZombieSys.update(dt, this);
        global.VfxSys.update(dt);

        // Trigger re-directed First Encounter as Alex nears the dark Red Sedan!
        const pEnc = this.player;
        if (wd.sceneId === 'highway_41' && pEnc && global.StoryDirector && !global.StoryDirector.active && !(wd.storyFlags && wd.storyFlags.first_encounter_done)) {
          if (pEnc.x >= wd.wx(1, 0.06)) {
            const zList = global.ZombieSys ? global.ZombieSys.zombies : [];
            const firstZ = zList.find((z) => z && !z.dead && z.spawnKey === 'h41_first_infected');
            if (firstZ) {
              this._triggerFirstEncounter(firstZ);
            } else {
              if (!wd.storyFlags) wd.storyFlags = {};
              wd.storyFlags.first_encounter_done = true;
            }
          }
        }

        // TRUE 2D DISTANCE CHECK (dx AND dy!) — NEVER triggers "Enter Shop" while standing in the middle of the road!
        const p = this.player;
        let bestIt = null;
        let bestScore = 9999;
        for (let i = 0; i < wd.interactables.length; i++) {
          const it = wd.interactables[i];
          if (it.requireChoice && !(wd.choices && wd.choices[it.requireChoice.key] === it.requireChoice.val)) continue;
          if (it.hideWhenChoice && wd.choices && wd.choices[it.hideWhenChoice.key] === it.hideWhenChoice.val) continue;
          if (it.kind === 'checkpoint_end') {
            it.label = (wd.gateUnlocked || p.evidence.includes('sedan_pass')) ? 'Пройти на «АЗС 24»' : 'Калитка «АЗС 24» (нужен пропуск)';
          } else if (it.kind === 'azs_exit_gate') {
            it.label = (Array.isArray(p.tools) && p.tools.includes('azs_boltcutters')) ? 'Перекусить цепь и выйти' : 'Завал и цепь (нужны кусачки)';
          }
          if (it.used && !it.reusable) continue;
          const ix = wd.getInteractableX(it);
          const iy = wd.getInteractableY(it);
          const dx = Math.abs(p.x - ix);
          const dy = Math.abs(p.y - iy);
          const radX = it.radius || 72;
          const radY = it.radiusY || 46;
          if (dx <= radX && dy <= radY) {
            const score = Math.hypot(dx / radX, dy / radY);
            if (score < bestScore) {
              bestScore = score;
              bestIt = it;
            }
          }
        }
        this.activeInteract = bestIt;
      }

      // Frame-rate independent liquid-smooth 144/240Hz camera with damped look-ahead!
      if (this.player && !(global.StoryDirector && global.StoryDirector.active && global.StoryDirector._camFocusX !== null)) {
        const maxCam = Math.max(0, wd.worldWidth - this.viewW);
        let tgtCam;
        if (wd.isInterior) {
          tgtCam = Math.max(0, Math.min(maxCam, (wd.panelW - this.viewW) * 0.5));
        } else {
          const wantLook = this.player.facing * 82;
          this.smoothLookAhead += (wantLook - this.smoothLookAhead) * (1 - Math.exp(-3.8 * dt));
          tgtCam = Math.max(0, Math.min(maxCam, this.player.x - this.viewW * 0.44 + this.smoothLookAhead));
        }
        this.cameraX += (tgtCam - this.cameraX) * (1 - Math.exp(-8.5 * dt));
      }

      global.HudSys.update(dt, this);
      if (global.HudSys.updateWorldUi) global.HudSys.updateWorldUi(this);
      inp.endFrame();
    },

    _render() {
      const wd = global.WorldData;
      const wr = global.WorldRender;
      const p = this.player;

      if (global.StageWebGL.ready && global.DQSRig.ready) {
        global.StageWebGL.beginFrame(this.viewW, this.viewH, this.cameraX, this.shakeX, this.shakeY, this.time, wr.lightningAlpha, this.worldH, this.cameraY);

        if (p && !this.cutsceneHideHero) {
          const heroSc = wd.getScaleAtY(p.y);
          global.DQSRig.queueHero(p, { time: this.time, scaleMult: heroSc, isInterior: !!wd.isInterior });
        }

        const zs = global.ZombieSys.zombies;
        for (let pass = 0; pass < 2; pass++) {
          for (let i = 0; i < zs.length; i++) {
            const z = zs[i];
            if ((pass === 0 && !z.dead) || (pass === 1 && z.dead)) continue;
            if (z.x < this.cameraX - 280 || z.x > this.cameraX + this.viewW + 280) continue;
            const zSc = wd.getScaleAtY(z.y);
            global.DQSRig.queueZombie(z, { time: this.time, scaleMult: zSc, heroX: p ? p.x : 0, isInterior: !!wd.isInterior });
          }
        }

        wr.syncWebGLWorldAndLights(this);
        global.StageWebGL.endFrame();
      }

      wr.renderOverlayFx(this._fxCtx, this);
      if (global.StoryDirector) global.StoryDirector.renderOverlay(this._fxCtx, this);
      if (!(global.StoryDirector && global.StoryDirector.isBlocking()) && !(global.SceneManager && global.SceneManager.isTransitioning())) {
        global.HudSys.renderCrosshair(this._fxCtx, this);
      }
    }
  };

  global.Game = Game;
  window.addEventListener('DOMContentLoaded', () => Game.init());
})(window);
