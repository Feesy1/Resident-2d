(function (global) {
  'use strict';

  // ============================================================================
  // RESIDENT 2D — SAVE SYSTEM (SAFE ROOM MANUAL SAVES + DISTRICT AUTOSAVES)
  // Serializes player stats, inventory, evidence, tools, story flags, choices,
  // current scene, and per-scene dead enemies / used interactables to localStorage.
  // ============================================================================

  const STORAGE_KEY = 'r2d_save_v1';
  const SAVE_VERSION = 1;

  const SaveSystem = {
    _toastTimer: null,

    hasSave() {
      return !!this.readRaw();
    },

    readRaw() {
      try {
        const raw = window.localStorage && window.localStorage.getItem(STORAGE_KEY);
        if (!raw) return null;
        const data = JSON.parse(raw);
        if (!data || data.v !== SAVE_VERSION || !data.sceneId || !data.player) return null;
        return data;
      } catch (_) {
        return null;
      }
    },

    getMeta() {
      const data = this.readRaw();
      return data ? data.meta : null;
    },

    clear() {
      try {
        window.localStorage && window.localStorage.removeItem(STORAGE_KEY);
      } catch (_) {}
      this.syncTitleContinueBtn();
    },

    _snapshotPlayer(p) {
      if (!p) return null;
      return {
        x: Math.round(p.x || 0),
        y: Math.round(p.y || 0),
        facing: p.facing || 1,
        hp: Math.round(p.hp || 100),
        maxHp: Math.round(p.maxHp || 100),
        stamina: Math.round(p.stamina || 100),
        activeWeapon: p.activeWeapon || 'pistol',
        ownedWeapons: Array.isArray(p.ownedWeapons) ? p.ownedWeapons.slice() : ['pistol'],
        mag: Object.assign({}, p.mag || { pistol: 5 }),
        magCap: Object.assign({}, p.magCap || { pistol: 8 }),
        reserve: Object.assign({}, p.reserve || { pistol: 0 }),
        flashlightOn: !!p.flashlightOn,
        medkits: p.medkits || 0,
        flares: p.flares || 0,
        evidence: Array.isArray(p.evidence) ? p.evidence.slice() : [],
        tools: Array.isArray(p.tools) ? p.tools.slice() : []
      };
    },

    save(game, opts) {
      if (!game || !game.player || game.ended) return false;
      const sm = global.SceneManager;
      const wd = global.WorldData;
      if (sm && sm.captureCurrentSceneState) {
        sm.captureCurrentSceneState(game);
      }

      const o = opts || {};
      const sceneDef = (sm && sm.getCurrentScene) ? sm.getCurrentScene() : null;
      const sceneId = (sceneDef && sceneDef.id) || (wd && wd.sceneId) || 'highway_41';
      const sceneName = o.label || (sceneDef && sceneDef.shortName) || (sceneDef && sceneDef.name) || 'Шоссе 41';

      const now = new Date();
      const hh = String(now.getHours()).padStart(2, '0');
      const mm = String(now.getMinutes()).padStart(2, '0');

      const payload = {
        v: SAVE_VERSION,
        sceneId: sceneId,
        player: this._snapshotPlayer(game.player),
        elapsed: Math.round((game.elapsed || 0) * 10) / 10,
        kills: game.kills || 0,
        worldFlags: {
          introRadioPlayed: !!wd.introRadioPlayed,
          knowsOrlov: !!wd.knowsOrlov,
          cruiserRadioHeard: !!wd.cruiserRadioHeard,
          cruiserTrunkOpen: !!wd.cruiserTrunkOpen,
          partnerGearTaken: !!wd.partnerGearTaken,
          horrorBeatTriggered: !!wd.horrorBeatTriggered,
          sedanTrunkOpen: !!wd.sedanTrunkOpen,
          gateUnlocked: !!wd.gateUnlocked,
          azsGeneratorOn: !!wd.azsGeneratorOn
        },
        storyFlags: Object.assign({}, wd.storyFlags || {}),
        choices: Object.assign({}, wd.choices || {}),
        sceneMemory: (sm && sm.exportMemory) ? sm.exportMemory() : {},
        meta: {
          sceneId: sceneId,
          sceneName: sceneName,
          saveType: o.type === 'auto' ? 'auto' : 'manual',
          savedAt: hh + ':' + mm,
          hp: Math.round(game.player.hp || 100),
          ammo: (game.player.mag && game.player.mag.pistol || 0) + (game.player.reserve && game.player.reserve.pistol || 0),
          kills: game.kills || 0
        }
      };

      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
      } catch (_) {
        return false;
      }

      this.syncTitleContinueBtn();
      if (!o.silent) {
        const prefix = o.type === 'auto' ? 'АВТОСОХРАНЕНИЕ' : 'СОХРАНЕНО';
        this.showToast(prefix + ' • ' + sceneName);
        if (o.type !== 'auto' && global.AudioSys && global.AudioSys.playSaveChime) {
          global.AudioSys.playSaveChime();
        }
      }
      return true;
    },

    applyToGame(game, data) {
      if (!game || !data || !data.player) return false;
      const wd = global.WorldData;
      const sm = global.SceneManager;

      wd.reset(game.worldH);
      const wf = data.worldFlags || {};
      wd.introRadioPlayed = !!wf.introRadioPlayed;
      wd.knowsOrlov = !!wf.knowsOrlov;
      wd.cruiserRadioHeard = !!wf.cruiserRadioHeard;
      wd.cruiserTrunkOpen = !!wf.cruiserTrunkOpen;
      wd.partnerGearTaken = !!wf.partnerGearTaken;
      wd.horrorBeatTriggered = !!wf.horrorBeatTriggered;
      wd.sedanTrunkOpen = !!wf.sedanTrunkOpen;
      wd.gateUnlocked = !!wf.gateUnlocked;
      wd.azsGeneratorOn = !!wf.azsGeneratorOn;
      wd.storyFlags = Object.assign({}, data.storyFlags || {});
      wd.choices = Object.assign({}, data.choices || {});

      if (sm && sm.importMemory) {
        sm.importMemory(data.sceneMemory || {});
      }

      game.player = global.PlayerSys.create();
      const sp = data.player;
      const p = game.player;
      p.hp = Math.max(1, Math.min(sp.maxHp || 100, sp.hp || 100));
      p.maxHp = sp.maxHp || 100;
      p.stamina = sp.stamina !== undefined ? sp.stamina : 100;
      p.activeWeapon = sp.activeWeapon || 'pistol';
      p.ownedWeapons = Array.isArray(sp.ownedWeapons) ? sp.ownedWeapons.slice() : ['pistol'];
      p.mag = Object.assign({ pistol: 5, doublebarrel: 0 }, sp.mag || {});
      p.magCap = Object.assign({ pistol: 8, doublebarrel: 4 }, sp.magCap || {});
      p.reserve = Object.assign({ pistol: 0, doublebarrel: 0 }, sp.reserve || {});
      p.flashlightOn = !!sp.flashlightOn;
      p.medkits = sp.medkits || 0;
      p.flares = sp.flares || 0;
      p.evidence = Array.isArray(sp.evidence) ? sp.evidence.slice() : [];
      p.tools = Array.isArray(sp.tools) ? sp.tools.slice() : [];
      p.facing = sp.facing || 1;

      game.elapsed = data.elapsed || 0;
      game.kills = data.kills || 0;

      if (sm && sm.loadSceneImmediate) {
        sm.loadSceneImmediate(game, data.sceneId || 'highway_41', null, {
          exactX: sp.x,
          exactY: sp.y,
          facing: sp.facing || 1,
          skipAutosave: true
        });
      }
      return true;
    },

    showToast(text) {
      const el = document.getElementById('save-toast');
      if (!el) return;
      el.textContent = '💾 ' + text;
      el.classList.remove('hidden');
      el.classList.add('is-visible');
      if (this._toastTimer) clearTimeout(this._toastTimer);
      this._toastTimer = setTimeout(() => {
        el.classList.remove('is-visible');
        setTimeout(() => el.classList.add('hidden'), 260);
      }, 2400);
    },

    syncTitleContinueBtn() {
      const meta = this.getMeta();
      const btn = document.getElementById('btn-continue-game');
      const pauseLoad = document.getElementById('btn-pause-load');
      if (btn) {
        if (meta) {
          btn.classList.remove('hidden');
          btn.textContent = 'ПРОДОЛЖИТЬ • ' + meta.sceneName.toUpperCase() + ' (' + meta.savedAt + ')';
        } else {
          btn.classList.add('hidden');
        }
      }
      if (pauseLoad) {
        pauseLoad.disabled = !meta;
        pauseLoad.textContent = meta
          ? ('ЗАГРУЗИТЬ: ' + meta.sceneName.toUpperCase() + ' (' + meta.savedAt + ')')
          : 'НЕТ СОХРАНЕНИЯ';
      }
    }
  };

  global.SaveSystem = SaveSystem;
})(window);
