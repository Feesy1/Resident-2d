(function (global) {
  'use strict';

  // ============================================================================
  // INTERACTIVE WORLD RENDERER (2.5D LIGHTING, PHYSICAL WORLD STATE,
  // MULTI-ROOM INTERIORS, ROTATING MOUSE FLASHLIGHT CONE & LIVE NIGHT RAIN)
  // ============================================================================

  const ASSET_PATHS = {
    bg_highway:    './assets/world/bg_01_highway_crash.jpg',
    bg_pine:       './assets/world/bg_01b_pine_highway.jpg',
    bg_gas:        './assets/world/bg_02_gas_station.jpg',
    bg_motel:      './assets/world/bg_03_motel_2story.jpg',
    bg_outskirts:  './assets/world/bg_03b_outskirts.jpg',
    bg_checkpoint: './assets/world/bg_04_checkpoint.jpg',
    int_gas:       './assets/world/bg_int_gas_shop.jpg',
    int_motel:     './assets/world/bg_int_motel_204.jpg',
    prop_cruiser:  './assets/world/prop_police_cruiser.png',
    prop_sedan:    './assets/world/prop_crashed_sedan.png',
    prop_wreck:    './assets/world/prop_burning_wreck.png',
    prop_sandbags: './assets/world/prop_kpp_sandbags.png',
    prop_kpp_gate: './assets/world/prop_kpp_gate.png'
  };

  const _lightOut = { r: 1, g: 1, b: 1 };

  const WorldRender = {
    imgs: {},
    ready: false,
    _glowCache: {},
    _darkCanvas: null,
    _darkCtx: null,
    rainDrops: [],
    rainSplashes: [],
    lightningTimer: 11.0,
    lightningAlpha: 0,
    thunderPending: 0,

    preloadAll(onProgress) {
      const keys = Object.keys(ASSET_PATHS);
      let done = 0;
      const proms = keys.map((k) => new Promise((resolve) => {
        const img = new Image();
        img.onload = () => { this.imgs[k] = img; done++; if (onProgress) onProgress(done / keys.length); resolve(); };
        img.onerror = () => { done++; if (onProgress) onProgress(done / keys.length); resolve(); };
        img.src = ASSET_PATHS[k];
      }));
      this._initRain();
      return Promise.all(proms).then(() => { this.ready = true; });
    },

    _initRain() {
      this.rainDrops = [];
      for (let i = 0; i < 130; i++) {
        const near = i >= 72;
        this.rainDrops.push({
          x: Math.random() * 1440,
          y: Math.random() * 760,
          len: near ? (16 + Math.random() * 14) : (9 + Math.random() * 7),
          spd: near ? (680 + Math.random() * 240) : (430 + Math.random() * 140),
          near
        });
      }
      this.rainSplashes = [];
    },

    _getGlow(rgb) {
      if (this._glowCache[rgb]) return this._glowCache[rgb];
      const c = document.createElement('canvas');
      c.width = 128; c.height = 128;
      const g = c.getContext('2d');
      const gr = g.createRadialGradient(64, 64, 2, 64, 64, 64);
      gr.addColorStop(0, 'rgba(' + rgb + ', 0.95)');
      gr.addColorStop(0.35, 'rgba(' + rgb + ', 0.42)');
      gr.addColorStop(0.75, 'rgba(' + rgb + ', 0.10)');
      gr.addColorStop(1, 'rgba(' + rgb + ', 0)');
      g.fillStyle = gr;
      g.fillRect(0, 0, 128, 128);
      this._glowCache[rgb] = c;
      return c;
    },

    _drawSoftShadow(ctx, x, y, rx) {
      ctx.save();
      ctx.fillStyle = 'rgba(3, 6, 12, 0.56)';
      ctx.beginPath();
      ctx.ellipse(x, y, rx, rx * 0.28, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(2, 4, 9, 0.34)';
      ctx.beginPath();
      ctx.ellipse(x, y - 1, rx * 0.58, rx * 0.16, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    },

    updateWeather(dt, game) {
      const wd = global.WorldData;
      const vw = game.viewW || 1280;
      const vh = game.viewH || 720;
      if (wd.scene === 'exterior') {
        for (let i = 0; i < this.rainDrops.length; i++) {
          const r = this.rainDrops[i];
          r.y += r.spd * dt;
          r.x -= r.spd * 0.22 * dt;
          if (r.y > vh + 20) { r.y = -20; r.x = Math.random() * (vw + 220); }
          if (r.x < -40) r.x = vw + Math.random() * 140;
        }
        if (this.rainSplashes.length < 28 && Math.random() < dt * 22) {
          this.rainSplashes.push({
            x: game.cameraX + Math.random() * vw,
            y: wd.groundY + 6 + Math.random() * Math.max(24, vh - wd.groundY - 18),
            t: 0, dur: 0.38 + Math.random() * 0.20, maxR: 9 + Math.random() * 10
          });
        }
        for (let i = this.rainSplashes.length - 1; i >= 0; i--) {
          const s = this.rainSplashes[i];
          s.t += dt;
          if (s.t >= s.dur) this.rainSplashes.splice(i, 1);
        }
        this.lightningTimer -= dt;
        if (this.lightningTimer <= 0) {
          this.lightningTimer = 15 + Math.random() * 12;
          this.lightningAlpha = 0.85;
          this.thunderPending = 0.52;
        }
        if (this.lightningAlpha > 0) this.lightningAlpha = Math.max(0, this.lightningAlpha - dt * 3.4);
        if (this.thunderPending > 0) {
          this.thunderPending -= dt;
          if (this.thunderPending <= 0 && global.AudioSys) global.AudioSys.playThunder();
        }
      } else {
        this.lightningAlpha = 0;
      }
    },

    // ========================================================================
    // TRUE 2.5D NIGHT LIGHTING (Reacts to streetlamps, fire, broken lamps & flashlight!)
    // ========================================================================
    sampleWorldLight(x, y, game, isZombie) {
      const wd = global.WorldData;
      const p = game.player;
      const t = game.time || 0;
      let r, g, b;

      if (wd.scene !== 'exterior') {
        const inBackroom = (wd.scene === 'int_gas' && x > wd.ix(0.985));
        const litMain = (wd.scene === 'int_gas' && wd.isInteriorLit() && !inBackroom);
        const backLamp = wd.destructibles.find((d) => d.id === 'lamp_gas_back');
        const litBack = inBackroom && wd.powerRestored && !(backLamp && backLamp.broken);
        const lit = litMain || litBack;
        if (isZombie) {
          r = lit ? 0.56 : 0.24; g = lit ? 0.62 : 0.28; b = lit ? 0.72 : 0.38;
        } else {
          r = lit ? 0.76 : 0.52; g = lit ? 0.80 : 0.56; b = lit ? 0.86 : 0.68;
        }
        if (inBackroom) {
          // Eerie red emergency exit glow in backroom
          const dr = Math.abs(x - wd.ix(1.42));
          if (dr < 240) {
            const k = (1 - dr / 240);
            r += 0.34 * k * k; g += 0.06 * k * k; b += 0.06 * k * k;
          }
        }
        // Directional flashlight beam lights up any zombie in front of the aimed gun!
        if (p && p.flashlightOn && isZombie) {
          const toX = x - p.x;
          const toY = (y - 80) - (p.y - 95);
          const dist = Math.hypot(toX, toY);
          if (dist < 490) {
            const ang = Math.atan2(toY, toX);
            let diff = ang - p.aimRad;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            if (Math.abs(diff) < 0.38) {
              const cone = (1 - Math.abs(diff) / 0.38) * Math.pow(1 - dist / 490, 0.75);
              r += 0.88 * cone; g += 0.82 * cone; b += 0.62 * cone;
            }
          }
        }
      } else {
        r = 0.52; g = 0.60; b = 0.78;
        const addLamp = (lx, rad, lr, lg, lb) => {
          const d = Math.abs(x - lx);
          if (d < rad) {
            const k = 1 - d / rad;
            const k2 = k * k;
            r += lr * k2; g += lg * k2; b += lb * k2;
          }
        };
        const sir = Math.sin(t * 7.8) > 0;
        addLamp(wd.wx(0, 0.18), 240, sir ? 0.42 : 0.06, 0.10, sir ? 0.10 : 0.48);
        addLamp(wd.wx(0, 0.36), 240, 0.34, 0.24, 0.10);
        addLamp(wd.wx(0, 0.72), 250, 0.32, 0.22, 0.09);
        addLamp(wd.wx(1, 0.45), 200, 0.26, 0.16, 0.05);
        addLamp(wd.wx(2, 0.32), 290, 0.16, 0.30, 0.34);
        if (wd.gasFireTimer > 0) addLamp(wd.wx(2, 0.28), 340, 0.62, 0.28, 0.05);
        addLamp(wd.wx(2, 0.70), 210, 0.36, 0.24, 0.08);
        addLamp(wd.wx(3, 0.24), 210, 0.34, 0.22, 0.08);
        addLamp(wd.wx(3, 0.62), 260, 0.42, 0.18, 0.04);
        addLamp(wd.wx(5, 0.60), 230, 0.34, 0.24, 0.09);
        addLamp(wd.wx(5, 0.89), 260, 0.12, 0.46, 0.22);
        if (this.lightningAlpha > 0.02) {
          const la = this.lightningAlpha * 0.52;
          r += la * 0.80; g += la * 0.90; b += la * 1.15;
        }
      }

      if (p && p.muzzleFlash > 0) {
        const d = Math.abs(x - p.x);
        const rad = p.silencerAttached ? 150 : 340;
        if (d < rad) {
          const mf = Math.min(1, p.muzzleFlash * 13) * (1 - d / rad) * (p.silencerAttached ? 0.4 : 1.0);
          r += 0.56 * mf; g += 0.38 * mf; b += 0.12 * mf;
        }
      }

      _lightOut.r = Math.max(0.20, Math.min(1.18, r));
      _lightOut.g = Math.max(0.22, Math.min(1.16, g));
      _lightOut.b = Math.max(0.30, Math.min(1.18, b));
      return _lightOut;
    },

    _drawCoverFit(ctx, img, x, y, w, h) {
      if (!img || !img.complete || !img.naturalWidth) return;
      const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight);
      const dw = img.naturalWidth * scale;
      const dh = img.naturalHeight * scale;
      ctx.drawImage(img, x + (w - dw) * 0.5, y + (h - dh) * 0.5, dw, dh);
    },

    _drawWetRefl(ctx, img, cx, groundY, drawW, drawH, alpha) {
      if (!img || !img.complete || !img.naturalWidth) return;
      ctx.save();
      ctx.beginPath();
      ctx.rect(cx - drawW * 0.55, groundY + 1, drawW * 1.1, Math.round(drawH * 0.52));
      ctx.clip();
      ctx.translate(cx, groundY + 2);
      ctx.scale(1, -0.42);
      ctx.globalAlpha = alpha || 0.22;
      ctx.drawImage(img, -drawW * 0.5, -drawH + 6, drawW, drawH);
      ctx.restore();
    },

    _drawPatrolCruiser(ctx, pcX, groundY, h, t, trunkOpen) {
      const img = this.imgs.prop_cruiser;
      const drawH = Math.round(h * 0.228);
      const drawW = img && img.naturalWidth ? Math.round(drawH * (img.naturalWidth / img.naturalHeight)) : Math.round(drawH * 1.77);
      this._drawWetRefl(ctx, img, pcX, groundY, drawW, drawH, 0.24);
      this._drawSoftShadow(ctx, pcX, groundY + 5, drawW * 0.44);
      if (img && img.complete && img.naturalWidth) {
        ctx.drawImage(img, pcX - drawW * 0.5, groundY - drawH + 10, drawW, drawH);
      }
      // PHYSICAL STATE CHANGE: Popped-open Cruiser Trunk Lid + warm interior trunk light!
      if (trunkOpen) {
        const tx = pcX - drawW * 0.39;
        const ty = groundY - drawH * 0.49;
        ctx.save();
        // Warm glow spilling out of open trunk
        const gSpr = this._getGlow('253, 224, 71');
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.42;
        ctx.drawImage(gSpr, tx - 32, ty - 24, 72, 58);
        ctx.globalCompositeOperation = 'source-over';
        // Angled propped-up police steel trunk lid with crisp comic ink outline
        ctx.strokeStyle = '#090d16'; ctx.lineWidth = 5;
        ctx.beginPath(); ctx.moveTo(tx + 24, ty + 8); ctx.lineTo(tx - 16, ty - 34); ctx.stroke();
        ctx.strokeStyle = '#334155'; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.moveTo(tx + 24, ty + 8); ctx.lineTo(tx - 16, ty - 34); ctx.stroke();
        ctx.restore();
      }
      // Alternating roof siren lights
      const redOn = Math.sin(t * 7.8) > 0;
      const sX = pcX - drawW * 0.04;
      const sY = groundY - drawH * 0.90;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const spr = this._getGlow(redOn ? '239, 68, 68' : '59, 130, 246');
      ctx.globalAlpha = 0.62;
      ctx.drawImage(spr, sX - 74, sY - 74, 148, 148);
      ctx.globalAlpha = 0.24;
      ctx.drawImage(spr, pcX - 105, groundY - 6, 210, 46);
      ctx.restore();
    },

    // ========================================================================
    // BACKGROUND & WORLD PROPS PASS (#bg-canvas)
    // ========================================================================
    renderBackground(ctx, game) {
      const wd = global.WorldData;
      const w = game.viewW;
      const h = game.viewH;
      const camX = game.cameraX;
      const camL = camX - 180;
      const camR = camX + w + 180;
      const t = game.time || 0;
      const p = game.player;

      ctx.save();
      ctx.fillStyle = '#060910';
      ctx.fillRect(0, 0, w, h);
      ctx.translate(-camX + game.shakeX, game.shakeY);

      if (wd.scene === 'exterior') {
        const panelKeys = ['bg_highway', 'bg_pine', 'bg_gas', 'bg_motel', 'bg_outskirts', 'bg_checkpoint'];
        for (let z = 0; z < panelKeys.length; z++) {
          const px = z * wd.panelW;
          if (px + wd.panelW < camL || px > camR) continue;
          this._drawCoverFit(ctx, this.imgs[panelKeys[z]], px, 0, wd.panelW, h);
        }

        // Distant thunderstorm sky flash
        if (this.lightningAlpha > 0.02) {
          ctx.fillStyle = 'rgba(186, 214, 255, ' + (this.lightningAlpha * 0.24).toFixed(3) + ')';
          ctx.fillRect(camX, 0, w, h * 0.62);
        }

        const gy = wd.groundY;

        // 1. Patrol Cruiser (background when standing; moves to foreground when crouched behind it!)
        const pcX = wd.wx(0, 0.18);
        const crouchedCruiser = !!(p && p.crouching && (p.floor || 0) === 0 && p.x >= wd.wx(0, 0.08) && p.x <= wd.wx(0, 0.28));
        if (!crouchedCruiser && pcX + 320 >= camL && pcX - 320 <= camR) {
          this._drawPatrolCruiser(ctx, pcX, gy, h, t, wd.cruiserTrunkOpen);
        }

        // 2. Gas Station Leaking Fuel Spill / Organic Gasoline Fire!
        const fuelX = wd.wx(2, 0.28);
        if (fuelX + 260 >= camL && fuelX - 260 <= camR) {
          if (!wd.gasFuelIgnited) {
            ctx.save();
            const gGrad = ctx.createRadialGradient(fuelX, gy + 4, 8, fuelX, gy + 4, 130);
            gGrad.addColorStop(0, 'rgba(30, 58, 95, 0.72)');
            gGrad.addColorStop(0.55, 'rgba(88, 28, 135, 0.44)');
            gGrad.addColorStop(1, 'rgba(15, 23, 42, 0)');
            ctx.fillStyle = gGrad;
            ctx.beginPath();
            ctx.ellipse(fuelX, gy + 4, 134, 15, 0, 0, Math.PI * 2);
            ctx.fill();
            if (Math.sin(t * 9) > 0.55) {
              ctx.globalCompositeOperation = 'lighter';
              ctx.fillStyle = '#fde047';
              ctx.beginPath(); ctx.arc(fuelX - 28, gy - 42, 4.5, 0, Math.PI * 2); ctx.fill();
            }
            ctx.restore();
          } else if (wd.gasFireTimer > 0) {
            this._drawOrganicFire(ctx, fuelX, gy, wd.gasFireTimer, t);
          }
        }

        // 3. PHYSICAL STATE: Breached Motel Room 204 Door (visibly cracked ajar into dark interior!)
        if (wd.room204BrokenIn) {
          const dx204 = wd.wx(3, 0.575);
          if (dx204 + 100 >= camL && dx204 - 100 <= camR) {
            ctx.save();
            const dTop = wd.balconyY - Math.round(h * 0.188);
            const dH = Math.round(h * 0.188);
            ctx.fillStyle = '#04060b';
            ctx.fillRect(dx204 - 22, dTop, 42, dH);
            // Skewed ajar wooden door leaf + crowbar splinter marks
            ctx.fillStyle = '#332920';
            ctx.strokeStyle = '#090d16'; ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(dx204 - 22, dTop);
            ctx.lineTo(dx204 - 2, dTop + 8);
            ctx.lineTo(dx204 - 2, dTop + dH - 4);
            ctx.lineTo(dx204 - 22, dTop + dH);
            ctx.closePath();
            ctx.fill(); ctx.stroke();
            ctx.restore();
          }
        }

        // 4. Impassable Chunky Cargo Van Roadblock under Motel Balcony (Zone 3, u=0.62)
        const wrX = wd.wx(3, 0.62);
        if (wrX + 360 >= camL && wrX - 360 <= camR) {
          const img = this.imgs.prop_wreck;
          const drawH = Math.round(h * 0.295);
          const drawW = img && img.naturalWidth ? Math.round(drawH * (img.naturalWidth / img.naturalHeight)) : Math.round(drawH * 1.94);
          this._drawWetRefl(ctx, img, wrX, gy, drawW, drawH, 0.22);
          this._drawSoftShadow(ctx, wrX, gy + 6, drawW * 0.46);
          if (img && img.complete && img.naturalWidth) {
            ctx.drawImage(img, wrX - drawW * 0.5, gy - drawH + 10, drawW, drawH);
          }
          const fl = this._getGlow('249, 115, 22');
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = 0.48 + Math.sin(t * 14) * 0.14;
          ctx.drawImage(fl, wrX - drawW * 0.18 - 88, gy - drawH * 0.50 - 88, 176, 176);
          ctx.restore();
        }

        // 5. Hand-Painted Wide Double-Leaf Riveted Steel Gate sealing KPP-7 Archway!
        const gL = wd.wx(5, 0.734);
        const gR = wd.wx(5, 0.996);
        const gateW = gR - gL;
        if (gR + 60 >= camL && gL - 60 <= camR) {
          const archY = Math.round(h * 0.288);
          const gateBot = gy - 2;
          const fullH = gateBot - archY;
          const liftPx = Math.round(fullH * 0.91 * wd.kppGateAnim);
          const gImg = this.imgs.prop_kpp_gate;
          ctx.save();
          ctx.beginPath();
          ctx.rect(gL - 4, archY, gateW + 8, fullH + 10);
          ctx.clip();
          const leafW = Math.ceil(gateW * 0.5) + 2;
          const gyDraw = archY - liftPx;
          if (gImg && gImg.complete && gImg.naturalWidth) {
            ctx.drawImage(gImg, gL, gyDraw, leafW, fullH);
            ctx.drawImage(gImg, gL + leafW - 4, gyDraw, leafW + 2, fullH);
            const midX = gL + leafW - 3;
            ctx.fillStyle = '#090d16'; ctx.fillRect(midX - 3, gyDraw, 6, fullH);
            ctx.fillStyle = '#475569'; ctx.fillRect(midX - 1.5, gyDraw + 2, 3, fullH - 4);
          }
          if (wd.kppGateAnim > 0.04 && wd.kppGateAnim < 0.92) {
            ctx.globalCompositeOperation = 'lighter';
            ctx.globalAlpha = 0.26 * Math.min(1, wd.kppGateAnim * 2.2);
            ctx.drawImage(this._getGlow('74, 222, 128'), gL, gateBot - liftPx - 28, gateW, 74);
          }
          ctx.restore();

          // Status beacon lamp on pillar
          const bCol = !wd.isGateBlocking() ? '#4ade80' : (wd.kppUnlocked ? '#facc15' : '#ef4444');
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = 0.65 + Math.sin(t * (wd.kppUnlocked ? 12 : 3.5)) * 0.35;
          ctx.fillStyle = bCol;
          ctx.beginPath(); ctx.arc(gL - 4, archY + 14, 7.5, 0, Math.PI * 2); ctx.fill();
          ctx.restore();
        }

        // 6. Rain Puddle Ripples on Wet Asphalt
        ctx.save();
        ctx.lineWidth = 1.1;
        for (let i = 0; i < this.rainSplashes.length; i++) {
          const s = this.rainSplashes[i];
          if (s.x < camL || s.x > camR) continue;
          const u = s.t / s.dur;
          const rr = 2 + u * s.maxR;
          ctx.strokeStyle = 'rgba(186, 214, 255, ' + ((1 - u) * 0.28).toFixed(3) + ')';
          ctx.beginPath(); ctx.ellipse(s.x, s.y, rr, rr * 0.28, 0, 0, Math.PI * 2); ctx.stroke();
        }
        ctx.restore();
      } else if (wd.scene === 'int_gas') {
        // MULTI-ROOM SCROLLING GAS STATION INTERIOR (Main Shop + Locked Dark Backroom!)
        this._drawCoverFit(ctx, this.imgs.int_gas, 0, 0, wd.panelW, h);
        this._drawGasBackroom(ctx, wd, h, t);
      } else if (wd.scene === 'int_motel') {
        this._drawCoverFit(ctx, this.imgs.int_motel, 0, 0, wd.worldWidth, h);
        // Physical open Volkov guncase state on desk!
        if (wd.motelCaseOpen) {
          const cx = wd.ix(0.825);
          const cy = Math.round(h * 0.72);
          ctx.save();
          ctx.fillStyle = '#090d16';
          ctx.fillRect(cx - 32, cy - 22, 64, 18);
          ctx.fillStyle = '#334155';
          ctx.fillRect(cx - 28, cy - 20, 56, 12);
          ctx.restore();
        }
      }

      // PHYSICAL STATE: Broken Glass Windows & Shattered Hanging Lamps!
      for (let i = 0; i < wd.destructibles.length; i++) {
        const d = wd.destructibles[i];
        if (!d.broken || d.scene !== wd.scene) continue;
        if (d.x + d.w < camL || d.x - d.w > camR) continue;
        ctx.save();
        if (d.kind === 'glass') {
          ctx.fillStyle = 'rgba(4, 7, 13, 0.84)';
          ctx.fillRect(d.x - d.w * 0.45, d.y - d.h * 0.45, d.w * 0.9, d.h * 0.9);
          // Jagged broken glass teeth along window frame
          ctx.fillStyle = 'rgba(186, 214, 255, 0.42)';
          ctx.beginPath();
          ctx.moveTo(d.x - d.w * 0.45, d.y - d.h * 0.45);
          ctx.lineTo(d.x - d.w * 0.20, d.y - d.h * 0.22);
          ctx.lineTo(d.x - d.w * 0.05, d.y - d.h * 0.45);
          ctx.lineTo(d.x + d.w * 0.22, d.y - d.h * 0.25);
          ctx.lineTo(d.x + d.w * 0.45, d.y - d.h * 0.45);
          ctx.closePath();
          ctx.fill();
        } else if (d.kind === 'lamp') {
          // Darkened dead bulb fixture + occasional electric spark
          ctx.fillStyle = '#090d16';
          ctx.fillRect(d.x - d.w * 0.46, d.y - 10, d.w * 0.92, 20);
          if (Math.sin(t * 17 + i) > 0.86) {
            ctx.fillStyle = '#fde047';
            ctx.beginPath(); ctx.arc(d.x + Math.sin(t * 9) * 18, d.y + 8, 3.5, 0, Math.PI * 2); ctx.fill();
          }
        }
        ctx.restore();
      }

      // Ground blood pools & bouncing brass shell casings
      if (global.VfxSys) global.VfxSys.renderGroundPools(ctx, wd.scene, camL, camR);

      // Character ground contact shadows
      const sc = wd.getEntityScaleMult(wd.scene);
      if (p) this._drawSoftShadow(ctx, p.x, p.y + 2, 42 * sc);
      const zs = global.ZombieSys ? global.ZombieSys.zombies : [];
      for (let i = 0; i < zs.length; i++) {
        const z = zs[i];
        if (z.scene !== wd.scene || z.x < camL || z.x > camR) continue;
        this._drawSoftShadow(ctx, z.x, z.y + 2, (z.dead ? 56 : 40) * sc * (z.scaleVar || 1));
      }

      ctx.restore();
    },

    _drawGasBackroom(ctx, wd, h, t) {
      const x0 = wd.panelW;
      const bw = wd.worldWidth - x0;
      const gy = wd.intGasGroundY;
      ctx.save();
      // Concrete backroom walls & tiled concrete floor
      const wg = ctx.createLinearGradient(x0, 0, x0, gy);
      wg.addColorStop(0, '#0a0f18');
      wg.addColorStop(1, '#151e2c');
      ctx.fillStyle = wg;
      ctx.fillRect(x0, 0, bw, gy);
      ctx.fillStyle = '#111827';
      ctx.fillRect(x0, gy, bw, h - gy);
      ctx.strokeStyle = '#060911'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(x0, gy); ctx.lineTo(x0 + bw, gy); ctx.stroke();

      // Industrial ceiling pipes & hanging storage shelves
      ctx.fillStyle = '#0d1420';
      ctx.fillRect(x0, 0, bw, Math.round(h * 0.14));
      ctx.strokeStyle = '#1e293b'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(x0, Math.round(h * 0.11)); ctx.lineTo(x0 + bw, Math.round(h * 0.11)); ctx.stroke();

      // Backroom storage racks
      const rackX = wd.ix(1.16);
      ctx.fillStyle = '#090d16'; ctx.fillRect(rackX - 4, Math.round(h * 0.36), 218, gy - Math.round(h * 0.36));
      ctx.fillStyle = '#1e293b';
      for (let sy = 0; sy < 4; sy++) {
        const yS = Math.round(h * (0.42 + sy * 0.12));
        ctx.fillRect(rackX, yS, 210, 9);
        ctx.fillStyle = '#334155';
        ctx.fillRect(rackX + 18 + sy * 12, yS - 28, 36, 28);
        ctx.fillRect(rackX + 112 - sy * 8, yS - 34, 48, 34);
        ctx.fillStyle = '#1e293b';
      }

      // Heavy Steel Security Locker at u = 1.46 (visibly opens once looted!)
      const lkX = wd.ix(1.46);
      const lkTop = Math.round(h * 0.42);
      const lkH = gy - lkTop;
      ctx.fillStyle = '#090d16'; ctx.fillRect(lkX - 58, lkTop - 4, 116, lkH + 4);
      ctx.fillStyle = wd.gasLockerOpen ? '#0c121e' : '#334155';
      ctx.fillRect(lkX - 52, lkTop, 104, lkH);
      if (wd.gasLockerOpen) {
        // Interior empty shelves + swung-open steel door!
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(lkX - 50, lkTop + lkH * 0.33, 100, 6);
        ctx.fillRect(lkX - 50, lkTop + lkH * 0.66, 100, 6);
        ctx.fillStyle = '#475569'; ctx.strokeStyle = '#090d16'; ctx.lineWidth = 3;
        ctx.fillRect(lkX + 52, lkTop - 2, 34, lkH + 2);
        ctx.strokeRect(lkX + 52, lkTop - 2, 34, lkH + 2);
      } else {
        ctx.strokeStyle = '#090d16'; ctx.lineWidth = 3;
        ctx.strokeRect(lkX - 52, lkTop, 52, lkH);
        ctx.strokeRect(lkX, lkTop, 52, lkH);
        ctx.fillStyle = wd.powerRestored ? '#4ade80' : '#ef4444';
        ctx.fillRect(lkX - 10, lkTop + lkH * 0.48, 7, 16);
      }

      // Overhead caged lamp in backroom (shootable!)
      const bl = wd.destructibles.find((d) => d.id === 'lamp_gas_back');
      const lx = wd.ix(1.32), ly = Math.round(h * 0.25);
      ctx.fillStyle = '#1e293b'; ctx.fillRect(lx - 55, ly - 8, 110, 14);
      if (wd.powerRestored && !(bl && bl.broken)) {
        ctx.fillStyle = '#bae6fd'; ctx.fillRect(lx - 48, ly + 2, 96, 5);
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.28 + Math.sin(t * 22) * 0.04;
        ctx.drawImage(this._getGlow('186, 230, 253'), lx - 140, ly - 40, 280, 260);
        ctx.globalCompositeOperation = 'source-over';
      }

      // Red emergency exit glow
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.32 + Math.sin(t * 3.5) * 0.08;
      ctx.drawImage(this._getGlow('239, 68, 68'), lkX - 110, lkTop - 90, 220, 200);
      ctx.globalCompositeOperation = 'source-over';

      // PHYSICAL PARTITION & SLIDING SECURITY DOOR at x = ix(0.985)!
      const doorX = wd.ix(0.985);
      ctx.fillStyle = '#090d16';
      ctx.fillRect(doorX - 18, 0, 36, Math.round(h * 0.36));
      if (!wd.gasBackroomOpen) {
        // Heavy closed steel door with magnetic lock LED
        ctx.fillStyle = '#1e293b'; ctx.strokeStyle = '#090d16'; ctx.lineWidth = 4;
        ctx.fillRect(doorX - 14, Math.round(h * 0.36), 28, gy - Math.round(h * 0.36));
        ctx.strokeRect(doorX - 14, Math.round(h * 0.36), 28, gy - Math.round(h * 0.36));
        ctx.fillStyle = wd.powerRestored ? '#4ade80' : '#ef4444';
        ctx.beginPath(); ctx.arc(doorX - 18, Math.round(h * 0.56), 5, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    },

    _drawOrganicFire(ctx, fuelX, groundY, fireTimer, t) {
      const fl = this._getGlow('249, 115, 22');
      const flY = this._getGlow('253, 224, 71');
      const fade = Math.min(1, fireTimer / 0.85);
      ctx.save();
      ctx.fillStyle = 'rgba(12, 10, 14, ' + (0.62 * fade).toFixed(3) + ')';
      ctx.beginPath(); ctx.ellipse(fuelX, groundY + 4, 152, 16, 0, 0, Math.PI * 2); ctx.fill();
      for (let sm = 0; sm < 6; sm++) {
        const sp = ((t * 0.9 + sm * 0.19) % 1);
        const sx = fuelX - 115 + sm * 46 + Math.sin(t * 3 + sm * 2.1) * 14;
        const sy = groundY - 22 - sp * 115;
        ctx.fillStyle = 'rgba(18, 16, 22, ' + ((1 - sp) * 0.34 * fade).toFixed(3) + ')';
        ctx.beginPath(); ctx.arc(sx, sy, 18 + sp * 28, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = (0.72 + Math.sin(t * 17) * 0.12) * fade;
      ctx.drawImage(fl, fuelX - 210, groundY - 195, 420, 240);
      const lobes = [-116, -78, -42, -8, 24, 58, 94, 122];
      for (let li = 0; li < lobes.length; li++) {
        const bx = fuelX + lobes[li] + Math.sin(t * 11 + li * 2.3) * 8;
        const att = 1 - Math.abs(lobes[li]) / 165;
        const hO = (44 + Math.sin(t * 16 + li * 1.9) * 20) * (0.65 + att * 0.55) * fade;
        const sw = Math.sin(t * 13 + li * 1.4) * 11;
        const wb = 24 + (li % 3) * 7;
        ctx.fillStyle = 'rgba(234, 88, 12, ' + (0.76 * fade).toFixed(3) + ')';
        ctx.beginPath();
        ctx.moveTo(bx - wb, groundY + 6);
        ctx.bezierCurveTo(bx - wb * 0.9, groundY - hO * 0.48, bx + sw - wb * 0.3, groundY - hO * 0.85, bx + sw, groundY - hO);
        ctx.bezierCurveTo(bx + sw + wb * 0.35, groundY - hO * 0.75, bx + wb * 0.85, groundY - hO * 0.42, bx + wb, groundY + 6);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = 'rgba(254, 240, 138, ' + (0.82 * fade).toFixed(3) + ')';
        ctx.beginPath();
        ctx.moveTo(bx - wb * 0.48, groundY + 4);
        ctx.bezierCurveTo(bx - wb * 0.38, groundY - hO * 0.32, bx + sw * 0.5, groundY - hO * 0.55, bx + sw * 0.6, groundY - hO * 0.62);
        ctx.bezierCurveTo(bx + wb * 0.32, groundY - hO * 0.35, bx + wb * 0.45, groundY - hO * 0.2, bx + wb * 0.48, groundY + 4);
        ctx.closePath(); ctx.fill();
      }
      ctx.globalAlpha = 0.48 * fade;
      ctx.drawImage(flY, fuelX - 140, groundY - 42, 280, 74);
      ctx.restore();
    },

    // ========================================================================
    // FOREGROUND, DYNAMIC FLASHLIGHT DARKNESS, LIVE RAIN & CROSSHAIR (#fx-canvas)
    // ========================================================================
    renderForeground(oc, game) {
      const wd = global.WorldData;
      const w = game.viewW;
      const h = game.viewH;
      const camX = game.cameraX;
      const camL = camX - 180;
      const camR = camX + w + 180;
      const t = game.time || 0;
      const p = game.player;

      oc.clearRect(0, 0, w, h);
      oc.save();
      oc.translate(-camX + game.shakeX, game.shakeY);

      if (wd.scene === 'exterior') {
        const gy = wd.groundY;
        // 1. Patrol Cruiser in foreground cover mode
        const pcX = wd.wx(0, 0.18);
        const crouchedCruiser = !!(p && p.crouching && (p.floor || 0) === 0 && p.x >= wd.wx(0, 0.08) && p.x <= wd.wx(0, 0.28));
        if (crouchedCruiser && pcX + 320 >= camL && pcX - 320 <= camR) {
          this._drawPatrolCruiser(oc, pcX, gy, h, t, wd.cruiserTrunkOpen);
        }

        // 2. Crashed Red Sedan (always foreground cover + openable trunk!)
        const sedX = wd.wx(1, 0.45);
        if (sedX + 320 >= camL && sedX - 320 <= camR) {
          const img = this.imgs.prop_sedan;
          const drawH = Math.round(h * 0.196);
          const drawW = img && img.naturalWidth ? Math.round(drawH * (img.naturalWidth / img.naturalHeight)) : Math.round(drawH * 2.15);
          this._drawWetRefl(oc, img, sedX, gy, drawW, drawH, 0.22);
          this._drawSoftShadow(oc, sedX, gy + 5, drawW * 0.46);
          if (img && img.complete && img.naturalWidth) {
            oc.drawImage(img, sedX - drawW * 0.5, gy - drawH + 10, drawW, drawH);
          }
          if (wd.sedanTrunkOpen) {
            const tx = sedX - drawW * 0.40;
            const ty = gy - drawH * 0.52;
            oc.strokeStyle = '#090d16'; oc.lineWidth = 5;
            oc.beginPath(); oc.moveTo(tx + 24, ty + 6); oc.lineTo(tx - 14, ty - 30); oc.stroke();
            oc.strokeStyle = '#991b1b'; oc.lineWidth = 2.5;
            oc.beginPath(); oc.moveTo(tx + 24, ty + 6); oc.lineTo(tx - 14, ty - 30); oc.stroke();
          }
          if (Math.sin(t * (wd.carAlarmTimer > 0 ? 16 : 4.2)) > 0) {
            oc.save();
            oc.globalCompositeOperation = 'lighter';
            oc.fillStyle = '#fbbf24';
            oc.beginPath(); oc.arc(sedX + drawW * 0.45, gy - drawH * 0.34, 5, 0, Math.PI * 2); oc.fill();
            oc.restore();
          }
        }

        // 3. Motel 2nd-Floor Foreground Steel Balcony Railing (pixel-locked!)
        const balL = wd.wx(3, 0.448);
        const balR = wd.wx(3, 0.840);
        if (balR >= camL && balL <= camR) {
          const topY = Math.round(h * 0.354);
          const botY = wd.balconyY;
          oc.save();
          for (let pi = 0; pi <= 9; pi++) {
            const px = Math.round(balL + (balR - balL) * (pi / 9));
            oc.fillStyle = '#070a12'; oc.fillRect(px - 4, topY, 8, botY - topY);
            oc.fillStyle = '#475569'; oc.fillRect(px - 2, topY + 1, 4, botY - topY - 2);
          }
          oc.fillStyle = '#070a12'; oc.fillRect(balL - 4, topY - 4, (balR - balL) + 8, 9);
          oc.fillStyle = '#64748b'; oc.fillRect(balL - 2, topY - 2, (balR - balL) + 4, 4.5);
          oc.fillStyle = '#070a12'; oc.fillRect(balL, botY - 12, balR - balL, 5);
          oc.fillStyle = '#475569'; oc.fillRect(balL, botY - 11, balR - balL, 2.5);
          oc.restore();
        }

        // 4. Relocated KPP-7 Sandbag Firing Position (u=0.50)
        const sbX = wd.wx(5, 0.50);
        if (sbX + 260 >= camL && sbX - 260 <= camR) {
          const img = this.imgs.prop_sandbags;
          const drawH = Math.round(h * 0.118);
          const drawW = img && img.naturalWidth ? Math.round(drawH * (img.naturalWidth / img.naturalHeight)) : Math.round(drawH * 2.77);
          this._drawWetRefl(oc, img, sbX, gy, drawW, drawH, 0.18);
          this._drawSoftShadow(oc, sbX, gy + 4, drawW * 0.47);
          if (img && img.complete && img.naturalWidth) {
            oc.drawImage(img, sbX - drawW * 0.5, gy - drawH + 8, drawW, drawH);
          }
        }
      }

      // Thrown brass distraction decoys in flight
      for (let i = 0; i < wd.decoys.length; i++) {
        const d = wd.decoys[i];
        if (d.scene !== wd.scene) continue;
        oc.fillStyle = '#fde047'; oc.strokeStyle = '#090d16'; oc.lineWidth = 1.5;
        oc.beginPath(); oc.arc(d.x, d.y, 4.5, 0, Math.PI * 2); oc.fill(); oc.stroke();
      }

      // VFX Tracers, Sparks, Shards & Crisp Diegetic Cues
      if (global.VfxSys) global.VfxSys.renderOverlay(oc, wd.scene, camX, w);

      // Subtle minimal diegetic [E] prompt anchored near the active interactive object (ZERO clutter!)
      const activeIt = game.activeInteract;
      if (activeIt && !game.isUiBlocked() && !game.isTransitioning()) {
        const ix = wd.getInteractableX(activeIt);
        const by = (activeIt.floor === 1 && wd.scene === 'exterior') ? wd.balconyY : wd.getActiveGroundY(wd.scene);
        const py = by - (wd.scene !== 'exterior' ? 198 : 138) + Math.sin(t * 4) * 2.5;
        oc.save();
        oc.font = '700 12px "Segoe UI", system-ui, sans-serif';
        const txt = '[E]  ' + activeIt.label;
        const tw = oc.measureText(txt).width + 20;
        const drawX = Math.max(camX + tw * 0.5 + 14, Math.min(camX + w - tw * 0.5 - 14, ix));
        oc.fillStyle = 'rgba(7, 10, 16, 0.86)';
        oc.strokeStyle = 'rgba(226, 232, 240, 0.65)';
        oc.lineWidth = 1.4;
        oc.beginPath();
        oc.roundRect ? oc.roundRect(drawX - tw * 0.5, py - 16, tw, 24, 5) : oc.rect(drawX - tw * 0.5, py - 16, tw, 24);
        oc.fill(); oc.stroke();
        oc.fillStyle = '#f8fafc';
        oc.textAlign = 'center';
        oc.fillText(txt, drawX, py);
        oc.restore();
      }

      // Subtle Zombie Awareness `? / !`
      const zs = global.ZombieSys ? global.ZombieSys.zombies : [];
      for (let i = 0; i < zs.length; i++) {
        const z = zs[i];
        if (z.dead || z.scene !== wd.scene || z.aiState !== 'calm' || z.awareness < 0.14) continue;
        if (z.x < camL || z.x > camR) continue;
        const yO = wd.scene === 'exterior' ? 136 : 215;
        oc.save();
        oc.font = '800 18px "Segoe UI", system-ui, sans-serif';
        oc.textAlign = 'center';
        oc.strokeStyle = '#090d16'; oc.lineWidth = 3.5;
        const sym = z.awareness > 0.72 ? '!' : '?';
        oc.strokeText(sym, z.x, z.y - yO);
        oc.fillStyle = z.awareness > 0.72 ? '#ef4444' : '#facc15';
        oc.fillText(sym, z.x, z.y - yO);
        oc.restore();
      }

      oc.restore(); // Back to Screen Space!

      // ======================================================================
      // TRUE ROTATING FLASHLIGHT CONE & DYNAMIC INTERIOR DARKNESS MASK!
      // ======================================================================
      this._renderFlashlightAndDarkness(oc, w, h, game);

      // 2-Layer Live Dynamic Rain Outdoors
      if (wd.scene === 'exterior') {
        oc.save();
        oc.strokeStyle = 'rgba(176, 206, 250, 0.15)';
        oc.lineWidth = 0.9;
        oc.beginPath();
        for (let i = 0; i < this.rainDrops.length; i++) {
          const r = this.rainDrops[i];
          if (r.near) continue;
          oc.moveTo(r.x, r.y); oc.lineTo(r.x - r.len * 0.22, r.y + r.len);
        }
        oc.stroke();
        oc.strokeStyle = 'rgba(205, 226, 255, 0.28)';
        oc.lineWidth = 1.3;
        oc.beginPath();
        for (let i = 0; i < this.rainDrops.length; i++) {
          const r = this.rainDrops[i];
          if (!r.near) continue;
          oc.moveTo(r.x, r.y); oc.lineTo(r.x - r.len * 0.22, r.y + r.len);
        }
        oc.stroke();
        oc.restore();
      }

      // Subtle cinematic edge vignette + brief red edge pulse ONLY on damage
      oc.save();
      const vg = oc.createRadialGradient(w * 0.5, h * 0.48, w * 0.34, w * 0.5, h * 0.5, w * 0.74);
      vg.addColorStop(0, 'rgba(3, 6, 12, 0)');
      vg.addColorStop(1, 'rgba(2, 5, 11, 0.42)');
      oc.fillStyle = vg;
      oc.fillRect(0, 0, w, h);

      if (p && p.hurtFlash > 0.02) {
        const hv = oc.createRadialGradient(w * 0.5, h * 0.5, w * 0.28, w * 0.5, h * 0.5, w * 0.65);
        hv.addColorStop(0, 'rgba(185, 28, 28, 0)');
        hv.addColorStop(1, 'rgba(185, 28, 28, ' + (p.hurtFlash * 0.45).toFixed(3) + ')');
        oc.fillStyle = hv;
        oc.fillRect(0, 0, w, h);
      }

      // Smooth door fade overlay
      if (game.fadeAlpha > 0.01) {
        oc.fillStyle = 'rgba(3, 5, 10, ' + game.fadeAlpha.toFixed(3) + ')';
        oc.fillRect(0, 0, w, h);
      }
      oc.restore();
    },

    _renderFlashlightAndDarkness(oc, w, h, game) {
      const wd = global.WorldData;
      const p = game.player;
      if (!p) return;

      const muz = global.StageWebGL && global.StageWebGL.lastHeroMuzzle;
      const sc = wd.getEntityScaleMult(wd.scene);
      const bx = muz ? muz.screenX : (p.x - game.cameraX + p.facing * 38 * sc);
      const by = muz ? muz.screenY : (p.y - (p.crouching ? 62 : 96) * sc);
      const ang = muz ? muz.aimRad : p.aimRad;

      const inDarkRoom = wd.scene !== 'exterior' && !(
        wd.scene === 'int_gas' && wd.isInteriorLit() && p.x < wd.ix(0.985)
      );

      if (inDarkRoom) {
        if (!this._darkCanvas) {
          this._darkCanvas = document.createElement('canvas');
          this._darkCtx = this._darkCanvas.getContext('2d');
        }
        const cw = 320, ch = 180;
        if (this._darkCanvas.width !== cw || this._darkCanvas.height !== ch) {
          this._darkCanvas.width = cw; this._darkCanvas.height = ch;
        }
        const dc = this._darkCtx;
        const sx = cw / w, sy = ch / h;
        dc.globalCompositeOperation = 'source-over';
        dc.clearRect(0, 0, cw, ch);
        dc.fillStyle = 'rgba(3, 5, 11, 0.88)';
        dc.fillRect(0, 0, cw, ch);

        dc.globalCompositeOperation = 'destination-out';
        // Soft ambient close-range aura around officer so you're never completely blind when flashlight is OFF
        const px = (p.x - game.cameraX) * sx;
        const py = (p.y - 95 * sc) * sy;
        const aura = dc.createRadialGradient(px, py, 6, px, py, p.flashlightOn ? 52 : 40);
        aura.addColorStop(0, 'rgba(0,0,0,0.92)');
        aura.addColorStop(1, 'rgba(0,0,0,0)');
        dc.fillStyle = aura;
        dc.beginPath(); dc.arc(px, py, 54, 0, Math.PI * 2); dc.fill();

        // Real rotating flashlight beam carved cleanly out of darkness along mouse aimRad!
        if (p.flashlightOn) {
          const fx = bx * sx, fy = by * sy;
          const beamLen = 540 * sx;
          const spread = 0.29;
          const cg = dc.createRadialGradient(fx, fy, 4, fx, fy, beamLen);
          cg.addColorStop(0, 'rgba(0,0,0,0.98)');
          cg.addColorStop(0.65, 'rgba(0,0,0,0.85)');
          cg.addColorStop(1, 'rgba(0,0,0,0)');
          dc.fillStyle = cg;
          dc.beginPath();
          dc.moveTo(fx, fy);
          dc.arc(fx, fy, beamLen, ang - spread, ang + spread);
          dc.closePath();
          dc.fill();
        }
        oc.drawImage(this._darkCanvas, 0, 0, cw, ch, 0, 0, w, h);
      }

      // Soft volumetric dust cone when flashlight is ON (both indoors & outdoors in the rain!)
      if (p.flashlightOn) {
        oc.save();
        oc.globalCompositeOperation = 'lighter';
        const beamLen = inDarkRoom ? 510 : 390;
        const spread = inDarkRoom ? 0.25 : 0.20;
        const endX = bx + Math.cos(ang) * beamLen;
        const endY = by + Math.sin(ang) * beamLen;
        const lg = oc.createLinearGradient(bx, by, endX, endY);
        lg.addColorStop(0, inDarkRoom ? 'rgba(254, 249, 195, 0.26)' : 'rgba(224, 242, 254, 0.16)');
        lg.addColorStop(0.45, inDarkRoom ? 'rgba(224, 242, 254, 0.11)' : 'rgba(224, 242, 254, 0.06)');
        lg.addColorStop(1, 'rgba(224, 242, 254, 0)');
        oc.fillStyle = lg;
        oc.beginPath();
        oc.moveTo(bx, by);
        oc.arc(bx, by, beamLen, ang - spread, ang + spread);
        oc.closePath();
        oc.fill();
        // Crisp tiny flashlight lens hotspot
        oc.fillStyle = 'rgba(255, 255, 255, 0.78)';
        oc.beginPath(); oc.arc(bx, by, 4, 0, Math.PI * 2); oc.fill();
        oc.restore();
      }
    }
  };

  global.WorldRender = WorldRender;
})(window);
