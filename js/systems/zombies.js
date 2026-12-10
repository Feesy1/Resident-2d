(function (global) {
  'use strict';

  // ============================================================================
  // SURVIVAL HORROR ZOMBIE AI & EXACT FK HITBOX COMBAT
  // - 4 staged highway encounters + dynamic fence-breach alarm ambush
  // - Human-scaled builds matching Officer Alex
  // - Exact live FK head / torso / legs raycast (zero skipped-floor bugs!)
  // - Zero arcade popups; visceral headshot audio, leg-cripple limp, and heavy
  //   body-thud + growing dark-comic blood splatter upon skeletal collapse!
  // ============================================================================

  const ARCHETYPES = {
    shambler: {
      scale: 0.96, hp: 88, speed: 118, sight: 1.0,
      tint: { torso: [0.52, 0.72, 1.08], legs: [0.64, 0.74, 0.96], skin: [0.90, 0.96, 1.00] }
    },
    runner: {
      scale: 0.91, hp: 64, speed: 172, sight: 1.22,
      tint: { torso: [1.14, 0.48, 0.52], legs: [0.66, 0.60, 0.70], skin: [0.86, 1.04, 0.84] }
    },
    lurker: {
      scale: 0.94, hp: 78, speed: 136, sight: 0.96,
      tint: { torso: [0.54, 0.80, 0.68], legs: [0.58, 0.66, 0.64], skin: [0.86, 0.95, 0.94] }
    },
    armored: {
      scale: 1.03, hp: 145, speed: 100, sight: 1.05,
      tint: { torso: [1.06, 0.94, 0.72], legs: [0.66, 0.72, 0.82], skin: [0.94, 0.90, 0.84] }
    }
  };

  let _nextId = 1;

  const ZombieSys = {
    zombies: [],

    reset() {
      this.zombies = [];
      _nextId = 1;
      const defs = [
        // 1. Patrol Shambler wandering under Flickering Lamp 2 near the roadblock
        { zone: 0, u: 0.67, arch: 'shambler', ai: 'calm',    beh: 'patrol', pMinU: 0.56, pMaxU: 0.80, facing: -1 },
        // 2. Shadow Feeder crouched in dead-lamp darkness beside Crashed Red Sedan!
        { zone: 1, u: 0.16, arch: 'lurker',   ai: 'dormant', beh: 'dormant', facing: -1 },
        // 3. Torn-Breach Stalker backlit by the crimson burning road flare!
        { zone: 1, u: 0.56, arch: 'runner',   ai: 'calm',    beh: 'patrol', pMinU: 0.45, pMaxU: 0.66, facing: -1 },
        // 4. Heavy Quarantine Infected pacing under cold halogen lamp near AЗС 24 exit
        { zone: 1, u: 0.81, arch: 'armored',  ai: 'calm',    beh: 'patrol', pMinU: 0.72, pMaxU: 0.88, facing: -1 }
      ];
      for (let i = 0; i < defs.length; i++) this.spawn(defs[i]);
    },

    spawn(d) {
      const wd = global.WorldData;
      const a = ARCHETYPES[d.arch || 'shambler'] || ARCHETYPES.shambler;
      const x = wd.wx(d.zone || 0, d.u);
      const z = {
        id: _nextId++,
        scene: 'exterior',
        zone: d.zone || 0,
        floor: 0,
        arch: d.arch || 'shambler',
        scaleVar: a.scale,
        tint: a.tint,
        x: x,
        y: wd.groundY,
        facing: d.facing || -1,
        hp: a.hp,
        maxHp: a.hp,
        baseSpeed: a.speed,
        sightMult: a.sight,
        aiState: d.startAggro ? 'aggro' : (d.ai || 'calm'),
        beh: d.beh || 'patrol',
        awareness: d.startAggro ? 1.0 : 0,
        roarT: 0,
        roarPlayed: false,
        pouncePhase: 'none',
        pounceT: 0,
        pounceCd: 1.5,
        attackLunge: 0,
        attackCd: 0,
        flinch: 0,
        hitFlash: 0,
        woundStage: 0,
        crippleTimer: 0,
        patrolDir: d.facing || -1,
        patrolPause: 0,
        patrolMinX: d.pMinU !== undefined ? wd.wx(d.zone || 0, d.pMinU) : undefined,
        patrolMaxX: d.pMaxU !== undefined ? wd.wx(d.zone || 0, d.pMaxU) : undefined,
        phase: Math.random() * 6.28,
        dead: false,
        deadT: 0,
        deadDir: 1,
        _deathThudPlayed: false,
        _isMoving: false,
        _actualSpeed: 0,
        _hitboxes: null,
        _dqs: null
      };
      this.zombies.push(z);
      return z;
    },

    spawnBreachAmbush() {
      // Triggered if player sets off Red Sedan car alarm without cutting battery first!
      const z = this.spawn({ zone: 1, u: 0.495, arch: 'runner', facing: -1, startAggro: true });
      if (global.AudioSys) global.AudioSys.playZombieRoar();
      return z;
    },

    alertBySound(originX, radius, instantAggro) {
      for (let i = 0; i < this.zombies.length; i++) {
        const z = this.zombies[i];
        if (z.dead || z.aiState === 'aggro' || z.aiState === 'roar') continue;
        if (Math.abs(z.x - originX) > radius) continue;
        if (instantAggro || z.aiState === 'dormant') {
          this._triggerRoar(z, originX >= z.x ? 1 : -1);
        } else {
          z.facing = originX >= z.x ? 1 : -1;
          z.awareness = Math.max(z.awareness, 0.55);
        }
      }
    },

    _triggerRoar(z, dirToHero) {
      if (z.dead || z.aiState === 'roar' || z.aiState === 'aggro') return;
      z.aiState = 'roar';
      z.beh = 'patrol';
      z.awareness = 1.0;
      z.roarT = 0;
      z.roarPlayed = false;
      z.facing = dirToHero || z.facing;
      z._isMoving = false;
      z._actualSpeed = 0;
    },

    // Exact 2D Raycast vs Live FK Head (Circle) / Torso (Box) / Legs (Box)!
    raycastHit(x0, y0, dx, dy, maxT) {
      const wd = global.WorldData;
      let best = null;
      let bestT = maxT;

      const rayCircle = (cx, cy, r) => {
        const fx = x0 - cx, fy = y0 - cy;
        const b = 2 * (fx * dx + fy * dy);
        const c = fx * fx + fy * fy - r * r;
        const disc = b * b - 4 * c;
        if (disc < 0) return null;
        const sq = Math.sqrt(disc);
        const t1 = (-b - sq) * 0.5;
        const t2 = (-b + sq) * 0.5;
        if (t1 >= 4) return t1;
        if (t2 >= 4) return t2;
        return null;
      };

      for (let i = 0; i < this.zombies.length; i++) {
        const z = this.zombies[i];
        if (z.dead) continue;

        const sc = wd.getEntityScaleMult() * (z.scaleVar || 1);
        const hb = z._hitboxes || {
          head:  { x: z.x + z.facing * 8 * sc, y: z.y - 114 * sc, r: 25 * sc },
          torso: { x: z.x, y: z.y - 74 * sc, w: 48 * sc, h: 56 * sc },
          legs:  { x: z.x, y: z.y - 32 * sc, w: 48 * sc, h: 52 * sc }
        };

        const tH = rayCircle(hb.head.x, hb.head.y, hb.head.r);
        if (tH !== null && tH < bestT) {
          bestT = tH;
          best = { zombie: z, zone: 'head', t: tH, x: x0 + dx * tH, y: y0 + dy * tH };
          continue;
        }
        const tT = wd._rayBoxT(x0, y0, dx, dy, hb.torso.x - hb.torso.w * 0.5, hb.torso.y - hb.torso.h * 0.5, hb.torso.x + hb.torso.w * 0.5, hb.torso.y + hb.torso.h * 0.5);
        if (tT !== null && tT >= 4 && tT < bestT) {
          bestT = tT;
          best = { zombie: z, zone: 'torso', t: tT, x: x0 + dx * tT, y: y0 + dy * tT };
          continue;
        }
        const tL = wd._rayBoxT(x0, y0, dx, dy, hb.legs.x - hb.legs.w * 0.5, hb.legs.y - hb.legs.h * 0.5, hb.legs.x + hb.legs.w * 0.5, hb.legs.y + hb.legs.h * 0.5);
        if (tL !== null && tL >= 4 && tL < bestT) {
          bestT = tL;
          best = { zombie: z, zone: 'legs', t: tL, x: x0 + dx * tL, y: y0 + dy * tL };
        }
      }
      return best;
    },

    damageZombie(z, baseDmg, zone, dirX, knockback, game) {
      if (!z || z.dead) return;
      const mult = zone === 'head' ? 2.4 : (zone === 'legs' ? 0.65 : 1.0);
      const dmg = Math.round(baseDmg * mult);
      z.hp -= dmg;
      z.hitFlash = 0.08;
      z.flinch = Math.max(z.flinch, zone === 'head' ? 0.78 : 0.44);

      const hpFrac = z.hp / z.maxHp;
      z.woundStage = hpFrac <= 0.42 ? 2 : (hpFrac <= 0.78 ? 1 : 0);

      if (zone === 'legs' && z.hp > 0) {
        z.crippleTimer = 4.2;
      }

      if (knockback) {
        z.x = global.WorldData.resolveEntityX(z.x, z.x + dirX * knockback);
      }

      if (global.AudioSys) global.AudioSys.playBulletHit(zone === 'head');
      if (global.VfxSys) {
        const hy = zone === 'head' ? (z.y - 114) : (zone === 'legs' ? (z.y - 32) : (z.y - 74));
        global.VfxSys.spawnBlood(z.x, hy, dirX, zone === 'head' ? 16 : 9, zone === 'head', z.y);
      }
      if (zone === 'head' && game) {
        game.hitstop = Math.max(game.hitstop, 0.040);
        game.addShake(4.2, 0.11);
      }

      if (z.hp <= 0) {
        z.dead = true;
        z.deadT = 0;
        z.deadDir = dirX || 1;
        z._deathThudPlayed = false;
        z.pouncePhase = 'none';
        if (game) game.kills = (game.kills || 0) + 1;
      } else if (z.aiState !== 'aggro' && z.aiState !== 'roar') {
        this._triggerRoar(z, -dirX);
      }
    },

    update(dt, game) {
      const wd = global.WorldData;
      const p = game.player;
      if (!p) return;

      for (let i = this.zombies.length - 1; i >= 0; i--) {
        const z = this.zombies[i];
        z.y = wd.groundY;

        if (z.hitFlash > 0) z.hitFlash = Math.max(0, z.hitFlash - dt);

        if (z.dead) {
          z.deadT += dt;
          // Trigger heavy body-hit-asphalt thud + growing dark-comic blood puddle on impact!
          if (!z._deathThudPlayed && z.deadT >= 0.52) {
            z._deathThudPlayed = true;
            if (global.AudioSys) global.AudioSys.playBodyThud();
            if (global.VfxSys) {
              global.VfxSys.spawnBloodPool(z.x + (z.deadDir || 1) * 18, z.y + 4, (z.id % 3), 1.08, (z.deadDir || 1) < 0);
            }
          }
          if (z.deadT > 59.0) this.zombies.splice(i, 1);
          continue;
        }

        if (z.flinch > 0) z.flinch = Math.max(0, z.flinch - dt * 3.4);
        if (z.attackLunge > 0) z.attackLunge = Math.max(0, z.attackLunge - dt * 2.1);
        if (z.attackCd > 0) z.attackCd = Math.max(0, z.attackCd - dt);
        if (z.pounceCd > 0) z.pounceCd = Math.max(0, z.pounceCd - dt);
        if (z.crippleTimer > 0) z.crippleTimer = Math.max(0, z.crippleTimer - dt);

        const dx = p.x - z.x;
        const absDx = Math.abs(dx);
        const dirToHero = dx >= 0 ? 1 : -1;
        const hiddenCover = wd.isPlayerInCover(p);
        const heroRunning = Math.abs(p.vx) > 155 && !p.crouching;

        // Check if Officer Alex's aimed flashlight beam hits this zombie!
        let litByFlashlight = false;
        if (p.flashlightOn && absDx < 510) {
          const scZ = wd.getEntityScaleMult();
          const flX = p.x + p.facing * 32 * scZ;
          const flY = p.y - (p.crouching ? 62 : 98) * scZ;
          const toZx = z.x - flX;
          const toZy = (z.y - 98 * scZ) - flY;
          const distZ = Math.hypot(toZx, toZy);
          if (distZ > 10 && distZ < 510) {
            const angToZ = Math.atan2(toZy, toZx);
            let diff = angToZ - p.aimRad;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            if (Math.abs(diff) < 0.34) litByFlashlight = true;
          }
        }

        // 1. DORMANT SHADOW FEEDER (beside Crashed Red Sedan!)
        if (z.aiState === 'dormant') {
          z._isMoving = false;
          if ((absDx < 145 && !p.crouching) || absDx < 84 || (litByFlashlight && absDx < 320)) {
            this._triggerRoar(z, dirToHero);
          }
          continue;
        }

        // 2. CALM PATROL WITH STEALTH COVER & FLASHLIGHT PROVOCATION
        if (z.aiState === 'calm') {
          let detectRate = 0;
          const facingHero = (z.facing * dirToHero) > 0;
          const sightRange = (p.crouching ? 145 : 300) * z.sightMult;
          if (litByFlashlight) {
            detectRate = Math.max(detectRate, 1.75 * z.sightMult);
            z.facing = dirToHero;
          }
          if (!hiddenCover && facingHero && absDx < sightRange) {
            const close = 1 - Math.min(1, absDx / sightRange);
            detectRate = Math.max(detectRate, (0.72 + close * 1.40) * z.sightMult);
          } else if (heroRunning && absDx < 175) {
            z.facing = dirToHero;
            detectRate = Math.max(detectRate, 1.80);
          } else if (!hiddenCover && absDx < 58 && !p.crouching) {
            detectRate = Math.max(detectRate, 2.25);
          }

          if (detectRate > 0) {
            z.awareness = Math.min(1.0, z.awareness + detectRate * dt);
            if (z.awareness >= 1.0) {
              this._triggerRoar(z, dirToHero);
              continue;
            }
          } else {
            z.awareness = Math.max(0, z.awareness - dt * 0.38);
          }

          if (z.beh === 'patrol' && z.patrolMinX !== undefined && z.patrolMaxX !== undefined) {
            if (z.patrolPause > 0) {
              z.patrolPause -= dt;
              z._isMoving = false;
            } else {
              const spd = z.arch === 'runner' ? 36 : (z.arch === 'armored' ? 22 : 28);
              const prevX = z.x;
              z.facing = z.patrolDir;
              z.x = wd.resolveEntityX(prevX, z.x + z.facing * spd * dt);
              z._isMoving = Math.abs(z.x - prevX) > 0.05;
              z._actualSpeed = spd;
              if (z.x <= z.patrolMinX + 4 && z.patrolDir < 0) { z.patrolDir = 1; z.patrolPause = 1.6; }
              else if (z.x >= z.patrolMaxX - 4 && z.patrolDir > 0) { z.patrolDir = -1; z.patrolPause = 1.6; }
            }
          } else {
            z._isMoving = false;
          }
          continue;
        }

        // 3. ROAR TRANSFORMATION
        if (z.aiState === 'roar') {
          z.facing = dirToHero;
          z._isMoving = false;
          const rate = z.arch === 'runner' ? 1.80 : 1.35;
          z.roarT += dt * rate;
          if (!z.roarPlayed && z.roarT >= 0.42) {
            z.roarPlayed = true;
            if (global.AudioSys) global.AudioSys.playZombieRoar();
          }
          if (z.roarT >= 1.50) z.aiState = 'aggro';
          continue;
        }

        // 4. AGGRO CHASE, POUNCE LEAP & BITE/CLAW ATTACK!
        if (z.pouncePhase !== 'none') {
          z.pounceT += dt;
          if (z.pouncePhase === 'windup') {
            z._isMoving = false;
            if (z.pounceT >= 0.16) {
              z.pouncePhase = 'leap';
              z.pounceT = 0;
              if (global.AudioSys) global.AudioSys.playZombieRoar();
            }
          } else if (z.pouncePhase === 'leap') {
            const leapSpd = (z.arch === 'runner' ? 410 : 335) * (z.crippleTimer > 0 ? 0.55 : 1.0);
            const prevX = z.x;
            z.x = wd.resolveEntityX(prevX, z.x + z.facing * leapSpd * dt);
            z._isMoving = true;
            if (Math.abs(p.x - z.x) < 58 && z.attackCd <= 0) {
              z.attackCd = 1.05;
              global.PlayerSys.damage(z.arch === 'armored' ? 28 : 22, game, z.facing);
            }
            if (z.pounceT >= 0.36) { z.pouncePhase = 'land'; z.pounceT = 0; }
          } else {
            z._isMoving = false;
            if (z.pounceT >= 0.18) { z.pouncePhase = 'none'; z.pounceCd = 3.2; }
          }
          continue;
        }

        if (z.crippleTimer <= 0 && z.pounceCd <= 0 && absDx >= 115 && absDx <= 230) {
          z.facing = dirToHero;
          z.pouncePhase = 'windup';
          z.pounceT = 0;
          continue;
        }

        if (absDx <= 64) {
          z.facing = dirToHero;
          z._isMoving = false;
          if (z.attackCd <= 0) {
            z.attackCd = 0.95;
            z.attackLunge = 1.0;
            global.PlayerSys.damage(z.arch === 'armored' ? 24 : 18, game, z.facing);
          }
          continue;
        }

        z.facing = dirToHero;
        const spd = z.baseSpeed * (z.crippleTimer > 0 ? 0.44 : 1.0) * (z.flinch > 0.15 ? 0.25 : 1.0);
        const prevX = z.x;
        z.x = wd.resolveEntityX(prevX, z.x + z.facing * spd * dt);
        z._isMoving = Math.abs(z.x - prevX) > 0.05;
        z._actualSpeed = spd;
        if (Math.random() < dt * 0.22 && absDx < 480 && global.AudioSys) global.AudioSys.playZombieGroan();
      }
    }
  };

  global.ZombieSys = ZombieSys;
})(window);
