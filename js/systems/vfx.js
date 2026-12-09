(function (global) {
  'use strict';

  // Physical VFX: bullet tracers, bouncing brass shells, glass shards, blood pools,
  // spark showers & crisp non-arcade diegetic cues!
  const VfxSys = {
    particles: [],
    shells: [],
    tracers: [],
    bloodPools: [],
    rings: [],
    cues: [],

    reset() {
      this.particles = [];
      this.shells = [];
      this.tracers = [];
      this.bloodPools = [];
      this.rings = [];
      this.cues = [];
    },

    clearRoomTransients() {
      this.particles = [];
      this.shells = [];
      this.tracers = [];
      this.rings = [];
    },

    addTracer(x0, y0, x1, y1, color, width) {
      this.tracers.push({ x0, y0, x1, y1, color: color || '#fef08a', width: width || 2.1, life: 0.09, maxLife: 0.09 });
    },

    spawnShell(x, y, vx, vy, groundY, scene, isRedShotgun) {
      this.shells.push({
        x, y, vx, vy, groundY, scene,
        rot: Math.random() * 6.28, vrot: (Math.random() - 0.5) * 18,
        bounces: 0, life: 6.5, isRed: !!isRedShotgun
      });
    },

    spawnBlood(x, y, dirX, count, isHeadshot, groundY, scene) {
      const n = count || 10;
      for (let i = 0; i < n; i++) {
        const spd = (isHeadshot ? 140 : 90) + Math.random() * (isHeadshot ? 240 : 140);
        const ang = (Math.random() - 0.5) * (isHeadshot ? 1.5 : 1.1);
        this.particles.push({
          x, y,
          vx: (dirX * Math.cos(ang)) * spd + (Math.random() - 0.5) * 60,
          vy: -40 - Math.random() * (isHeadshot ? 190 : 110),
          g: 560, size: (isHeadshot ? 2.6 : 2.0) + Math.random() * 2.8,
          color: Math.random() < 0.35 ? '#7f1d1d' : '#dc2626',
          life: 0.36 + Math.random() * 0.28, maxLife: 0.64,
          groundY: groundY || 620, scene
        });
      }
      if (scene && groundY) {
        this.bloodPools.push({
          x: x + dirX * (8 + Math.random() * 22),
          y: groundY + 2 + (Math.random() - 0.5) * 8,
          rx: (isHeadshot ? 24 : 15) + Math.random() * 14,
          ry: 5 + Math.random() * 3.5,
          scene, alpha: 0.72
        });
        if (this.bloodPools.length > 48) this.bloodPools.shift();
      }
    },

    spawnGlass(x, y, count, groundY, scene) {
      for (let i = 0; i < (count || 16); i++) {
        this.particles.push({
          x: x + (Math.random() - 0.5) * 28,
          y: y + (Math.random() - 0.5) * 24,
          vx: (Math.random() - 0.5) * 260,
          vy: -60 - Math.random() * 170,
          g: 640, size: 2.2 + Math.random() * 3.4,
          color: Math.random() < 0.5 ? '#e0f2fe' : '#94a3b8',
          shard: true, rot: Math.random() * 6.28, vrot: (Math.random() - 0.5) * 14,
          life: 0.65 + Math.random() * 0.45, maxLife: 1.1,
          groundY: groundY || 620, scene
        });
      }
    },

    spawnSparks(x, y, dirX, count, color, scene) {
      for (let i = 0; i < (count || 9); i++) {
        this.particles.push({
          x, y,
          vx: (dirX || 0) * (60 + Math.random() * 140) + (Math.random() - 0.5) * 180,
          vy: -70 - Math.random() * 170,
          g: 520, size: 1.8 + Math.random() * 2.2,
          color: color || '#fde047',
          glow: true,
          life: 0.22 + Math.random() * 0.24, maxLife: 0.46,
          groundY: 9999, scene
        });
      }
    },

    spawnRing(x, y, maxR, color, scene) {
      this.rings.push({ x, y, r: 6, maxR: maxR || 95, color: color || '#fde047', life: 0.34, maxLife: 0.34, scene });
    },

    addCue(x, y, text, color, scene) {
      let cy = y;
      for (let i = 0; i < this.cues.length; i++) {
        const o = this.cues[i];
        if (o.scene === scene && Math.abs(o.x - x) < 240 && Math.abs(o.y - cy) < 28) cy -= 28;
      }
      this.cues.push({ x, y: cy, text, color: color || '#e2e8f0', life: 1.85, maxLife: 1.85, scene });
    },

    update(dt) {
      for (let i = this.tracers.length - 1; i >= 0; i--) {
        this.tracers[i].life -= dt;
        if (this.tracers[i].life <= 0) this.tracers.splice(i, 1);
      }
      for (let i = this.rings.length - 1; i >= 0; i--) {
        const r = this.rings[i];
        r.life -= dt;
        r.r = r.maxR * (1 - r.life / r.maxLife);
        if (r.life <= 0) this.rings.splice(i, 1);
      }
      for (let i = this.cues.length - 1; i >= 0; i--) {
        const c = this.cues[i];
        c.life -= dt;
        c.y -= 20 * dt;
        if (c.life <= 0) this.cues.splice(i, 1);
      }
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.life -= dt;
        if (p.life <= 0) { this.particles.splice(i, 1); continue; }
        p.vy += p.g * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.rot !== undefined) p.rot += p.vrot * dt;
        if (p.y >= p.groundY) {
          p.y = p.groundY;
          p.vx *= 0.45;
          p.vy = -p.vy * 0.25;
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
            s.vy = -s.vy * 0.38;
            s.vx *= 0.52;
            s.vrot *= 0.55;
            s.bounces++;
            if (s.bounces === 1 && global.AudioSys && global.AudioSys.playShellDrop) {
              global.AudioSys.playShellDrop();
            }
          }
        }
      }
    },

    renderGroundPools(ctx, scene, camL, camR) {
      ctx.save();
      for (let i = 0; i < this.bloodPools.length; i++) {
        const b = this.bloodPools[i];
        if (b.scene !== scene || b.x + b.rx < camL || b.x - b.rx > camR) continue;
        ctx.fillStyle = 'rgba(110, 12, 18, ' + b.alpha.toFixed(2) + ')';
        ctx.beginPath();
        ctx.ellipse(b.x, b.y, b.rx, b.ry, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      for (let i = 0; i < this.shells.length; i++) {
        const s = this.shells[i];
        if (s.scene !== scene || s.x < camL - 20 || s.x > camR + 20) continue;
        ctx.save();
        ctx.globalAlpha = Math.min(1, s.life / 1.0);
        ctx.translate(s.x, s.y);
        ctx.rotate(s.rot);
        ctx.fillStyle = s.isRed ? '#dc2626' : '#facc15';
        ctx.fillRect(-3.5, -1.6, 7, 3.2);
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(1.5, -1.6, 2, 3.2);
        ctx.restore();
      }
      ctx.restore();
    },

    renderOverlay(ctx, scene, camX, viewW) {
      const camL = camX - 80;
      const camR = camX + viewW + 80;
      ctx.save();
      // Tracers
      for (let i = 0; i < this.tracers.length; i++) {
        const tr = this.tracers[i];
        const a = Math.max(0, tr.life / tr.maxLife);
        ctx.strokeStyle = tr.color;
        ctx.globalAlpha = a * 0.92;
        ctx.lineWidth = tr.width;
        ctx.beginPath();
        ctx.moveTo(tr.x0, tr.y0);
        ctx.lineTo(tr.x1, tr.y1);
        ctx.stroke();
      }
      // Rings
      for (let i = 0; i < this.rings.length; i++) {
        const r = this.rings[i];
        if (r.scene && r.scene !== scene) continue;
        ctx.globalAlpha = Math.max(0, (r.life / r.maxLife) * 0.55);
        ctx.strokeStyle = r.color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
        ctx.stroke();
      }
      // Particles
      for (let i = 0; i < this.particles.length; i++) {
        const p = this.particles[i];
        if (p.scene && p.scene !== scene) continue;
        if (p.x < camL || p.x > camR) continue;
        ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
        ctx.fillStyle = p.color;
        if (p.shard) {
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot || 0);
          ctx.beginPath();
          ctx.moveTo(-p.size, -p.size * 0.5);
          ctx.lineTo(p.size, 0);
          ctx.lineTo(0, p.size * 0.8);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        } else {
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      // Crisp minimal survival cues (clamped cleanly inside viewport!)
      ctx.globalAlpha = 1;
      for (let i = 0; i < this.cues.length; i++) {
        const c = this.cues[i];
        if (c.scene && c.scene !== scene) continue;
        const a = Math.min(1, c.life / 0.5);
        ctx.save();
        ctx.globalAlpha = a;
        ctx.font = '700 13px "Segoe UI", system-ui, sans-serif';
        const tw = ctx.measureText(c.text).width + 18;
        const dx = Math.max(camX + tw * 0.5 + 14, Math.min(camX + viewW - tw * 0.5 - 14, c.x));
        ctx.fillStyle = 'rgba(7, 10, 16, 0.84)';
        ctx.strokeStyle = c.color;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect ? ctx.roundRect(dx - tw * 0.5, c.y - 17, tw, 24, 5) : ctx.rect(dx - tw * 0.5, c.y - 17, tw, 24);
        ctx.fill(); ctx.stroke();
        ctx.fillStyle = c.color;
        ctx.textAlign = 'center';
        ctx.fillText(c.text, dx, c.y - 1);
        ctx.restore();
      }
      ctx.restore();
    }
  };

  global.VfxSys = VfxSys;
})(window);
