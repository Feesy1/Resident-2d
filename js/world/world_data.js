(function (global) {
  'use strict';

  // ============================================================================
  // GOLD-STANDARD VERTICAL SLICE WORLD DATA — «ШОССЕ 41 • 02:17»
  // Pixel-exact streetlamp bulb coordinates, pure flat-base cover zones,
  // dynamic narrative awareness, and sleek compact diegetic interaction markers.
  // ============================================================================

  const NUM_ZONES = 2;

  const WorldData = {
    panelW: 1280,
    viewH: 720,
    groundY: 630,
    scene: 'exterior',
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

    streetlamps: [],
    interactables: [],

    syncMetrics(viewH) {
      const h = viewH || 720;
      this.viewH = h;
      this.panelW = Math.max(820, Math.round(h * (16 / 9)));
      this.groundY = Math.round(h * 0.875);
      this.worldWidth = this.panelW * NUM_ZONES;
      this._syncLamps();
    },

    _syncLamps() {
      const h = this.viewH;
      // Pixel-exact glass diffuser centers measured directly from bg_road_a.png & bg_road_b.png!
      this.streetlamps = [
        { id: 'lamp_a_left',  x: this.wx(0, 0.1094), y: Math.round(h * 0.0917), mode: 'steady',  rgb: [1.0, 0.66, 0.28], rad: 740, intensity: 1.55 },
        { id: 'lamp_a_right', x: this.wx(0, 0.8109), y: Math.round(h * 0.0944), mode: 'flicker', rgb: [1.0, 0.62, 0.24], rad: 720, intensity: 1.48 },
        { id: 'lamp_b_left',  x: this.wx(1, 0.1840), y: Math.round(h * 0.1300), mode: 'dead',    rgb: [0.7, 0.85, 1.0],  rad: 0,   intensity: 0.0  },
        { id: 'lamp_b_right', x: this.wx(1, 0.8203), y: Math.round(h * 0.1417), mode: 'halogen', rgb: [0.76, 0.89, 1.0], rad: 700, intensity: 1.38 }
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

    getEntityScaleMult() {
      return Math.max(0.60, Math.min(1.30, (this.viewH * 0.180) / 176.0));
    },

    wx(zone, u) {
      return Math.round((zone + u) * this.panelW);
    },

    reset(viewH) {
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

      // Compact diegetic hotspot prompts anchored right on the actual physical part!
      this.interactables = [
        { id: 'cruiser_trunk',  zone: 0, u: 0.102, radius: 72, used: false, kind: 'cruiser_trunk',  label: 'Багажник',   pyOff: -96 },
        { id: 'cruiser_radio',  zone: 0, u: 0.210, radius: 70, used: false, reusable: true, kind: 'cruiser_radio', label: 'Рация', pyOff: -124 },
        { id: 'partner_gear',   zone: 0, u: 0.815, radius: 74, used: false, kind: 'partner_gear',   label: 'Снаряжение', pyOff: -54 },
        { id: 'sedan_trunk',    zone: 1, u: 0.185, radius: 66, used: false, reusable: true, kind: 'sedan_trunk', label: 'Багажник', pyOff: -90 },
        { id: 'sedan_hood',     zone: 1, u: 0.305, radius: 66, used: false, kind: 'sedan_hood',     label: 'Клемма АКБ', pyOff: -96 },
        { id: 'breach_flare',   zone: 1, u: 0.505, radius: 78, used: false, kind: 'breach_flare',   label: 'Шашка',      pyOff: -42 },
        { id: 'checkpoint_end', zone: 1, u: 0.875, radius: 98, used: false, reusable: true, kind: 'checkpoint_end', label: 'Замок «АЗС 24»', pyOff: -116 }
      ];
    },

    getInteractableX(it) {
      return this.wx(it.zone, it.u);
    },

    getCoverZones() {
      return [
        { id: 'cruiser', x0: this.wx(0, 0.085), x1: this.wx(0, 0.265) },
        { id: 'barrier', x0: this.wx(0, 0.875), x1: this.wx(0, 0.985) },
        { id: 'sedan',   x0: this.wx(1, 0.175), x1: this.wx(1, 0.335) }
      ];
    },

    isPlayerInCover(p) {
      if (!p || !p.crouching) return false;
      const zones = this.getCoverZones();
      for (let i = 0; i < zones.length; i++) {
        if (p.x >= zones[i].x0 && p.x <= zones[i].x1) return true;
      }
      return false;
    },

    resolveEntityX(prevX, nextX, isHero) {
      const margin = 52;
      // Physical locked quarantine checkpoint gate blocks hero from running past «АЗС 24» without keycard!
      const gateStop = (!this.gateUnlocked && isHero) ? this.wx(1, 0.885) : (this.worldWidth - 68);
      return Math.max(margin, Math.min(gateStop, nextX));
    },

    isSeparatedByWall() {
      return false;
    },

    raycastSolidBlocker(x0, y0, dx, dy, maxDist) {
      let bestT = maxDist;
      let hitKind = null;
      const gy = this.groundY + 6;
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
