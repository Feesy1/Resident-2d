(function (global) {
  'use strict';

  // ============================================================================
  // GROUNDED SURVIVAL HORROR VFX
  // - Hand-inked dark-comic blood splatter decals (ZERO flat red ovals!)
  // - Crisp tracer flash, bouncing brass shells, mist blood droplets, sparks
  // - ZERO arcade floating combat popups ("ХЕДШОТ!" / "НОГА ПРОСТРЕЛЕНА" removed!)
  // ============================================================================

  const VfxSys = {
    particles: [],
    shells: [],
    tracers: [],
    slashArcs: [],
    bloodPools: [],
    bloodImgs: [],

    preload() {
      const paths = [
        './assets/slice/blood_splat_0.webp',
        './assets/slice/blood_splat_1.webp',
        './assets/slice/blood_splat_2.webp'
      ];
      return Promise.all(paths.map((src, idx) => new Promise((resolve) => {
        const img = new Image();
        img.onload = () => { this.bloodImgs[idx] = img; resolve(); };
        img.onerror = () => resolve();
        img.src = src + '?v=s7';
      })));
    },

    reset() {
      this.particles = [];
      this.shells = [];
      this.tracers = [];
      this.slashArcs = [];
      this.bloodPools = [];
    },

    addSlashArc(x, y, dir, isFinisher) {
      this.slashArcs.push({
        x, y, dir: dir >= 0 ? 1 : -1,
        isFinisher: !!isFinisher,
        life: 0.19, maxLife: 0.19
      });
    },

    addTracer(x0, y0, x1, y1, color, width) {
      this.tracers.push({ x0, y0, x1, y1, color: color || '#fef08a', width: width || 1.9, life: 0.075, maxLife: 0.075 });
    },

    spawnShell(x, y, vx, vy, groundY) {
      this.shells.push({
        x, y, vx, vy, groundY,
        rot: Math.random() * 6.28, vrot: (Math.random() - 0.5) * 18,
        bounces: 0, life: 9.0
      });
    },

    spawnBlood(x, y, dirX, count, isHeadshot, groundY) {
      const n = count || 10;
      for (let i = 0; i < n; i++) {
        const spd = (isHeadshot ? 160 : 95) + Math.random() * (isHeadshot ? 230 : 135);
        const ang = (Math.random() - 0.5) * (isHeadshot ? 1.4 : 1.0);
        this.particles.push({
          x, y,
          vx: (dirX * Math.cos(ang)) * spd + (Math.random() - 0.5) * 55,
          vy: -35 - Math.random() * (isHeadshot ? 175 : 105),
          g: 580,
          size: (isHeadshot ? 2.4 : 1.8) + Math.random() * 2.5,
          color: Math.random() < 0.45 ? '#5c0c12' : '#991b1b',
          life: 0.34 + Math.random() * 0.28,
          maxLife: 0.62,
          groundY: groundY || 630
        });
      }
      // Subtle directional spray decal on the wet asphalt directly in front of the bullet exit!
      if (groundY && isHeadshot) {
        this.spawnBloodPool(x + dirX * (22 + Math.random() * 26), groundY + 4, 1, 0.72, dirX < 0);
      }
    },

    // Hand-inked growing wet blood pool clipped strictly to the walkable asphalt lane!
    spawnBloodPool(x, groundY, variantIdx, scale, flipX) {
      const wd = global.WorldData;
      const gy = groundY || (wd ? wd.groundY : 630);
      // Clamp Y strictly inside the asphalt lane (never onto curb or hanging off edges!)
      const clampedY = Math.max(gy - 2, Math.min(gy + 16, gy + 2 + (Math.random() - 0.5) * 8));
      const idx = variantIdx !== undefined ? (variantIdx % 3) : Math.floor(Math.random() * 3);
      this.bloodPools.push({
        x: x,
        y: clampedY,
        variant: idx,
        targetW: (92 + Math.random() * 36) * (scale || 1.0),
        grow: 0.28,
        growSpeed: 0.85,
        flipX: !!flipX,
        alpha: 0.86
      });
      if (this.bloodPools.length > 36) this.bloodPools.shift();
    },

    spawnSparks(x, y, dirX, count, color) {
      for (let i = 0; i < (count || 9); i++) {
        this.particles.push({
          x, y,
          vx: (dirX || 0) * (55 + Math.random() * 130) + (Math.random() - 0.5) * 165,
          vy: -65 - Math.random() * 165,
          g: 540,
          size: 1.6 + Math.random() * 2.0,
          color: color || '#fde047',
          life: 0.20 + Math.random() * 0.22,
          maxLife: 0.42,
          groundY: 9999
        });
      }
    },

    update(dt) {
      for (let i = this.tracers.length - 1; i >= 0; i--) {
        this.tracers[i].life -= dt;
        if (this.tracers[i].life <= 0) this.tracers.splice(i, 1);
      }
      for (let i = this.slashArcs.length - 1; i >= 0; i--) {
        this.slashArcs[i].life -= dt;
        if (this.slashArcs[i].life <= 0) this.slashArcs.splice(i, 1);
      }
      for (let i = 0; i < this.bloodPools.length; i++) {
        const b = this.bloodPools[i];
        if (b.grow < 1.0) b.grow = Math.min(1.0, b.grow + dt * b.growSpeed);
      }
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.life -= dt;
        if (p.life <= 0) { this.particles.splice(i, 1); continue; }
        p.vy += p.g * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.y >= p.groundY) {
          p.y = p.groundY;
          p.vx *= 0.42;
          p.vy = -p.vy * 0.22;
        }
      }
      for (let i = this.shells.length - 1; i >= 0; i--) {
        const s = this.shells[i];
        s.life -= dt;
        if (s.life <= 0) { this.shells.splice(i, 1); continue; }
        if (s.bounces < 3) {
          s.vy += 680 * dt;
          s.x += s.vx * dt;
          s.y += s.vy * dt;
          s.rot += s.vrot * dt;
          if (s.y >= s.groundY) {
            s.y = s.groundY;
            s.vy = -s.vy * 0.36;
            s.vx *= 0.50;
            s.vrot *= 0.55;
            s.bounces++;
            if (s.bounces === 1 && global.AudioSys && global.AudioSys.playShellDrop) {
              global.AudioSys.playShellDrop();
            }
          }
        }
      }
    },

    renderGroundPools(ctx, camL, camR) {
      ctx.save();
      for (let i = 0; i < this.bloodPools.length; i++) {
        const b = this.bloodPools[i];
        if (b.x + b.targetW < camL || b.x - b.targetW > camR) continue;
        const img = this.bloodImgs[b.variant] || this.bloodImgs[0];
        const ease = 1 - Math.pow(1 - b.grow, 3);
        const w = b.targetW * ease;
        if (img && img.complete && img.naturalWidth) {
          const h = w * (img.naturalHeight / img.naturalWidth);
          ctx.save();
          ctx.globalAlpha = b.alpha;
          ctx.translate(b.x, b.y);
          if (b.flipX) ctx.scale(-1, 1);
          ctx.drawImage(img, -w * 0.5, -h * 0.48, w, h);
          ctx.restore();
        }
      }
      for (let i = 0; i < this.shells.length; i++) {
        const s = this.shells[i];
        if (s.x < camL - 20 || s.x > camR + 20) continue;
        ctx.save();
        ctx.globalAlpha = Math.min(0.92, s.life / 1.2);
        ctx.translate(s.x, s.y);
        ctx.rotate(s.rot);
        ctx.fillStyle = '#ca8a04';
        ctx.fillRect(-3.0, -1.3, 6.0, 2.6);
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(1.2, -1.3, 1.6, 2.6);
        ctx.restore();
      }
      ctx.restore();
    },

    renderOverlay(ctx, camX, viewW) {
      const camL = camX - 80;
      const camR = camX + viewW + 80;
      ctx.save();
      // Crisp dark-comic tactical knife slash arcs (steel edge + crimson streak on finisher!)
      for (let i = 0; i < this.slashArcs.length; i++) {
        const s = this.slashArcs[i];
        const a = Math.max(0, s.life / s.maxLife);
        const prog = 1 - a;
        ctx.save();
        ctx.translate(s.x, s.y);
        ctx.scale(s.dir, 1);
        const r = s.isFinisher ? 54 : 42;
        const a0 = -1.25 + prog * 0.45;
        const a1 = 0.85 + prog * 0.25;
        ctx.lineCap = 'round';
        ctx.strokeStyle = s.isFinisher
          ? ('rgba(220, 38, 38, ' + (a * 0.86).toFixed(3) + ')')
          : ('rgba(186, 214, 245, ' + (a * 0.65).toFixed(3) + ')');
        ctx.lineWidth = (s.isFinisher ? 11.5 : 7.5) * a;
        ctx.beginPath(); ctx.arc(0, 0, r, a0, a1); ctx.stroke();

        ctx.strokeStyle = 'rgba(248, 250, 252, ' + (a * 0.94).toFixed(3) + ')';
        ctx.lineWidth = (s.isFinisher ? 3.4 : 2.2) * a;
        ctx.beginPath(); ctx.arc(2, 0, r + 2, a0 + 0.14, a1 - 0.10); ctx.stroke();
        ctx.restore();
      }
      // Ejected brass shell casings on wet asphalt
      for (let i = 0; i < this.shells.length; i++) {
        const s = this.shells[i];
        if (s.x < camL - 20 || s.x > camR + 20) continue;
        ctx.save();
        ctx.globalAlpha = Math.min(0.92, s.life / 1.2);
        ctx.translate(s.x, s.y);
        ctx.rotate(s.rot);
        ctx.fillStyle = '#ca8a04';
        ctx.fillRect(-3.0, -1.3, 6.0, 2.6);
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(1.2, -1.3, 1.6, 2.6);
        ctx.restore();
      }
      for (let i = 0; i < this.tracers.length; i++) {
        const tr = this.tracers[i];
        const a = Math.max(0, tr.life / tr.maxLife);
        ctx.strokeStyle = tr.color;
        ctx.globalAlpha = a * 0.85;
        ctx.lineWidth = tr.width;
        ctx.beginPath();
        ctx.moveTo(tr.x0, tr.y0);
        ctx.lineTo(tr.x1, tr.y1);
        ctx.stroke();
      }
      for (let i = 0; i < this.particles.length; i++) {
        const p = this.particles[i];
        if (p.x < camL || p.x > camR) continue;
        ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  };

  global.VfxSys = VfxSys;
})(window);
