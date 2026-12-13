(function (global) {
  'use strict';

  // ============================================================================
  // RESIDENT 2D — 2.5D SCENE MANAGER & FULL-SCREEN INTERIORS
  // - True per-scene 2.5D walkable depth bands & perspective scales
  // - True 2D (x, y) interactables: must physically walk UP to doors & cars!
  // - 100% FULL-SCREEN interiors with doorway-matched hero scale (ZERO black edges!)
  // - Real metal vs wood Foley door transitions & persistent per-scene memory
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
      depth: {
        yMinFrac: 0.836,     // Sidewalk curb right beside KPP-41 door, cruiser & red sedan
        yMaxFrac: 0.946,     // Wet foreground road asphalt
        defaultYFrac: 0.896, // Mid-road natural lane
        scaleBack: 0.85,
        scaleFront: 1.00
      },
      spawns: {
        default:  { zone: 0, u: 0.315, yFrac: 0.896, facing: 1 },
        from_kpp: { zone: 1, u: 0.635, yFrac: 0.848, facing: -1 },
        from_azs: { zone: 1, u: 0.875, yFrac: 0.880, facing: -1 }
      },
      interactables: [
        { id: 'cruiser_trunk',  zone: 0, u: 0.085, yFrac: 0.872, radius: 78, radiusY: 46, used: false, kind: 'cruiser_trunk',  label: 'Осмотреть багажник патрульной', shortLabel: 'БАГАЖНИК', pyOff: -146, pose: 'stand_work' },
        { id: 'sedan_trunk',    zone: 1, u: 0.145, yFrac: 0.878, radius: 80, radiusY: 46, used: false, kind: 'sedan_trunk',    label: 'Обыскать разбитый седан',       shortLabel: 'СЕДАН',    pyOff: -120, pose: 'stand_work' },
        { id: 'door_kpp_booth', zone: 1, u: 0.635, yFrac: 0.838, radius: 68, radiusY: 36, used: false, reusable: true, kind: 'door', doorMat: 'metal', label: 'Войти в будку КПП-41', shortLabel: 'БУДКА КПП', pyOff: -158, targetScene: 'kpp_safe_room', targetSpawn: 'from_highway', stepDir: 1 },
        { id: 'checkpoint_end', zone: 1, u: 0.905, yFrac: 0.875, radius: 74, radiusY: 54, used: false, reusable: true, kind: 'checkpoint_end', doorMat: 'metal', label: 'Калитка к «АЗС 24»', shortLabel: 'К «АЗС 24»', pyOff: -152, pose: 'stand_work' }
      ],
      zombies: [
        // Lone hunched figure tucked in shadow right past the steaming red sedan over the fallen motorist!
        // Zone 0 is 100% quiet night rain. ZERO awkward brute patrolling KPP-41 on first arrival!
        { spawnKey: 'h41_first_infected', zone: 1, u: 0.432, yFrac: 0.898, arch: 'lurker', ai: 'dormant', beh: 'dormant', facing: 1, storyFrozen: true }
      ]
    },

    kpp_safe_room: {
      id: 'kpp_safe_room',
      name: 'БУДКА КПП-41',
      shortName: 'Будка КПП-41',
      isInterior: true,
      isSafeRoom: true,
      numZones: 1,
      autosaveOnEnter: true,
      depth: {
        yMinFrac: 0.812,     // Flush with steel exit door, duty desk & locker
        yMaxFrac: 0.922,     // Foreground concrete floor
        defaultYFrac: 0.850,
        scaleBack: 1.48,     // Door-matched realistic scale (~260px vs 349px steel door!)
        scaleFront: 1.66
      },
      spawns: {
        default:       { zone: 0, u: 0.215, yFrac: 0.848, facing: 1 },
        from_highway:  { zone: 0, u: 0.215, yFrac: 0.848, facing: 1 },
        from_backroom: { zone: 0, u: 0.835, yFrac: 0.848, facing: -1 }
      },
      interactables: [
        { id: 'door_to_highway',  zone: 0, u: 0.195, yFrac: 0.818, radius: 76, radiusY: 44, used: false, reusable: true, kind: 'door', doorMat: 'metal', label: 'Выйти на Шоссе 41', shortLabel: 'НА ШОССЕ', pyOff: -255, targetScene: 'highway_41', targetSpawn: 'from_kpp', stepDir: -1 },
        { id: 'talk_kira_safe',   zone: 0, u: 0.320, yFrac: 0.835, radius: 68, radiusY: 46, used: false, reusable: true, kind: 'talk_kira_safe', label: 'Поговорить с Кирой', shortLabel: 'КИРА', pyOff: -245, requireChoice: { key: 'saved_kira', val: 'saved' } },
        { id: 'save_desk',        zone: 0, u: 0.465, yFrac: 0.822, radius: 68, radiusY: 44, used: false, reusable: true, kind: 'save_point', label: 'Журнал дежурного (Сохранить)', shortLabel: 'СОХРАНИТЬ', pyOff: -230, pose: 'stand_work' },
        { id: 'safe_radio',       zone: 0, u: 0.575, yFrac: 0.822, radius: 68, radiusY: 44, used: false, reusable: true, kind: 'story_radio', label: 'Базовая рация КПП', shortLabel: 'РАЦИЯ КПП', pyOff: -230, pose: 'stand_work' },
        { id: 'door_azs_shutter', zone: 0, u: 0.895, yFrac: 0.822, radius: 78, radiusY: 46, used: false, reusable: true, kind: 'door', doorMat: 'metal', label: 'Решётка к подсобке «АЗС 24»', shortLabel: 'В ПОДСОБКУ', pyOff: -255, targetScene: 'azs_backroom', targetSpawn: 'from_kpp_shortcut', stepDir: 1, locked: true, requiredItem: 'azs_boltcutters', unlockPaired: { scene: 'azs_backroom', doorId: 'door_shortcut_kpp' }, lockedHint: 'Створка перетянута цепью — нужны кусачки из подсобки «АЗС 24».' }
      ],
      zombies: []
    },

    azs_yard: {
      id: 'azs_yard',
      name: 'АЗС 24 • ДВОР',
      shortName: 'АЗС 24 (Двор)',
      isInterior: false,
      isSafeRoom: false,
      numZones: 1,
      autosaveOnEnter: true,
      depth: {
        // TRUE 2.5D YARD DEPTH: walk UP off the road, past the pumps, right up to Orlov's cruiser & «МАГАЗИН 24» door!
        yMinFrac: 0.722,     // Store door threshold & Orlov's patrol cruiser!
        yMaxFrac: 0.946,     // Foreground street asphalt
        defaultYFrac: 0.875, // Stepping in along the sidewalk
        scaleBack: 0.66,     // Matches 130px «МАГАЗИН 24» doorway 1:1!
        scaleFront: 1.02
      },
      spawns: {
        default:      { zone: 0, u: 0.12, yFrac: 0.865, facing: 1 },
        from_highway: { zone: 0, u: 0.12, yFrac: 0.865, facing: 1 },
        from_shop:    { zone: 0, u: 0.60, yFrac: 0.735, facing: -1 }
      },
      interactables: [
        { id: 'door_azs_to_h41', zone: 0, u: 0.085, yFrac: 0.840, radius: 72, radiusY: 56, used: false, reusable: true, kind: 'door', doorMat: 'metal', label: 'Назад на Шоссе 41', shortLabel: 'НА ШОССЕ', pyOff: -145, targetScene: 'highway_41', targetSpawn: 'from_azs', stepDir: -1 },
        { id: 'orlov_cruiser',   zone: 0, u: 0.435, yFrac: 0.752, radius: 74, radiusY: 38, used: false, kind: 'orlov_cruiser', label: 'Осмотреть машину Орлова (4-12)', shortLabel: 'БОРТ 4-12', pyOff: -102, pose: 'stand_work' },
        { id: 'door_azs_shop',   zone: 0, u: 0.600, yFrac: 0.728, radius: 60, radiusY: 34, used: false, reusable: true, kind: 'door', doorMat: 'wood', label: 'Войти в «Магазин 24»', shortLabel: 'МАГАЗИН', pyOff: -116, targetScene: 'azs_shop', targetSpawn: 'from_yard', stepDir: 1 },
        { id: 'azs_exit_gate',   zone: 0, u: 0.865, yFrac: 0.820, radius: 76, radiusY: 54, used: false, reusable: true, kind: 'azs_exit_gate', doorMat: 'metal', label: 'Проход за перевёрнутой фурой', shortLabel: 'ПРОХОД', pyOff: -140, pose: 'stand_work' }
      ],
      zombies: [
        { spawnKey: 'azs_brute_pumps',  zone: 0, u: 0.56, yFrac: 0.805, arch: 'brute',  ai: 'calm', beh: 'patrol', pMinU: 0.44, pMaxU: 0.72, facing: -1 },
        { spawnKey: 'azs_lurker_truck', zone: 0, u: 0.81, yFrac: 0.845, arch: 'lurker', ai: 'calm', beh: 'patrol', pMinU: 0.74, pMaxU: 0.88, facing: -1 }
      ]
    },

    azs_shop: {
      id: 'azs_shop',
      name: 'МАГАЗИН «АЗС 24»',
      shortName: 'Магазин «АЗС 24»',
      isInterior: true,
      isSafeRoom: true,
      numZones: 1,
      autosaveOnEnter: true,
      depth: {
        yMinFrac: 0.862,
        yMaxFrac: 0.955,
        defaultYFrac: 0.892,
        scaleBack: 1.46,
        scaleFront: 1.64
      },
      spawns: {
        default:       { zone: 0, u: 0.16, yFrac: 0.885, facing: 1 },
        from_yard:     { zone: 0, u: 0.16, yFrac: 0.885, facing: 1 },
        from_backroom: { zone: 0, u: 0.84, yFrac: 0.885, facing: -1 }
      },
      interactables: [
        { id: 'door_shop_to_yard', zone: 0, u: 0.130, yFrac: 0.868, radius: 74, radiusY: 46, used: false, reusable: true, kind: 'door', doorMat: 'wood', label: 'Выйти во двор «АЗС 24»', shortLabel: 'ВО ДВОР', pyOff: -255, targetScene: 'azs_yard', targetSpawn: 'from_shop', stepDir: -1 },
        { id: 'azs_shop_shelves',  zone: 0, u: 0.365, yFrac: 0.868, radius: 74, radiusY: 46, used: false, kind: 'azs_shop_shelves', label: 'Осмотреть полки и журнал смены', shortLabel: 'ПОЛКИ', pyOff: -235, pose: 'stand_work' },
        { id: 'talk_kira_shop',    zone: 0, u: 0.650, yFrac: 0.875, radius: 76, radiusY: 48, used: false, reusable: true, kind: 'talk_kira_shop', label: 'Поговорить с Кирой', shortLabel: 'КИРА', pyOff: -245, hideWhenChoice: { key: 'saved_kira', val: 'saved' } },
        { id: 'door_to_backroom',  zone: 0, u: 0.885, yFrac: 0.868, radius: 74, radiusY: 46, used: false, reusable: true, kind: 'door', doorMat: 'wood', label: 'Открыть дверь «СКЛАД»', shortLabel: 'СКЛАД', pyOff: -255, targetScene: 'azs_backroom', targetSpawn: 'from_shop', stepDir: 1, locked: true, requiredItem: 'azs_backroom_key', lockedHint: 'Дверь на склад заперта — ключ у девушки за стойкой.' }
      ],
      zombies: []
    },

    azs_backroom: {
      id: 'azs_backroom',
      name: 'ПОДСОБКА «АЗС 24»',
      shortName: 'Подсобка «АЗС 24»',
      isInterior: true,
      isSafeRoom: false,
      numZones: 1,
      autosaveOnEnter: false,
      depth: {
        yMinFrac: 0.836,
        yMaxFrac: 0.922,
        defaultYFrac: 0.872,
        scaleBack: 1.32,
        scaleFront: 1.48
      },
      spawns: {
        default:           { zone: 0, u: 0.18, yFrac: 0.862, facing: 1 },
        from_shop:         { zone: 0, u: 0.18, yFrac: 0.862, facing: 1 },
        from_kpp_shortcut: { zone: 0, u: 0.81, yFrac: 0.862, facing: -1 }
      },
      interactables: [
        { id: 'door_back_to_shop',   zone: 0, u: 0.155, yFrac: 0.842, radius: 72, radiusY: 44, used: false, reusable: true, kind: 'door', doorMat: 'wood', label: 'Вернуться в магазин', shortLabel: 'В МАГАЗИН', pyOff: -230, targetScene: 'azs_shop', targetSpawn: 'from_backroom', stepDir: -1 },
        { id: 'azs_shotgun_rack',    zone: 0, u: 0.340, yFrac: 0.842, radius: 66, radiusY: 44, used: false, kind: 'azs_shotgun_rack', label: 'Оружейный шкаф (Дробовик 12К)', shortLabel: 'ШКАФ', pyOff: -225, pose: 'stand_work' },
        { id: 'azs_boltcutters_box', zone: 0, u: 0.440, yFrac: 0.842, radius: 66, radiusY: 44, used: false, kind: 'azs_boltcutters_box', label: 'Красный ящик (Кусачки)', shortLabel: 'КУСАЧКИ', pyOff: -220, pose: 'stand_work' },
        { id: 'azs_generator',       zone: 0, u: 0.625, yFrac: 0.842, radius: 72, radiusY: 44, used: false, kind: 'azs_generator', label: 'Запустить генератор света', shortLabel: 'ГЕНЕРАТОР', pyOff: -215, pose: 'stand_work' },
        { id: 'door_shortcut_kpp',   zone: 0, u: 0.845, yFrac: 0.842, radius: 74, radiusY: 46, used: false, reusable: true, kind: 'door', doorMat: 'metal', label: 'Срезка в будку КПП-41', shortLabel: 'В КПП-41', pyOff: -230, targetScene: 'kpp_safe_room', targetSpawn: 'from_backroom', stepDir: 1, locked: true, requiredItem: 'azs_boltcutters', unlockPaired: { scene: 'kpp_safe_room', doorId: 'door_azs_shutter' }, lockedHint: 'Решётка перетянута цепью — возьми кусачки на верстаке.' }
      ],
      zombies: [
        { spawnKey: 'azs_back_lurker', zone: 0, u: 0.72, yFrac: 0.860, arch: 'lurker', ai: 'dormant', beh: 'dormant', facing: -1 }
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

      wd.applySceneConfig(def, game.worldH || 720, mem);
      if (def.isInterior && global.WorldRender && global.WorldRender.preloadInteriorLazy) {
        global.WorldRender.preloadInteriorLazy();
      }

      if (global.VfxSys && global.VfxSys.reset) global.VfxSys.reset();

      if (zs && zs.loadForScene) {
        zs.loadForScene(def, mem);
        // Logical horror escalation: AFTER visiting KPP-41 radio, a lone armored infected cop
        // stalks near the dark quarantine gate when Alex steps back out onto Highway 41!
        if (def.id === 'highway_41' && wd.storyFlags && wd.storyFlags.kpp_radio_orlov) {
          const deadSet = new Set(mem.deadKeys || []);
          if (!deadSet.has('h41_brute_gate') && !zs.zombies.some((z) => z.spawnKey === 'h41_brute_gate')) {
            zs.spawn({
              spawnKey: 'h41_brute_gate',
              zone: 1, u: 0.855, yFrac: 0.885,
              arch: 'brute', ai: 'calm', beh: 'patrol',
              pMinU: 0.77, pMaxU: 0.89, facing: -1
            });
          }
        }
      }

      if (game.player) {
        const sp = (def.spawns && (def.spawns[spawnKey || 'default'] || def.spawns.default)) || { zone: 0, u: 0.22, facing: 1 };
        const px = (o.exactX !== undefined && o.exactX !== null)
          ? wd.resolveEntityX(o.exactX, o.exactX, true)
          : wd.wx(sp.zone || 0, sp.u || 0.22);
        const rawY = (o.exactY !== undefined && o.exactY !== null)
          ? o.exactY
          : wd.wy(sp.yFrac);
        const py = wd.resolveEntityY(rawY, rawY, px);
        game.player.x = px;
        game.player.y = py;
        game.player.vx = 0;
        game.player.vy = 0;
        game.player.facing = (o.facing !== undefined) ? o.facing : (sp.facing || 1);
        game.player.actionTask = null;
        game.player.actionPose = null;
        game.player.strugglePose = false;
        game.player.meleeSwing = 0;
        game.player.shotKick = 0;
        game.player.reloading = false;
        game.player.crouching = false;
        game.player.crouchToggled = false;
        if (def.isSafeRoom) {
          game.player.activeWeapon = 'pistol';
          game.player.aimPitchDeg = 0;
          game.player.weaponRaisedT = 0;
          game.player.weaponReady = false;
          game.player.flashlightOn = false;
          if (global.DQSRig && global.DQSRig.snapHolstered) global.DQSRig.snapHolstered();
        }
      }

      const maxCam = Math.max(0, wd.worldWidth - (game.viewW || 1280));
      if (def.isInterior) {
        game.cameraX = Math.max(0, Math.min(maxCam, (wd.panelW - (game.viewW || 1280)) * 0.5));
      } else {
        const pX = game.player ? game.player.x : 0;
        game.cameraX = Math.max(0, Math.min(maxCam, pX - (game.viewW || 1280) * 0.44));
      }
      game.smoothLookAhead = 0;
      game.activeInteract = null;

      if (global.AudioSys && global.AudioSys.setInteriorMuffle) {
        global.AudioSys.setInteriorMuffle(!!def.isInterior);
      }

      const zoneTag = document.getElementById('zone-tag');
      if (zoneTag) zoneTag.textContent = def.name;

      mem.visited = true;
      this._memory[def.id] = mem;
      if (!o.skipAutosave && def.autosaveOnEnter && firstVisit && global.SaveSystem) {
        global.SaveSystem.save(game, { type: 'auto', label: def.shortName });
      }
    },

    startDoorTransition(game, doorIt) {
      if (!game || !doorIt || this.transition) return false;
      const p = game.player;
      const wd = global.WorldData;
      if (!p || !wd) return false;

      if (doorIt.locked) {
        const hasKey = doorIt.requiredItem && (
          (Array.isArray(p.tools) && p.tools.includes(doorIt.requiredItem)) ||
          (Array.isArray(p.evidence) && p.evidence.includes(doorIt.requiredItem))
        );
        if (!hasKey) {
          p.doorReach = 0.65;
          if (global.AudioSys && global.AudioSys.playDoorLocked) global.AudioSys.playDoorLocked();
          if (global.HudSys) global.HudSys.showWhisper(doorIt.lockedHint || 'Дверь заперта.', 4.2);
          return true;
        }
        doorIt.locked = false;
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
          if (global.HudSys) global.HudSys.showWhisper('Цепь срезана. Срезка между «АЗС 24» и КПП-41 открыта.', 3.4);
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
      p.vy = 0;
      p.reloading = false;
      p.actionTask = null;
      p.actionPose = 'stand_work';
      p.doorReach = 1.0;
      const isWood = doorIt.doorMat === 'wood';
      if (global.AudioSys && global.AudioSys.playDoor) {
        global.AudioSys.playDoor(true, isWood);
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
        isWood: isWood,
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
          p.vx = 0; p.vy = 0;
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
          this.captureCurrentSceneState(game);
          this.loadSceneImmediate(game, tr.door.targetScene, tr.door.targetSpawn || 'default');
          if (global.AudioSys && global.AudioSys.playDoor) {
            global.AudioSys.playDoor(false, tr.isWood);
          }
          tr.phase = 'fade_in';
          tr.t = 0;
          tr.alpha = 1;
        }
      } else if (tr.phase === 'fade_in') {
        const u = Math.min(1, tr.t / 0.28);
        tr.alpha = 1 - u;
        game.fadeAlpha = tr.alpha;
        if (p && u < 0.72) {
          const stepDir = p.facing || 1;
          p.vx = stepDir * 85;
          p.x = global.WorldData.resolveEntityX(p.x, p.x + p.vx * dt, true);
        } else if (p) {
          p.vx = 0;
        }
        if (tr.t >= 0.28) {
          game.fadeAlpha = 0;
          if (p) { p.vx = 0; p.vy = 0; p.actionPose = null; }
          const entered = this.getCurrentScene();
          this.transition = null;
          if (entered && entered.isSafeRoom && global.HudSys) {
            if (entered.id === 'kpp_safe_room') {
              global.HudSys.showWhisper('Будка КПП-41. Тихо. На столе журнал дежурного и базовая рация.', 4.2);
            } else if (entered.id === 'azs_shop' && !(global.WorldData && global.WorldData.storyFlags && global.WorldData.storyFlags.kira_met)) {
              if (game.triggerKiraEncounter) game.triggerKiraEncounter();
            }
          } else if (entered && entered.id === 'azs_backroom' && global.HudSys && !(global.WorldData && global.WorldData.azsGeneratorOn)) {
            global.HudSys.showWhisper('Подсобка. Почти темно — включи фонарь [F] или проверь генератор.', 4.2);
          } else if (entered && entered.id === 'azs_yard' && global.HudSys) {
            global.HudSys.showWhisper('«АЗС 24». Поднимись во двор [W] — проверь машину Орлова и дверь магазина.', 4.6);
          }
        }
      }
      return true;
    }
  };

  global.SceneManager = SceneManager;
})(window);
