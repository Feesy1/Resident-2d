(function (global) {
  'use strict';

  // High-Detail Authentic Comic Firearm Art + Unified Cel-Shaded Anatomical Hero Arms!
  // - Hero arms match hero_alex.png / hero_vika.png / hero_viktor.png 1:1 (bold 3.4px ink outlines,
  //   2-tone cel-shaded sleeves, colored cuff bands, tanned shaded wrists, and detailed fingerless
  //   tactical combat gloves with knuckle armor, fingers & thumb — ZERO mismatched stick noodles!).
  // - ALL 24 weapons sculpted with recognizable real-world firearm silhouettes (triangular-barrel chrome
  //   Desert Eagle .50, open-slide Beretta M9, industrial Stihl-style Ripper Chainsaw with starter cord &
  //   angled cutter teeth, wood-grain AK-47 & M870, perforated SPAS-12, tactical rails, trigger guards!).
  // - Crisp 280x120 hi-DPI pre-rendered comic weapon portraits (`getIconDataUrl`) for Armory & HUD!

  const HERO_PALETTES = {
    alex:   { sleeve: '#282f3e', sleeveHi: '#3d465a', cuff: '#dc2626', skin: '#f7c89f', skinSh: '#d9986d', glove: '#232936', gloveHi: '#424d63' },
    vika:   { sleeve: '#4b5a36', sleeveHi: '#687a4d', cuff: '#27301e', skin: '#fbd2b3', skinSh: '#dfa37e', glove: '#2e3526', gloveHi: '#515c43' },
    viktor: { sleeve: '#6f7344', sleeveHi: '#8d925b', cuff: '#4a4e2c', skin: '#eab48c', skinSh: '#c98a61', glove: '#474f35', gloveHi: '#6b7552' }
  };

  const WEAPON_SOCKETS = {
    pistol:          { ox: 25, oy: -85, rx: 1,  ry: 2,   fx: 8,  fy: 2,   muzzleX: 90,  muzzleY: -90, scale: 1.54, oneHand: true },
    deagle:          { ox: 25, oy: -85, rx: 1,  ry: 2,   fx: 10, fy: 2,   muzzleX: 102, muzzleY: -90, scale: 1.58, oneHand: true },
    uzi:             { ox: 26, oy: -82, rx: 4,  ry: 3,   fx: 16, fy: 2,   muzzleX: 96,  muzzleY: -86, scale: 1.52, dual: true },
    doublebarrel:    { ox: 20, oy: -80, rx: -8, ry: 2,   fx: 22, fy: 0,   muzzleX: 116, muzzleY: -84, scale: 1.62 },
    shotgun:         { ox: 18, oy: -80, rx: -4, ry: 2,   fx: 34, fy: 1,   muzzleX: 136, muzzleY: -84, scale: 1.64, pump: true },
    mp5:             { ox: 20, oy: -80, rx: 0,  ry: 2,   fx: 26, fy: 1,   muzzleX: 124, muzzleY: -84, scale: 1.58 },
    katana:          { ox: 22, oy: -84, rx: -6, ry: 0,   fx: 3,  fy: 1,   muzzleX: 144, muzzleY: -90, scale: 1.68, meleeSwing: true },
    ak47:            { ox: 16, oy: -80, rx: -2, ry: 2,   fx: 34, fy: 0,   muzzleX: 138, muzzleY: -84, scale: 1.64 },
    spas12:          { ox: 18, oy: -80, rx: -2, ry: 2,   fx: 34, fy: 2,   muzzleX: 138, muzzleY: -84, scale: 1.66, pump: true },
    chainsaw:        { ox: 22, oy: -68, rx: -12,ry: 2,   fx: 6,  fy: -19, muzzleX: 150, muzzleY: -70, scale: 1.68, vibrate: true },
    m4laser:         { ox: 16, oy: -80, rx: -2, ry: 2,   fx: 34, fy: 1,   muzzleX: 140, muzzleY: -84, scale: 1.65 },
    crossbow:        { ox: 18, oy: -80, rx: -2, ry: 2,   fx: 30, fy: 1,   muzzleX: 138, muzzleY: -84, scale: 1.64 },
    flamer:          { ox: 20, oy: -76, rx: -4, ry: 3,   fx: 28, fy: 2,   muzzleX: 142, muzzleY: -80, scale: 1.65 },
    scar:            { ox: 16, oy: -80, rx: -2, ry: 2,   fx: 34, fy: 1,   muzzleX: 144, muzzleY: -84, scale: 1.66 },
    cryo:            { ox: 20, oy: -78, rx: -2, ry: 3,   fx: 30, fy: 3,   muzzleX: 140, muzzleY: -80, scale: 1.66 },
    sniper:          { ox: 14, oy: -80, rx: 0,  ry: 2,   fx: 36, fy: 1,   muzzleX: 170, muzzleY: -84, scale: 1.66 },
    lightsaber:      { ox: 22, oy: -84, rx: -6, ry: 0,   fx: 3,  fy: 1,   muzzleX: 158, muzzleY: -90, scale: 1.72, meleeSwing: true },
    grenadelauncher: { ox: 16, oy: -80, rx: -4, ry: 2,   fx: 28, fy: 3,   muzzleX: 134, muzzleY: -84, scale: 1.66 },
    tesla:           { ox: 18, oy: -78, rx: -2, ry: 3,   fx: 28, fy: 4,   muzzleX: 142, muzzleY: -80, scale: 1.66 },
    m249:            { ox: 18, oy: -74, rx: -6, ry: 2,   fx: 30, fy: 2,   muzzleX: 150, muzzleY: -76, scale: 1.68, vibrate: true },
    minigun:         { ox: 22, oy: -66, rx: -12,ry: 2,   fx: 6,  fy: -19, muzzleX: 152, muzzleY: -68, scale: 1.70, vibrate: true },
    rpg:             { ox: 10, oy: -98, rx: 14, ry: 6,   fx: 36, fy: 4,   muzzleX: 148, muzzleY: -98, scale: 1.68 },
    plasma:          { ox: 20, oy: -78, rx: -2, ry: 3,   fx: 30, fy: 4,   muzzleX: 142, muzzleY: -80, scale: 1.66 },
    railgun:         { ox: 14, oy: -78, rx: -4, ry: 4,   fx: 28, fy: 5,   muzzleX: 170, muzzleY: -80, scale: 1.72 }
  };

  function rrect(ctx, x, y, w, h, r) {
    const rad = Math.min(r || 2, Math.abs(w) * 0.5, Math.abs(h) * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }

  function shadedBox(ctx, x, y, w, h, cTop, cMid, cBot, r, lw) {
    const g = ctx.createLinearGradient(x, y, x, y + h);
    g.addColorStop(0, cTop);
    g.addColorStop(0.48, cMid);
    g.addColorStop(1, cBot);
    rrect(ctx, x, y, w, h, r || 2);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = '#090b10';
    ctx.lineWidth = lw || 2.2;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(x + 2, y + 1.4, Math.max(0, w - 4), Math.max(1.2, h * 0.18));
  }

  function poly(ctx, pts, fill, lw) {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = '#090b10';
    ctx.lineWidth = lw || 2.2;
    ctx.stroke();
  }

  function triggerGuard(ctx, x, y, w, h) {
    ctx.save();
    ctx.strokeStyle = '#090b10';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + w * 0.18, y + h);
    ctx.lineTo(x + w * 0.85, y + h);
    ctx.lineTo(x + w, y);
    ctx.stroke();
    // Curved steel trigger inside guard
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + w * 0.56, y + 1);
    ctx.quadraticCurveTo(x + w * 0.42, y + h * 0.58, x + w * 0.58, y + h * 0.78);
    ctx.stroke();
    ctx.restore();
  }

  function drawLimbSegment(ctx, x1, y1, x2, y2, r1, r2, fillCol, hiCol, inkW) {
    const dx = x2 - x1, dy = y2 - y1;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len, ny = dx / len;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(x1 + nx * r1, y1 + ny * r1);
    ctx.lineTo(x2 + nx * r2, y2 + ny * r2);
    ctx.arc(x2, y2, r2, Math.atan2(ny, nx), Math.atan2(-ny, -nx), false);
    ctx.lineTo(x1 - nx * r1, y1 - ny * r1);
    ctx.arc(x1, y1, r1, Math.atan2(-ny, -nx), Math.atan2(ny, nx), false);
    ctx.closePath();
    ctx.fillStyle = fillCol;
    ctx.fill();
    // Cel-shaded top highlight rim matching hero_alex.png comic lighting!
    if (hiCol) {
      ctx.save();
      ctx.clip();
      ctx.strokeStyle = hiCol;
      ctx.lineWidth = Math.max(2.5, r1 * 0.48);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x1 - nx * (r1 * 0.52), y1 - ny * (r1 * 0.52));
      ctx.lineTo(x2 - nx * (r2 * 0.52), y2 - ny * (r2 * 0.52));
      ctx.stroke();
      ctx.restore();
    }
    ctx.strokeStyle = '#090b10';
    ctx.lineWidth = inkW || 3.4;
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.restore();
  }

  // TRUE Unified Cel-Shaded Anatomical Comic Arm matching hero_alex/vika/viktor.png 1:1!
  function drawComicArm(ctx, sx, sy, hx, hy, pal, isFront, elbowBend) {
    const dx = hx - sx, dy = hy - sy;
    const dist = Math.hypot(dx, dy);
    const L1 = 23, L2 = 22;
    const clamped = Math.max(8, Math.min(L1 + L2 - 1, dist));
    const ang = Math.atan2(dy, dx);
    const cosA = Math.max(-1, Math.min(1, (L1 * L1 + clamped * clamped - L2 * L2) / (2 * L1 * clamped)));
    const elbowAng = ang + (elbowBend || 1) * Math.acos(cosA);
    const ex = sx + Math.cos(elbowAng) * L1;
    const ey = sy + Math.sin(elbowAng) * L1;

    const rSh = isFront ? 9.2 : 8.0;
    const rEl = isFront ? 7.6 : 6.6;
    const rWr = isFront ? 6.2 : 5.4;

    // 1. Cel-Shaded Upper Sleeve (shoulder -> elbow)
    drawLimbSegment(ctx, sx, sy, ex, ey, rSh, rEl, pal.sleeve, pal.sleeveHi, 3.4);

    // 2. Forearm: rolled cuff band + tanned shaded wrist
    const cuffX = ex + (hx - ex) * 0.28;
    const cuffY = ey + (hy - ey) * 0.28;
    drawLimbSegment(ctx, ex, ey, hx, hy, rEl * 0.92, rWr, pal.skin, '#ffe2c6', 3.2);
    drawLimbSegment(ctx, ex, ey, cuffX, cuffY, rEl * 1.04, rEl * 0.96, pal.cuff, 'rgba(255,255,255,0.22)', 3.0);

    // 3. Detailed Anatomical Fingerless Combat Glove gripping the weapon!
    const handAng = Math.atan2(hy - ey, hx - ex);
    ctx.save();
    ctx.translate(hx, hy);
    ctx.rotate(handAng);
    // Glove cuff & armored backhand
    rrect(ctx, -8.5, -7.8, 16, 15.6, 5);
    ctx.fillStyle = pal.glove; ctx.fill();
    ctx.strokeStyle = '#090b10'; ctx.lineWidth = 3.0; ctx.stroke();
    // Armored knuckle pad
    rrect(ctx, -2, -6, 6.5, 12, 2.5);
    ctx.fillStyle = pal.gloveHi; ctx.fill();
    ctx.strokeStyle = '#090b10'; ctx.lineWidth = 1.8; ctx.stroke();
    // Fingerless curled skin fingertips wrapping grip
    ctx.fillStyle = pal.skin;
    ctx.strokeStyle = '#090b10'; ctx.lineWidth = 2.0;
    for (let f = -1; f <= 1; f++) {
      ctx.beginPath();
      ctx.ellipse(6.5, f * 3.8, 3.3, 2.4, 0, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
    }
    // Thumb tucking over top
    ctx.beginPath();
    ctx.ellipse(1.5, -7.2, 4.0, 2.5, -0.3, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  const WeaponsArt = {
    _iconCache: {},
    _studioSprites: {},
    _modCanvasCache: {},
    _modUrlCache: {},

    getModClass(id) {
      if (id === 'pistol' || id === 'deagle' || id === 'uzi') return 'pistol';
      if (id === 'shotgun' || id === 'doublebarrel' || id === 'spas12') return 'shotgun';
      if (id === 'katana' || id === 'lightsaber' || id === 'chainsaw') return 'melee';
      if (id === 'cryo' || id === 'tesla' || id === 'plasma' || id === 'railgun') return 'energy';
      if (id === 'm249' || id === 'minigun' || id === 'flamer' || id === 'grenadelauncher' || id === 'rpg') return 'heavy';
      return 'rifle';
    },

    getModLabels(id, lang) {
      const cls = this.getModClass(id);
      const ru = (lang !== 'en');
      if (id === 'uzi' || id === 'mp5') {
        return ru
          ? ['Увел. магазин + ДТК', 'Коллиматор', 'Глушитель + ЛЦУ', '⚡ ЭВОЛЮЦИЯ: Парные ×2']
          : ['Ext. Mag + Brake', 'Reflex Sight', 'Suppressor + Laser', '⚡ EVO: Dual Wield ×2'];
      }
      if (id === 'katana' || id === 'lightsaber') {
        return ru
          ? ['Усиление рукояти', 'Кованая гарда', 'Закалка Хамон', '⚡ ЭВОЛЮЦИЯ: Длинный клинок']
          : ['Reinforced Hilt', 'Forged Guard', 'Hamon Temper', '⚡ EVO: Extended Blade'];
      }
      if (id === 'doublebarrel' || id === 'spas12') {
        return ru
          ? ['Боковой патронташ', 'Коллиматор', 'Чок + ЛЦУ', '⚡ ЭВОЛЮЦИЯ: +Дальн. и +3 патр.']
          : ['Side Shell Saddle', 'Holo Sight', 'Breacher + Laser', '⚡ EVO: +Range & +3 Shells'];
      }
      const map = {
        pistol:  ru ? ['Увел. магазин + ДТК', 'Коллиматор', 'Глушитель + ЛЦУ', '⚡ ЭВОЛЮЦИЯ (Ур.5)']
                    : ['Ext. Mag + Comp', 'Reflex Sight', 'Suppressor + Laser', '⚡ EVOLUTION (Lv.5)'],
        rifle:   ru ? ['Спаренный маг. + ДТК', 'Боевая оптика', 'Глушитель + ЛЦУ', '⚡ ЭВОЛЮЦИЯ (Ур.5)']
                    : ['Twin Mag + Brake', 'Combat Optic', 'Suppressor + PEQ', '⚡ EVOLUTION (Lv.5)'],
        heavy:   ru ? ['Усиленный короб', 'Голо-прицел', 'Охладитель + ДТК', '⚡ ЭВОЛЮЦИЯ (Ур.5)']
                    : ['Heavy Feed Box', 'Holo Sight', 'Cooling Shroud', '⚡ EVOLUTION (Lv.5)'],
        energy:  ru ? ['Доп. энергоячейка', 'Смарт-прицел', 'Катушки ускорителя', '⚡ ЭВОЛЮЦИЯ (Ур.5)']
                    : ['Aux Energy Cell', 'Smart Optic', 'Accel. Coils', '⚡ EVOLUTION (Lv.5)'],
        melee:   ru ? ['Усиление корпуса', 'Защитная дуга', 'Каленые зубья', '⚡ ЭВОЛЮЦИЯ (Ур.5)']
                    : ['Heavy Casing', 'Guard Frame', 'Tempered Chain', '⚡ EVOLUTION (Lv.5)']
      };
      return map[cls] || map.rifle;
    },

    getSocket(id) {
      return WEAPON_SOCKETS[id] || WEAPON_SOCKETS.pistol;
    },

    registerStudioSprite(id, img) {
      if (!id || !img) return;
      this._studioSprites[id] = img;
      this._iconCache[id] = './assets/weapons/' + id + '.png?v=v51';
      // Invalidate any cached upgraded composites so they build freshly from this studio PNG
      for (let lv = 2; lv <= 5; lv++) {
        delete this._modCanvasCache[id + '_' + lv];
        delete this._modUrlCache[id + '_' + lv];
      }
    },

    _drawComicModOverlay(ctx, id, lv, ox, oy, iw, ih) {
      if (lv <= 1) return;
      const cls = this.getModClass(id);
      const s = Math.max(0.65, ih / 120);
      const ink = Math.max(2.2, 2.8 * s);
      const px = (u) => ox + u * iw;
      const py = (v) => oy + v * ih;
      const drawBox = (x, y, w, h, r, fill, hi) => {
        rrect(ctx, x, y, w, h, r);
        ctx.fillStyle = fill;
        ctx.fill();
        if (hi) {
          ctx.fillStyle = hi;
          ctx.fillRect(x + r * 0.4, y + ink * 0.45, Math.max(1, w - r * 0.8), Math.max(1.5, h * 0.24));
        }
        ctx.strokeStyle = '#07090d';
        ctx.lineWidth = ink;
        rrect(ctx, x, y, w, h, r);
        ctx.stroke();
      };

      ctx.save();
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';

      if (cls === 'pistol') {
        const isUzi = id === 'uzi';
        // Lv 2: Chunky High-Contrast Extended Mag (with brass/amber tactical baseplate) + Bold Muzzle Brake!
        if (lv >= 2) {
          ctx.save();
          ctx.translate(px(isUzi ? 0.39 : 0.16), py(isUzi ? 0.92 : 0.92));
          ctx.rotate(isUzi ? 0.04 : 0.20);
          const mw = iw * (isUzi ? 0.16 : 0.21);
          const mh = ih * 0.28;
          drawBox(-mw * 0.46, -ih * 0.04, mw, mh, 3 * s, '#18212f', 'rgba(203,213,225,0.45)');
          // Bold amber-steel extended baseplate + brass round witness dots
          drawBox(-mw * 0.56, mh - ih * 0.09, mw * 1.24, ih * 0.085, 2.5 * s, '#b45309', 'rgba(254,240,138,0.52)');
          ctx.fillStyle = '#fde047';
          ctx.beginPath(); ctx.arc(mw * 0.12, mh * 0.26, 2.8 * s, 0, Math.PI * 2); ctx.arc(mw * 0.12, mh * 0.52, 2.8 * s, 0, Math.PI * 2); ctx.fill();
          ctx.restore();
          if (lv < 4) {
            // Bold ported steel muzzle compensator (clearly visible even on silver Desert Eagle!)
            const bx = px(0.94), by = py(isUzi ? 0.14 : 0.10), bw = iw * 0.17, bh = ih * 0.22;
            drawBox(bx, by, bw, bh, 3 * s, '#1e293b', 'rgba(226,232,240,0.52)');
            ctx.fillStyle = '#f59e0b';
            ctx.fillRect(bx + bw * 0.10, by + bh * 0.14, bw * 0.14, bh * 0.72);
            ctx.fillStyle = '#07090d';
            ctx.fillRect(bx + bw * 0.36, by + bh * 0.24, bw * 0.20, bh * 0.52);
            ctx.fillRect(bx + bw * 0.66, by + bh * 0.24, bw * 0.20, bh * 0.52);
          }
        }
        // Lv 3: Bold Micro Reflex Red-Dot Sight towering cleanly on top slide!
        if (lv >= 3) {
          const sx = px(isUzi ? 0.30 : 0.26), sy = py(isUzi ? 0.06 : 0.07);
          const sw = iw * 0.26, sh = ih * 0.20;
          drawBox(sx, sy - sh * 0.90, sw, sh, 3.5 * s, '#141c28', 'rgba(203,213,225,0.48)');
          ctx.fillStyle = '#090d16';
          ctx.fillRect(sx + sw * 0.16, sy - sh * 0.72, sw * 0.68, sh * 0.54);
          ctx.fillStyle = lv >= 5 ? '#34d399' : '#ef4444';
          ctx.beginPath(); ctx.arc(sx + sw * 0.56, sy - sh * 0.45, 4.2 * s, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.beginPath(); ctx.arc(sx + sw * 0.56, sy - sh * 0.45, 1.8 * s, 0, Math.PI * 2); ctx.fill();
        }
        // Lv 4: Substantial Ribbed Matte-Black Tactical Suppressor + Underbarrel Crimson Laser Pod!
        if (lv >= 4) {
          const sx = px(0.94), sy = py(isUzi ? 0.14 : 0.10), sw = iw * 0.32, sh = ih * 0.21;
          drawBox(sx, sy, sw, sh, 4 * s, '#141b26', 'rgba(226,232,240,0.42)');
          ctx.strokeStyle = 'rgba(7,9,13,0.82)'; ctx.lineWidth = Math.max(1.8, 2.2 * s);
          for (let g = 1; g <= 4; g++) {
            const gx = sx + sw * (0.19 * g);
            ctx.beginPath(); ctx.moveTo(gx, sy + 2); ctx.lineTo(gx, sy + sh - 2); ctx.stroke();
          }
          const lx = px(isUzi ? 0.64 : 0.60), ly = py(isUzi ? 0.37 : 0.33), lw = iw * 0.29, lh = ih * 0.15;
          drawBox(lx, ly, lw, lh, 3 * s, '#0f172a', 'rgba(203,213,225,0.40)');
          ctx.fillStyle = '#ef4444';
          ctx.beginPath(); ctx.arc(lx + lw - 3.5 * s, ly + lh * 0.5, 3.6 * s, 0, Math.PI * 2); ctx.fill();
        }
        // Lv 5: Elite Evolution Trim (crimson band on suppressor + slide vents + bright glowing tritium sight!)
        if (lv >= 5) {
          ctx.fillStyle = '#ef4444';
          ctx.fillRect(px(1.01), py(isUzi ? 0.15 : 0.11), iw * 0.044, ih * 0.19);
          ctx.fillStyle = '#07090d';
          for (let v = 0; v < 3; v++) {
            ctx.fillRect(px(0.54 + v * 0.07), py(0.13), iw * 0.042, ih * 0.075);
          }
          ctx.fillStyle = '#4ade80';
          ctx.beginPath(); ctx.arc(px(0.91), py(0.07), 3.8 * s, 0, Math.PI * 2); ctx.fill();
        }
      } else if (cls === 'shotgun') {
        // Lv 2: Side-Saddle 12G Shell Carrier bolted onto receiver!
        if (lv >= 2) {
          const sx = px(0.32), sy = py(0.26), sw = iw * 0.17, sh = ih * 0.21;
          drawBox(sx, sy, sw, sh, 2.5 * s, '#0f172a', null);
          const nShell = 4;
          for (let k = 0; k < nShell; k++) {
            const cx = sx + sw * (0.08 + k * 0.22);
            const cw = sw * 0.18;
            ctx.fillStyle = '#dc2626';
            ctx.fillRect(cx, sy - ih * 0.04, cw, sh * 0.85);
            ctx.fillStyle = '#eab308';
            ctx.fillRect(cx, sy + sh * 0.72, cw, sh * 0.30);
            ctx.strokeStyle = '#07090d'; ctx.lineWidth = Math.max(1.2, 1.5 * s);
            ctx.strokeRect(cx, sy - ih * 0.04, cw, sh * 1.06);
          }
        }
        // Lv 3: Rugged Box Holographic Sight on receiver top!
        if (lv >= 3) {
          const sx = px(0.33), sy = py(0.21), sw = iw * 0.15, sh = ih * 0.17;
          drawBox(sx, sy - sh * 0.92, sw, sh, 3 * s, '#1e293b', 'rgba(148,163,184,0.40)');
          ctx.fillStyle = '#090d16';
          ctx.fillRect(sx + sw * 0.18, sy - sh * 0.72, sw * 0.64, sh * 0.50);
          ctx.fillStyle = lv >= 5 ? '#34d399' : '#f97316';
          ctx.beginPath(); ctx.arc(sx + sw * 0.52, sy - sh * 0.47, 2.8 * s, 0, Math.PI * 2); ctx.fill();
        }
        // Lv 4: Serrated Breacher Choke Muzzle Brake + Underbarrel Tactical Laser/Light!
        if (lv >= 4) {
          const bx = px(0.95), by = py(0.21), bw = iw * 0.13, bh = ih * 0.16;
          drawBox(bx, by, bw, bh, 2.5 * s, '#273244', 'rgba(203,213,225,0.42)');
          ctx.fillStyle = '#07090d';
          ctx.fillRect(bx + bw * 0.25, by + bh * 0.25, bw * 0.18, bh * 0.50);
          ctx.fillRect(bx + bw * 0.58, by + bh * 0.25, bw * 0.18, bh * 0.50);
          const lx = px(0.82), ly = py(0.46), lw = iw * 0.12, lh = ih * 0.12;
          drawBox(lx, ly, lw, lh, 2.5 * s, '#0f172a', 'rgba(148,163,184,0.34)');
          ctx.fillStyle = '#fef08a';
          ctx.beginPath(); ctx.arc(lx + lw - 2.5 * s, ly + lh * 0.5, 2.6 * s, 0, Math.PI * 2); ctx.fill();
        }
        // Lv 5: Perforated Steel Barrel Heat-Shield + Tritium Bead!
        if (lv >= 5) {
          const hx = px(0.55), hy = py(0.18), hw = iw * 0.34, hh = ih * 0.085;
          drawBox(hx, hy, hw, hh, 2.5 * s, '#334155', 'rgba(226,232,240,0.45)');
          ctx.fillStyle = '#07090d';
          for (let v = 0; v < 7; v++) {
            ctx.beginPath(); ctx.arc(hx + hw * (0.08 + v * 0.14), hy + hh * 0.5, 2.0 * s, 0, Math.PI * 2); ctx.fill();
          }
          ctx.fillStyle = '#4ade80';
          ctx.beginPath(); ctx.arc(px(0.94), py(0.17), 3.0 * s, 0, Math.PI * 2); ctx.fill();
        }
      } else if (cls === 'rifle') {
        const isSniper = id === 'sniper';
        const isXbow = id === 'crossbow';
        // Lv 2: Taped Twin/Extended Mag Band + Slotted Compensator
        if (lv >= 2) {
          if (!isXbow) {
            const mx = px(isSniper ? 0.44 : 0.49), my = py(0.56), mw = iw * 0.085, mh = ih * 0.28;
            drawBox(mx, my, mw, mh, 2.5 * s, '#1f2937', 'rgba(148,163,184,0.28)');
            // Matte tactical coupling tape stripe
            ctx.fillStyle = '#475569';
            ctx.fillRect(mx - 2 * s, my + mh * 0.32, mw + 4 * s, mh * 0.24);
            ctx.strokeStyle = '#07090d'; ctx.lineWidth = Math.max(1.4, 1.8 * s);
            ctx.strokeRect(mx - 2 * s, my + mh * 0.32, mw + 4 * s, mh * 0.24);
          }
          if (lv < 4 && !isXbow) {
            const bx = px(0.96), by = py(0.24), bw = iw * 0.095, bh = ih * 0.14;
            drawBox(bx, by, bw, bh, 2 * s, '#334155', 'rgba(226,232,240,0.45)');
            ctx.fillStyle = '#07090d';
            ctx.fillRect(bx + bw * 0.28, by + bh * 0.28, bw * 0.45, bh * 0.44);
          }
        }
        // Lv 3: Combat Optic (ACOG / Tactical Scope) cleanly mounted on top receiver rail!
        if (lv >= 3) {
          const sx = px(0.32), sy = py(isSniper ? 0.10 : 0.14);
          const sw = iw * (isSniper ? 0.22 : 0.18), sh = ih * 0.15;
          // Rail mount feet
          drawBox(sx + sw * 0.16, sy - sh * 0.25, sw * 0.68, sh * 0.32, 1.5 * s, '#0f172a', null);
          // Scope tube + flared objective bell
          drawBox(sx, sy - sh * 1.12, sw, sh * 0.88, 3.5 * s, '#1e293b', 'rgba(148,163,184,0.42)');
          drawBox(sx + sw * 0.72, sy - sh * 1.24, sw * 0.28, sh * 1.12, 3 * s, '#0f172a', 'rgba(148,163,184,0.32)');
          ctx.fillStyle = lv >= 5 ? '#34d399' : '#f59e0b';
          ctx.fillRect(sx + sw * 0.94, sy - sh * 1.12, sw * 0.06, sh * 0.88);
        }
        // Lv 4: Ribbed Tactical Suppressor + Underbarrel Laser/Grip Block!
        if (lv >= 4) {
          if (!isXbow) {
            const sx = px(0.96), sy = py(0.22), sw = iw * 0.21, sh = ih * 0.16;
            drawBox(sx, sy, sw, sh, 3.5 * s, '#18202c', 'rgba(203,213,225,0.36)');
            ctx.strokeStyle = 'rgba(7,9,13,0.75)'; ctx.lineWidth = Math.max(1.4, 1.7 * s);
            for (let g = 1; g <= 4; g++) {
              const gx = sx + sw * (0.18 * g);
              ctx.beginPath(); ctx.moveTo(gx, sy + 2); ctx.lineTo(gx, sy + sh - 2); ctx.stroke();
            }
          }
          const lx = px(0.66), ly = py(0.33), lw = iw * 0.13, lh = ih * 0.11;
          drawBox(lx, ly, lw, lh, 2.5 * s, '#0f172a', 'rgba(148,163,184,0.34)');
          ctx.fillStyle = '#ef4444';
          ctx.beginPath(); ctx.arc(lx + lw - 2.5 * s, ly + lh * 0.5, 2.4 * s, 0, Math.PI * 2); ctx.fill();
        }
        // Lv 5: Elite Gunmetal Tactical Trim + Tritium Optic Glow!
        if (lv >= 5) {
          ctx.fillStyle = '#dc2626';
          ctx.fillRect(px(isXbow ? 0.62 : 1.01), py(0.23), iw * 0.026, ih * 0.14);
          ctx.fillStyle = '#34d399';
          ctx.beginPath(); ctx.arc(px(0.51), py(isSniper ? 0.04 : 0.07), 3.0 * s, 0, Math.PI * 2); ctx.fill();
        }
      } else if (cls === 'heavy' || cls === 'energy') {
        const accent = (id === 'plasma') ? '#e879f9' : ((id === 'cryo' || id === 'tesla' || id === 'railgun') ? '#38bdf8' : '#f59e0b');
        // Lv 2: Side-Mounted Capacitor Cell / Reinforced Feed Box
        if (lv >= 2) {
          const cx = px(0.36), cy = py(0.42), cw = iw * 0.14, ch = ih * 0.22;
          drawBox(cx, cy, cw, ch, 3 * s, '#1e293b', 'rgba(148,163,184,0.34)');
          ctx.fillStyle = accent;
          ctx.fillRect(cx + cw * 0.18, cy + ch * 0.28, cw * 0.64, ch * 0.22);
          ctx.fillRect(cx + cw * 0.18, cy + ch * 0.60, cw * 0.64, ch * 0.16);
        }
        // Lv 3: Armored Top Smart-Optic Rangefinder
        if (lv >= 3) {
          const sx = px(0.34), sy = py(0.14), sw = iw * 0.16, sh = ih * 0.15;
          drawBox(sx, sy - sh * 0.90, sw, sh, 3 * s, '#1e293b', 'rgba(203,213,225,0.36)');
          ctx.fillStyle = '#090d16';
          ctx.fillRect(sx + sw * 0.18, sy - sh * 0.72, sw * 0.62, sh * 0.50);
          ctx.fillStyle = accent;
          ctx.beginPath(); ctx.arc(sx + sw * 0.56, sy - sh * 0.46, 3.0 * s, 0, Math.PI * 2); ctx.fill();
        }
        // Lv 4: Twin Accelerator Coils / Perforated Barrel Cooling Shroud + Muzzle Accelerator
        if (lv >= 4) {
          for (let c = 0; c < 2; c++) {
            const rx = px(0.68 + c * 0.12), ry = py(0.24), rw = iw * 0.055, rh = ih * 0.28;
            drawBox(rx, ry, rw, rh, 2.5 * s, '#334155', 'rgba(226,232,240,0.45)');
            ctx.fillStyle = accent;
            ctx.fillRect(rx + rw * 0.28, ry + rh * 0.18, rw * 0.44, rh * 0.64);
          }
          const bx = px(0.95), by = py(0.28), bw = iw * 0.11, bh = ih * 0.19;
          drawBox(bx, by, bw, bh, 2.5 * s, '#1e293b', 'rgba(203,213,225,0.36)');
        }
        // Lv 5: Overclocked Status Bar & Specular Core Conduit
        if (lv >= 5) {
          const lx = px(0.50), ly = py(0.24), lw = iw * 0.16, lh = ih * 0.07;
          drawBox(lx, ly, lw, lh, 2 * s, '#0f172a', null);
          ctx.fillStyle = accent;
          ctx.fillRect(lx + 3 * s, ly + 2 * s, lw - 6 * s, lh - 4 * s);
        }
      } else if (cls === 'melee') {
        const isChain = id === 'chainsaw';
        const isSaber = id === 'lightsaber';
        if (isChain) {
          // Chainsaw Lv 2-5: reinforced chain guard, top handle brace, red-hot teeth sheen
          if (lv >= 2) drawBox(px(0.24), py(0.22), iw * 0.12, ih * 0.12, 2.5 * s, '#334155', 'rgba(226,232,240,0.4)');
          if (lv >= 3) drawBox(px(0.38), py(0.34), iw * 0.18, ih * 0.14, 2.5 * s, '#1e293b', 'rgba(250,204,21,0.45)');
          if (lv >= 4) {
            ctx.strokeStyle = '#fb923c'; ctx.lineWidth = 2.6 * s;
            ctx.beginPath(); ctx.moveTo(px(0.52), py(0.36)); ctx.lineTo(px(0.94), py(0.38)); ctx.stroke();
          }
          if (lv >= 5) {
            ctx.strokeStyle = '#fef08a'; ctx.lineWidth = 2.2 * s;
            ctx.beginPath(); ctx.moveTo(px(0.56), py(0.64)); ctx.lineTo(px(0.92), py(0.60)); ctx.stroke();
          }
        } else {
          // Katana / Lightsaber: Lv 2 reinforced steel collar + pommel cap, Lv 3 forged steel cross-guard, Lv 4 tempered wave hamon / emitter vents, Lv 5 masterwork white-steel edge sheen!
          if (lv >= 2) {
            drawBox(px(0.01), py(0.24), iw * 0.045, ih * 0.34, 2 * s, '#334155', 'rgba(248,250,252,0.5)');
            drawBox(px(0.30), py(0.26), iw * 0.048, ih * 0.34, 2 * s, '#475569', 'rgba(254,240,138,0.5)');
          }
          if (lv >= 3) {
            // Forged tactical cross-guard flange (tsuba / emitter shroud)
            drawBox(px(0.265), py(0.06), iw * 0.042, ih * 0.78, 3 * s, '#1e293b', 'rgba(226,232,240,0.55)');
            ctx.fillStyle = isSaber ? '#38bdf8' : '#ef4444';
            ctx.beginPath(); ctx.arc(px(0.286), py(0.45), 3.4 * s, 0, Math.PI * 2); ctx.fill();
          }
          if (lv >= 4) {
            // Gleaming forged wave hamon line along the blade!
            ctx.save();
            ctx.strokeStyle = isSaber ? 'rgba(186,230,253,0.92)' : 'rgba(248,250,252,0.88)';
            ctx.lineWidth = Math.max(2.0, 2.5 * s);
            ctx.beginPath();
            for (let k = 0; k <= 12; k++) {
              const t = k / 12;
              const bx = px(0.35 + t * 0.59);
              const by = py(0.46 - t * 0.14 - Math.sin(t * Math.PI) * 0.04 + (k % 2 === 0 ? -0.025 : 0.025));
              if (k === 0) ctx.moveTo(bx, by);
              else ctx.lineTo(bx, by);
            }
            ctx.stroke();
            ctx.restore();
          }
          if (lv >= 5) {
            // Razor masterwork specular edge sheen + tip glint
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            ctx.strokeStyle = isSaber ? 'rgba(56,189,248,0.85)' : 'rgba(255,255,255,0.72)';
            ctx.lineWidth = Math.max(2.2, 3.0 * s);
            ctx.beginPath();
            ctx.moveTo(px(0.35), py(0.36));
            ctx.quadraticCurveTo(px(0.68), py(0.30), px(0.96), py(0.14));
            ctx.stroke();
            ctx.fillStyle = '#ffffff';
            ctx.beginPath(); ctx.arc(px(0.94), py(0.16), 4.0 * s, 0, Math.PI * 2); ctx.fill();
            ctx.restore();
          }
        }
      }
      ctx.restore();
    },

    // Returns { canvas, pL, pR, pT, pB } with exact normalized padding so WebGL hands stay locked 1:1 on grip!
    getUpgradedSpriteInfo(id, level) {
      const lv = Math.max(1, Math.min(5, Math.round(level || 1)));
      if (lv <= 1) return null;
      const key = id + '_' + lv;
      if (this._modCanvasCache[key]) return this._modCanvasCache[key];
      const img = this._studioSprites[id];
      if (!img || !(img.naturalWidth || img.width)) return null;
      const iw = img.naturalWidth || img.width;
      const ih = img.naturalHeight || img.height;
      const cls = this.getModClass(id);
      const pads = cls === 'pistol'
        ? { pL: 0.04, pR: 0.30, pT: 0.24, pB: 0.24 }
        : (cls === 'shotgun'
          ? { pL: 0.03, pR: 0.20, pT: 0.24, pB: 0.10 }
          : (cls === 'melee'
            ? { pL: 0.04, pR: 0.06, pT: 0.16, pB: 0.16 }
            : { pL: 0.03, pR: 0.24, pT: 0.26, pB: 0.16 }));
      const ox = Math.round(iw * pads.pL);
      const oy = Math.round(ih * pads.pT);
      const cw = Math.round(iw * (1 + pads.pL + pads.pR));
      const ch = Math.round(ih * (1 + pads.pT + pads.pB));
      const c = document.createElement('canvas');
      c.width = cw;
      c.height = ch;
      const g = c.getContext('2d');
      g.drawImage(img, ox, oy, iw, ih);
      this._drawComicModOverlay(g, id, lv, ox, oy, iw, ih);
      const info = { canvas: c, pL: ox / iw, pR: (cw - ox - iw) / iw, pT: oy / ih, pB: (ch - oy - ih) / ih };
      this._modCanvasCache[key] = info;
      return info;
    },

    getCanvasTexture(id) {
      try {
        const c = document.createElement('canvas');
        c.width = 280;
        c.height = 120;
        const g = c.getContext('2d');
        g.save();
        g.translate(98, 62);
        g.scale(2.35, 2.35);
        this._drawModel(g, id, 0.35, false, false, 0);
        g.restore();
        return c;
      } catch (_) {
        return null;
      }
    },

    // Returns our studio-illustrated comic weapon PNG (with live modular attachments for Lv 2-5, AND paired Dual SMGs on Lv 5 UZI/MP5!)
    getIconDataUrl(id, level) {
      const lv = Math.max(1, Math.min(5, Math.round(level || 1)));
      if (lv > 1 && this._studioSprites[id]) {
        const mKey = id + '_' + lv;
        if (this._modUrlCache[mKey]) return this._modUrlCache[mKey];
        const info = this.getUpgradedSpriteInfo(id, lv);
        if (info && info.canvas) {
          try {
            let srcCanvas = info.canvas;
            // Lv.5 Evolution Dual Wield Icon (UZI & MP5): show TWO paired SMGs side-by-side!
            if (lv >= 5 && (id === 'uzi' || id === 'mp5')) {
              const dc = document.createElement('canvas');
              dc.width = Math.round(srcCanvas.width * 1.18);
              dc.height = Math.round(srcCanvas.height * 1.24);
              const dg = dc.getContext('2d');
              dg.save();
              dg.globalAlpha = 0.78;
              dg.translate(Math.round(srcCanvas.width * 0.14), 0);
              dg.drawImage(srcCanvas, 0, 0);
              dg.restore();
              dg.drawImage(srcCanvas, 0, Math.round(srcCanvas.height * 0.22));
              srcCanvas = dc;
            }
            const url = srcCanvas.toDataURL('image/png');
            this._modUrlCache[mKey] = url;
            return url;
          } catch (_) {}
        }
      }
      if (this._iconCache[id]) return this._iconCache[id];
      if (WEAPON_SOCKETS[id]) {
        const url = './assets/weapons/' + id + '.png?v=v51';
        this._iconCache[id] = url;
        return url;
      }
      try {
        const c = document.createElement('canvas');
        c.width = 280;
        c.height = 120;
        const g = c.getContext('2d');
        g.save();
        g.translate(98, 62);
        g.scale(2.35, 2.35);
        this._drawModel(g, id, 0.35, false, false, 0);
        g.restore();
        const url = c.toDataURL('image/png');
        this._iconCache[id] = url;
        return url;
      } catch (_) {
        return '';
      }
    },

    getIconHtml(id, cls, level) {
      const url = this.getIconDataUrl(id, level);
      if (!url) return '';
      return '<img class="' + (cls || 'w-art-img') + '" src="' + url + '" alt="' + id + '" draggable="false"/>';
    },

    drawInHand(ctx, p, x, y, tilt, time, survId) {
      const id = p.activeWeaponId;
      const sock = this.getSocket(id);
      const firing = p.muzzleFlash > 0;
      const pal = HERO_PALETTES[survId || 'alex'] || HERO_PALETTES.alex;

      ctx.save();
      ctx.translate(x, y);
      ctx.scale(p.facing, 1);

      const kickX = sock.meleeSwing ? 0 : -Math.min(7, (p.recoilOffset || 0) * 0.65);
      const kickRot = sock.meleeSwing ? 0 : -Math.min(0.11, (p.recoilOffset || 0) * 0.011);
      const vibY = (sock.vibrate && firing) ? Math.sin(time * 90) * 2.2 : 0;

      // TRUE 165-degree smooth melee swing curve (wind-up HIGH overhead -> blazing cleave down -> recovery!)
      let rot = tilt * 0.3 + Math.sin(time * 3.2) * 0.014 + kickRot;
      let meleeOffX = 0;
      let meleeOffY = 0;
      if (sock.meleeSwing) {
        const sp = p.meleeSwing || 0;
        if (sp > 0) {
          const tNorm = 1 - sp;
          if (tNorm < 0.20) {
            const u = tNorm / 0.20;
            rot = -0.52 - u * 1.40;
            meleeOffX = -8 * u;
            meleeOffY = -28 * u;
          } else if (tNorm < 0.54) {
            const u = (tNorm - 0.20) / 0.34;
            const ease = 1 - Math.pow(1 - u, 3);
            rot = -1.92 + ease * 3.08;
            meleeOffX = -8 + ease * 34;
            meleeOffY = -28 + ease * 38;
          } else {
            const u = (tNorm - 0.54) / 0.46;
            const ease = u * u * (3 - 2 * u);
            rot = 1.16 + (-0.52 - 1.16) * ease;
            meleeOffX = 26 * (1 - ease);
            meleeOffY = 10 * (1 - ease);
          }
        } else {
          rot = -0.52 + Math.sin(time * 3.2) * 0.04;
        }
      } else if (p.reloading) {
        const prog = 1 - (p.reloadTimer / Math.max(0.1, p.reloadTotal));
        rot = -Math.sin(prog * Math.PI) * 0.42;
      }

      const wx = sock.ox + kickX + meleeOffX;
      const wy = sock.oy + vibY + meleeOffY;
      const cosR = Math.cos(rot), sinR = Math.sin(rot);
      const toWorld = (lx, ly) => {
        const sx = lx * sock.scale, sy = ly * sock.scale;
        return [wx + sx * cosR - sy * sinR, wy + sx * sinR + sy * cosR];
      };

      // Hero shoulder sockets aligned precisely with hero_alex / vika / viktor shoulder seams!
      const backShX = 11, backShY = -98;
      const frontShX = -17, frontShY = -96;

      const pumpBack = (sock.pump && firing) ? -7 : 0;
      let frontGrip = toWorld(sock.fx + pumpBack, sock.fy);
      const rearGrip = toWorld(sock.rx, sock.ry);
      if (p.reloading && !sock.meleeSwing) {
        const prog = 1 - (p.reloadTimer / Math.max(0.1, p.reloadTotal));
        const dip = Math.sin(prog * Math.PI);
        frontGrip = [frontGrip[0] - dip * 14, frontGrip[1] + dip * 28];
      }

      // 1. Back / Support Arm (drawn BEHIND weapon)
      if (!sock.oneHand && !sock.dual) {
        drawComicArm(ctx, backShX, backShY, frontGrip[0], frontGrip[1], pal, false, 1);
      } else if (sock.dual) {
        const dWx = wx - 8, dWy = wy - 10;
        drawComicArm(ctx, backShX, backShY, dWx + 4, dWy + 6, pal, false, 1);
        ctx.save();
        ctx.translate(dWx, dWy);
        ctx.rotate(rot - 0.05);
        ctx.scale(sock.scale * 0.92, sock.scale * 0.92);
        this._drawModel(ctx, id, time, firing, p.reloading, 0);
        ctx.restore();
      } else {
        // One-hand pistol: off-hand steadies the grip just like tactical weaver stance!
        drawComicArm(ctx, backShX, backShY, rearGrip[0] + 6, rearGrip[1] + 2, pal, false, 1);
      }

      // 2. High-Detail Authentic Firearm Sprite
      ctx.save();
      ctx.translate(wx, wy);
      ctx.rotate(rot);
      ctx.scale(sock.scale, sock.scale);
      this._drawModel(ctx, id, time, firing, p.reloading, p.reloadTimer / Math.max(0.1, p.reloadTotal));
      ctx.restore();

      // 3. Front Trigger/Grip Arm (drawn OVER weapon grip!)
      drawComicArm(ctx, frontShX, frontShY, rearGrip[0], rearGrip[1], pal, true, sock.meleeSwing && (p.meleeSwing || 0) > 0.5 ? -0.6 : 1);

      ctx.restore();
    },

    _drawModel(ctx, id, time, firing, reloading, relFrac) {
      const magDrop = reloading ? Math.sin((1 - (relFrac || 0)) * Math.PI) * 16 : 0;
      const slideBack = firing ? -4.5 : 0;

      switch (id) {
        case 'pistol':
          // Authentic Beretta M9 9mm Pistol: angled polymer grip, magazine base, trigger guard, open-top slide & steel barrel!
          shadedBox(ctx, -10, 8 + magDrop, 9, 13, '#64748b', '#334155', '#0f172a', 1.5, 1.8);
          poly(ctx, [[-9, -1], [4, -1], [0, 19], [-12, 18]], '#1e293b', 2.2);
          ctx.fillStyle = '#0f172a'; ctx.fillRect(-8, 3, 7, 11); // checkered grip panel
          ctx.fillStyle = '#94a3b8'; ctx.beginPath(); ctx.arc(-4.5, 8.5, 1.6, 0, Math.PI * 2); ctx.fill();
          triggerGuard(ctx, 2, 0, 12, 8);
          // Lower dustcover frame
          shadedBox(ctx, -10, -3, 39, 5.5, '#64748b', '#334155', '#1e293b', 1.5, 2.0);
          // Hammer + Reciprocating Slide with open ejection cutout
          poly(ctx, [[-12, -9], [-8, -12], [-8, -6]], '#475569', 1.8);
          shadedBox(ctx, -10 + slideBack, -11.5, 38, 9, '#e2e8f0', '#94a3b8', '#475569', 2, 2.2);
          // Rear cocking serrations & dark ejection cutout showing exposed silver barrel
          ctx.fillStyle = '#1e293b';
          for (let s = -8; s <= -1; s += 2.6) ctx.fillRect(s + slideBack, -10, 1.3, 6);
          ctx.fillStyle = '#0f172a'; ctx.fillRect(6 + slideBack, -11.5, 11, 3.5);
          shadedBox(ctx, 28, -9.5, 9, 5, '#f8fafc', '#cbd5e1', '#64748b', 1, 1.8); // extended M9 barrel
          ctx.fillStyle = '#ef4444'; ctx.fillRect(25 + slideBack, -13.5, 3, 2.5); // front sight dot
          break;

        case 'deagle':
          // UNMISTAKABLE Real IMI Desert Eagle .50 AE: Massive triangular brushed-chrome barrel, heavy angled slide,
          // exposed breech, external hammer, squared trigger guard, ergonomic black rubberized Hogue grip — ZERO sci-fi stripes!
          shadedBox(ctx, -10, 10 + magDrop, 10, 14, '#94a3b8', '#475569', '#1e293b', 1, 1.8);
          poly(ctx, [[-11, 0], [5, 0], [0, 22], [-15, 20]], '#111827', 2.4); // chunky .50 black rubber grip
          // Finger grooves on front strap of Hogue grip
          ctx.strokeStyle = '#334155'; ctx.lineWidth = 1.6;
          for (let fg = 0; fg < 3; fg++) { ctx.beginPath(); ctx.moveTo(-10, 5 + fg * 4.5); ctx.lineTo(-1, 5 + fg * 4.5); ctx.stroke(); }
          triggerGuard(ctx, 3, 0, 14, 9);
          // Lower stainless receiver frame & underlug
          shadedBox(ctx, -12, -3, 46, 5.5, '#cbd5e1', '#64748b', '#334155', 1.5, 2.0);
          // External spurred hammer
          poly(ctx, [[-15, -10], [-10, -14], [-10, -6]], '#64748b', 2.0);
          // Iconic Desert Eagle heavy brushed-chrome barrel & angled polygonal snout!
          poly(ctx, [[-12 + slideBack, -14], [18 + slideBack, -14], [18 + slideBack, -2], [-12 + slideBack, -2]], '#e2e8f0', 2.3);
          // Fixed triangular chrome barrel extending forward from slide!
          const dg = ctx.createLinearGradient(0, -14, 0, 0);
          dg.addColorStop(0, '#ffffff'); dg.addColorStop(0.45, '#cbd5e1'); dg.addColorStop(1, '#475569');
          ctx.beginPath();
          ctx.moveTo(16, -14); ctx.lineTo(50, -14); ctx.lineTo(53, -8); ctx.lineTo(48, -2); ctx.lineTo(16, -2);
          ctx.closePath();
          ctx.fillStyle = dg; ctx.fill();
          ctx.strokeStyle = '#090b10'; ctx.lineWidth = 2.4; ctx.stroke();
          // Longitudinal barrel flute shadow + top Weaver rail slots + dark breech port + rear serrations
          ctx.fillStyle = '#475569'; ctx.fillRect(20, -9.5, 27, 2.8);
          ctx.fillStyle = '#0f172a'; ctx.fillRect(9 + slideBack, -13.5, 8, 4.5); // open ejection port
          for (let s = -10; s <= -2; s += 2.6) { ctx.fillStyle = '#334155'; ctx.fillRect(s + slideBack, -12.5, 1.4, 8.5); }
          // Bold dark combat front & rear sights
          ctx.fillStyle = '#090b10';
          ctx.fillRect(43, -17, 5, 3.5);
          ctx.fillRect(-10 + slideBack, -17, 4.5, 3.5);
          break;

        case 'uzi':
          shadedBox(ctx, 1, 5 + magDrop, 9.5, 22, '#475569', '#1e293b', '#0f172a', 1.5, 2.2);
          poly(ctx, [[-1, 2], [11, 2], [10, 16], [0, 16]], '#111827', 2);
          triggerGuard(ctx, 10, 2, 10, 7);
          // Wire folding stock folded along rear
          poly(ctx, [[-21, -7], [-10, -7], [-10, 3], [-21, 1]], '#334155', 2);
          shadedBox(ctx, -11, -12, 39, 15, '#64748b', '#334155', '#1e293b', 2, 2.3);
          ctx.fillStyle = '#0f172a'; ctx.fillRect(4, -10.5, 9, 4); // ejection port
          shadedBox(ctx, 28, -9.5, 17, 6.5, '#475569', '#1e293b', '#090b10', 1.2, 2);
          ctx.fillStyle = '#cbd5e1'; ctx.fillRect(26, -11, 4, 9.5); // barrel nut
          ctx.fillStyle = '#090b10'; ctx.fillRect(21, -15, 3, 3.5); ctx.fillRect(-7, -15, 3, 3.5);
          break;

        case 'doublebarrel':
          // Gritty Sawed-Off Coach Gun with walnut wood-grain stock, brass receiver hinge & side-by-side steel barrels!
          poly(ctx, [[-28, 3], [-6, -7], [-4, 6], [-22, 18]], '#7c2d12', 2.4);
          ctx.strokeStyle = '#c2410c'; ctx.lineWidth = 1.6;
          ctx.beginPath(); ctx.moveTo(-23, 8); ctx.lineTo(-9, 1); ctx.moveTo(-19, 13); ctx.lineTo(-8, 6); ctx.stroke();
          triggerGuard(ctx, -6, 3, 14, 7.5);
          shadedBox(ctx, -8, -11, 21, 14, '#cbd5e1', '#64748b', '#334155', 2, 2.3);
          ctx.fillStyle = '#eab308'; ctx.beginPath(); ctx.arc(7, -4, 2.5, 0, Math.PI * 2); ctx.fill();
          // Twin heavy steel barrels + dark muzzle bore rings
          shadedBox(ctx, 13, -12.5, 43, 6.2, '#f8fafc', '#94a3b8', '#475569', 1.2, 2.1);
          shadedBox(ctx, 13, -6.5, 43, 6.2, '#cbd5e1', '#64748b', '#334155', 1.2, 2.1);
          shadedBox(ctx, 15, -1, 22, 7.5, '#b45309', '#7c2d12', '#451a03', 2, 2.1); // wood forend
          ctx.fillStyle = '#facc15'; ctx.beginPath(); ctx.arc(53, -13.5, 1.8, 0, Math.PI * 2); ctx.fill(); // brass bead sight
          break;

        case 'shotgun':
          // Iconic Remington M870 Pump-Action Shotgun with ribbed walnut pump, steel receiver, loading port & tube mag!
          poly(ctx, [[-32, -1], [-5, -9], [-5, 6], [-33, 15]], '#7c2d12', 2.4);
          ctx.strokeStyle = '#b45309'; ctx.lineWidth = 1.6;
          ctx.beginPath(); ctx.moveTo(-27, 4); ctx.lineTo(-9, -2); ctx.moveTo(-24, 9); ctx.lineTo(-9, 3); ctx.stroke();
          triggerGuard(ctx, -4, 3, 13, 7.5);
          shadedBox(ctx, -6, -11, 31, 14, '#64748b', '#334155', '#1e293b', 2, 2.3);
          ctx.fillStyle = '#cbd5e1'; ctx.fillRect(6, -9, 12, 4.5); // ejection bolt
          shadedBox(ctx, 25, -11, 48, 6.5, '#f8fafc', '#cbd5e1', '#475569', 1.2, 2.2); // barrel
          shadedBox(ctx, 25, -4, 41, 5.5, '#475569', '#1e293b', '#0f172a', 1.2, 2.0); // tubular mag
          ctx.fillStyle = '#334155'; ctx.fillRect(58, -11.5, 4, 13.5); // barrel clamp
          const pOff = firing ? -7.5 : 0;
          shadedBox(ctx, 29 + pOff, -3.5, 24, 10, '#d97706', '#9a3412', '#5c2008', 2.5, 2.2);
          for (let g = 0; g < 5; g++) { ctx.fillStyle = '#451a03'; ctx.fillRect(32 + pOff + g * 4.2, -1.5, 1.8, 6); }
          break;

        case 'mp5':
          shadedBox(ctx, -26, -7.5, 19, 6.5, '#475569', '#1e293b', '#0f172a', 1.5, 2);
          ctx.fillStyle = '#090b10'; ctx.fillRect(-27, -10, 4, 13); // rubber buttpad
          poly(ctx, [[-4, 3], [6, 3], [2, 18], [-7, 17]], '#111827', 2.2);
          triggerGuard(ctx, 5, 3, 10, 7);
          poly(ctx, [[15, 4 + magDrop], [23, 4 + magDrop], [30, 24 + magDrop], [21, 26 + magDrop]], '#1e293b', 2.2);
          shadedBox(ctx, -7, -12, 43, 15, '#475569', '#1f2937', '#0f172a', 2.5, 2.3);
          shadedBox(ctx, 3, -19, 19, 7, '#334155', '#1e293b', '#090b10', 2, 2); // holographic red-dot
          ctx.fillStyle = '#38bdf8'; ctx.fillRect(19, -17.5, 3, 4);
          shadedBox(ctx, 36, -10.5, 27, 10, '#334155', '#111827', '#090b10', 3, 2.3); // matte SD suppressor
          for (let v = 0; v < 4; v++) { ctx.fillStyle = '#475569'; ctx.fillRect(40 + v * 5, -8.5, 2, 6); }
          break;

        case 'katana':
          shadedBox(ctx, -24, -4.5, 30, 9, '#991b1b', '#5c0a0a', '#2b0505', 2, 2.2);
          ctx.fillStyle = '#fef08a';
          for (let d = -20; d <= 0; d += 5.5) {
            ctx.beginPath(); ctx.moveTo(d, 0); ctx.lineTo(d + 2.4, -3.5); ctx.lineTo(d + 4.8, 0); ctx.lineTo(d + 2.4, 3.5); ctx.closePath(); ctx.fill();
          }
          shadedBox(ctx, 6, -15, 6.5, 30, '#fef08a', '#eab308', '#854d0e', 2.5, 2.3);
          const kg = ctx.createLinearGradient(12, -13, 12, 5);
          kg.addColorStop(0, '#ffffff'); kg.addColorStop(0.55, '#cbd5e1'); kg.addColorStop(1, '#64748b');
          ctx.beginPath();
          ctx.moveTo(12, -6); ctx.quadraticCurveTo(52, -9.5, 88, -16); ctx.lineTo(96, -6); ctx.quadraticCurveTo(55, 4.5, 12, 4.5);
          ctx.closePath();
          ctx.fillStyle = kg; ctx.fill();
          ctx.strokeStyle = '#090b10'; ctx.lineWidth = 2.6; ctx.stroke();
          ctx.strokeStyle = '#ef4444'; ctx.lineWidth = 2.8;
          ctx.beginPath(); ctx.moveTo(15, 2.2); ctx.quadraticCurveTo(54, 2, 92, -6); ctx.stroke();
          break;

        case 'ak47':
          // Iconic Kalashnikov AK-47: wooden buttstock, angled grip, curved banana mag, ribbed dustcover, gas tube & front sight post!
          poly(ctx, [[-32, -1], [-5, -9], [-5, 5], [-31, 14]], '#7c2d12', 2.4);
          ctx.strokeStyle = '#b45309'; ctx.lineWidth = 1.6;
          ctx.beginPath(); ctx.moveTo(-28, 5); ctx.lineTo(-9, -1); ctx.stroke();
          poly(ctx, [[-4, 3], [5, 3], [2, 17], [-7, 16]], '#5c2008', 2.2);
          triggerGuard(ctx, 4, 3, 10, 7);
          poly(ctx, [[15, 4 + magDrop], [26, 4 + magDrop], [35, 26 + magDrop], [24, 28 + magDrop]], '#92400e', 2.3);
          shadedBox(ctx, -6, -11.5, 42, 14.5, '#64748b', '#334155', '#111827', 2, 2.3);
          ctx.fillStyle = '#94a3b8'; ctx.fillRect(10, -8.5, 14, 3.5); // charging handle
          shadedBox(ctx, 36, -10.5, 19, 11.5, '#d97706', '#9a3412', '#5c2008', 2, 2.2); // wooden handguard
          shadedBox(ctx, 41, -13.5, 16, 4, '#475569', '#1e293b', '#090b10', 1, 1.8); // upper gas tube
          shadedBox(ctx, 55, -8, 21, 5.5, '#94a3b8', '#475569', '#1e293b', 1.2, 2.1); // barrel + slant brake
          poly(ctx, [[67, -8], [71, -16], [73, -8]], '#1e293b', 2.0); // iconic AK front sight tower
          break;

        case 'spas12':
          // Iconic Franchi SPAS-12: folding hook stock over top, perforated heat-shield, 12-ga shell saddle & chunky forend!
          ctx.strokeStyle = '#090b10'; ctx.lineWidth = 5.5;
          ctx.beginPath(); ctx.moveTo(-28, -11); ctx.lineTo(-4, -11); ctx.moveTo(-28, -11); ctx.lineTo(-28, 10); ctx.lineTo(-20, 10); ctx.stroke();
          ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 2.5;
          ctx.beginPath(); ctx.moveTo(-28, -11); ctx.lineTo(-4, -11); ctx.moveTo(-28, -11); ctx.lineTo(-28, 10); ctx.lineTo(-20, 10); ctx.stroke();
          poly(ctx, [[-5, 3], [6, 3], [2, 18], [-8, 17]], '#111827', 2.2);
          triggerGuard(ctx, 5, 3, 11, 7);
          shadedBox(ctx, -7, -12, 74, 14, '#64748b', '#1e293b', '#090b10', 2, 2.3);
          ctx.fillStyle = '#090b10';
          for (let h = 28; h <= 58; h += 6.5) { ctx.beginPath(); ctx.arc(h, -7.5, 2.0, 0, Math.PI * 2); ctx.fill(); }
          for (let sh = 0; sh < 4; sh++) {
            ctx.fillStyle = '#dc2626'; ctx.fillRect(1 + sh * 4.5, -7.5, 3.6, 7.5);
            ctx.fillStyle = '#facc15'; ctx.fillRect(1 + sh * 4.5, -7.5, 3.6, 2.2);
          }
          shadedBox(ctx, 25 - (firing ? 5 : 0), 1, 27, 8.5, '#475569', '#1f2937', '#090b10', 2, 2.2);
          break;

        case 'chainsaw':
          // HEAVY-DUTY INDUSTRIAL APOCALYPSE RIPPER CHAINSAW!
          // Rear trigger handle + hand guard
          ctx.strokeStyle = '#090b10'; ctx.lineWidth = 6.5;
          ctx.beginPath(); ctx.moveTo(-26, -6); ctx.lineTo(-34, -6); ctx.lineTo(-34, 12); ctx.lineTo(-16, 12); ctx.stroke();
          ctx.strokeStyle = '#334155'; ctx.lineWidth = 3.2;
          ctx.beginPath(); ctx.moveTo(-26, -6); ctx.lineTo(-34, -6); ctx.lineTo(-34, 12); ctx.lineTo(-16, 12); ctx.stroke();
          // Sculpted orange & charcoal engine cowling with angled louver cooling vents!
          poly(ctx, [[-24, -14], [14, -16], [22, -6], [22, 13], [-24, 13]], '#ea580c', 2.6);
          poly(ctx, [[-22, -13], [12, -14], [18, -7], [-22, -7]], '#fb923c', 1.4); // top cowling cel highlight
          shadedBox(ctx, -20, 4, 38, 9, '#475569', '#1e293b', '#090b10', 2, 2.0); // lower crankcase
          // Circular black recoil starter housing + pull-cord T-handle!
          ctx.fillStyle = '#1e293b'; ctx.strokeStyle = '#090b10'; ctx.lineWidth = 2.2;
          ctx.beginPath(); ctx.arc(-6, -2, 8.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#475569';
          for (let lv = -5; lv <= 5; lv += 3.2) ctx.fillRect(-12, -2 + lv, 12, 1.5);
          shadedBox(ctx, -26, -11, 7, 3.5, '#fef08a', '#facc15', '#a16207', 1, 1.5); // yellow starter pull-handle
          // Metallic exhaust muffler + chain-brake guard
          shadedBox(ctx, 10, -10, 10, 12, '#64748b', '#334155', '#0f172a', 2, 2);
          // Curved tubular aluminum front wrap-around handlebar!
          ctx.strokeStyle = '#090b10'; ctx.lineWidth = 7;
          ctx.beginPath(); ctx.moveTo(-5, -14); ctx.quadraticCurveTo(-5, -26, 6, -26); ctx.quadraticCurveTo(17, -26, 17, -14); ctx.stroke();
          ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 3.4;
          ctx.beginPath(); ctx.moveTo(-5, -14); ctx.quadraticCurveTo(-5, -26, 6, -26); ctx.quadraticCurveTo(17, -26, 17, -14); ctx.stroke();
          // Spiked steel bumper bucking-dogs at bar base!
          poly(ctx, [[21, -8], [27, -5], [21, -1], [27, 2], [21, 6]], '#94a3b8', 1.8);
          // Long tapered steel guide bar with riveted nose sprocket & blood streaks!
          const bg = ctx.createLinearGradient(22, -10, 22, 10);
          bg.addColorStop(0, '#f8fafc'); bg.addColorStop(0.5, '#94a3b8'); bg.addColorStop(1, '#475569');
          ctx.beginPath();
          ctx.moveTo(22, -10); ctx.lineTo(68, -7.5); ctx.arc(68, 0, 7.5, -Math.PI * 0.5, Math.PI * 0.5); ctx.lineTo(22, 10);
          ctx.closePath();
          ctx.fillStyle = bg; ctx.fill();
          ctx.strokeStyle = '#090b10'; ctx.lineWidth = 2.6; ctx.stroke();
          // Blood-spattered centerline groove + nose sprocket rivets
          ctx.fillStyle = '#dc2626'; ctx.fillRect(28, -2.5, 36, 5);
          ctx.fillStyle = '#334155'; ctx.beginPath(); ctx.arc(68, 0, 3.8, 0, Math.PI * 2); ctx.fill();
          // Spinning angled sharp cutter teeth racing around the bar!
          const shift = Math.floor(time * (firing ? 68 : 18)) % 6;
          ctx.fillStyle = '#f8fafc'; ctx.strokeStyle = '#090b10'; ctx.lineWidth = 1.6;
          for (let tx = 23 + shift; tx < 68; tx += 6) {
            poly(ctx, [[tx, -9.5], [tx + 2.5, -14], [tx + 5, -9.5]], '#e2e8f0', 1.5);
            poly(ctx, [[tx, 9.5], [tx + 2.5, 14], [tx + 5, 9.5]], '#e2e8f0', 1.5);
          }
          break;

        case 'm4laser':
          shadedBox(ctx, -28, -9, 21, 13, '#475569', '#1e293b', '#090b10', 2, 2.2);
          poly(ctx, [[-4, 3], [6, 3], [2, 18], [-7, 17]], '#111827', 2.2);
          triggerGuard(ctx, 5, 3, 10, 7);
          poly(ctx, [[15, 4 + magDrop], [25, 4 + magDrop], [30, 23 + magDrop], [20, 24 + magDrop]], '#334155', 2.2);
          shadedBox(ctx, -7, -12, 48, 15, '#475569', '#1f2937', '#0f172a', 2, 2.3);
          // Picatinny top rail teeth
          ctx.fillStyle = '#94a3b8';
          for (let pr = -4; pr <= 36; pr += 5) ctx.fillRect(pr, -13.5, 3, 2);
          shadedBox(ctx, 4, -22, 24, 9.5, '#334155', '#111827', '#090b10', 2.5, 2.0); // ACOG optic
          ctx.fillStyle = '#4ade80'; ctx.fillRect(24, -19.5, 3.5, 4.5);
          shadedBox(ctx, 41, -9.5, 27, 6.5, '#cbd5e1', '#64748b', '#334155', 1.2, 2.1); // barrel + flash hider
          shadedBox(ctx, 41, -1.5, 15, 5.5, '#eab308', '#a16207', '#713f12', 1.5, 1.8); // PEQ laser module
          ctx.fillStyle = '#ef4444'; ctx.fillRect(53, -0.5, 3.5, 3.5);
          break;

        case 'crossbow':
          poly(ctx, [[-28, 0], [-3, -9], [46, -9], [46, 3], [-4, 4], [-27, 14]], '#7c2d12', 2.4);
          triggerGuard(ctx, -2, 3, 12, 7);
          shadedBox(ctx, 2, -13, 28, 6, '#64748b', '#334155', '#1e293b', 2, 2);
          ctx.strokeStyle = '#090b10'; ctx.lineWidth = 8;
          ctx.beginPath(); ctx.moveTo(41, -26); ctx.quadraticCurveTo(58, -4, 41, 18); ctx.stroke();
          ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 4;
          ctx.beginPath(); ctx.moveTo(41, -26); ctx.quadraticCurveTo(58, -4, 41, 18); ctx.stroke();
          ctx.strokeStyle = '#facc15'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(41, -24); ctx.lineTo(14, -5); ctx.lineTo(41, 16); ctx.stroke();
          if (!reloading) {
            ctx.strokeStyle = '#f8fafc'; ctx.lineWidth = 3.2;
            ctx.beginPath(); ctx.moveTo(14, -5); ctx.lineTo(66, -5); ctx.stroke();
            poly(ctx, [[58, -10], [74, -5], [58, 0]], '#f97316', 2);
          }
          break;

        case 'flamer':
          shadedBox(ctx, -28, -9, 18, 12, '#475569', '#1e293b', '#0f172a', 2, 2.1);
          poly(ctx, [[-8, 3], [2, 3], [-2, 18], [-11, 17]], '#111827', 2.2);
          triggerGuard(ctx, 1, 3, 10, 7);
          shadedBox(ctx, 3, 4, 34, 15, '#f87171', '#dc2626', '#7f1d1d', 6, 2.2);
          shadedBox(ctx, 8, 9, 24, 4.5, '#fef08a', '#facc15', '#b45309', 1.5, 1.6);
          shadedBox(ctx, -12, -13, 58, 15, '#94a3b8', '#475569', '#1e293b', 2.5, 2.3);
          shadedBox(ctx, 46, -11, 20, 11, '#e2e8f0', '#64748b', '#334155', 2, 2.2);
          ctx.fillStyle = '#f97316';
          ctx.beginPath(); ctx.arc(70, -3 + Math.sin(time * 24) * 1.8, 7, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#fef08a';
          ctx.beginPath(); ctx.arc(70, -3, 3.6, 0, Math.PI * 2); ctx.fill();
          break;

        case 'scar':
          shadedBox(ctx, -30, -9, 25, 15, '#fde68a', '#c29b59', '#785a28', 2, 2.2);
          poly(ctx, [[-4, 4], [6, 4], [2, 19], [-7, 18]], '#111827', 2.2);
          triggerGuard(ctx, 5, 4, 10, 7);
          shadedBox(ctx, 15, 4 + magDrop, 12, 19, '#64748b', '#334155', '#0f172a', 1.5, 2.1);
          shadedBox(ctx, -6, -12, 54, 16, '#fef3c7', '#d4a359', '#855d24', 2.2, 2.3);
          shadedBox(ctx, 8, -22, 24, 10, '#475569', '#1e293b', '#090b10', 2.2, 2);
          ctx.fillStyle = '#ef4444'; ctx.fillRect(27, -19, 4, 4);
          shadedBox(ctx, 48, -9, 25, 6.2, '#94a3b8', '#475569', '#1e293b', 1.2, 2.1);
          break;

        case 'cryo':
          shadedBox(ctx, -28, -9, 16, 14, '#475569', '#1e293b', '#0f172a', 2, 2.1);
          poly(ctx, [[-6, 6], [4, 6], [0, 21], [-10, 20]], '#111827', 2.2);
          triggerGuard(ctx, 3, 6, 10, 7);
          poly(ctx, [[22, 6], [32, 6], [29, 17], [20, 17]], '#334155', 2);
          shadedBox(ctx, -14, -13, 50, 21, '#3b82f6', '#1e3a8a', '#0f172a', 4, 2.3);
          shadedBox(ctx, 2, -20, 20, 7, '#64748b', '#1e293b', '#090b10', 2, 2);
          ctx.fillStyle = '#38bdf8'; ctx.fillRect(17, -18, 4, 3.5);
          shadedBox(ctx, -4, -9, 32, 13, '#e0f2fe', '#38bdf8', '#0284c7', 5, 2);
          ctx.fillStyle = '#ffffff'; ctx.fillRect(2, -6, 20, 3.5);
          shadedBox(ctx, 36, -11, 28, 16, '#f8fafc', '#94a3b8', '#475569', 3, 2.2);
          for (let cv = 0; cv < 3; cv++) { ctx.fillStyle = '#0284c7'; ctx.fillRect(41 + cv * 7, -8, 3.5, 10); }
          ctx.fillStyle = '#38bdf8';
          ctx.beginPath(); ctx.arc(68, -3, 8.5 + Math.sin(time * 10) * 1.5, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.beginPath(); ctx.arc(68, -3, 4.2, 0, Math.PI * 2); ctx.fill();
          break;

        case 'sniper':
          // Iconic Barrett M82 .50 Cal Anti-Materiel Rifle: monopod stock, huge fluted barrel, dual-chamber arrowhead muzzle brake & scope!
          shadedBox(ctx, -32, -9, 28, 15, '#94a3b8', '#475569', '#1e293b', 2, 2.2);
          poly(ctx, [[-4, 3], [5, 3], [1, 18], [-7, 17]], '#111827', 2.2);
          triggerGuard(ctx, 4, 3, 10, 7);
          shadedBox(ctx, 14, 3 + magDrop, 15, 16, '#334155', '#1e293b', '#090b10', 1.5, 2.1);
          shadedBox(ctx, -4, -12, 43, 15, '#94a3b8', '#475569', '#1e293b', 2, 2.3);
          shadedBox(ctx, 0, -23, 36, 9.5, '#475569', '#111827', '#090b10', 3, 2.1); // sniper optic
          ctx.fillStyle = '#38bdf8'; ctx.fillRect(32, -21, 4, 5.5);
          shadedBox(ctx, 39, -9.5, 44, 6.2, '#e2e8f0', '#64748b', '#334155', 1.2, 2.1);
          poly(ctx, [[80, -14], [93, -10], [93, -2], [80, 1]], '#334155', 2.2); // iconic arrowhead muzzle brake!
          ctx.fillStyle = '#090b10'; ctx.fillRect(83, -10, 3, 7); ctx.fillRect(88, -9, 3, 5);
          break;

        case 'lightsaber':
          shadedBox(ctx, -24, -6, 31, 12, '#cbd5e1', '#475569', '#0f172a', 3, 2.3);
          for (let g = -20; g <= -4; g += 5) { ctx.fillStyle = '#090b10'; ctx.fillRect(g, -5, 2.8, 10); }
          shadedBox(ctx, 7, -11, 8, 22, '#f8fafc', '#64748b', '#1e293b', 2.5, 2.3);
          ctx.fillStyle = '#ef4444'; ctx.beginPath(); ctx.arc(0, 0, 2.5, 0, Math.PI * 2); ctx.fill();
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.fillStyle = 'rgba(56, 189, 248, ' + (0.55 + Math.sin(time * 28) * 0.14) + ')';
          rrect(ctx, 13, -12, 90, 24, 12); ctx.fill();
          ctx.restore();
          rrect(ctx, 15, -7, 82, 14, 7);
          ctx.fillStyle = '#38bdf8'; ctx.fill();
          ctx.strokeStyle = '#0284c7'; ctx.lineWidth = 2.4; ctx.stroke();
          rrect(ctx, 17, -3.5, 77, 7, 3.5);
          ctx.fillStyle = '#ffffff'; ctx.fill();
          break;

        case 'grenadelauncher':
          poly(ctx, [[-30, 0], [-4, -9], [-4, 7], [-31, 16]], '#7c2d12', 2.4);
          triggerGuard(ctx, -4, 4, 12, 7.5);
          shadedBox(ctx, -5, -13, 58, 19, '#94a3b8', '#334155', '#0f172a', 3, 2.4);
          shadedBox(ctx, 14, 1, 24, 7, '#fef08a', '#facc15', '#b45309', 2, 2);
          ctx.fillStyle = '#f59e0b'; ctx.strokeStyle = '#090b10'; ctx.lineWidth = 2.4;
          ctx.beginPath(); ctx.arc(54, -3.5, 9, -Math.PI * 0.5, Math.PI * 0.5); ctx.closePath(); ctx.fill(); ctx.stroke();
          break;

        case 'tesla':
          shadedBox(ctx, -28, -9, 16, 13, '#475569', '#1e293b', '#0f172a', 2, 2.1);
          poly(ctx, [[-6, 6], [4, 6], [0, 21], [-10, 20]], '#111827', 2.2);
          triggerGuard(ctx, 3, 6, 10, 7);
          shadedBox(ctx, 10, 6 + magDrop, 14, 12, '#fde047', '#ca8a04', '#713f12', 2, 2);
          shadedBox(ctx, -14, -12, 40, 20, '#64748b', '#1e293b', '#0f172a', 4, 2.3);
          shadedBox(ctx, -8, -6, 26, 5, '#fef08a', '#facc15', '#b45309', 1.5, 1.5);
          shadedBox(ctx, 26, -9, 38, 15, '#334155', '#0f172a', '#090b10', 2, 2.2);
          [32, 45, 58].forEach((cx) => {
            ctx.fillStyle = '#38bdf8'; ctx.strokeStyle = '#090b10'; ctx.lineWidth = 2.4;
            ctx.beginPath(); ctx.ellipse(cx, -1.5, 5, 13.5, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
            ctx.fillStyle = '#ffffff'; ctx.fillRect(cx - 1.5, -10, 3, 6.5);
          });
          ctx.fillStyle = '#e0f2fe';
          ctx.beginPath(); ctx.arc(68, -1.5, 6.5 + Math.sin(time * 22) * 2, 0, Math.PI * 2); ctx.fill();
          break;

        case 'm249':
          shadedBox(ctx, -29, -9, 23, 14, '#475569', '#1e293b', '#090b10', 2, 2.2);
          poly(ctx, [[-6, 3], [4, 3], [0, 18], [-9, 17]], '#111827', 2.2);
          shadedBox(ctx, 5, 5 + magDrop, 26, 19, '#65a30d', '#3f6212', '#1a2e05', 3, 2.3);
          for (let bl = 0; bl < 5; bl++) {
            ctx.fillStyle = '#facc15'; ctx.strokeStyle = '#090b10'; ctx.lineWidth = 1.4;
            ctx.fillRect(9 + bl * 4, -2 + bl * 2, 3.2, 8); ctx.strokeRect(9 + bl * 4, -2 + bl * 2, 3.2, 8);
          }
          shadedBox(ctx, -7, -13, 52, 16, '#64748b', '#334155', '#0f172a', 2.5, 2.3);
          shadedBox(ctx, 45, -10, 29, 7.5, '#cbd5e1', '#64748b', '#1e293b', 1.5, 2.2);
          ctx.fillStyle = '#ef4444'; ctx.fillRect(10, -16.5, 16, 4);
          break;

        case 'minigun':
          shadedBox(ctx, -18, -15, 36, 30, '#64748b', '#1e293b', '#0f172a', 4, 2.4);
          shadedBox(ctx, -8, 11, 26, 16, '#65a30d', '#3f6212', '#1a2e05', 3, 2.2);
          ctx.strokeStyle = '#090b10'; ctx.lineWidth = 6.5;
          ctx.beginPath(); ctx.moveTo(-4, -15); ctx.lineTo(-4, -24); ctx.lineTo(14, -24); ctx.lineTo(14, -15); ctx.stroke();
          ctx.strokeStyle = '#64748b'; ctx.lineWidth = 3;
          ctx.beginPath(); ctx.moveTo(-4, -15); ctx.lineTo(-4, -24); ctx.lineTo(14, -24); ctx.lineTo(14, -15); ctx.stroke();
          const spinOff = firing ? (Math.sin(time * 75) * 2.2) : 0;
          shadedBox(ctx, 18, -12 + spinOff, 52, 6, '#e2e8f0', '#64748b', '#334155', 1.5, 2);
          shadedBox(ctx, 18, -3 - spinOff, 52, 6, '#ffffff', '#94a3b8', '#475569', 1.5, 2);
          shadedBox(ctx, 18, 6 + spinOff, 52, 6, '#e2e8f0', '#64748b', '#334155', 1.5, 2);
          shadedBox(ctx, 44, -14, 11, 28, '#fef08a', '#eab308', '#a16207', 2, 2.2);
          break;

        case 'rpg':
          shadedBox(ctx, -30, -10, 82, 18, '#84cc16', '#4d7c0f', '#1a2e05', 3, 2.4);
          shadedBox(ctx, 10, -10, 9, 18, '#fef08a', '#facc15', '#b45309', 1, 1.8);
          shadedBox(ctx, -35, -13, 10, 24, '#64748b', '#334155', '#0f172a', 2, 2.2);
          poly(ctx, [[12, 8], [21, 8], [18, 22], [10, 21]], '#1c1917', 2.2);
          if (!reloading) {
            poly(ctx, [[52, -15], [82, -1], [52, 13]], '#dc2626', 2.8);
            ctx.fillStyle = '#fca5a5'; ctx.fillRect(56, -7, 13, 3.5);
          }
          break;

        case 'plasma':
          shadedBox(ctx, -28, -9, 16, 15, '#4c1d95', '#2e1065', '#0f172a', 2, 2.1);
          poly(ctx, [[-6, 7], [4, 7], [0, 22], [-10, 21]], '#111827', 2.2);
          triggerGuard(ctx, 3, 7, 10, 7);
          poly(ctx, [[22, 7], [32, 7], [28, 18], [19, 18]], '#334155', 2);
          shadedBox(ctx, -14, -14, 50, 23, '#a855f7', '#581c87', '#2e1065', 4, 2.3);
          shadedBox(ctx, 4, -22, 22, 8, '#334155', '#1e293b', '#090b10', 2, 2);
          ctx.fillStyle = '#f97316'; ctx.fillRect(21, -20, 4, 4);
          shadedBox(ctx, -4, -9, 32, 13, '#fef08a', '#f97316', '#c2410c', 5, 2);
          ctx.fillStyle = '#ffffff'; ctx.fillRect(2, -5.5, 20, 4);
          shadedBox(ctx, 36, -11, 28, 18, '#c084fc', '#6b21a8', '#3b0764', 3, 2.3);
          ctx.fillStyle = '#fb923c';
          ctx.beginPath(); ctx.arc(67, -2, 9 + Math.sin(time * 16) * 2, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.beginPath(); ctx.arc(67, -2, 4.5, 0, Math.PI * 2); ctx.fill();
          break;

        case 'railgun':
          shadedBox(ctx, -32, -9, 18, 15, '#475569', '#1e293b', '#020617', 2, 2.2);
          poly(ctx, [[-8, 8], [3, 8], [-1, 23], [-12, 22]], '#111827', 2.2);
          triggerGuard(ctx, 2, 8, 10, 7);
          poly(ctx, [[22, 10], [34, 10], [30, 21], [19, 21]], '#334155', 2);
          shadedBox(ctx, -18, -14, 42, 24, '#334155', '#0f172a', '#020617', 4, 2.4);
          shadedBox(ctx, -6, -24, 28, 10, '#475569', '#1e293b', '#090b10', 2.5, 2.1);
          ctx.fillStyle = '#38bdf8'; ctx.fillRect(17, -21, 4.5, 5);
          shadedBox(ctx, -10, -9, 24, 12, '#bae6fd', '#0284c7', '#0c4a6e', 3, 2);
          shadedBox(ctx, 24, -15, 62, 9, '#ffffff', '#cbd5e1', '#475569', 2, 2.2);
          shadedBox(ctx, 24, 5, 62, 9, '#ffffff', '#cbd5e1', '#475569', 2, 2.2);
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.fillStyle = 'rgba(56, 189, 248, ' + (0.78 + Math.sin(time * 24) * 0.2) + ')';
          ctx.fillRect(24, -6, 65, 11);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(24, -2.5, 67, 4);
          ctx.restore();
          shadedBox(ctx, 38, -17, 8, 32, '#7dd3fc', '#0284c7', '#0369a1', 2, 2.1);
          shadedBox(ctx, 62, -17, 8, 32, '#7dd3fc', '#0284c7', '#0369a1', 2, 2.1);
          break;
      }
    }
  };

  global.WeaponsArt = WeaponsArt;
})(window);
