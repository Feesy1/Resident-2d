(function (global) {
  'use strict';

  // ============================================================================
  // LIVING ZOMBIE AI & EXACT FK HEAD / TORSO / LEG HITBOX COMBAT
  // Preserves 100% of walker_v6 animations (idle, walk, roar, chase, pounce,
  // swipe/bite, 15 facial expressions & 15 studio WAVs) with living behaviors:
  //   - Flashlight beam provocation in dark rooms ([F] matters!)
  //   - Dormant sleepers & door/window bangers
  //   - Pounce lunge threat + leg-cripple slow + headshot instant-kill reward!
  // ============================================================================

  const ARCHETYPES = {
    shambler: {
      scale: 0.99, hp: 92, speed: 122, sight: 1.0,
      tint: { torso: [0.46, 0.72, 1.18], legs: [0.64, 0.76, 1.02], skin: [0.90, 0.98, 1.02] }
    },
    runner: {
      scale: 0.90, hp: 66, speed: 178, sight: 1.24,
      tint: { torso: [1.22, 0.44, 0.50], legs: [0.68, 0.60, 0.72], skin: [0.84, 1.06, 0.82] }
    },
    armored: {
      scale: 1.11, hp: 165, speed: 102, sight: 1.04,
      tint: { torso: [1.10, 0.96, 0.70], legs: [0.66, 0.72, 0.82], skin: [0.96, 0.92, 0.84] }
    },
    lurker: {
      scale: 0.96, hp: 82, speed: 138, sight: 0.95,
      tint: { torso: [0.50, 0.82, 0.66], legs: [0.58, 0.68, 0.64], skin: [0.84, 0.96, 0.96] }
    }
  };

  let _nextId = 1;

  const ZombieSys = {
    zombies: [],

    reset() {
      this.zombies = [];
      _nextId = 1;
      const wd = global.WorldData;
      const defs = [
        // Zone 1: Pine Highway — 1 patrolling shambler + 1 dormant ambush near woods!
        { scene: 'exterior', zone: 1, u: 0.72, floor: 0, arch: 'shambler', ai: 'calm', beh: 'patrol', pMinU: 0.58, pMaxU: 0.88, facing: -1 },
        // Zone 2: Gas Station — armored worker by fuel pumps + glass banger pounding shop window!
        { scene: 'exterior', zone: 2, u: 0.30, floor: 0, arch: 'armored',  ai: 'calm', beh: 'patrol', pMinU: 0.16, pMaxU: 0.44, facing: -1 },
        { scene: 'exterior', zone: 2, u: 0.82, floor: 0, arch: 'runner',   ai: 'banger', beh: 'banger', facing: 1 },
        // Multi-room Gas Shop: 1 dark-corner lurker in main shop + 1 dormant ambusher inside locked Backroom!
        { scene: 'int_gas',  zone: 0, u: 0.58, floor: 0, arch: 'lurker',   ai: 'calm', beh: 'lurk', facing: -1 },
        { scene: 'int_gas',  zone: 0, u: 1.32, floor: 0, arch: 'runner',   ai: 'dormant', beh: 'dormant', facing: -1 },
        // Zone 3: 2-Story Motel — armored sentinel below + fast runner on 2nd-floor balcony!
        { scene: 'exterior', zone: 3, u: 0.37, floor: 0, arch: 'armored',  ai: 'calm', beh: 'lurk', facing: 1 },
        { scene: 'exterior', zone: 3, u: 0.72, floor: 1, arch: 'runner',   ai: 'calm', beh: 'patrol', pMinU: 0.50, pMaxU: 0.82, facing: -1 },
        // Motel Room 204: lurker standing on rug in dark room (provoked by flashlight!)
        { scene: 'int_motel', zone: 0, u: 0.58, floor: 0, arch: 'lurker',  ai: 'calm', beh: 'lurk', facing: -1 },
        // Zone 4: Foggy Outskirts — 1 dormant corpse on asphalt + 1 fast prowler!
        { scene: 'exterior', zone: 4, u: 0.34, floor: 0, arch: 'shambler', ai: 'dormant', beh: 'dormant', facing: -1 },
        { scene: 'exterior', zone: 4, u: 0.64, floor: 0, arch: 'runner',   ai: 'calm', beh: 'patrol', pMinU: 0.46, pMaxU: 0.82, facing: -1 },
        // Zone 5: Checkpoint KPP-7 — patrol shambler + armored gate guard
        { scene: 'exterior', zone: 5, u: 0.24, floor: 0, arch: 'shambler', ai: 'calm', beh: 'patrol', pMinU: 0.10, pMaxU: 0.36, facing: -1 },
        { scene: 'exterior', zone: 5, u: 0.60, floor: 0, arch: 'armored',  ai: 'calm', beh: 'lurk', facing: -1 }
      ];
      for (let i = 0; i < defs.length; i++) this.spawn(defs[i]);
    },

    spawn(d) {
      const wd = global.WorldData;
      const a = ARCHETYPES[d.arch || 'shambler'] || ARCHETYPES.shambler;
      const x = d.scene === 'exterior' ? wd.wx(d.zone || 0, d.u) : wd.ix(d.u);
      const gy = (d.scene === 'exterior' && (d.floor || 0) === 1) ? wd.balconyY : wd.getActiveGroundY(d.scene);
      const z = {
        id: _nextId++,
        scene: d.scene || 'exterior',
        zone: d.zone || 0,
        floor: d.floor || 0,
        arch: d.arch || 'shambler',
        scaleVar: a.scale,
        tint: a.tint,
        x: x,
        y: gy,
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
        pouncePhase: 'none', // 'none' | 'windup' | 'leap' | 'land'
        pounceT: 0,
        pounceCd: 1.5,
        attackLunge: 0,
        attackCd: 0,
        flinch: 0,
        hitFlash: 0,
        woundStage: 0,
        crippleTimer: 0,
        burnTimer: 0,
        burnTick: 0,
        investigateX: null,
        investigateTimer: 0,
        patrolDir: d.facing || -1,
        patrolPause: 0,
        patrolMinX: d.pMinU !== undefined ? (d.scene === 'exterior' ? wd.wx(d.zone || 0, d.pMinU) : wd.ix(d.pMinU)) : undefined,
        patrolMaxX: d.pMaxU !== undefined ? (d.scene === 'exterior' ? wd.wx(d.zone || 0, d.pMaxU) : wd.ix(d.pMaxU)) : undefined,
        phase: Math.random() * 6.28,
        bangTimer: 1.2 + Math.random() * 1.4,
        dead: false,
        deadT: 0,
        deadDir: 1,
        _isMoving: false,
        _actualSpeed: 0,
        _hitboxes: null,
        _dqs: null
      };
      this.zombies.push(z);
      return z;
    },

    spawnKppDefenseWave() {
      this.spawn({ scene: 'exterior', zone: 5, u: 0.14, floor: 0, arch: 'runner',   facing: 1, startAggro: true });
      this.spawn({ scene: 'exterior', zone: 5, u: 0.04, floor: 0, arch: 'shambler', facing: 1, startAggro: true });
      this.spawn({ scene: 'exterior', zone: 4, u: 0.92, floor: 0, arch: 'armored',  facing: 1, startAggro: true });
    },

    alertBySound(originX, floor, radius, scene, instantAggro) {
      const wd = global.WorldData;
      for (let i = 0; i < this.zombies.length; i++) {
        const z = this.zombies[i];
        if (z.dead || z.scene !== scene) continue;
        if (z.aiState === 'aggro' || z.aiState === 'roar') continue;
        if (Math.abs(z.x - originX) > radius) continue;
        if (wd.isSeparatedByWall(originX, z.x)) continue;
        if (instantAggro) {
          this._triggerRoar(z, originX >= z.x ? 1 : -1);
        } else {
          if (z.aiState === 'dormant') {
            this._triggerRoar(z, originX >= z.x ? 1 : -1);
          } else {
            z.aiState = 'calm';
            z.beh = 'patrol';
            z.investigateX = originX + (Math.random() - 0.5) * 28;
            z.investigateTimer = 5.0;
            z.awareness = Math.max(z.awareness, 0.35);
          }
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
    raycastHit(x0, y0, dx, dy, maxT, scene, shooterFloor) {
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
        if (t1 >= 6) return t1;
        if (t2 >= 6) return t2;
        return null;
      };

      for (let i = 0; i < this.zombies.length; i++) {
        const z = this.zombies[i];
        if (z.dead || z.scene !== scene) continue;
        if (scene === 'exterior' && z.floor !== (shooterFloor || 0)) continue;
        if (wd.isSeparatedByWall(x0, z.x)) continue;

        const sc = wd.getEntityScaleMult(scene) * (z.scaleVar || 1);
        const hb = z._hitboxes || {
          head:  { x: z.x + z.facing * 8 * sc, y: z.y - 122 * sc, r: 23 * sc },
          torso: { x: z.x, y: z.y - 78 * sc, w: 38 * sc, h: 48 * sc },
          legs:  { x: z.x, y: z.y - 32 * sc, w: 40 * sc, h: 48 * sc }
        };

        // 1. Headshot circle checked FIRST (generous crisp reward for accurate mouse aim!)
        const tH = rayCircle(hb.head.x, hb.head.y, hb.head.r);
        if (tH !== null && tH < bestT) {
          bestT = tH;
          best = { zombie: z, zone: 'head', t: tH, x: x0 + dx * tH, y: y0 + dy * tH };
          continue;
        }
        // 2. Torso box
        const tT = wd._rayBoxT(x0, y0, dx, dy, hb.torso.x - hb.torso.w * 0.5, hb.torso.y - hb.torso.h * 0.5, hb.torso.x + hb.torso.w * 0.5, hb.torso.y + hb.torso.h * 0.5);
        if (tT !== null && tT >= 6 && tT < bestT) {
          bestT = tT;
          best = { zombie: z, zone: 'torso', t: tT, x: x0 + dx * tT, y: y0 + dy * tT };
          continue;
        }
        // 3. Legs box (crippling shots!)
        const tL = wd._rayBoxT(x0, y0, dx, dy, hb.legs.x - hb.legs.w * 0.5, hb.legs.y - hb.legs.h * 0.5, hb.legs.x + hb.legs.w * 0.5, hb.legs.y + hb.legs.h * 0.5);
        if (tL !== null && tL >= 6 && tL < bestT) {
          bestT = tL;
          best = { zombie: z, zone: 'legs', t: tL, x: x0 + dx * tL, y: y0 + dy * tL };
        }
      }
      return best;
    },

    damageZombie(z, baseDmg, zone, dirX, knockback, game, isFire) {
      if (!z || z.dead) return;
      const mult = zone === 'head' ? 2.4 : (zone === 'legs' ? 0.65 : 1.0);
      const dmg = Math.round(baseDmg * mult);
      z.hp -= dmg;
      z.hitFlash = 0.09;
      z.flinch = Math.max(z.flinch, zone === 'head' ? 0.85 : 0.48);

      const hpFrac = z.hp / z.maxHp;
      z.woundStage = hpFrac <= 0.42 ? 2 : (hpFrac <= 0.78 ? 1 : 0);

      if (zone === 'legs' && z.hp > 0) {
        z.crippleTimer = 3.8;
        if (global.VfxSys) global.VfxSys.addCue(z.x, z.y - 125, 'НОГА ПРОСТРЕЛЕНА', '#fbbf24', z.scene);
      }

      if (knockback) {
        z.x = global.WorldData.resolveEntityX(z.x, z.x + dirX * knockback, false, z);
      }

      if (!isFire && global.AudioSys) global.AudioSys.playBulletHit(zone === 'head');
      if (global.VfxSys) {
        const hy = zone === 'head' ? (z.y - 120) : (zone === 'legs' ? (z.y - 34) : (z.y - 76));
        global.VfxSys.spawnBlood(z.x, hy, dirX, zone === 'head' ? 16 : 9, zone === 'head', z.y, z.scene);
        if (zone === 'head') {
          global.VfxSys.addCue(z.x, z.y - 148, 'ХЕДШОТ!', '#ef4444', z.scene);
        }
      }
      if (zone === 'head' && game) {
        game.hitstop = Math.max(game.hitstop, 0.042);
        game.addShake(4.2, 0.11);
      }

      if (z.hp <= 0) {
        z.dead = true;
        z.deadT = 0;
        z.deadDir = dirX || 1;
        z.pouncePhase = 'none';
        if (game) game.kills = (game.kills || 0) + 1;
      } else if (z.aiState !== 'aggro' && z.aiState !== 'roar') {
        this._triggerRoar(z, -dirX);
      }
    },

    damageInRadius(cx, cy, radius, dmg, scene, floor, ignite) {
      for (let i = 0; i < this.zombies.length; i++) {
        const z = this.zombies[i];
        if (z.dead || z.scene !== scene || z.floor !== floor) continue;
        if (Math.abs(z.x - cx) <= radius) {
          if (ignite) z.burnTimer = 4.5;
          this.damageZombie(z, dmg, 'torso', z.x >= cx ? 1 : -1, 32, global.Game, true);
        }
      }
    },

    update(dt, game) {
      const wd = global.WorldData;
      const p = game.player;
      if (!p) return;

      const muz = global.StageWebGL && global.StageWebGL.lastHeroMuzzle;
      const isDark = (wd.scene !== 'exterior' && !wd.isInteriorLit()) || wd.scene === 'exterior';

      for (let i = this.zombies.length - 1; i >= 0; i--) {
        const z = this.zombies[i];
        if (z.dead) {
          z.deadT += dt;
          if (z.deadT > 12.5) this.zombies.splice(i, 1);
          continue;
        }
        if (z.scene !== wd.scene) {
          z._isMoving = false;
          continue;
        }

        z.y = (z.scene === 'exterior' && z.floor === 1) ? wd.balconyY : wd.getActiveGroundY(z.scene);
        if (z.hitFlash > 0) z.hitFlash = Math.max(0, z.hitFlash - dt);
        if (z.flinch > 0) z.flinch = Math.max(0, z.flinch - dt * 3.4);
        if (z.attackLunge > 0) z.attackLunge = Math.max(0, z.attackLunge - dt * 2.1);
        if (z.attackCd > 0) z.attackCd = Math.max(0, z.attackCd - dt);
        if (z.pounceCd > 0) z.pounceCd = Math.max(0, z.pounceCd - dt);
        if (z.crippleTimer > 0) z.crippleTimer = Math.max(0, z.crippleTimer - dt);

        if (z.burnTimer > 0) {
          z.burnTimer -= dt;
          z.burnTick -= dt;
          if (z.burnTick <= 0) {
            z.burnTick = 0.45;
            this.damageZombie(z, 18, 'torso', 0, 0, game, true);
            if (z.dead) continue;
          }
        }

        const dx = p.x - z.x;
        const absDx = Math.abs(dx);
        const dirToHero = dx >= 0 ? 1 : -1;
        const sameFloor = Math.abs(z.y - p.y) < 85;
        const blocked = wd.isSeparatedByWall(p.x, z.x);
        const hiddenCover = wd.isPlayerInCover(p);
        const heroRunning = Math.abs(p.vx) > 150 && !p.crouching;

        // Check if hero's aimed FLASHLIGHT BEAM is shining directly onto this zombie!
        let litByFlashlight = false;
        if (p.flashlightOn && !blocked && sameFloor && absDx < 510) {
          const scZ = wd.getEntityScaleMult(wd.scene);
          const flX = p.x + p.facing * 32 * scZ;
          const flY = p.y - (p.crouching ? 62 : 98) * scZ;
          const toZx = z.x - flX;
          const toZy = (z.y - 105 * scZ) - flY;
          const distZ = Math.hypot(toZx, toZy);
          if (distZ > 10 && distZ < 510) {
            const angToZ = Math.atan2(toZy, toZx);
            let diff = angToZ - p.aimRad;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            if (Math.abs(diff) < 0.36) litByFlashlight = true;
          }
        }

        // 1. DORMANT / SLEEPER STATE
        if (z.aiState === 'dormant') {
          z._isMoving = false;
          if (sameFloor && !blocked && !game.isTransitioning() && (
            (absDx < 145 && !p.crouching) || absDx < 82 || (litByFlashlight && absDx < 320)
          )) {
            this._triggerRoar(z, dirToHero);
          }
          continue;
        }

        // 2. GLASS / DOOR BANGER STATE
        if (z.aiState === 'banger') {
          z._isMoving = false;
          z.bangTimer -= dt;
          if (z.bangTimer <= 0) {
            z.bangTimer = 1.45 + Math.random() * 0.9;
            if (absDx < 680 && global.AudioSys) global.AudioSys.playDoorBang(absDx);
          }
          if (sameFloor && !blocked && !hiddenCover && !game.isTransitioning() && (
            (absDx < 220 && !p.crouching) || absDx < 110 || (litByFlashlight && absDx < 340)
          )) {
            this._triggerRoar(z, dirToHero);
          }
          continue;
        }

        // 3. CALM PATROL / LURK WITH FLASHLIGHT & STEALTH DETECTION
        if (z.aiState === 'calm') {
          let detectRate = 0;
          if (sameFloor && !blocked && !game.isTransitioning()) {
            const facingHero = (z.facing * dirToHero) > 0;
            const sightRange = (p.crouching ? 150 : 310) * z.sightMult;
            if (litByFlashlight && isDark) {
              // Shining flashlight directly into a zombie's eyes provokes it quickly!
              detectRate = Math.max(detectRate, 1.85 * z.sightMult);
              z.facing = dirToHero;
            }
            if (!hiddenCover && facingHero && absDx < sightRange) {
              const close = 1 - Math.min(1, absDx / sightRange);
              detectRate = Math.max(detectRate, (0.75 + close * 1.45) * z.sightMult);
            } else if (heroRunning && absDx < 165) {
              z.facing = dirToHero;
              detectRate = Math.max(detectRate, 1.75);
            } else if (!hiddenCover && absDx < 56 && !p.crouching) {
              detectRate = Math.max(detectRate, 2.2);
            }
          }

          if (detectRate > 0) {
            z.awareness = Math.min(1.0, z.awareness + detectRate * dt);
            if (z.awareness >= 1.0) {
              this._triggerRoar(z, dirToHero);
              continue;
            }
          } else {
            z.awareness = Math.max(0, z.awareness - dt * 0.40);
          }

          // Investigating distraction shell
          if (z.investigateX !== null) {
            const idx = z.investigateX - z.x;
            if (Math.abs(idx) > 24) {
              const idir = idx >= 0 ? 1 : -1;
              z.facing = idir;
              const spd = z.arch === 'runner' ? 54 : 40;
              const prevX = z.x;
              z.x = wd.resolveEntityX(prevX, z.x + idir * spd * dt, false, z);
              z._isMoving = Math.abs(z.x - prevX) > 0.05;
              z._actualSpeed = spd;
            } else {
              z._isMoving = false;
              z.investigateTimer -= dt;
              if (z.investigateTimer <= 0) z.investigateX = null;
            }
            continue;
          }

          // Slow calm patrol
          if (z.beh === 'patrol' && z.patrolMinX !== undefined && z.patrolMaxX !== undefined) {
            if (z.patrolPause > 0) {
              z.patrolPause -= dt;
              z._isMoving = false;
            } else {
              const spd = z.arch === 'runner' ? 38 : (z.arch === 'armored' ? 22 : 28);
              const prevX = z.x;
              z.facing = z.patrolDir;
              z.x = wd.resolveEntityX(prevX, z.x + z.facing * spd * dt, false, z);
              z._isMoving = Math.abs(z.x - prevX) > 0.05;
              z._actualSpeed = spd;
              if (z.x <= z.patrolMinX + 4 && z.patrolDir < 0) { z.patrolDir = 1; z.patrolPause = 1.4; }
              else if (z.x >= z.patrolMaxX - 4 && z.patrolDir > 0) { z.patrolDir = -1; z.patrolPause = 1.4; }
            }
          } else {
            z._isMoving = false;
          }
          continue;
        }

        // 4. ROAR TRANSFORMATION (uses exact studio roar.wav + aggro_transform clip!)
        if (z.aiState === 'roar') {
          z.facing = dirToHero;
          z._isMoving = false;
          const rate = z.arch === 'runner' ? 1.85 : 1.35;
          z.roarT += dt * rate;
          if (!z.roarPlayed && z.roarT >= 0.42) {
            z.roarPlayed = true;
            if (global.AudioSys) global.AudioSys.playZombieRoar();
          }
          if (z.roarT >= 1.55) {
            z.aiState = 'aggro';
          }
          continue;
        }

        // 5. AGGRO CHASE, POUNCE LEAP & CLAW/BITE ATTACK!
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
            const leapSpd = (z.arch === 'runner' ? 420 : 340) * (z.crippleTimer > 0 ? 0.55 : 1.0);
            const prevX = z.x;
            z.x = wd.resolveEntityX(prevX, z.x + z.facing * leapSpd * dt, false, z);
            z._isMoving = true;
            // Contact hit mid-pounce!
            if (sameFloor && !blocked && Math.abs(p.x - z.x) < 58 && z.attackCd <= 0) {
              z.attackCd = 1.05;
              global.PlayerSys.damage(z.arch === 'armored' ? 28 : 22, game, z.facing);
            }
            if (z.pounceT >= 0.36) {
              z.pouncePhase = 'land';
              z.pounceT = 0;
            }
          } else {
            z._isMoving = false;
            if (z.pounceT >= 0.18) {
              z.pouncePhase = 'none';
              z.pounceCd = 3.2;
            }
          }
          continue;
        }

        // Trigger authentic jumping pounce when closing in!
        if (sameFloor && !blocked && z.crippleTimer <= 0 && z.pounceCd <= 0 && absDx >= 115 && absDx <= 235) {
          z.facing = dirToHero;
          z.pouncePhase = 'windup';
          z.pounceT = 0;
          continue;
        }

        // Melee bite/swipe when in reach
        if (sameFloor && !blocked && absDx <= 64) {
          z.facing = dirToHero;
          z._isMoving = false;
          if (z.attackCd <= 0) {
            z.attackCd = 0.95;
            z.attackLunge = 1.0;
            global.PlayerSys.damage(z.arch === 'armored' ? 24 : 18, game, z.facing);
          }
          continue;
        }

        // Chase player on same floor
        if (!blocked && sameFloor) {
          z.facing = dirToHero;
          const spd = z.baseSpeed * (z.crippleTimer > 0 ? 0.45 : 1.0) * (z.flinch > 0.15 ? 0.25 : 1.0);
          const prevX = z.x;
          z.x = wd.resolveEntityX(prevX, z.x + z.facing * spd * dt, false, z);
          z._isMoving = Math.abs(z.x - prevX) > 0.05;
          z._actualSpeed = spd;
          if (Math.random() < dt * 0.22 && absDx < 480 && global.AudioSys) global.AudioSys.playZombieGroan();
        } else {
          z._isMoving = false;
        }
      }
    }
  };

  global.ZombieSys = ZombieSys;
})(window);
