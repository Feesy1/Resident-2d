(function (global) {
  'use strict';

  // ============================================================================
  // RESIDENT 2D — 2.5D DEPTH-ENABLED WORLD DATA & FULL-SCREEN INTERIORS
  // - True walkable depth band [yMin..yMax] per scene (walk UP off asphalt
  //   into sidewalk, gas station yard, cruiser door, and store entrance!)
  // - Continuous perspective depth scaling getScaleAtY(y)
  // - Unified dynamic Y-sorting getDepthOrder(y) for cars, props, hero & zombies
  // - 100% FULL-SCREEN interiors with doorway-matched character scale (ZERO black boxes!)
  // - Strict float precision (ZERO Math.round stepping judder at 144-240Hz!)
  // ============================================================================

  const NUM_ZONES = 2;

  const DEFAULT_DEPTH = {
    yMinFrac: 0.836,
    yMaxFrac: 0.946,
    defaultYFrac: 0.896,
    scaleBack: 0.85,
    scaleFront: 1.00
  };

  const WorldData = {
    panelW: 1280,
    viewH: 720,
    groundY: 645,
    walkYMin: 602,
    walkYMax: 681,
    depthCfg: Object.assign({}, DEFAULT_DEPTH),
    scene: 'exterior',
    sceneId: 'highway_41',
    sceneName: 'ШОССЕ 41 • ПАТРУЛЬ 4-12',
    isInterior: false,
    isSafeRoom: false,
    numZones: 2,
    worldWidth: 2560,

    // Live world & story awareness states
    introRadioPlayed: false,
    knowsOrlov: false,
    cruiserRadioHeard: false,
    cruiserTrunkOpen: false,
    partnerGearTaken: false,
    horrorBeatTriggered: false,
    lamp2BlackoutTimer: 0,
    sedanBatteryCut: false,
    sedanTrunkOpen: false,
    sedanAlarmTimer: 0,
    sedanAlarmTriggeredEver: false,
    breachInspected: false,
    gateUnlocked: false,
    azsGeneratorOn: false,
    storyFlags: {},
    choices: {},

    streetlamps: [],
    interactables: [],

    // 100% FULL-SCREEN interior rect — ZERO 58% black-box margins!
    getInteriorRect() {
      const h = this.viewH || 720;
      const w = this.panelW || 1280;
      return {
        x: 0,
        y: 0,
        w: w,
        h: h,
        bottomY: h,
        groundY: h * (this.depthCfg.defaultYFrac || 0.86)
      };
    },

    syncMetrics(viewH) {
      const h = viewH || 720;
      this.viewH = h;
      this.panelW = Math.max(820, Math.round(h * (16 / 9)));
      const d = this.depthCfg || DEFAULT_DEPTH;
      this.walkYMin = h * d.yMinFrac;
      this.walkYMax = h * d.yMaxFrac;
      this.groundY = h * d.defaultYFrac;
      if (this.isInterior) {
        this.worldWidth = this.panelW;
      } else {
        this.worldWidth = this.panelW * (this.numZones || NUM_ZONES);
      }
      this._syncLamps();
    },

    applySceneConfig(def, viewH, mem) {
      this.sceneId = def.id;
      this.sceneName = def.name || def.id;
      this.isInterior = !!def.isInterior;
      this.isSafeRoom = !!def.isSafeRoom;
      this.scene = def.isInterior ? 'interior' : 'exterior';
      this.numZones = def.numZones || 1;
      this.depthCfg = Object.assign({}, DEFAULT_DEPTH, def.depth || {});
      this.syncMetrics(viewH || this.viewH || 720);

      const usedSet = new Set((mem && mem.usedIds) || []);
      const unlockSet = new Set((mem && mem.unlockedDoors) || []);
      this.interactables = (def.interactables || []).map((src) => {
        const copy = Object.assign({}, src);
        if (usedSet.has(copy.id)) copy.used = true;
        if (copy.kind === 'door' && unlockSet.has(copy.id)) copy.locked = false;
        return copy;
      });
    },

    _syncLamps() {
      const h = this.viewH;
      this.streetlamps = [
        { id: 'lamp_a_left',  x: this.wx(0, 0.1094), y: h * 0.0917, mode: 'steady',  rgb: [1.0, 0.66, 0.28], rad: 740, intensity: 1.48 },
        { id: 'lamp_a_right', x: this.wx(0, 0.8109), y: h * 0.0944, mode: 'flicker', rgb: [1.0, 0.62, 0.24], rad: 720, intensity: 1.40 },
        { id: 'lamp_b_left',  x: this.wx(1, 0.1840), y: h * 0.1300, mode: 'dead',    rgb: [0.7, 0.85, 1.0],  rad: 0,   intensity: 0.0  },
        { id: 'lamp_b_right', x: this.wx(1, 0.8203), y: h * 0.1417, mode: 'halogen', rgb: [0.76, 0.89, 1.0], rad: 700, intensity: 1.32 }
      ];
    },

    getLampPower(lamp, t) {
      if (!lamp || lamp.mode === 'dead') return 0;
      if (lamp.id === 'lamp_a_right' && this.lamp2BlackoutTimer > 0) {
        if (this.lamp2BlackoutTimer > 1.2) return 0.0;
        return Math.sin(t * 48) > 0.35 ? 0.55 : 0.02;
      }
      if (lamp.mode === 'flicker') {
        const slow = Math.sin(t * 2.1) * Math.sin(t * 5.7);
        if (slow > 0.68) return Math.sin(t * 34) > 0.15 ? 0.90 : 0.10;
        return 0.82 + Math.sin(t * 3.4) * 0.06;
      }
      if (lamp.mode === 'halogen') return 0.90 + Math.sin(t * 1.9) * 0.04;
      return 0.95 + Math.sin(t * 1.3) * 0.03;
    },

    getActiveGroundY() {
      return this.groundY;
    },

    // Continuous perspective depth factor t in [0..1] (0 = back wall/curb, 1 = foreground road/floor)
    getDepthT(worldY) {
      const y = (worldY !== undefined && worldY !== null) ? worldY : this.groundY;
      const span = Math.max(1, this.walkYMax - this.walkYMin);
      return Math.max(0, Math.min(1, (y - this.walkYMin) / span));
    },

    // True perspective-accurate character scale at any world Y!
    getScaleAtY(worldY) {
      const d = this.depthCfg || DEFAULT_DEPTH;
      const t = this.getDepthT(worldY);
      const baseScale = d.scaleBack + (d.scaleFront - d.scaleBack) * t;
      return baseScale * (this.viewH / 720.0);
    },

    // Backwards-compatible default scale helper (uses player Y if provided or scene defaultY)
    getEntityScaleMult(worldY) {
      return this.getScaleAtY(worldY !== undefined ? worldY : this.groundY);
    },

    // Unified dynamic 2.5D Y-Sort renderOrder (24 sub-slots per world Y pixel -> 0 fighting!)
    getDepthOrder(worldY) {
      const y = (worldY !== undefined && worldY !== null) ? worldY : this.groundY;
      return 600 + Math.round((y - 360) * 24);
    },

    wx(zone, u) {
      return (zone + u) * this.panelW;
    },

    wy(yFrac) {
      return (yFrac !== undefined && yFrac !== null) ? (this.viewH * yFrac) : this.groundY;
    },

    reset(viewH) {
      this.sceneId = 'highway_41';
      this.sceneName = 'ШОССЕ 41 • ПАТРУЛЬ 4-12';
      this.isInterior = false;
      this.isSafeRoom = false;
      this.numZones = NUM_ZONES;
      this.depthCfg = Object.assign({}, DEFAULT_DEPTH);
      this.syncMetrics(viewH || 720);
      this.scene = 'exterior';
      this.introRadioPlayed = false;
      this.knowsOrlov = false;
      this.cruiserRadioHeard = false;
      this.cruiserTrunkOpen = false;
      this.partnerGearTaken = false;
      this.horrorBeatTriggered = false;
      this.lamp2BlackoutTimer = 0;
      this.sedanBatteryCut = false;
      this.sedanTrunkOpen = false;
      this.sedanAlarmTimer = 0;
      this.sedanAlarmTriggeredEver = false;
      this.breachInspected = false;
      this.gateUnlocked = false;
      this.azsGeneratorOn = false;
      this.storyFlags = {};
      this.choices = {};
      this.interactables = [];
    },

    getInteractableX(it) {
      return this.wx(it.zone || 0, it.u || 0);
    },

    getInteractableY(it) {
      if (it && it.yFrac !== undefined && it.yFrac !== null) {
        return this.viewH * it.yFrac;
      }
      return this.groundY;
    },

    // True 2D cover zones (crouching behind a car or barrier physically hides Alex!)
    getCoverZones() {
      if (this.isInterior) return [];
      if (this.sceneId === 'azs_yard') {
        return [
          { id: 'azs_pumps', x0: this.wx(0, 0.25), x1: this.wx(0, 0.48), yMax: this.viewH * 0.80 }
        ];
      }
      return [
        { id: 'cruiser', x0: this.wx(0, 0.065), x1: this.wx(0, 0.325), yMax: this.viewH * 0.885 },
        { id: 'barrier', x0: this.wx(0, 0.880), x1: this.wx(0, 0.985), yMax: this.viewH * 0.905 },
        { id: 'sedan',   x0: this.wx(1, 0.115), x1: this.wx(1, 0.400), yMax: this.viewH * 0.892 }
      ];
    },

    isPlayerInCover(p) {
      if (!p || !p.crouching || this.isInterior) return false;
      const zones = this.getCoverZones();
      for (let i = 0; i < zones.length; i++) {
        const z = zones[i];
        if (p.x >= z.x0 && p.x <= z.x1 && p.y <= z.yMax) return true;
      }
      return false;
    },

    resolveEntityX(prevX, nextX, isHero) {
      if (this.isInterior) {
        const pad = this.panelW * 0.085;
        return Math.max(pad, Math.min(this.panelW - pad, nextX));
      }
      const margin = 48;
      if (this.sceneId === 'azs_yard') {
        return Math.max(margin, Math.min(this.wx(0, 0.895), nextX));
      }
      const gateStop = (!this.gateUnlocked && isHero) ? this.wx(1, 0.905) : (this.worldWidth - 64);
      return Math.max(margin, Math.min(gateStop, nextX));
    },

    // Clamp walkable depth Y smoothly inside scene floor/road trapezoid!
    resolveEntityY(prevY, nextY, worldX) {
      let yMin = this.walkYMin;
      const yMax = this.walkYMax;
      // On AZS 24 yard, left fence & right overturned truck limit how far back you can step at the far edges
      if (this.sceneId === 'azs_yard' && worldX !== undefined) {
        const u = worldX / Math.max(1, this.panelW);
        if (u < 0.18) yMin = Math.max(yMin, this.viewH * 0.805);
        else if (u > 0.78) yMin = Math.max(yMin, this.viewH * 0.785);
      }
      return Math.max(yMin, Math.min(yMax, nextY));
    },

    isSeparatedByWall() {
      return false;
    },

    raycastSolidBlocker(x0, y0, dx, dy, maxDist, floorY) {
      let bestT = maxDist;
      let hitKind = null;
      const gy = (floorY !== undefined ? floorY : this.walkYMax) + 8;
      if (dy > 1e-5) {
        const tg = (gy - y0) / dy;
        if (tg > 8 && tg < bestT) { bestT = tg; hitKind = 'ground'; }
      }
      return { t: bestT, x: x0 + dx * bestT, y: y0 + dy * bestT, kind: hitKind };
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
