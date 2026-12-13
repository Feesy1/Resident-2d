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
    cutsceneCruiserOffsetX: 0,
    cutsceneHideHero: false,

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
    _lastResizeCheck: 0,

    init() {
      this._rootEl = document.getElementById('game-root');
      this._bgCanvas = document.getElementById('bg-canvas');
      if (this._bgCanvas) this._bgCanvas.style.display = 'none'; // Sky & pines now rendered directly on GPU!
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
      document.addEventListener('fullscreenchange', () => {
        scheduleResize();
        if (global.HudSys && global.HudSys.syncFullscreenBtn) global.HudSys.syncFullscreenBtn();
      });
      document.addEventListener('webkitfullscreenchange', () => {
        scheduleResize();
        if (global.HudSys && global.HudSys.syncFullscreenBtn) global.HudSys.syncFullscreenBtn();
      });

      const progEl = document.getElementById('load-progress');
      const startBtn = document.getElementById('btn-start-game');
      if (startBtn) startBtn.disabled = true;

      let pRig = 0;
      let pWorld = 0;
      const syncProg = () => {
        if (!progEl) return;
        const pct = Math.min(99, Math.round((pRig * 0.45 + pWorld * 0.55) * 100));
        progEl.textContent = 'Загрузка мира и персонажей: ' + pct + '%';
      };

      Promise.all([
        global.DQSRig.preloadAll((u) => { pRig = u; syncProg(); }),
        global.WorldRender.preloadAll((u) => { pWorld = u; syncProg(); })
      ]).then(() => {
        if (progEl) {
          progEl.textContent = (global.StageWebGL && global.StageWebGL.isSoftwareGPU)
            ? 'Готово. (Встроенный просмотр работает без видеокарты — для 240 FPS открой ссылку в Chrome/Edge)'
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
        // Silently stream Zone 1 Highway & Safe Room textures in background after Play button is ALREADY unlocked!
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

      // TRUE 1:1 NATIVE MONITOR PIXELS (e.g. 2048x1152 on 2K, 1920x1080 on FHD -> ZERO 720p CSS upscale blur!)
      // Capped cleanly at 2560x1440 on 4K displays; capped at 1280x720 only on CPU software GPU!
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

      // Cap #fx-canvas cleanly at 1280x720 max (rain streaks/prompts stay crisp while slashing 1440p GPU compositor load!)
      const fxScale = swGpu ? 1.0 : Math.min(1.0, 1280 / Math.max(1, physW));
      const fxW = Math.max(320, Math.round(physW * fxScale));
      const fxH = Math.max(180, Math.round(physH * fxScale));
      this._fxCanvas.width = fxW;
      this._fxCanvas.height = fxH;
      this._fxCtx.setTransform(fxW / this.viewW, 0, 0, fxH / this.viewH, 0, 0);

      global.WorldData.syncMetrics(this.worldH);
      global.StageWebGL.resize(this.viewW, this.viewH, this.worldH, this.cameraY, physW, physH);
      if (global.InputSys && global.InputSys.updateRect) global.InputSys.updateRect();
    },

    startNew(playIntro) {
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
      this.cutsceneCruiserOffsetX = 0;
      this.cutsceneHideHero = false;

      document.getElementById('hud').classList.remove('hidden');
      this.fadeAlpha = 0.85;
      global.HudSys._syncCursor();
      // Atmospheric opening radio beat matching GAME_DESIGN_DOC.md (eerie silence, Alex does NOT know about zombies yet!)
      if (global.StoryDirector) {
        global.WorldData.introRadioPlayed = true;
        global.WorldData.knowsOrlov = true;
        global.StoryDirector.play([
          { type: 'wait', dur: 0.45 },
          { type: 'say', speaker: 'АЛЕКС', vo: 'vo_intro_1', text: '02:17… Шоссе 41. Диспетчер сказал — на въезде пожары и с Орловым пропала связь.', dur: 7.7 },
          { type: 'say', speaker: 'АЛЕКС', vo: 'vo_intro_2', text: 'На трассе ни души… Странная тишина. Проверю багажник патрульной и пройду вперёд к КПП.', dur: 6.7 }
        ], { bars: true, lockInput: true }, () => {
          global.HudSys.showWhisper('Осмотри багажник патрульной и продвигайся по пустому шоссе к разбитому седану.', 4.8);
        });
      } else {
        global.HudSys.showWhisper('02:17. Шоссе 41. Проверь багажник патрульной и пройди вперёд.', 3.8);
      }
    },

    continueFromSave() {
      if (!global.SaveSystem) return;
      const data = global.SaveSystem.readRaw();
      if (!data) {
        this.startNew(false);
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
      global.HudSys.showWhisper('Загружено сохранение: ' + ((data.meta && data.meta.sceneName) || 'Шоссе 41'), 3.2);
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
      const inCutscene = !!(global.CutsceneSys && global.CutsceneSys.active);
      const inDoor = !!(global.SceneManager && global.SceneManager.isTransitioning());
      const inStory = !!(global.StoryDirector && global.StoryDirector.isBlocking());
      return !this.running || this.ended || inCutscene || inDoor || inStory || this.isPortraitBlocked() || global.HudSys.isModalOpen();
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

      // Fast Resident Evil Door Transition (hand reaches handle -> creak -> 0.5s smooth transition -> step inside!)
      if (it.kind === 'door' && global.SceneManager) {
        return global.SceneManager.startDoorTransition(this, it);
      }

      // Safe Room Duty Journal Manual Save!
      if (it.kind === 'save_point') {
        p.reloading = false;
        p.actionTask = { kind: 'save_point', label: 'ЗАПИСЬ В ЖУРНАЛ', t: 0, dur: 0.72, targetIt: it, targetX: targetX, pose: 'stand_work' };
        if (global.AudioSys && global.AudioSys.playUiClick) global.AudioSys.playUiClick();
        return true;
      }

      // Safe Room Base Radio -> Live StoryDirector mini-scene + moral choice test!
      if (it.kind === 'story_radio') {
        if (global.StoryDirector) {
          const alreadyHeard = !!(wd.storyFlags && wd.storyFlags.kpp_radio_orlov);
          if (alreadyHeard) {
            global.StoryDirector.play([
              { type: 'sfx', fn: 'playRadioStatic' },
              { type: 'say', speaker: 'РАЦИЯ КПП', radio: true, vo: 'vo_kpp_dead', text: 'Только белый шум… Орлов сказал, что пробивается к Полицейскому участку.', dur: 5.3 }
            ], { bars: true, lockInput: true });
          } else {
            global.StoryDirector.play([
              { type: 'faceHero', dir: 1 },
              { type: 'say', speaker: 'АЛЕКС', vo: 'vo_kpp_alex_1', text: '«Борт 4-12, приём… Орлов, ответь! Кто-нибудь на частоте?»', dur: 5.1 },
              { type: 'say', speaker: 'ОРЛОВ (РАЦИЯ)', radio: true, vo: 'vo_kpp_orlov_1', text: '«…А-Алекс?! Чёрт, слышишь меня?! Не лезь напрямую по шоссе… у заправки завал и… они не люди, Алекс!»', dur: 7.3 },
              { type: 'say', speaker: 'ОРЛОВ (РАЦИЯ)', radio: true, vo: 'vo_kpp_orlov_2', text: '«Я пробиваюсь к участку… здесь на АЗС кто-то ещё прячется в магазине… помоги, если сможешь…»', dur: 6.0 },
              { type: 'setFlag', key: 'kpp_radio_orlov', value: true },
              {
                type: 'choice',
                prompt: 'КАНАЛ 4-12 • ОТВЕТ ПО РАЦИИ (ВЛИЯЕТ НА СЮЖЕТ)',
                options: [
                  {
                    label: '«Держись, Орлов! Я проверю АЗС и вытащу тебя из участка.»',
                    sub: 'Обещать помощь напарнику и проверить выживших на АЗС',
                    flag: 'promise_orlov',
                    value: 'help',
                    next: [
                      { type: 'say', speaker: 'АЛЕКС', vo: 'vo_kpp_choice_help', text: '«Держись, брат! Я пробьюсь через «АЗС 24» и найду тебя в участке!»', dur: 5.2 }
                    ]
                  },
                  {
                    label: '«Сначала мне нужно понять, что происходит, и выбраться живым.»',
                    sub: 'Осторожный прагматичный настрой (выживание прежде всего)',
                    flag: 'promise_orlov',
                    value: 'cautious',
                    next: [
                      { type: 'say', speaker: 'АЛЕКС', vo: 'vo_kpp_choice_cautious', text: '«Связь сдохла… Нужно думать головой. Сначала разберусь, как пройти «АЗС 24».»', dur: 6.8 }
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

      // Locked Quarantine Checkpoint Gate -> NOW TRANSITIONS DIRECTLY INTO LOCATION 2 («АЗС 24»)!
      if (it.kind === 'checkpoint_end') {
        if (!wd.gateUnlocked && !p.evidence.includes('sedan_pass')) {
          if (global.AudioSys) {
            if (global.AudioSys.playKeycardBeep) global.AudioSys.playKeycardBeep(false);
            if (global.AudioSys.playVoiceCue) global.AudioSys.playVoiceCue('vo_alex_locked', 6000, 0.86);
          }
          global.HudSys.showWhisper('Калитка кордона на электронном замке — нужен пропуск карантина из красного седана.', 4.6);
          return true;
        }
        if (wd.gateUnlocked && global.SceneManager) {
          return global.SceneManager.startDoorTransition(this, {
            id: 'checkpoint_end', kind: 'door', targetScene: 'azs_yard', targetSpawn: 'from_highway', stepDir: 1, zone: 1, u: 0.905
          });
        }
        p.reloading = false;
        p.actionTask = { kind: 'checkpoint_end', label: 'СЧИТЫВАНИЕ ПРОПУСКА', t: 0, dur: 1.25, targetIt: it, targetX: targetX, pose: 'stand_work' };
        if (global.AudioSys) global.AudioSys.playTrunkWork();
        return true;
      }

      // AZS 24 Blocked Highway Side-Gate Exit (requires Boltcutters from Backroom!)
      if (it.kind === 'azs_exit_gate') {
        if (!Array.isArray(p.tools) || !p.tools.includes('azs_boltcutters')) {
          if (global.AudioSys) {
            if (global.AudioSys.playDoorLocked) global.AudioSys.playDoorLocked();
            if (global.AudioSys.playVoiceCue) global.AudioSys.playVoiceCue('vo_alex_locked', 6000, 0.86);
          }
          global.HudSys.showWhisper('Выезд перекрыт фурой, а боковой проход замотан цепью — нужны кусачки. Проверь «Магазин 24» и подсобку!', 4.8);
          return true;
        }
        p.reloading = false;
        p.actionTask = { kind: 'azs_exit_gate', label: 'ПЕРЕКУСЫВАНИЕ ЦЕПИ', t: 0, dur: 1.45, targetIt: it, targetX: targetX, pose: 'stand_work' };
        if (global.AudioSys) global.AudioSys.playTrunkWork();
        return true;
      }

      // Talk to Kira inside AZS Shop or KPP-41 Safe Room!
      if (it.kind === 'talk_kira_shop') {
        if (!(wd.storyFlags && wd.storyFlags.kira_met)) {
          this.triggerKiraEncounter();
        } else if (global.StoryDirector) {
          global.StoryDirector.play([
            { type: 'say', speaker: 'КИРА', color: '#86efac', vo: 'vo_kira_left', text: '«Нет… не оставляй меня здесь одну… пожалуйста!»', dur: 3.8 }
          ], { bars: true, lockInput: true });
        }
        return true;
      }
      if (it.kind === 'talk_kira_safe') {
        if (global.StoryDirector) {
          global.StoryDirector.play([
            { type: 'say', speaker: 'КИРА', color: '#86efac', vo: 'vo_kira_saved', text: '«Здесь за железной дверью тихо… Спасибо, что вытащил меня. Будь осторожен у завала!»', dur: 5.2 }
          ], { bars: true, lockInput: true });
        }
        return true;
      }

      // Actions with physical animation + real-time survival tension (zombies keep closing in!)
      const TIMED = {
        cruiser_trunk:       { dur: 1.35, label: 'ОТКРЫТИЕ БАГАЖНИКА',  pose: 'stand_work' },
        partner_gear:        { dur: 1.15, label: 'ОСМОТР СУМКИ',        pose: 'kneel_inspect' },
        sedan_trunk:         { dur: 1.45, label: 'ВСКРЫТИЕ БАГАЖНИКА',  pose: 'stand_work' },
        orlov_cruiser:       { dur: 1.35, label: 'ОСМОТР БОРТА 4-12',   pose: 'stand_work' },
        azs_shop_shelves:    { dur: 1.15, label: 'ОСМОТР ПРИЛАВКА',     pose: 'stand_work' },
        azs_shotgun_rack:    { dur: 1.30, label: 'ВСКРЫТИЕ ШКАФА',      pose: 'stand_work' },
        azs_boltcutters_box: { dur: 1.10, label: 'ПОИСК ИНСТРУМЕНТА',   pose: 'stand_work' },
        azs_generator:       { dur: 1.45, label: 'ЗАПУСК ГЕНЕРАТОРА',   pose: 'stand_work' }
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
        if (global.AudioSys) global.AudioSys.playDoor(false);
        global.HudSys.showWhisper('В багажнике: полевая аптечка, дорожный фаер [G] и сводка вызова 911.', 4.8);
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
        if (global.AudioSys) global.AudioSys.playDoor(false);
        global.HudSys.showWhisper('В седане: пропуск карантина «АЗС 24», аптечка и +2 патр. 9мм.', 5.0);
        if (global.HudSys && global.HudSys.showEvidenceCard) global.HudSys.showEvidenceCard('sedan_pass');
        return true;
      }

      if (it.kind === 'orlov_cruiser' && !it.used) {
        it.used = true;
        p.reserve.pistol += 4;
        if (!p.evidence.includes('partner_radio')) p.evidence.push('partner_radio');
        if (global.AudioSys) global.AudioSys.playDoor(false);
        global.HudSys.showWhisper('В патрульной Орлова (4-12): диктофон с записью и +4 патр. 9мм.', 5.0);
        if (global.HudSys && global.HudSys.showEvidenceCard) global.HudSys.showEvidenceCard('partner_radio');
        return true;
      }

      if (it.kind === 'azs_shop_shelves' && !it.used) {
        it.used = true;
        p.flares = (p.flares || 0) + 1;
        p.reserve.pistol += 2;
        if (!p.evidence.includes('azs_shift_log')) p.evidence.push('azs_shift_log');
        global.HudSys.showWhisper('За прилавком найдены: журнал смены АЗС, дорожный фаер [G] и +2 патр. 9мм.', 4.8);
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
        if (global.AudioSys && global.AudioSys.playVoiceCue) global.AudioSys.playVoiceCue('vo_alex_shotgun', 0, 0.92);
        global.HudSys.showWhisper('Получен Помповый дробовик 12К (4 + 2 картечи)! Переключение: [1] / [2].', 5.2);
        if (global.HudSys && global.HudSys.showEvidenceCard) global.HudSys.showEvidenceCard('doublebarrel');
        return true;
      }

      if (it.kind === 'azs_boltcutters_box' && !it.used) {
        it.used = true;
        if (!p.tools.includes('azs_boltcutters')) p.tools.push('azs_boltcutters');
        if (global.AudioSys && global.AudioSys.playVoiceCue) global.AudioSys.playVoiceCue('vo_alex_cutters', 0, 0.92);
        global.HudSys.showWhisper('Найдены кусачки! Можно срезать цепь на КПП-41 и открыть проход за завалом во дворе.', 5.4);
        if (global.HudSys && global.HudSys.showEvidenceCard) global.HudSys.showEvidenceCard('azs_boltcutters');
        return true;
      }

      if (it.kind === 'azs_generator' && !it.used) {
        it.used = true;
        wd.azsGeneratorOn = true;
        if (global.AudioSys && global.AudioSys.playGateMotor) global.AudioSys.playGateMotor();
        this.addShake(4.2, 0.22);
        // Noisy generator start wakes up any dormant infected inside the backroom!
        if (global.ZombieSys) global.ZombieSys.alertBySound(p.x, 900, true);
        global.HudSys.showWhisper('Генератор запущен — свет включился, но шум разбудил тварь в углу!', 4.6);
        return true;
      }

      if (it.kind === 'save_point') {
        if (global.SaveSystem) {
          global.SaveSystem.save(this, { type: 'manual' });
          global.HudSys.showWhisper('Запись внесена в журнал КПП-41. Прогресс надёжно сохранён.', 3.4);
        }
        return true;
      }

      if (it.kind === 'checkpoint_end') {
        wd.gateUnlocked = true;
        if (global.AudioSys && global.AudioSys.playKeycardBeep) global.AudioSys.playKeycardBeep(true);
        if (global.AudioSys && global.AudioSys.playGateMotor) global.AudioSys.playGateMotor();
        if (global.SceneManager) {
          global.SceneManager.startDoorTransition(this, {
            id: 'checkpoint_end', kind: 'door', targetScene: 'azs_yard', targetSpawn: 'from_highway', stepDir: 1, zone: 1, u: 0.905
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
      p.vx = 0;

      const hasMed = (p.medkits || 0) > 0;
      global.StoryDirector.play([
        { type: 'faceHero', dir: 1 },
        { type: 'say', speaker: 'КИРА (ВЫЖИВШАЯ)', color: '#86efac', vo: 'vo_kira_1', text: '«Не подходите! Я… я не заражена! Не стреляйте, пожалуйста!»', dur: 4.3 },
        { type: 'moveHero', x: wd.wx(0, 0.44), speed: 95 },
        { type: 'say', speaker: 'АЛЕКС', vo: 'vo_alex_kira_1', text: '«Тихо, тихо! Я из полиции, опусти фонарь. Что здесь произошло? Орлов сказал, здесь кто-то есть.»', dur: 7.1 },
        { type: 'say', speaker: 'КИРА (ВЫЖИВШАЯ)', color: '#86efac', vo: 'vo_kira_2', text: '«Они повалили из леса, когда перевернулся грузовик на трассе… Я повредила ногу. Ключ от подсобки у меня — там в шкафу дробовик охраны и кусачки. Пожалуйста… помоги мне добраться до будки КПП!»', dur: 14.4 },
        {
          type: 'choice',
          prompt: 'ВЫЖИВШАЯ В МАГАЗИНЕ «АЗС 24» • МОРАЛЬНЫЙ ВЫБОР',
          options: [
            {
              label: hasMed ? '«Держи аптечку! Пробирайся в будку КПП-41 — я прикрою.»' : '«Отдам походную перевязку — беги в будку КПП-41, я прикрою!»',
              sub: hasMed ? 'Потратить 1 аптечку → Кира спасётся в КПП-41 и отдаст +2 картечи 12К + ключ от склада' : 'Помочь добраться до КПП-41 → Кира спасётся и отдаст +2 картечи 12К + ключ от склада',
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
                { type: 'say', speaker: 'АЛЕКС', vo: 'vo_alex_kira_help', text: '«Держи перевязку. Пробирайся прямо в будку КПП-41, там крепкая дверь. Я прикрою.»', dur: 5.9 },
                { type: 'say', speaker: 'КИРА', color: '#86efac', vo: 'vo_kira_saved', text: '«Спасибо… спасибо тебе! Вот ключ от подсобки и патроны из-под прилавка. Увидимся в будке!»', dur: 7.0 }
              ]
            },
            {
              label: '«Прости, лишних припасов нет. Дай ключ от подсобки и сиди тихо.»',
              sub: 'Сохранить все аптечки → получить ключ от склада, но оставить Киру одну в магазине',
              flag: 'saved_kira',
              value: 'abandoned',
              next: [
                { type: 'call', fn: (g) => {
                  const pl = g && g.player;
                  if (pl && !pl.tools.includes('azs_backroom_key')) pl.tools.push('azs_backroom_key');
                }},
                { type: 'say', speaker: 'АЛЕКС', vo: 'vo_alex_kira_leave', text: '«Прости… но лишних припасов у меня нет. Дай ключ от подсобки и сиди тихо за стойкой, пока я не расчищу трассу.»', dur: 8.2 },
                { type: 'say', speaker: 'КИРА', color: '#86efac', vo: 'vo_kira_left', text: '«Нет… не оставляй меня здесь одну… пожалуйста!»', dur: 3.8 }
              ]
            }
          ]
        }
      ], { bars: true, lockInput: true }, () => {
        if (global.SaveSystem) global.SaveSystem.save(this, { type: 'auto', label: 'Магазин «АЗС 24»' });
        if (global.HudSys) global.HudSys.showWhisper('Ключ от подсобки получен! Открой дверь «СКЛАД» справа за дробовиком и кусачками.', 5.0);
      });
    },

    finish(victory) {
      if (this.ended) return;
      this.ended = true;
      global.HudSys.closeModals();
      global.HudSys.showDebrief(victory, this);
    },

    _loop(ts) {
      // Throttled self-healing viewport sync (avoids 60Hz getBoundingClientRect layout reflow!)
      if (ts - this._lastResizeCheck >= 600) {
        this._lastResizeCheck = ts;
        this._resize(false);
      }
      const rawDt = Math.min(0.05, Math.max(0.001, (ts - this._lastTs) / 1000));
      this._lastTs = ts;
      this._update(rawDt);
      this._render();
      requestAnimationFrame((next) => this._loop(next));
    },

    _update(dt) {
      const inp = global.InputSys;
      const wd = global.WorldData;

      if (global.CutsceneSys && global.CutsceneSys.active) {
        this.time += dt;
        global.CutsceneSys.update(dt, this);
        if (global.CutsceneSys.isLiveStagePhase()) {
          global.WorldRender.updateWeather(dt, this);
        }
        inp.endFrame();
        return;
      }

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

      // FULL FREEZE WHILE PAUSED (zombies, timers, weather, stamina stop 100%!)
      if (global.HudSys && global.HudSys.pauseOpen) {
        inp.endFrame();
        return;
      }

      // Active Fast RE Door Transition
      if (global.SceneManager && global.SceneManager.isTransitioning()) {
        this.time += dt;
        global.SceneManager.updateTransition(dt, this);
        global.WorldRender.updateWeather(dt, this);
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

      global.WorldRender.updateWeather(dt, this);

      if (!this.isUiBlocked()) {
        global.PlayerSys.update(dt, this);
        global.ZombieSys.update(dt, this);
        global.VfxSys.update(dt);

        // KEY FIRST ENCOUNTER HORROR SCENE (GAME_DESIGN_DOC.md §2.3):
        // After quiet silent stretch on Zone 0, approaching the crashed red sedan triggers
        // Alex calling out like an ordinary cop ("Эй! Полиция! Вам нужна помощь?") -> shock reveal!
        const pEnc = this.player;
        if (wd.sceneId === 'highway_41' && pEnc && global.StoryDirector && !global.StoryDirector.active && !(wd.storyFlags && wd.storyFlags.first_encounter_done)) {
          if (pEnc.x >= wd.wx(1, 0.04)) {
            const zList = global.ZombieSys ? global.ZombieSys.zombies : [];
            const firstZ = zList.find((z) => z && !z.dead && z.spawnKey === 'h41_first_infected');
            if (firstZ) {
              if (!wd.storyFlags) wd.storyFlags = {};
              wd.storyFlags.first_encounter_done = true;
              pEnc.vx = 0;
              global.StoryDirector.play([
                { type: 'faceHero', dir: 1 },
                { type: 'cameraFocus', x: wd.wx(1, 0.34) },
                { type: 'call', fn: () => { pEnc.flashlightOn = true; } },
                { type: 'say', speaker: 'АЛЕКС', vo: 'vo_enc_1', text: 'Стоп… Впереди у разбитой машины кто-то есть. Он склонился над человеком.', dur: 5.6 },
                { type: 'moveHero', x: wd.wx(1, 0.22), speed: 95 },
                { type: 'say', speaker: 'АЛЕКС', vo: 'vo_enc_2', text: 'Эй! Полиция! Отойдите от него! Вам нужна помощь?!', dur: 4.2 },
                { type: 'wait', dur: 0.42 },
                { type: 'call', fn: (g) => {
                  firstZ.storyFrozen = false;
                  pEnc.weaponRaisedT = 6.5;
                  pEnc.weaponReady = true;
                  if (global.ZombieSys) global.ZombieSys._triggerRoar(firstZ, -1);
                  if (global.AudioSys) global.AudioSys.playZombieRoar();
                  if (g) g.addShake(6.5, 0.24);
                }},
                { type: 'say', speaker: 'АЛЕКС', vo: 'vo_enc_3', text: 'Чёрт… что с тобой?! Назад!!', dur: 2.6 },
                { type: 'cameraFocus', x: null }
              ], { bars: true, lockInput: true });
            } else {
              if (!wd.storyFlags) wd.storyFlags = {};
              wd.storyFlags.first_encounter_done = true;
            }
          }
        }

        // Closest valid interactable
        const p = this.player;
        let bestIt = null;
        let bestD = 9999;
        // Update Quarantine Gate & AZS Exit prompts dynamically + filter conditional NPC interactables!
        for (let i = 0; i < wd.interactables.length; i++) {
          const it = wd.interactables[i];
          if (it.requireChoice && !(wd.choices && wd.choices[it.requireChoice.key] === it.requireChoice.val)) continue;
          if (it.hideWhenChoice && wd.choices && wd.choices[it.hideWhenChoice.key] === it.hideWhenChoice.val) continue;
          if (it.kind === 'checkpoint_end') {
            it.label = (wd.gateUnlocked || p.evidence.includes('sedan_pass')) ? 'Пройти на «АЗС 24»' : 'Ворота «АЗС 24» (нужен пропуск)';
          } else if (it.kind === 'azs_exit_gate') {
            it.label = (Array.isArray(p.tools) && p.tools.includes('azs_boltcutters')) ? 'Перекусить цепь и выйти в город' : 'Завал и цепь (нужны кусачки)';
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

      // Smooth forward-looking camera (centered rock-steady cutaway inside interior rooms!)
      if (this.player) {
        const maxCam = Math.max(0, wd.worldWidth - this.viewW);
        let tgtCam;
        if (wd.isInterior) {
          tgtCam = Math.max(0, Math.min(maxCam, (wd.panelW - this.viewW) * 0.5));
        } else {
          const lookAhead = this.player.facing * 95;
          tgtCam = Math.max(0, Math.min(maxCam, this.player.x - this.viewW * 0.44 + lookAhead));
        }
        this.cameraX += (tgtCam - this.cameraX) * Math.min(1, dt * 6.5);
      }

      global.HudSys.update(dt, this);
      inp.endFrame();
    },

    _render() {
      const wd = global.WorldData;
      const wr = global.WorldRender;
      const p = gamePlayer(this);

      const cs = global.CutsceneSys;
      if (cs && cs.active && !cs.isLiveStagePhase()) {
        // Pure 2D comic-noir cutscene shots 1-5 on #fx-canvas (saves WebGL draw work!)
        this._fxCtx.clearRect(0, 0, this.viewW, this.viewH);
        cs.renderOverlay(this._fxCtx, this);
        return;
      }

      // 1. UNIFIED OPAQUE WEBGL2 STAGE: Sky + Pines + Road + Props + Blood + Characters (#puppet-canvas)
      if (global.StageWebGL.ready && global.DQSRig.ready) {
        global.StageWebGL.beginFrame(this.viewW, this.viewH, this.cameraX, this.shakeX, this.shakeY, this.time, wr.lightningAlpha, this.worldH, this.cameraY);
        const sc = wd.getEntityScaleMult();

        // Queue Hero FIRST so live muzzle world coords are exact for Flashlight/Muzzle GPU lights!
        if (p && !this.cutsceneHideHero) {
          global.DQSRig.queueHero(p, { time: this.time, scaleMult: sc, isInterior: !!wd.isInterior });
        }

        // Queue dead corpses first, then living infected
        const zs = global.ZombieSys.zombies;
        for (let pass = 0; pass < 2; pass++) {
          for (let i = 0; i < zs.length; i++) {
            const z = zs[i];
            if ((pass === 0 && !z.dead) || (pass === 1 && z.dead)) continue;
            if (z.x < this.cameraX - 240 || z.x > this.cameraX + this.viewW + 240) continue;
            global.DQSRig.queueZombie(z, { time: this.time, scaleMult: sc, heroX: p ? p.x : 0, isInterior: !!wd.isInterior });
          }
        }

        // Sync ALL 8 GPU lights + normal-mapped & emissive world meshes + wet blood pools!
        wr.syncWebGLWorldAndLights(this);
        global.StageWebGL.endFrame();
      }

      // 3. Lightweight rain, smoke, tracers, compact [E] badge & crisp crosshair (#fx-canvas)
      wr.renderOverlayFx(this._fxCtx, this);
      if (cs && cs.active) {
        cs.renderOverlay(this._fxCtx, this);
      } else {
        if (global.StoryDirector) global.StoryDirector.renderOverlay(this._fxCtx, this);
        if (!(global.StoryDirector && global.StoryDirector.isBlocking()) && !(global.SceneManager && global.SceneManager.isTransitioning())) {
          global.HudSys.renderCrosshair(this._fxCtx, this);
        }
      }
    }
  };

  function gamePlayer(g) { return g.player; }

  global.Game = Game;
  window.addEventListener('DOMContentLoaded', () => Game.init());
})(window);
