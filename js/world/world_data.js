(function (global) {
  'use strict';

  // ============================================================================
  // INTERACTIVE WORLD DATA & PHYSICAL STATE MODEL
  // Every door, trunk, lamp, window, guncase, fuel spill & steel gate holds
  // real physical state that visibly changes in the rendered world!
  // ============================================================================

  const NUM_ZONES = 6;

  const WorldData = {
    panelW: 1280,
    viewH: 720,
    groundY: 616,
    balconyY: 322,
    stairBotY: 556,
    intGasGroundY: 659,
    intMotelGroundY: 678,

    scene: 'exterior', // 'exterior' | 'int_gas' | 'int_motel'
    worldWidth: 7680,

    // Live world states (rendered physically on canvas!)
    cruiserTrunkOpen: false,
    sedanTrunkOpen: false,
    carAlarmTimer: 0,
    gasFuelIgnited: false,
    gasFireTimer: 0,
    gasFireTick: 0,
    powerRestored: false,
    gasBackroomOpen: false,
    gasLockerOpen: false,
    room204BrokenIn: false,
    motelCaseOpen: false,
    kppUnlocked: false,
    kppGateAnim: 0,
    kppSirenTimer: 0,
    breakerSwitches: [false, false, false], // A=80V, B=60V, C=140V -> 220V (A+C)

    // Destructible glass windows & hanging lamps (shootable with mouse aim!)
    destructibles: [],
    // Interactive world points
    interactables: [],
    // Thrown brass shell decoys
    decoys: [],

    syncMetrics(viewH) {
      const h = viewH || 720;
      this.viewH = h;
      this.panelW = Math.max(820, Math.round(h * (16 / 9)));
      this.groundY = Math.floor(h * 0.855);
      this.balconyY = Math.round(h * 0.447);
      this.stairBotY = Math.round(h * 0.772);
      this.intGasGroundY = Math.round(h * 0.915);
      this.intMotelGroundY = Math.round(h * 0.942);
      this.worldWidth = this.getSceneWidth(this.scene);
    },

    getSceneWidth(sc) {
      if (sc === 'int_gas') return Math.round(this.panelW * 1.65); // 2-room explorable Gas Station + Backroom!
      if (sc === 'int_motel') return Math.round(this.panelW * 1.15);
      return this.panelW * NUM_ZONES;
    },

    getActiveGroundY(sc) {
      const s = sc || this.scene;
      if (s === 'int_gas') return this.intGasGroundY;
      if (s === 'int_motel') return this.intMotelGroundY;
      return this.groundY;
    },

    getEntityScaleMult(sc) {
      const s = sc || this.scene;
      if (s !== 'exterior') return Math.max(0.85, Math.min(2.10, (this.viewH * 0.305) / 176.0));
      return Math.max(0.55, Math.min(1.42, (this.viewH * 0.174) / 176.0));
    },

    wx(zone, u) { return Math.round((zone + u) * this.panelW); },
    ix(u) { return Math.round(u * this.panelW); },

    reset(viewH) {
      this.syncMetrics(viewH || 720);
      this.scene = 'exterior';
      this.worldWidth = this.getSceneWidth('exterior');

      this.cruiserTrunkOpen = false;
      this.sedanTrunkOpen = false;
      this.carAlarmTimer = 0;
      this.gasFuelIgnited = false;
      this.gasFireTimer = 0;
      this.gasFireTick = 0;
      this.powerRestored = false;
      this.gasBackroomOpen = false;
      this.gasLockerOpen = false;
      this.room204BrokenIn = false;
      this.motelCaseOpen = false;
      this.kppUnlocked = false;
      this.kppGateAnim = 0;
      this.kppSirenTimer = 0;
      this.breakerSwitches = [false, false, false];
      this.decoys = [];

      // Shootable windows & hanging fluorescent lamps!
      this.destructibles = [
        { id: 'glass_sedan',      scene: 'exterior', kind: 'glass', x: this.wx(1, 0.45), y: this.groundY - 82, w: 96, h: 46, broken: false },
        { id: 'glass_gas_shop',   scene: 'exterior', kind: 'glass', x: this.wx(2, 0.84), y: this.groundY - 148, w: 145, h: 86, broken: false },
        { id: 'lamp_gas_main',    scene: 'int_gas',  kind: 'lamp',  x: this.ix(0.42),    y: Math.round(this.viewH * 0.27), w: 155, h: 36, broken: false },
        { id: 'glass_gas_door',   scene: 'int_gas',  kind: 'glass', x: this.ix(0.155),   y: Math.round(this.viewH * 0.58), w: 92, h: 150, broken: false },
        { id: 'lamp_gas_back',    scene: 'int_gas',  kind: 'lamp',  x: this.ix(1.32),    y: Math.round(this.viewH * 0.25), w: 130, h: 34, broken: false },
        { id: 'glass_motel_204',  scene: 'exterior', kind: 'glass', x: this.wx(3, 0.685), y: this.balconyY - 68, w: 88, h: 72, broken: false },
        { id: 'glass_motel_int',  scene: 'int_motel', kind: 'glass', x: this.ix(0.455),  y: Math.round(this.viewH * 0.52), w: 148, h: 145, broken: false },
        { id: 'glass_kpp_booth',  scene: 'exterior', kind: 'glass', x: this.wx(5, 0.59), y: this.groundY - 178, w: 96, h: 76, broken: false }
      ];

      this.interactables = [
        { id: 'cruiser_trunk',    scene: 'exterior', zone: 0, u: 0.145, floor: 0, radius: 98,  used: false, kind: 'cruiser_trunk', label: 'Багажник патрульной' },
        { id: 'sedan_trunk',      scene: 'exterior', zone: 1, u: 0.45,  floor: 0, radius: 108, used: false, reusable: true, kind: 'sedan', label: 'Багажник / Сигналка' },
        { id: 'door_enter_gas',   scene: 'exterior', zone: 2, u: 0.622, floor: 0, radius: 74,  reusable: true, kind: 'door', targetScene: 'int_gas', entryU: 0.155, stepDir: 1, label: 'Войти в «АЗС 24»' },

        // Multi-room Gas Shop interior (width 1.65 panels!)
        { id: 'door_exit_gas',    scene: 'int_gas',  zone: 0, u: 0.155, floor: 0, radius: 82,  reusable: true, kind: 'door', targetScene: 'exterior', returnZone: 2, returnU: 0.622, returnFloor: 0, stepDir: 0, label: 'Выйти на трассу' },
        { id: 'gas_counter',      scene: 'int_gas',  zone: 0, u: 0.37,  floor: 0, radius: 92,  used: false, kind: 'gas_counter', label: 'Стойка кассы' },
        { id: 'gas_breaker',      scene: 'int_gas',  zone: 0, u: 0.715, floor: 0, radius: 84,  reusable: true, kind: 'breaker', label: 'Электрощиток 220V' },
        { id: 'gas_back_door',    scene: 'int_gas',  zone: 0, u: 0.96,  floor: 0, radius: 78,  reusable: true, kind: 'gas_back_door', label: 'Служебная дверь' },
        { id: 'gas_locker',       scene: 'int_gas',  zone: 0, u: 1.46,  floor: 0, radius: 95,  used: false, kind: 'gas_locker', label: 'Сейф-шкаф охраны' },

        // Motel 2-story
        { id: 'motel_reception',  scene: 'exterior', zone: 3, u: 0.185, floor: 0, radius: 68,  used: false, kind: 'motel_reception', label: 'Окно ресепшна' },
        { id: 'motel_stairs_l',   scene: 'exterior', zone: 3, u: 0.246, floor: 0, radius: 66,  reusable: true, kind: 'stairs_l', label: 'На 2-й этаж [W]' },
        { id: 'door_enter_204',   scene: 'exterior', zone: 3, u: 0.575, floor: 1, radius: 74,  reusable: true, kind: 'door_204', targetScene: 'int_motel', entryU: 0.145, stepDir: 1, label: 'Номер 204' },
        { id: 'motel_stairs_r',   scene: 'exterior', zone: 3, u: 0.946, floor: 0, radius: 66,  reusable: true, kind: 'stairs_r', label: 'На балкон [W]' },

        // Motel Room 204 interior
        { id: 'door_exit_204',    scene: 'int_motel', zone: 0, u: 0.145, floor: 0, radius: 82, reusable: true, kind: 'door', targetScene: 'exterior', returnZone: 3, returnU: 0.575, returnFloor: 1, stepDir: 0, label: 'Выйти на балкон' },
        { id: 'motel_board',      scene: 'int_motel', zone: 0, u: 0.665, floor: 0, radius: 94, used: false, kind: 'motel_board', label: 'Доска и жилет сержанта' },
        { id: 'motel_guncase',    scene: 'int_motel', zone: 0, u: 0.835, floor: 0, radius: 94, used: false, kind: 'motel_guncase', label: 'Оружейный кейс' },

        // Checkpoint KPP-7
        { id: 'kpp_terminal',     scene: 'exterior', zone: 5, u: 0.668, floor: 0, radius: 86,  reusable: true, kind: 'kpp_terminal', label: 'Терминал КПП-7' },
        { id: 'kpp_exit',         scene: 'exterior', zone: 5, u: 0.91,  floor: 0, radius: 110, used: false, kind: 'exit', label: 'Эвакуация' }
      ];
    },

    getInteractableX(it) {
      return it.scene === 'exterior' ? this.wx(it.zone, it.u) : this.ix(it.u);
    },

    isGateBlocking() {
      return !this.kppUnlocked || this.kppGateAnim < 0.56;
    },

    getCoverZones() {
      if (this.scene !== 'exterior') return [];
      return [
        { id: 'cruiser',  x0: this.wx(0, 0.08), x1: this.wx(0, 0.28), floor: 0 },
        { id: 'sedan',    x0: this.wx(1, 0.34), x1: this.wx(1, 0.56), floor: 0 },
        { id: 'sandbags', x0: this.wx(5, 0.41), x1: this.wx(5, 0.59), floor: 0 }
      ];
    },

    isPlayerInCover(p) {
      if (!p || !p.crouching) return false;
      const zones = this.getCoverZones();
      for (let i = 0; i < zones.length; i++) {
        const c = zones[i];
        if ((p.floor || 0) === c.floor && p.x >= c.x0 && p.x <= c.x1) return true;
      }
      return false;
    },

    resolveEntityX(prevX, nextX, isPlayer, entity) {
      const margin = this.scene === 'exterior' ? 54 : Math.round(this.panelW * 0.08);
      const maxX = this.scene === 'exterior' ? (this.worldWidth - 54) : (this.worldWidth - Math.round(this.panelW * 0.08));
      let x = Math.max(margin, Math.min(maxX, nextX));

      // Locked interior security door between Gas Shop main hall and Dark Backroom!
      if (this.scene === 'int_gas' && !this.gasBackroomOpen) {
        const doorX = this.ix(0.985);
        if (prevX <= doorX - 24 && x > doorX - 24) x = doorX - 24;
        else if (prevX >= doorX + 24 && x < doorX + 24) x = doorX + 24;
      }

      if (this.scene !== 'exterior') return x;

      const floor = isPlayer ? (entity ? entity.floor || 0 : 0) : (entity ? entity.floor || 0 : 0);
      const onStairs = isPlayer && entity && entity.onStairs;

      // Impassable wrecked cargo van under Motel balcony (floor 0)
      if (floor === 0 && !onStairs) {
        const wL = this.wx(3, 0.48);
        const wR = this.wx(3, 0.76);
        if (prevX <= wL && x > wL) x = wL;
        else if (prevX >= wR && x < wR) x = wR;
      }

      // Balcony zombies stay on 2nd-floor balcony deck
      if (!isPlayer && floor === 1) {
        x = Math.max(this.wx(3, 0.455), Math.min(this.wx(3, 0.835), x));
      }

      // Closed KPP-7 riveted steel gate
      if (this.isGateBlocking()) {
        const gx = this.wx(5, 0.742);
        if (prevX <= gx - 24 && x > gx - 24) x = gx - 24;
        else if (prevX >= gx + 24 && x < gx + 24) x = gx + 24;
      }
      return x;
    },

    isSeparatedByWall(ax, bx) {
      const lo = Math.min(ax, bx);
      const hi = Math.max(ax, bx);
      if (this.scene === 'int_gas' && !this.gasBackroomOpen) {
        const dx = this.ix(0.985);
        if (lo < dx && hi > dx) return true;
      }
      if (this.scene !== 'exterior') return false;
      const wreckX = this.wx(3, 0.62);
      if (lo < wreckX && hi > wreckX) return true;
      if (this.isGateBlocking()) {
        const gx = this.wx(5, 0.742);
        if (lo < gx && hi > gx) return true;
      }
      return false;
    },

    // Raycast against solid walls / closed doors / van wreck / floor / ceiling!
    raycastSolidBlocker(x0, y0, dx, dy, maxDist, shooterFloor) {
      let bestT = maxDist;
      let hitKind = null;
      const checkVertWall = (wx, yMin, yMax, kind) => {
        if (Math.abs(dx) < 1e-5) return;
        const t = (wx - x0) / dx;
        if (t > 12 && t < bestT) {
          const hy = y0 + dy * t;
          if (hy >= yMin && hy <= yMax) { bestT = t; hitKind = kind; }
        }
      };

      // Ground asphalt / interior floor bounce
      const gy = this.getActiveGroundY(this.scene) + 6;
      if (dy > 1e-5) {
        const tg = (gy - y0) / dy;
        if (tg > 8 && tg < bestT) { bestT = tg; hitKind = 'ground'; }
      }
      // Interior ceiling
      if (this.scene !== 'exterior' && dy < -1e-5) {
        const tc = (40 - y0) / dy;
        if (tc > 8 && tc < bestT) { bestT = tc; hitKind = 'wall'; }
      }
      // Interior Gas Shop security partition wall
      if (this.scene === 'int_gas' && !this.gasBackroomOpen) {
        checkVertWall(this.ix(0.985), 0, this.viewH, 'metal');
      }
      if (this.scene === 'exterior') {
        if ((shooterFloor || 0) === 0) {
          checkVertWall(dx > 0 ? this.wx(3, 0.48) : this.wx(3, 0.76), this.groundY - 210, this.groundY + 10, 'metal');
        }
        if (this.isGateBlocking()) {
          const liftPx = Math.round((this.groundY - Math.round(this.viewH * 0.288)) * 0.91 * this.kppGateAnim);
          checkVertWall(this.wx(5, 0.742), Math.round(this.viewH * 0.288), this.groundY - liftPx, 'metal');
        }
      }
      return { t: bestT, x: x0 + dx * bestT, y: y0 + dy * bestT, kind: hitKind };
    },

    // Check if an aimed bullet hits a shootable glass window, hanging fluorescent lamp, or leaking fuel spill!
    checkRayDestructibles(x0, y0, dx, dy, maxT, game) {
      let hit = null;
      let bestT = maxT;

      // 1. Check Gas Station Fuel Spill / Leaking Pump (Zone 2, u=0.28)!
      if (this.scene === 'exterior' && !this.gasFuelIgnited) {
        const fx = this.wx(2, 0.28);
        const fy = this.groundY - 38;
        const t = this._rayBoxT(x0, y0, dx, dy, fx - 125, fy - 42, fx + 125, this.groundY + 12);
        if (t !== null && t > 18 && t < bestT) {
          bestT = t;
          hit = { kind: 'fuel', x: x0 + dx * t, y: y0 + dy * t, t };
        }
      }

      // 2. Shootable Glass Windows & Hanging Fluorescent Lamps!
      for (let i = 0; i < this.destructibles.length; i++) {
        const d = this.destructibles[i];
        if (d.broken || d.scene !== this.scene) continue;
        const t = this._rayBoxT(x0, y0, dx, dy, d.x - d.w * 0.5, d.y - d.h * 0.5, d.x + d.w * 0.5, d.y + d.h * 0.5);
        if (t !== null && t > 18 && t < bestT) {
          bestT = t;
          hit = { kind: d.kind, ref: d, x: x0 + dx * t, y: y0 + dy * t, t };
        }
      }

      if (!hit) return null;
      if (hit.kind === 'fuel') {
        this.igniteGasFuel(game);
        return hit;
      }
      if (hit.ref) {
        hit.ref.broken = true;
        if (global.AudioSys) global.AudioSys.playGlassShatter();
        if (global.VfxSys) {
          global.VfxSys.spawnGlass(hit.x, hit.y, 18, this.getActiveGroundY(this.scene), this.scene);
          if (hit.kind === 'lamp') {
            global.VfxSys.spawnSparks(hit.x, hit.y, 0, 16, '#fde047', this.scene);
            global.VfxSys.addCue(hit.x, hit.y + 38, 'ЛАМПА РАЗБИТА!', '#fbbf24', this.scene);
          } else {
            global.VfxSys.addCue(hit.x, hit.y - 16, 'ЗВОН СТЕКЛА!', '#cbd5e1', this.scene);
          }
        }
        // Breaking glass loudly attracts nearby zombies!
        if (global.ZombieSys) global.ZombieSys.alertBySound(hit.x, 0, 440, this.scene, false);
        return hit;
      }
      return null;
    },

    igniteGasFuel(game) {
      if (this.gasFuelIgnited) return;
      this.gasFuelIgnited = true;
      this.gasFireTimer = 6.0;
      this.gasFireTick = 0;
      const fx = this.wx(2, 0.28);
      if (global.AudioSys) global.AudioSys.playExplosion();
      if (global.VfxSys) {
        global.VfxSys.spawnRing(fx, this.groundY - 40, 190, '#f97316', 'exterior');
        global.VfxSys.spawnSparks(fx, this.groundY - 45, 0, 26, '#fb923c', 'exterior');
        global.VfxSys.addCue(fx, this.groundY - 145, 'БЕНЗИН ВСПЫХНУЛ!', '#fb923c', 'exterior');
      }
      if (game) game.addShake(9, 0.28);
      if (global.ZombieSys) {
        global.ZombieSys.damageInRadius(fx, this.groundY, 220, 125, 'exterior', 0, true);
        global.ZombieSys.alertBySound(fx, 0, 680, 'exterior', true);
      }
    },

    isInteriorLit() {
      if (this.scene === 'int_gas') {
        const mainLamp = this.destructibles.find((d) => d.id === 'lamp_gas_main');
        return this.powerRestored && !(mainLamp && mainLamp.broken);
      }
      return false;
    },

    _rayBoxT(x0, y0, dx, dy, minX, minY, maxX, maxY) {
      let tmin = -1e9, tmax = 1e9;
      if (Math.abs(dx) < 1e-6) {
        if (x0 < minX || x0 > maxX) return null;
      } else {
        let tx1 = (minX - x0) / dx, tx2 = (maxX - x0) / dx;
        if (tx1 > tx2) { const tmp = tx1; tx1 = tx2; tx2 = tmp; }
        tmin = Math.max(tmin, tx1); tmax = Math.min(tmax, tx2);
      }
      if (Math.abs(dy) < 1e-6) {
        if (y0 < minY || y0 > maxY) return null;
      } else {
        let ty1 = (minY - y0) / dy, ty2 = (maxY - y0) / dy;
        if (ty1 > ty2) { const tmp = ty1; ty1 = ty2; ty2 = tmp; }
        tmin = Math.max(tmin, ty1); tmax = Math.min(tmax, ty2);
      }
      if (tmax < 0 || tmin > tmax) return null;
      return tmin >= 0 ? tmin : tmax;
    }
  };

  global.WorldData = WorldData;
})(window);
