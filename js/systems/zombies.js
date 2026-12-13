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
      scale: 0.96, hp: 82, speed: 112, sight: 1.0, dmg: 18, canPounce: true, kbMult: 1.0,
      tint: { torso: [0.56, 0.68, 0.86], legs: [0.58, 0.66, 0.78], skin: [0.84, 0.90, 0.92] }
    },
    runner: {
      scale: 0.91, hp: 62, speed: 168, sight: 1.22, dmg: 16, canPounce: true, kbMult: 1.15,
      tint: { torso: [0.92, 0.44, 0.46], legs: [0.56, 0.54, 0.64], skin: [0.82, 0.94, 0.80] }
    },
    lurker: {
      scale: 0.94, hp: 74, speed: 132, sight: 0.96, dmg: 18, canPounce: true, kbMult: 1.0,
      tint: { torso: [0.48, 0.68, 0.62], legs: [0.52, 0.58, 0.62], skin: [0.82, 0.88, 0.88] }
    },
    // SECOND DISTINCT ENEMY TYPE: Dedicated Full-Body Infected Police SWAT Officer!
    // Uses its own full walker_cop DQS model (helmet, POLICE vest, gloves, combat boots) — zero tint mud!
    brute: {
      scale: 1.12, hp: 195, speed: 74, sight: 1.08, dmg: 30, canPounce: false, kbMult: 0.25,
      tint: { torso: [1.0, 1.0, 1.0], legs: [1.0, 1.0, 1.0], skin: [1.0, 1.0, 1.0] }
    }
  };

  let _nextId = 1;

  const ZombieSys = {
    zombies: [],
    wave1Triggered: false,
    wave2Triggered: false,

    reset() {
      this.zombies = [];
      _nextId = 1;
      this.wave1Triggered = false;
      this.wave2Triggered = false;
      const defs = [
        { spawnKey: 'h41_lurker_sedan', zone: 1, u: 0.15, arch: 'lurker', ai: 'dormant', beh: 'dormant', facing: -1 },
        { spawnKey: 'h41_brute_gate',   zone: 1, u: 0.84, arch: 'brute',  ai: 'calm',    beh: 'patrol', pMinU: 0.75, pMaxU: 0.90, facing: -1 }
      ];
      for (let i = 0; i < defs.length; i++) this.spawn(defs[i]);
    },

    loadForScene(sceneDef, mem) {
      this.zombies = [];
      _nextId = 1;
      this.wave1Triggered = !!(mem && mem.wave1Triggered);
      this.wave2Triggered = !!(mem && mem.wave2Triggered);
      if (!sceneDef || sceneDef.isSafeRoom || !Array.isArray(sceneDef.zombies)) return;
      const deadSet = new Set((mem && mem.deadKeys) || []);
      for (let i = 0; i < sceneDef.zombies.length; i++) {
        const d = sceneDef.zombies[i];
        if (d.spawnKey && deadSet.has(d.spawnKey)) continue;
        this.spawn(d);
      }
    },

    spawn(d) {
      const wd = global.WorldData;
      const a = ARCHETYPES[d.arch || 'shambler'] || ARCHETYPES.shambler;
      const x = d.worldX !== undefined ? d.worldX : wd.wx(d.zone || 0, d.u);
      const z = {
        id: _nextId++,
        spawnKey: d.spawnKey || null,
        scene: wd.scene || 'exterior',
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
        dmg: a.dmg || 18,
        canPounce: a.canPounce !== false,
        kbMult: a.kbMult !== undefined ? a.kbMult : 1.0,
        sightMult: a.sight,
        aiState: d.startAggro ? 'aggro' : (d.ai || 'calm'),
        beh: d.beh || 'patrol',
        awareness: d.startAggro ? 1.0 : 0,
        roarT: 0,
        roarPlayed: false,
        pouncePhase: 'none',
        pounceT: 0,
        pounceCd: 1.5,
        jumpY: 0,
        lostSightT: 0,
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
        // Off-screen horror telegraphing: groan + footsteps BEFORE stepping into camera frame -> reveal stinger!
        offscreenCue: !!d.offscreenCue,
        offscreenHoldT: d.offscreenHoldT || 0,
        offscreenStepT: 0.35,
        offscreenPan: d.offscreenPan || 1,
        storyFrozen: !!d.storyFrozen,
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

    // PACING SPIKE 1 (after quiet opening & gear pickup):
    // Silence dip -> off-screen groan + approaching steps -> 2 zombies emerge together!
    triggerRoadblockWave(game) {
      if (this.wave1Triggered) return;
      this.wave1Triggered = true;
      const wd = global.WorldData;
      const rightEdge = Math.min(wd.worldWidth - 70, (game.cameraX || 0) + (game.viewW || 1280) + 120);
      if (global.AudioSys) {
        global.AudioSys.setSilenceDip(1.6);
        global.AudioSys.playOffscreenGroan(1, false);
      }
      this.spawn({
        worldX: rightEdge + 10, arch: 'runner', facing: -1, startAggro: true,
        offscreenCue: true, offscreenHoldT: 1.15, offscreenPan: 1
      });
      this.spawn({
        worldX: rightEdge + 115, arch: 'shambler', facing: -1, startAggro: true,
        offscreenCue: true, offscreenHoldT: 1.45, offscreenPan: 1
      });
    },

    // PACING SPIKE 2 (after calm Sedan stealth/loot segment, near red breach flare):
    // Silence dip -> deep Brute groan + heavy thudding steps -> Brute + Runner ambush!
    triggerBreachWave(game) {
      if (this.wave2Triggered) return;
      this.wave2Triggered = true;
      const wd = global.WorldData;
      const camL = game.cameraX || 0;
      const camR = camL + (game.viewW || 1280);
      const rightSpawn = Math.min(wd.worldWidth - 65, camR + 110);
      const leftSpawn = Math.max(70, camL - 115);
      if (global.AudioSys) {
        global.AudioSys.setSilenceDip(1.5);
        global.AudioSys.playOffscreenGroan(1, true);
      }
      this.spawn({
        worldX: rightSpawn, arch: 'brute', facing: -1, startAggro: true,
        offscreenCue: true, offscreenHoldT: 1.10, offscreenPan: 1
      });
      this.spawn({
        worldX: leftSpawn, arch: 'runner', facing: 1, startAggro: true,
        offscreenCue: true, offscreenHoldT: 1.55, offscreenPan: -1
      });
    },

    spawnBreachAmbush() {
      // Penalty ambush if player sets off Red Sedan car alarm without cutting battery first!
      const z = this.spawn({
        zone: 1, u: 0.51, arch: 'runner', facing: -1, startAggro: true,
        offscreenCue: true, offscreenHoldT: 0.45, offscreenPan: 1
      });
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

    damageZombie(z, baseDmg, zone, dirX, knockback, game, opts) {
      if (!z || z.dead) return;
      const o = opts || {};
      const armoredHit = !!(z.arch === 'brute' && zone === 'torso' && !o.armorPiercing && !o.isMelee);
      const mult = armoredHit ? 0.30 : (zone === 'head' ? 2.4 : (zone === 'legs' ? 0.65 : 1.0));
      const dmg = Math.max(4, Math.round(baseDmg * mult));
      z.hp -= dmg;
      z.hitFlash = armoredHit ? 0.05 : 0.08;
      z.flinch = Math.max(z.flinch, armoredHit ? 0.16 : (zone === 'head' ? 0.78 : 0.44));

      const hpFrac = z.hp / z.maxHp;
      z.woundStage = hpFrac <= 0.42 ? 2 : (hpFrac <= 0.78 ? 1 : 0);

      if (zone === 'legs' && z.hp > 0) {
        z.crippleTimer = z.arch === 'brute' ? 5.5 : 4.2;
      }

      if (knockback) {
        const armorKb = armoredHit ? 0.25 : (o.armorPiercing ? 1.55 : 1.0);
        const effKb = knockback * (z.kbMult !== undefined ? z.kbMult : 1.0) * armorKb;
        z.x = global.WorldData.resolveEntityX(z.x, z.x + dirX * effKb);
      }

      if (armoredHit) {
        // Visceral Kevlar/Plate Ricochet feedback: sparks + metallic ping + Alex's tactical warning!
        if (global.AudioSys && global.AudioSys.playArmorRicochet) global.AudioSys.playArmorRicochet();
        if (global.VfxSys) global.VfxSys.spawnSparks(z.x - dirX * 14, z.y - 78, -dirX, 12, '#fef08a');
        if (global.AudioSys && global.AudioSys.playVoiceCue) global.AudioSys.playVoiceCue('vo_alex_armor', 14000, 0.90);
        if (global.HudSys) global.HudSys.showWhisper('Бронежилет держит 9мм — целься в голову, по ногам или бей из дробовика!', 3.6);
      } else {
        if (global.AudioSys) global.AudioSys.playBulletHit(zone === 'head');
        if (global.VfxSys) {
          const hy = zone === 'head' ? (z.y - 114) : (zone === 'legs' ? (z.y - 32) : (z.y - 74));
          global.VfxSys.spawnBlood(z.x, hy, dirX, zone === 'head' ? 16 : 9, zone === 'head', z.y);
          if (o.armorPiercing && z.arch === 'brute' && zone === 'torso') {
            global.VfxSys.spawnSparks(z.x - dirX * 10, hy, -dirX, 7, '#fdba74');
          }
        }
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
        if (z.spawnKey === 'h41_first_infected' && global.HudSys) {
          global.HudSys.showWhisper('Это был не человек… Надо осмотреть красный седан и укрыться в будке КПП-41 впереди.', 5.4);
        }
      } else if (z.aiState !== 'aggro' && z.aiState !== 'roar') {
        this._triggerRoar(z, -dirX);
      }
    },

    update(dt, game) {
      const wd = global.WorldData;
      const p = game.player;
      if (!p || wd.isSafeRoom) return;

      // NO arcade spam waves on Highway 41! Pacing follows GAME_DESIGN_DOC.md:
      // eerie silence -> scripted first encounter -> tense lone patrol at the gate!

      const camL = game.cameraX || 0;
      const camR = camL + (game.viewW || 1280);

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

        // Off-screen horror telegraphing: hold briefly outside screen with footsteps/groan,
        // then fire a sharp reveal stinger the exact moment enemy steps into view!
        if (z.offscreenCue) {
          const isBrute = z.arch === 'brute';
          if (z.offscreenHoldT > 0) {
            z.offscreenHoldT -= dt;
            z.offscreenStepT -= dt;
            z._isMoving = false;
            if (z.offscreenStepT <= 0) {
              z.offscreenStepT = isBrute ? 0.56 : 0.36;
              if (global.AudioSys) global.AudioSys.playOffscreenStep(z.offscreenPan, isBrute);
            }
            continue;
          }
          const inFrame = (z.x >= camL + 10 && z.x <= camR - 10);
          if (inFrame) {
            z.offscreenCue = false;
            if (global.AudioSys) global.AudioSys.playRevealStinger(isBrute);
            game.addShake(isBrute ? 4.4 : 2.8, 0.13);
          } else {
            z.offscreenStepT -= dt;
            if (z.offscreenStepT <= 0) {
              z.offscreenStepT = isBrute ? 0.54 : 0.34;
              if (global.AudioSys) global.AudioSys.playOffscreenStep(z.offscreenPan, isBrute);
            }
          }
        }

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

        // 1. DORMANT SHADOW FEEDER (stays silent while storyFrozen until First Encounter scene triggers!)
        if (z.aiState === 'dormant') {
          z._isMoving = false;
          if (z.storyFrozen) continue;
          if ((absDx < 145 && !p.crouching) || absDx < 84 || (litByFlashlight && absDx < 320)) {
            this._triggerRoar(z, dirToHero);
          }
          continue;
        }

        // 2. CALM PATROL WITH STEALTH COVER, ROAD FLARE DISTRACTION & FLASHLIGHT PROVOCATION
        if (z.aiState === 'calm') {
          // Check if a burning thrown Road Flare is distracting this patrolling infected!
          const flare = global.VfxSys && global.VfxSys.getBrightestFlare ? global.VfxSys.getBrightestFlare() : null;
          if (flare && Math.abs(flare.x - z.x) < 460 && (!litByFlashlight || hiddenCover)) {
            const fdx = flare.x - z.x;
            z.facing = fdx >= 0 ? 1 : -1;
            if (Math.abs(fdx) > 54) {
              const spd = 42;
              const prevX = z.x;
              z.x = wd.resolveEntityX(prevX, z.x + z.facing * spd * dt);
              z._isMoving = Math.abs(z.x - prevX) > 0.05;
              z._actualSpeed = spd;
            } else {
              z._isMoving = false;
            }
            z.awareness = Math.max(0, z.awareness - dt * 0.5);
            continue;
          }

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

        // 4. AGGRO CHASE, STEALTH LOSE-SIGHT, TELEGRAPHED POUNCE ARC & ATTACK!
        // True Stealth: if Alex hides crouched in cover WITHOUT flashlight and hasn't just fired,
        // zombies lose line-of-sight after 2.3s and revert to stalking patrol past the car!
        if (hiddenCover && !p.flashlightOn && (p.muzzleFlash || 0) <= 0 && absDx > 78 && z.pouncePhase === 'none') {
          z.lostSightT = (z.lostSightT || 0) + dt;
          if (z.lostSightT >= 2.3) {
            z.aiState = 'calm';
            z.awareness = 0.28;
            z.lostSightT = 0;
            z.beh = 'patrol';
            z.patrolMinX = Math.max(80, z.x - 210);
            z.patrolMaxX = Math.min(wd.worldWidth - 90, z.x + 210);
            z.patrolDir = (p.x >= z.x) ? 1 : -1;
            if (global.HudSys && absDx < 320) {
              global.HudSys.showWhisper('Замер за укрытием… он тебя потерял. Не включай фонарь!', 2.8);
            }
            continue;
          }
        } else {
          z.lostSightT = 0;
        }

        if (z.pouncePhase !== 'none') {
          z.pounceT += dt;
          if (z.pouncePhase === 'windup') {
            z._isMoving = false;
            z.jumpY = 0;
            if (z.pounceT >= 0.28) {
              z.pouncePhase = 'leap';
              z.pounceT = 0;
            }
          } else if (z.pouncePhase === 'leap') {
            const leapDur = 0.38;
            const u = Math.max(0, Math.min(1, z.pounceT / leapDur));
            z.jumpY = Math.sin(u * Math.PI) * 38;
            const leapSpd = (z.arch === 'runner' ? 395 : 325) * (z.crippleTimer > 0 ? 0.55 : 1.0);
            const prevX = z.x;
            z.x = wd.resolveEntityX(prevX, z.x + z.facing * leapSpd * dt);
            z._isMoving = true;
            if (Math.abs(p.x - z.x) < 58 && z.attackCd <= 0) {
              z.attackCd = 1.05;
              global.PlayerSys.damage(z.dmg || 20, game, z.facing);
            }
            if (z.pounceT >= leapDur) { z.pouncePhase = 'land'; z.pounceT = 0; z.jumpY = 0; }
          } else {
            z._isMoving = false;
            z.jumpY = 0;
            if (z.pounceT >= 0.20) { z.pouncePhase = 'none'; z.pounceCd = 3.4; }
          }
          continue;
        }
        z.jumpY = 0;

        if (z.canPounce && z.crippleTimer <= 0 && z.pounceCd <= 0 && absDx >= 115 && absDx <= 230) {
          z.facing = dirToHero;
          z.pouncePhase = 'windup';
          z.pounceT = 0;
          if (global.AudioSys) global.AudioSys.playPounceWindup();
          continue;
        }

        const reach = z.arch === 'brute' ? 76 : 64;
        if (absDx <= reach) {
          z.facing = dirToHero;
          z._isMoving = false;
          if (z.attackCd <= 0) {
            z.attackCd = z.arch === 'brute' ? 1.25 : 0.95;
            z.attackLunge = 1.0;
            global.PlayerSys.damage(z.dmg || 18, game, z.facing);
          }
          continue;
        }

        z.facing = dirToHero;
        const spd = z.baseSpeed * (z.crippleTimer > 0 ? 0.44 : 1.0) * (z.flinch > 0.15 ? 0.25 : 1.0);
        const prevX = z.x;
        z.x = wd.resolveEntityX(prevX, z.x + z.facing * spd * dt);
        z._isMoving = Math.abs(z.x - prevX) > 0.05;
        z._actualSpeed = spd;
        if (Math.random() < dt * 0.045 && absDx < 420 && global.AudioSys) global.AudioSys.playZombieGroan();
      }

      // 5. PHYSICAL CROWD SEPARATION — living zombies never stack inside the same pixel!
      for (let i = 0; i < this.zombies.length; i++) {
        const a = this.zombies[i];
        if (a.dead || a.offscreenCue) continue;
        for (let j = i + 1; j < this.zombies.length; j++) {
          const b = this.zombies[j];
          if (b.dead || b.offscreenCue) continue;
          const minSep = (a.arch === 'brute' || b.arch === 'brute') ? 66 : 48;
          const diff = b.x - a.x;
          const ad = Math.abs(diff);
          if (ad < minSep) {
            const push = (minSep - ad) * 0.5 * Math.min(1, dt * 11);
            const sgn = diff >= 0 ? 1 : -1;
            a.x = wd.resolveEntityX(a.x, a.x - sgn * push);
            b.x = wd.resolveEntityX(b.x, b.x + sgn * push);
          }
        }
      }
    }
  };

  global.ZombieSys = ZombieSys;
})(window);
