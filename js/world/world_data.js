(function (global) {
  'use strict';

  // ============================================================================
  // GOLD-STANDARD VERTICAL SLICE WORLD DATA — «ШОССЕ 41 • 02:17»
  // Focused 2-panel (2560px) living atmospheric highway prologue with unified
  // ground plane (exact 0px tire/boot contact), physical world states,
  // tactical Resident Evil choices, and inspectable case evidence!
  // ============================================================================

  const NUM_ZONES = 2;

  const WorldData = {
    panelW: 1280,
    viewH: 720,
    groundY: 630,
    scene: 'exterior',
    worldWidth: 2560,

    // Live physical world state flags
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

    // Streetlamp definitions (measured directly from bg_road_a.png & bg_road_b.png!)
    // mode: 'steady' | 'flicker' | 'dead' | 'halogen'
    streetlamps: [],
    interactables: [],

    syncMetrics(viewH) {
      const h = viewH || 720;
      this.viewH = h;
      this.panelW = Math.max(820, Math.round(h * (16 / 9)));
      // Unified walkable asphalt contact plane (exact tire & boot ground line!)
      this.groundY = Math.round(h * 0.875);
      this.worldWidth = this.panelW * NUM_ZONES;
      this._syncLamps();
    },

    _syncLamps() {
      const h = this.viewH;
      this.streetlamps = [
        // Panel A Left Lamp: steady warm sodium amber over Patrol Cruiser & sign
        { id: 'lamp_a_left',  x: this.wx(0, 0.112), y: Math.round(h * 0.095), mode: 'steady',  rgb: [255, 178, 86],  rad: 350, coneSpread: 0.44, intensity: 1.0 },
        // Panel A Right Lamp: nervously flickering dying sodium lamp above roadblock/stalker
        { id: 'lamp_a_right', x: this.wx(0, 0.798), y: Math.round(h * 0.095), mode: 'flicker', rgb: [255, 166, 74],  rad: 340, coneSpread: 0.42, intensity: 0.92 },
        // Panel B Left Bent Lamp: DEAD shattered bulb -> ominous dark zone over Red Sedan!
        { id: 'lamp_b_left',  x: this.wx(1, 0.184), y: Math.round(h * 0.130), mode: 'dead',    rgb: [180, 210, 255], rad: 0,   coneSpread: 0.30, intensity: 0.0 },
        // Panel B Right Lamp: cold pale halogen over Quarantine AЗС 24 barrier
        { id: 'lamp_b_right', x: this.wx(1, 0.812), y: Math.round(h * 0.105), mode: 'halogen', rgb: [198, 226, 255], rad: 330, coneSpread: 0.40, intensity: 0.86 }
      ];
    },

    getLampPower(lamp, t) {
      if (!lamp || lamp.mode === 'dead') return 0;
      if (lamp.id === 'lamp_a_right' && this.lamp2BlackoutTimer > 0) {
        // Momentary total blackout during the horror reveal, then sputters back on!
        if (this.lamp2BlackoutTimer > 1.2) return 0.02;
        return Math.sin(t * 48) > 0.3 ? 0.55 : 0.04;
      }
      if (lamp.mode === 'flicker') {
        // Organic irregular dying sodium-vapor stutter (tense, never epileptic)
        const slow = Math.sin(t * 2.1) * Math.sin(t * 5.7);
        if (slow > 0.68) {
          return Math.sin(t * 36) > 0.15 ? 0.88 : 0.12;
        }
        return 0.78 + Math.sin(t * 3.4) * 0.08;
      }
      if (lamp.mode === 'halogen') {
        return 0.88 + Math.sin(t * 1.9) * 0.04;
      }
      return 0.94 + Math.sin(t * 1.3) * 0.03;
    },

    getActiveGroundY() {
      return this.groundY;
    },

    getEntityScaleMult() {
      // Exact human proportion against 174px Patrol Cruiser (~158px cop = 1.78m vs 1.50m car)
      return Math.max(0.60, Math.min(1.30, (this.viewH * 0.180) / 176.0));
    },

    wx(zone, u) {
      return Math.round((zone + u) * this.panelW);
    },

    reset(viewH) {
      this.syncMetrics(viewH || 720);
      this.scene = 'exterior';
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

      this.interactables = [
        { id: 'cruiser_trunk',  zone: 0, u: 0.108, radius: 76, used: false, kind: 'cruiser_trunk',  label: 'Открыть багажник патрульной' },
        { id: 'cruiser_radio',  zone: 0, u: 0.215, radius: 74, used: false, reusable: true, kind: 'cruiser_radio', label: 'Послушать рацию патрульной' },
        { id: 'partner_gear',   zone: 0, u: 0.815, radius: 74, used: false, kind: 'partner_gear',   label: 'Осмотреть снаряжение напарника' },
        { id: 'sedan_trunk',    zone: 1, u: 0.188, radius: 68, used: false, reusable: true, kind: 'sedan_trunk', label: 'Вскрыть багажник седана' },
        { id: 'sedan_hood',     zone: 1, u: 0.305, radius: 66, used: false, kind: 'sedan_hood',     label: 'Скинуть клемму АКБ под капотом' },
        { id: 'breach_flare',   zone: 1, u: 0.505, radius: 80, used: false, kind: 'breach_flare',   label: 'Осмотреть пролом и шашку' },
        { id: 'checkpoint_end', zone: 1, u: 0.900, radius: 95, used: false, reusable: true, kind: 'checkpoint_end', label: 'Пройти к «АЗС 24»' }
      ];
    },

    getInteractableX(it) {
      return this.wx(it.zone, it.u);
    },

    getCoverZones() {
      return [
        { id: 'cruiser', x0: this.wx(0, 0.085), x1: this.wx(0, 0.265) },
        { id: 'barrier', x0: this.wx(0, 0.875), x1: this.wx(0, 0.975) },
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

    resolveEntityX(prevX, nextX) {
      const margin = 52;
      const maxX = this.worldWidth - 68;
      return Math.max(margin, Math.min(maxX, nextX));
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
