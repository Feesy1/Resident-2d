(function (global) {
  'use strict';

  // ============================================================================
  // RESIDENT 2D — SCENE MANAGER & FAST RESIDENT-EVIL DOOR TRANSITIONS
  // Multi-location / interior registry with persistent per-scene memory
  // (dead zombies, opened containers, unlocked doors) and seamless 0.8s
  // physical hand-on-handle -> fade -> step-inside door transitions!
  // ============================================================================

  const SCENES = {
    highway_41: {
      id: 'highway_41',
      name: 'ШОССЕ 41 • ПАТРУЛЬ 4-12',
      shortName: 'Шоссе 41',
      isInterior: false,
      isSafeRoom: false,
      numZones: 2,
      autosaveOnEnter: false,
      spawns: {
        default:  { zone: 0, u: 0.315, facing: 1 },
        from_kpp: { zone: 1, u: 0.630, facing: -1 },
        from_azs: { zone: 1, u: 0.875, facing: -1 }
      },
      interactables: [
        { id: 'cruiser_trunk',  zone: 0, u: 0.088, radius: 74, used: false, kind: 'cruiser_trunk',  label: 'Открыть багажник',        shortLabel: 'БАГАЖНИК',  pyOff: -124, pose: 'stand_work' },
        { id: 'sedan_trunk',    zone: 1, u: 0.145, radius: 76, used: false, kind: 'sedan_trunk',    label: 'Обыскать красный седан',  shortLabel: 'СЕДАН',     pyOff: -122, pose: 'stand_work' },
        { id: 'door_kpp_booth', zone: 1, u: 0.630, radius: 72, used: false, reusable: true, kind: 'door', label: 'Войти в будку КПП-41', shortLabel: 'БУДКА КПП', pyOff: -168, targetScene: 'kpp_safe_room', targetSpawn: 'from_highway', stepDir: 1 },
        { id: 'checkpoint_end', zone: 1, u: 0.905, radius: 72, used: false, reusable: true, kind: 'checkpoint_end', label: 'Ворота «АЗС 24»', shortLabel: 'К «АЗС 24»', pyOff: -160, pose: 'stand_work' }
      ],
      zombies: [
        // FIRST ENCOUNTER HORROR BEAT (GAME_DESIGN_DOC.md): lone hunched figure feeding over a fallen victim beside the red sedan!
        // Zone 0 is 100% empty eerie silence for the first minutes — ZERO zombies at start!
        { spawnKey: 'h41_first_infected', zone: 1, u: 0.432, arch: 'lurker', ai: 'dormant', beh: 'dormant', facing: 1, storyFrozen: true },
        // Single armored cop infected far right near Quarantine Gate (only noticed after crossing the breach!)
        { spawnKey: 'h41_brute_gate',     zone: 1, u: 0.855, arch: 'brute',  ai: 'calm',    beh: 'patrol', pMinU: 0.79, pMaxU: 0.90, facing: -1 }
      ]
    },

    kpp_safe_room: {
      id: 'kpp_safe_room',
      name: 'БУДКА КПП-41 • БЕЗОПАСНАЯ КОМНАТА',
      shortName: 'Будка КПП-41',
      isInterior: true,
      isSafeRoom: true,
      numZones: 1,
      autosaveOnEnter: true,
      spawns: {
        default:       { zone: 0, u: 0.23, facing: 1 },
        from_highway:  { zone: 0, u: 0.22, facing: 1 },
        from_backroom: { zone: 0, u: 0.82, facing: -1 }
      },
      interactables: [
        { id: 'door_to_highway',  zone: 0, u: 0.200, radius: 56, used: false, reusable: true, kind: 'door', label: 'Выйти на Шоссе 41', shortLabel: 'НА ШОССЕ', pyOff: -188, targetScene: 'highway_41', targetSpawn: 'from_kpp', stepDir: -1 },
        { id: 'talk_kira_safe',   zone: 0, u: 0.320, radius: 46, used: false, reusable: true, kind: 'talk_kira_safe', label: 'Поговорить с Кирой', shortLabel: 'КИРА', pyOff: -182, requireChoice: { key: 'saved_kira', val: 'saved' } },
        { id: 'save_desk',        zone: 0, u: 0.460, radius: 48, used: false, reusable: true, kind: 'save_point', label: 'Журнал дежурного (Сохранить)', shortLabel: 'СОХРАНИТЬ', pyOff: -186, pose: 'stand_work' },
        { id: 'safe_radio',       zone: 0, u: 0.585, radius: 50, used: false, reusable: true, kind: 'story_radio', label: 'Рация КПП (проверить связь)', shortLabel: 'РАЦИЯ КПП', pyOff: -186, pose: 'stand_work' },
        { id: 'door_azs_shutter', zone: 0, u: 0.875, radius: 58, used: false, reusable: true, kind: 'door', label: 'Срезка в подсобку «АЗС 24»', shortLabel: 'В ПОДСОБКУ', pyOff: -188, targetScene: 'azs_backroom', targetSpawn: 'from_kpp_shortcut', stepDir: 1, locked: true, requiredItem: 'azs_boltcutters', unlockPaired: { scene: 'azs_backroom', doorId: 'door_shortcut_kpp' }, lockedHint: 'Решётка перетянута ржавой цепью — нужны кусачки из подсобки «АЗС 24».' }
      ],
      zombies: []
    },

    azs_yard: {
      id: 'azs_yard',
      name: 'АЗС 24 • ДВОР И ЗАВАЛ НА ТРАССЕ',
      shortName: 'АЗС 24 (Двор)',
      isInterior: false,
      isSafeRoom: false,
      numZones: 1,
      autosaveOnEnter: true,
      spawns: {
        default:      { zone: 0, u: 0.12, facing: 1 },
        from_highway: { zone: 0, u: 0.12, facing: 1 },
        from_shop:    { zone: 0, u: 0.60, facing: -1 }
      },
      interactables: [
        { id: 'door_azs_to_h41', zone: 0, u: 0.085, radius: 66, used: false, reusable: true, kind: 'door', label: 'Назад на Шоссе 41', shortLabel: 'НА ШОССЕ', pyOff: -162, targetScene: 'highway_41', targetSpawn: 'from_azs', stepDir: -1 },
        { id: 'orlov_cruiser',   zone: 0, u: 0.435, radius: 74, used: false, kind: 'orlov_cruiser', label: 'Осмотреть машину Орлова (4-12)', shortLabel: 'БОРТ 4-12', pyOff: -138, pose: 'stand_work' },
        { id: 'door_azs_shop',   zone: 0, u: 0.600, radius: 68, used: false, reusable: true, kind: 'door', label: 'Войти в «Магазин 24»', shortLabel: 'МАГАЗИН', pyOff: -168, targetScene: 'azs_shop', targetSpawn: 'from_yard', stepDir: 1 },
        { id: 'azs_exit_gate',   zone: 0, u: 0.885, radius: 76, used: false, reusable: true, kind: 'azs_exit_gate', label: 'Боковой проход за завалом', shortLabel: 'ПРОХОД', pyOff: -158, pose: 'stand_work' }
      ],
      zombies: [
        { spawnKey: 'azs_brute_pumps',  zone: 0, u: 0.56, arch: 'brute',  ai: 'calm', beh: 'patrol', pMinU: 0.46, pMaxU: 0.72, facing: -1 },
        { spawnKey: 'azs_lurker_truck', zone: 0, u: 0.83, arch: 'lurker', ai: 'calm', beh: 'patrol', pMinU: 0.76, pMaxU: 0.90, facing: -1 }
      ]
    },

    azs_shop: {
      id: 'azs_shop',
      name: 'АЗС 24 • МАГАЗИН',
      shortName: 'Магазин «АЗС 24»',
      isInterior: true,
      isSafeRoom: true,
      numZones: 1,
      autosaveOnEnter: true,
      spawns: {
        default:       { zone: 0, u: 0.18, facing: 1 },
        from_yard:     { zone: 0, u: 0.17, facing: 1 },
        from_backroom: { zone: 0, u: 0.83, facing: -1 }
      },
      interactables: [
        { id: 'door_shop_to_yard', zone: 0, u: 0.130, radius: 56, used: false, reusable: true, kind: 'door', label: 'Выйти во двор «АЗС 24»', shortLabel: 'ВО ДВОР', pyOff: -188, targetScene: 'azs_yard', targetSpawn: 'from_shop', stepDir: -1 },
        { id: 'azs_shop_shelves',  zone: 0, u: 0.365, radius: 54, used: false, kind: 'azs_shop_shelves', label: 'Осмотреть полки и журнал смены', shortLabel: 'ПОЛКИ', pyOff: -182, pose: 'stand_work' },
        { id: 'talk_kira_shop',    zone: 0, u: 0.650, radius: 58, used: false, reusable: true, kind: 'talk_kira_shop', label: 'Поговорить с Кирой', shortLabel: 'КИРА', pyOff: -184, hideWhenChoice: { key: 'saved_kira', val: 'saved' } },
        { id: 'door_to_backroom',  zone: 0, u: 0.885, radius: 56, used: false, reusable: true, kind: 'door', label: 'Открыть дверь «СКЛАД»', shortLabel: 'СКЛАД', pyOff: -188, targetScene: 'azs_backroom', targetSpawn: 'from_shop', stepDir: 1, locked: true, requiredItem: 'azs_backroom_key', lockedHint: 'Дверь на склад заперта — ключ у девушки за прилавком.' }
      ],
      zombies: []
    },

    azs_backroom: {
      id: 'azs_backroom',
      name: 'АЗС 24 • ПОДСОБКА И ГЕНЕРАТОР',
      shortName: 'Подсобка «АЗС 24»',
      isInterior: true,
      isSafeRoom: false,
      numZones: 1,
      autosaveOnEnter: false,
      spawns: {
        default:           { zone: 0, u: 0.19, facing: 1 },
        from_shop:         { zone: 0, u: 0.18, facing: 1 },
        from_kpp_shortcut: { zone: 0, u: 0.80, facing: -1 }
      },
      interactables: [
        { id: 'door_back_to_shop',   zone: 0, u: 0.155, radius: 54, used: false, reusable: true, kind: 'door', label: 'Вернуться в магазин', shortLabel: 'В МАГАЗИН', pyOff: -188, targetScene: 'azs_shop', targetSpawn: 'from_backroom', stepDir: -1 },
        { id: 'azs_shotgun_rack',    zone: 0, u: 0.340, radius: 50, used: false, kind: 'azs_shotgun_rack', label: 'Оружейный шкаф (Дробовик 12К)', shortLabel: 'ШКАФ', pyOff: -186, pose: 'stand_work' },
        { id: 'azs_boltcutters_box', zone: 0, u: 0.440, radius: 50, used: false, kind: 'azs_boltcutters_box', label: 'Красный ящик (Кусачки)', shortLabel: 'КУСАЧКИ', pyOff: -186, pose: 'stand_work' },
        { id: 'azs_generator',       zone: 0, u: 0.625, radius: 54, used: false, kind: 'azs_generator', label: 'Запустить генератор света', shortLabel: 'ГЕНЕРАТОР', pyOff: -182, pose: 'stand_work' },
        { id: 'door_shortcut_kpp',   zone: 0, u: 0.840, radius: 58, used: false, reusable: true, kind: 'door', label: 'Срезка в будку КПП-41', shortLabel: 'В КПП-41', pyOff: -188, targetScene: 'kpp_safe_room', targetSpawn: 'from_backroom', stepDir: 1, locked: true, requiredItem: 'azs_boltcutters', unlockPaired: { scene: 'kpp_safe_room', doorId: 'door_azs_shutter' }, lockedHint: 'Решётка на КПП-41 перетянута цепью — возьми кусачки на верстаке.' }
      ],
      zombies: [
        { spawnKey: 'azs_back_lurker', zone: 0, u: 0.72, arch: 'lurker', ai: 'dormant', beh: 'dormant', facing: -1 }
      ]
    }
  };

  const SceneManager = {
    currentId: 'highway_41',
    _memory: {},
    transition: null,

    resetAll() {
      this.currentId = 'highway_41';
      this._memory = {};
      this.transition = null;
    },

    getScene(id) {
      return SCENES[id] || SCENES.highway_41;
    },

    getCurrentScene() {
      return this.getScene(this.currentId);
    },

    isTransitioning() {
      return !!this.transition;
    },

    exportMemory() {
      const out = {};
      const keys = Object.keys(this._memory);
      for (let i = 0; i < keys.length; i++) {
        const k = keys[i];
        const m = this._memory[k];
        out[k] = {
          usedIds: (m.usedIds || []).slice(),
          deadKeys: (m.deadKeys || []).slice(),
          unlockedDoors: (m.unlockedDoors || []).slice(),
          wave1Triggered: !!m.wave1Triggered,
          wave2Triggered: !!m.wave2Triggered,
          visited: !!m.visited
        };
      }
      return out;
    },

    importMemory(mem) {
      this._memory = {};
      if (!mem || typeof mem !== 'object') return;
      const keys = Object.keys(mem);
      for (let i = 0; i < keys.length; i++) {
        const k = keys[i];
        const m = mem[k] || {};
        this._memory[k] = {
          usedIds: Array.isArray(m.usedIds) ? m.usedIds.slice() : [],
          deadKeys: Array.isArray(m.deadKeys) ? m.deadKeys.slice() : [],
          unlockedDoors: Array.isArray(m.unlockedDoors) ? m.unlockedDoors.slice() : [],
          wave1Triggered: !!m.wave1Triggered,
          wave2Triggered: !!m.wave2Triggered,
          visited: !!m.visited
        };
      }
    },

    captureCurrentSceneState(game) {
      const wd = global.WorldData;
      const zs = global.ZombieSys;
      const id = this.currentId;
      if (!id || !wd) return;

      const prev = this._memory[id] || { usedIds: [], deadKeys: [], unlockedDoors: [], visited: true };
      const usedSet = new Set(prev.usedIds || []);
      const unlockSet = new Set(prev.unlockedDoors || []);
      const its = wd.interactables || [];
      for (let i = 0; i < its.length; i++) {
        if (its[i].used) usedSet.add(its[i].id);
        if (its[i].kind === 'door' && !its[i].locked) unlockSet.add(its[i].id);
      }

      const deadSet = new Set(prev.deadKeys || []);
      if (zs && Array.isArray(zs.zombies)) {
        for (let i = 0; i < zs.zombies.length; i++) {
          const z = zs.zombies[i];
          if (z.dead && z.spawnKey) deadSet.add(z.spawnKey);
        }
      }

      this._memory[id] = {
        usedIds: Array.from(usedSet),
        deadKeys: Array.from(deadSet),
        unlockedDoors: Array.from(unlockSet),
        wave1Triggered: !!(zs && zs.wave1Triggered),
        wave2Triggered: !!(zs && zs.wave2Triggered),
        visited: true
      };
    },

    loadSceneImmediate(game, sceneId, spawnKey, opts) {
      const o = opts || {};
      const def = this.getScene(sceneId);
      const wd = global.WorldData;
      const zs = global.ZombieSys;

      this.currentId = def.id;
      const mem = this._memory[def.id] || { usedIds: [], deadKeys: [], unlockedDoors: [], visited: false };
      const firstVisit = !mem.visited;

      // Apply scene metrics & interior/safe-room state to WorldData
      wd.applySceneConfig(def, game.worldH || 720, mem);
      if (def.isInterior && global.WorldRender && global.WorldRender.preloadInteriorLazy) {
        global.WorldRender.preloadInteriorLazy();
      }

      // Reset VFX blood/tracers cleanly for the new room
      if (global.VfxSys && global.VfxSys.reset) global.VfxSys.reset();

      // Spawn surviving zombies for this scene (Safe Rooms have 0!)
      if (zs && zs.loadForScene) {
        zs.loadForScene(def, mem);
      }

      // Position Officer Alex at target spawn or exact saved coordinate
      if (game.player) {
        const sp = (def.spawns && (def.spawns[spawnKey || 'default'] || def.spawns.default)) || { zone: 0, u: 0.22, facing: 1 };
        const px = (o.exactX !== undefined && o.exactX !== null)
          ? wd.resolveEntityX(o.exactX, o.exactX, true)
          : wd.wx(sp.zone || 0, sp.u || 0.22);
        game.player.x = px;
        game.player.y = wd.groundY;
        game.player.vx = 0;
        game.player.facing = (o.facing !== undefined) ? o.facing : (sp.facing || 1);
        game.player.actionTask = null;
        game.player.actionPose = null;
        game.player.reloading = false;
        game.player.crouching = false;
        game.player.crouchToggled = false;
        // Holster pistol, level gaze & turn off flashlight calmly when stepping into a warmly lit Safe Room!
        if (def.isSafeRoom) {
          game.player.activeWeapon = 'pistol';
          game.player.aimPitchDeg = 0;
          game.player.weaponRaisedT = 0;
          game.player.weaponReady = false;
          game.player.flashlightOn = false;
        }
      }

      // Snap camera cleanly onto player in new room (centered cutaway for interiors!)
      const maxCam = Math.max(0, wd.worldWidth - (game.viewW || 1280));
      if (def.isInterior) {
        game.cameraX = Math.max(0, Math.min(maxCam, (wd.panelW - (game.viewW || 1280)) * 0.5));
      } else {
        const pX = game.player ? game.player.x : 0;
        game.cameraX = Math.max(0, Math.min(maxCam, pX - (game.viewW || 1280) * 0.44));
      }
      game.activeInteract = null;

      // Switch exterior vs interior rain acoustic muffle immediately
      if (global.AudioSys && global.AudioSys.setInteriorMuffle) {
        global.AudioSys.setInteriorMuffle(!!def.isInterior);
      }

      // Update zone header badge immediately
      const zoneTag = document.getElementById('zone-tag');
      if (zoneTag) zoneTag.textContent = def.name;

      // Mark visited & trigger district autosave on first entry if configured!
      mem.visited = true;
      this._memory[def.id] = mem;
      if (!o.skipAutosave && def.autosaveOnEnter && firstVisit && global.SaveSystem) {
        global.SaveSystem.save(game, { type: 'auto', label: def.shortName });
      }
    },

    // Fast, tactile Resident Evil Door Transition (hand reaches handle -> creak -> 0.24s dark -> step inside!)
    startDoorTransition(game, doorIt) {
      if (!game || !doorIt || this.transition) return false;
      const p = game.player;
      const wd = global.WorldData;
      if (!p || !wd) return false;

      // Check lock & required tool/evidence item
      if (doorIt.locked) {
        const hasKey = doorIt.requiredItem && (
          (Array.isArray(p.tools) && p.tools.includes(doorIt.requiredItem)) ||
          (Array.isArray(p.evidence) && p.evidence.includes(doorIt.requiredItem))
        );
        if (!hasKey) {
          p.doorReach = 0.65;
          if (global.AudioSys) {
            if (global.AudioSys.playDoorLocked) global.AudioSys.playDoorLocked();
            if (global.AudioSys.playVoiceCue) global.AudioSys.playVoiceCue('vo_alex_locked', 6000, 0.86);
          }
          if (global.HudSys) global.HudSys.showWhisper(doorIt.lockedHint || 'Дверь заперта.', 4.4);
          return true;
        }
        doorIt.locked = false;
        // Unlock paired two-way Resident Evil shortcut door in target scene memory too!
        if (doorIt.unlockPaired && doorIt.unlockPaired.scene && doorIt.unlockPaired.doorId) {
          const pSc = doorIt.unlockPaired.scene;
          const pMem = this._memory[pSc] || { usedIds: [], deadKeys: [], unlockedDoors: [], visited: false };
          if (!pMem.unlockedDoors.includes(doorIt.unlockPaired.doorId)) {
            pMem.unlockedDoors.push(doorIt.unlockPaired.doorId);
          }
          this._memory[pSc] = pMem;
        }
        if (doorIt.requiredItem === 'azs_boltcutters') {
          if (global.AudioSys && global.AudioSys.playBoltcuttersSnap) global.AudioSys.playBoltcuttersSnap();
          if (global.HudSys) global.HudSys.showWhisper('Цепь перекушена! Короткая срезка между «АЗС 24» и КПП-41 открыта.', 3.4);
        } else {
          if (global.AudioSys && global.AudioSys.playKeycardBeep) global.AudioSys.playKeycardBeep(true);
          if (global.HudSys) global.HudSys.showWhisper('Замок открыт.', 2.2);
        }
      }

      const targetX = wd.getInteractableX(doorIt);
      if (Math.abs(targetX - p.x) > 4) {
        p.facing = targetX >= p.x ? 1 : -1;
      }
      p.vx = 0;
      p.reloading = false;
      p.actionTask = null;
      p.actionPose = 'stand_work';
      p.doorReach = 1.0;
      if (global.AudioSys && global.AudioSys.playDoor) {
        global.AudioSys.playDoor(true);
      }

      if (doorIt.targetScene) {
        const tgt = this.getScene(doorIt.targetScene);
        if (tgt && tgt.isInterior && global.WorldRender && global.WorldRender.preloadInteriorLazy) {
          global.WorldRender.preloadInteriorLazy();
        }
      }

      this.transition = {
        phase: 'reach',
        t: 0,
        door: doorIt,
        alpha: 0
      };
      return true;
    },

    updateTransition(dt, game) {
      const tr = this.transition;
      if (!tr) return false;
      tr.t += dt;
      const p = game.player;

      if (tr.phase === 'reach') {
        if (p) {
          p.vx = 0;
          p.actionPose = 'stand_work';
          p.doorReach = 1.0;
        }
        if (tr.t >= 0.24) {
          tr.phase = 'fade_out';
          tr.t = 0;
        }
      } else if (tr.phase === 'fade_out') {
        tr.alpha = Math.min(1, tr.t / 0.24);
        game.fadeAlpha = tr.alpha;
        if (tr.t >= 0.24) {
          // Perform seamless scene swap at peak darkness!
          this.captureCurrentSceneState(game);
          this.loadSceneImmediate(game, tr.door.targetScene, tr.door.targetSpawn || 'default');
          if (global.AudioSys && global.AudioSys.playDoor) {
            global.AudioSys.playDoor(false);
          }
          tr.phase = 'fade_in';
          tr.t = 0;
          tr.alpha = 1;
        }
      } else if (tr.phase === 'fade_in') {
        const u = Math.min(1, tr.t / 0.28);
        tr.alpha = 1 - u;
        game.fadeAlpha = tr.alpha;
        // Short natural step inside room as screen brightens
        if (p && u < 0.72) {
          const stepDir = p.facing || 1;
          p.vx = stepDir * 85;
          p.x = global.WorldData.resolveEntityX(p.x, p.x + p.vx * dt, true);
        } else if (p) {
          p.vx = 0;
        }
        if (tr.t >= 0.28) {
          game.fadeAlpha = 0;
          if (p) { p.vx = 0; p.actionPose = null; }
          const entered = this.getCurrentScene();
          this.transition = null;
          if (entered && entered.isSafeRoom && global.HudSys) {
            if (entered.id === 'kpp_safe_room') {
              global.HudSys.showWhisper('Будка КПП-41. Здесь тихо и безопасно — можно сохраниться у журнала на столе.', 4.4);
            } else if (entered.id === 'azs_shop' && !(global.WorldData && global.WorldData.storyFlags && global.WorldData.storyFlags.kira_met)) {
              if (game.triggerKiraEncounter) game.triggerKiraEncounter();
            }
          } else if (entered && entered.id === 'azs_backroom' && global.HudSys && !(global.WorldData && global.WorldData.azsGeneratorOn)) {
            global.HudSys.showWhisper('Подсобка «АЗС 24». В темноте что-то скребётся — включи фонарь [F] или осторожно пройди к верстаку.', 4.6);
          } else if (entered && entered.id === 'azs_yard' && global.HudSys) {
            global.HudSys.showWhisper('«АЗС 24». Трассу перегородила фура — осмотри машину Орлова и зайди в «Магазин 24».', 4.6);
          }
        }
      }
      return true;
    }
  };

  global.SceneManager = SceneManager;
})(window);
