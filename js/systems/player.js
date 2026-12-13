(function (global) {
  'use strict';

  // ============================================================================
  // OFFICER ALEX CONTROLLER — TENSE SURVIVAL HORROR BALLISTICS & MOVEMENT
  // - Tight starting ammo (5+0 in 9mm) -> cruiser trunk & sedan exploration matter!
  // - Exact mouse aim against live FK zombie hitboxes (head/torso/legs)
  // - Stamina sprint, grounded cover crouch, tactical flashlight [F], melee shove [V/RMB]
  // - Zero silly shell-throw gimmick, zero arcade combat text popups!
  // ============================================================================

  const PlayerSys = {
    create() {
      const wd = global.WorldData;
      return {
        x: wd.wx(0, 0.26),
        y: wd.groundY,
        vx: 0,
        facing: 1,
        floor: 0,
        crouching: false,
        crouchToggled: false,

        hp: 100,
        maxHp: 100,
        stamina: 100,
        maxStamina: 100,
        invuln: 0,
        hurtFlash: 0,

        // Free mouse aim
        aimWorldX: wd.wx(0, 0.52),
        aimWorldY: wd.groundY - 84,
        aimPitchDeg: 0,
        aimRad: 0,
        reticleSpread: 8,
        aiming: false,
        weaponReady: false,
        weaponRaisedT: 0,
        flashlightOn: false,

        // Service 9mm Pistol + Unlockable 12ga Pump Shotgun!
        activeWeapon: 'pistol',
        ownedWeapons: ['pistol'],
        mag: { pistol: 5, doublebarrel: 0 },
        magCap: { pistol: 8, doublebarrel: 4 },
        reserve: { pistol: 0, doublebarrel: 0 },
        reloading: false,
        reloadTimer: 0,
        reloadTotal: 1.65,
        fireCd: 0,
        shotKick: 0,
        recoilVisual: 0,
        muzzleFlash: 0,
        meleeSwing: 0,
        meleeCd: 0,
        doorReach: 0,
        actionTask: null,
        _heartbeatTimer: 0,

        // Inventory, Tactical Flares, Tools & Case Evidence
        silencerAttached: false,
        medkits: 0,
        flares: 0,
        evidence: [], // 'dispatch_clipboard' | 'sedan_pass' | 'partner_radio' | 'azs_shift_log'
        tools: []     // e.g. 'azs_boltcutters', 'azs_backroom_key'
      };
    },

    update(dt, game) {
      const p = game.player;
      const inp = global.InputSys;
      const wd = global.WorldData;
      if (!p || !inp || !wd) return;

      p.y = wd.groundY;
      if (p.invuln > 0) p.invuln = Math.max(0, p.invuln - dt);
      if (p.hurtFlash > 0) p.hurtFlash = Math.max(0, p.hurtFlash - dt * 3.0);
      if (p.fireCd > 0) p.fireCd = Math.max(0, p.fireCd - dt);
      if (p.shotKick > 0) p.shotKick = Math.max(0, p.shotKick - dt * 5.0);
      if (p.recoilVisual > 0) p.recoilVisual = Math.max(0, p.recoilVisual - dt * 28);
      if (p.muzzleFlash > 0) p.muzzleFlash = Math.max(0, p.muzzleFlash - dt);
      if (p.meleeSwing > 0) p.meleeSwing = Math.max(0, p.meleeSwing - dt * 3.2);
      if (p.meleeCd > 0) p.meleeCd = Math.max(0, p.meleeCd - dt);
      if (p.doorReach > 0) p.doorReach = Math.max(0, p.doorReach - dt * 4.5);
      if (p._flipCd > 0) p._flipCd = Math.max(0, p._flipCd - dt);

      // Deliberate Resident Evil Aiming (Hold RMB on PC or Hold Fire-Stick on Phone!)
      const rmbAim = !!(inp && !inp.isTouch && inp.rightDown && !p.reloading && !p.actionTask && !game.isUiBlocked());
      p.aiming = rmbAim || !!(inp && inp.touchAiming && !inp.touchAimCancel);

      // Smart tactical weapon holstering:
      // - Holstered by default on calm stretches & inside Safe Rooms (zero permanent gun-in-hand!).
      // - Holding RMB deliberately raises weapon for tight headshot accuracy!
      // - Instinctively draws when an aggro/roaring infected closes within 560px, or when shooting/reloading!
      let dangerNearby = false;
      if (!wd.isSafeRoom && global.ZombieSys && Array.isArray(global.ZombieSys.zombies)) {
        const zs = global.ZombieSys.zombies;
        for (let i = 0; i < zs.length; i++) {
          const z = zs[i];
          if (z.dead || z.offscreenCue || z.storyFrozen || z.aiState === 'dormant' || z.aiState === 'calm') continue;
          if (Math.abs(z.x - p.x) < 560) { dangerNearby = true; break; }
        }
      }
      if (p.aiming) {
        p.weaponRaisedT = Math.max(p.weaponRaisedT || 0, 2.2);
      } else if (dangerNearby) {
        p.weaponRaisedT = Math.max(p.weaponRaisedT || 0, 3.0);
      } else if ((p.weaponRaisedT || 0) > 0) {
        const decay = wd.isSafeRoom ? 2.4 : 1.0;
        p.weaponRaisedT = Math.max(0, p.weaponRaisedT - dt * decay);
      }
      p.weaponReady = !!(p.aiming || p.reloading || p.meleeSwing > 0 || p.muzzleFlash > 0 || (p.weaponRaisedT || 0) > 0);

      if (game.isUiBlocked()) {
        p.vx = 0;
        return;
      }

      // Reload completion (works cleanly for both 9mm Pistol & 12ga Pump Shotgun!)
      if (p.reloading) {
        p.reloadTimer -= dt;
        if (p.reloadTimer <= 0) {
          p.reloading = false;
          const rw = p.activeWeapon || 'pistol';
          const need = (p.magCap[rw] || 8) - (p.mag[rw] || 0);
          const take = Math.min(need, p.reserve[rw] || 0);
          p.mag[rw] = (p.mag[rw] || 0) + take;
          p.reserve[rw] = (p.reserve[rw] || 0) - take;
        }
      }

      // 1. Free Mouse / Mobile Aim-Stick Aiming
      if (inp.syncTouchAim) inp.syncTouchAim(game);
      const sc = wd.getEntityScaleMult();
      const shoulderY = p.y - (p.crouching ? 62 : 98) * sc;
      p.aimWorldX = inp.mouseScreenX + game.cameraX;
      p.aimWorldY = inp.mouseScreenY + (game.cameraY || 0);
      const adx = p.aimWorldX - p.x;
      const ady = p.aimWorldY - shoulderY;
      // Clean hysteresis (30px deadzone + 0.11s cooldown) prevents jerky facing flickers when moving mouse near hero!
      const wantFacing = adx >= 0 ? 1 : -1;
      if (Math.abs(adx) > 30 && wantFacing !== p.facing && (p._flipCd || 0) <= 0) {
        p.facing = wantFacing;
        p._flipCd = 0.11;
      }
      const horiz = Math.max(18, Math.abs(adx));
      const rawPitchDeg = Math.atan2(-ady, horiz) * (180 / Math.PI);
      p.aimPitchDeg = Math.max(-44, Math.min(46, rawPitchDeg));
      const pRad = p.aimPitchDeg * (Math.PI / 180);
      p.aimRad = p.facing > 0 ? -pRad : (Math.PI + pRad);

      // 2. Movement, Crouch, Timed Action Cost & Stamina Sprint
      if (inp.consume('KeyC')) p.crouchToggled = !p.crouchToggled;
      const left = !!(inp.keys.KeyA || inp.keys.ArrowLeft);
      const right = !!(inp.keys.KeyD || inp.keys.ArrowRight);
      const holdCrouch = !!(inp.keys.KeyS || inp.keys.ArrowDown);
      p.crouching = holdCrouch || p.crouchToggled;

      // Active timed action (searching trunk / inspecting bag / bandaging — 1.1-1.6s in REAL TIME!)
      // Alex turns toward the object and physically kneels or works with his hands while zombies stalk closer!
      if (p.actionTask) {
        const act = p.actionTask;
        const bail = left || right || inp.mouseJustPressed || inp.keys.KeyV || inp.keys.KeyQ;
        if (bail) {
          p.actionTask = null;
          p.actionPose = null;
          if (global.HudSys) global.HudSys.showWhisper('Действие прервано!', 1.5);
        } else {
          p.vx = 0;
          if (act.targetX !== undefined && Math.abs(act.targetX - p.x) > 4) {
            p.facing = act.targetX >= p.x ? 1 : -1;
          }
          p.actionPose = act.pose || 'stand_work';
          p.doorReach = 0.85;
          act.t += dt;
          if (act.t >= act.dur) {
            p.actionTask = null;
            p.actionPose = null;
            if (act.kind === 'medkit') {
              p.medkits = Math.max(0, p.medkits - 1);
              p.hp = Math.min(p.maxHp, p.hp + 55);
              if (global.AudioSys) global.AudioSys.playPickup();
              if (global.HudSys) global.HudSys.showWhisper('Перевязка завершена — состояние стабилизировано.', 2.6);
            } else if (act.targetIt && game.completeInteract) {
              game.completeInteract(act.targetIt);
            }
          }
          return;
        }
      } else {
        p.actionPose = null;
      }

      let mx = 0;
      if (left && !right) mx = -1;
      else if (right && !left) mx = 1;

      const wantSprint = !!(inp.keys.ShiftLeft || inp.keys.ShiftRight) && mx !== 0 && !p.crouching && !p.reloading && !p.aiming && p.stamina > 8;
      if (wantSprint) {
        p.stamina = Math.max(0, p.stamina - dt * 28);
      } else {
        p.stamina = Math.min(p.maxStamina, p.stamina + dt * (mx === 0 ? 24 : 13));
      }

      const injuryDrag = p.hp <= 35 ? 0.78 : 1.0;
      const aimDrag = p.aiming ? 0.80 : 1.0;
      const baseSpd = (p.crouching ? 84 : (p.reloading ? 116 : (wantSprint ? 242 : 162))) * injuryDrag * aimDrag;
      const targetVx = mx * baseSpd;
      p.vx += (targetVx - p.vx) * Math.min(1, dt * 15);
      if (Math.abs(p.vx) < 3 && mx === 0) p.vx = 0;

      const prevX = p.x;
      let nextX = wd.resolveEntityX(prevX, p.x + p.vx * dt, true);

      // Soft physical body blocking by standing living zombies (Brutes block walking through unless crippled or sprinting past!)
      if (!p.crouching && global.ZombieSys) {
        const zs = global.ZombieSys.zombies;
        for (let i = 0; i < zs.length; i++) {
          const z = zs[i];
          if (z.dead || z.offscreenCue || z.aiState === 'dormant') continue;
          const isBrute = z.arch === 'brute';
          // Can sprint past regular zombies or crippled/staggered Brutes; standing Brute holds the lane!
          const blocks = isBrute ? (z.crippleTimer <= 0 && z.flinch <= 0.18) : !wantSprint;
          if (!blocks) continue;
          const minBody = isBrute ? 52 : 34;
          const dPrev = prevX - z.x;
          const dNext = nextX - z.x;
          if (Math.abs(dNext) < minBody && Math.abs(dNext) < Math.abs(dPrev)) {
            nextX = z.x + (dPrev >= 0 ? minBody : -minBody);
          }
        }
      }

      p.x = wd.resolveEntityX(prevX, nextX, true);
      if (Math.abs(p.x - prevX) < 0.02 && mx !== 0) p.vx = 0;

      // Dynamic Heartbeat Tension: pulses when HP <= 42 OR when crouched in cover as a zombie stalks nearby!
      let beatStress = p.hp <= 42 ? (1 - p.hp / 42) : 0;
      if (wd.isPlayerInCover(p) && global.ZombieSys) {
        for (let i = 0; i < global.ZombieSys.zombies.length; i++) {
          const z = global.ZombieSys.zombies[i];
          if (z.dead || z.offscreenCue) continue;
          const dz = Math.abs(z.x - p.x);
          if (dz < 240) beatStress = Math.max(beatStress, (1 - dz / 240) * 0.85);
        }
      }
      if (beatStress > 0.14) {
        p._heartbeatTimer -= dt;
        if (p._heartbeatTimer <= 0) {
          p._heartbeatTimer = Math.max(0.56, 1.18 - beatStress * 0.56);
          if (global.AudioSys && global.AudioSys.playHeartbeat) {
            global.AudioSys.playHeartbeat(beatStress);
          }
          if (p.hp <= 35 && global.AudioSys && global.AudioSys.playInjuredBreath) {
            global.AudioSys.playInjuredBreath();
          }
        }
      } else {
        p._heartbeatTimer = 0.25;
      }

      // Dynamic Reticle Bloom (RMB Aim / Crouch = razor-tight pinpoint headshot!)
      const moveBloom = Math.abs(p.vx) > 20 ? (wantSprint ? 15 : 6.5) : 0;
      const baseSpread = p.aiming ? (p.crouching ? 1.8 : 2.8) : (p.crouching ? 4.5 : 8.5);
      const tgtSpread = baseSpread + moveBloom + p.recoilVisual * 1.25;
      p.reticleSpread += (tgtSpread - p.reticleSpread) * Math.min(1, dt * 15);

      // 3. Tactical Hotkeys & Weapon Switching ([1] 9mm / [2] Shotgun 12K / Wheel / [G] Flare)
      if (inp.consume('Digit1')) this.switchWeapon(p, 'pistol');
      if (inp.consume('Digit2')) this.switchWeapon(p, 'doublebarrel');
      if (inp.consume('KeyX') || (inp.wheelDelta && Math.abs(inp.wheelDelta) > 0)) {
        this.cycleWeapon(p);
      }
      if (inp.consume('KeyF')) {
        p.flashlightOn = !p.flashlightOn;
        if (global.AudioSys) global.AudioSys.playFlashlight();
      }
      if (inp.consume('KeyG')) this.throwFlare(p, game);
      if (inp.consume('KeyR')) this.startReload(p);
      if (inp.consume('KeyH')) this.useMedkit(p);

      // 4. Emergency Knife / Shove ([V] or [Q] on PC, [НОЖ] on Phone — RMB is pure Aim!)
      if ((inp.consume('KeyV') || inp.consume('KeyQ')) && p.meleeCd <= 0) {
        this.performMelee(p, game);
      }

      // 5. Free-Aim Firing (Left Click or Space)
      if ((inp.mouseJustPressed || inp.consume('Space')) && p.fireCd <= 0 && !p.reloading && p.meleeSwing <= 0) {
        this.fire(p, game);
      }

      // 6. Interact [E]
      if (inp.consume('KeyE')) {
        game.tryInteract();
      }
    },

    switchWeapon(p, wid) {
      if (!p || !Array.isArray(p.ownedWeapons) || !p.ownedWeapons.includes(wid)) return false;
      if (p.activeWeapon === wid) return false;
      p.activeWeapon = wid;
      p.reloading = false;
      p.weaponRaisedT = Math.max(p.weaponRaisedT || 0, 3.5);
      p.weaponReady = true;
      if (global.AudioSys && global.AudioSys.playUiClick) global.AudioSys.playUiClick();
      if (global.HudSys) {
        global.HudSys.showWhisper(wid === 'doublebarrel' ? 'В руках: Помповый дробовик 12К' : 'В руках: Табельный 9мм', 1.8);
      }
      return true;
    },

    cycleWeapon(p) {
      if (!p || !Array.isArray(p.ownedWeapons) || p.ownedWeapons.length < 2) return false;
      const idx = p.ownedWeapons.indexOf(p.activeWeapon || 'pistol');
      const next = p.ownedWeapons[(idx + 1) % p.ownedWeapons.length];
      return this.switchWeapon(p, next);
    },

    throwFlare(p, game) {
      if (!p || (p.flares || 0) <= 0 || p.actionTask) return false;
      p.flares -= 1;
      p.doorReach = 0.72;
      const wd = global.WorldData;
      const sc = wd ? wd.getEntityScaleMult() : 1;
      const dir = p.facing || 1;
      const sx = p.x + dir * 24 * sc;
      const sy = p.y - (p.crouching ? 52 : 84) * sc;
      if (global.VfxSys && global.VfxSys.spawnRoadFlare) {
        global.VfxSys.spawnRoadFlare(sx, sy, dir * 290, -175, wd ? (wd.groundY + 5) : (p.y + 5));
      }
      if (global.AudioSys && global.AudioSys.playFlareThrow) global.AudioSys.playFlareThrow();
      if (global.HudSys) {
        global.HudSys.showWhisper('Фаер брошен — свет открывает темноту и отвлекает ближайших заражённых.', 3.4);
      }
      return true;
    },

    startReload(p) {
      if (p.reloading || p.actionTask) return;
      const wid = p.activeWeapon || 'pistol';
      const cap = (p.magCap && p.magCap[wid]) || (wid === 'doublebarrel' ? 4 : 8);
      if ((p.mag[wid] || 0) >= cap || (p.reserve[wid] || 0) <= 0) return;
      p.weaponRaisedT = Math.max(p.weaponRaisedT || 0, 5.0);
      p.weaponReady = true;
      p.reloading = true;
      p.reloadTotal = wid === 'doublebarrel' ? 2.05 : 1.65;
      p.reloadTimer = p.reloadTotal;
      if (global.AudioSys) global.AudioSys.playReload();
    },

    fire(p, game) {
      const wd = global.WorldData;
      const wid = p.activeWeapon || 'pistol';
      const isShotgun = (wid === 'doublebarrel');
      if ((p.mag[wid] || 0) <= 0) {
        if ((p.reserve[wid] || 0) > 0) {
          this.startReload(p);
        } else {
          p.fireCd = 0.30;
          if (global.AudioSys) {
            global.AudioSys.playDryClick();
            if (global.AudioSys.playVoiceCue) global.AudioSys.playVoiceCue('vo_alex_empty', 8500, 0.85);
          }
          if (global.HudSys) {
            const shoveHint = (global.InputSys && global.InputSys.isTouch) ? 'НОЖ' : '[V / Q]';
            global.HudSys.showWhisper('Пусто! Оттолкни заражённого (' + shoveHint + '), смени оружие или обыщи локацию.', 2.8);
          }
        }
        return;
      }

      p.mag[wid] -= 1;
      p.weaponRaisedT = 5.5;
      p.weaponReady = true;
      p.shotKick = 1.0;
      p.fireCd = isShotgun ? 0.78 : 0.25;
      p.muzzleFlash = isShotgun ? 0.11 : 0.075;
      p.recoilVisual = Math.min(20, p.recoilVisual + (isShotgun ? 13.0 : 6.0));

      if (global.AudioSys) {
        if (isShotgun && global.AudioSys.playShotgun) global.AudioSys.playShotgun();
        else global.AudioSys.playPistol(false);
      }
      game.addShake(isShotgun ? 6.8 : 3.2, isShotgun ? 0.16 : 0.09);

      const muz = global.StageWebGL && global.StageWebGL.lastHeroMuzzle;
      const sc = wd.getEntityScaleMult();
      const muzMatchesFacing = !!(muz && ((muz.worldX - p.x) * p.facing >= -6));
      const ox = muzMatchesFacing ? muz.worldX : (p.x + p.facing * 44 * sc);
      const oy = muzMatchesFacing ? muz.worldY : (p.y - (p.crouching ? 62 : 98) * sc);
      const baseAng = Math.atan2(p.aimWorldY - oy, p.aimWorldX - ox);

      if (global.VfxSys) {
        global.VfxSys.spawnShell(
          ox - p.facing * 16 * sc, oy - 4,
          -p.facing * (72 + Math.random() * 54), -134 - Math.random() * 48,
          p.y + 1, isShotgun
        );
      }

      const pellets = isShotgun ? 5 : 1;
      const spreadRad = isShotgun
        ? (p.aiming ? 0.075 : 0.115)
        : Math.max(0.002, (p.reticleSpread - 2.4) * 0.0022);
      const maxRange = isShotgun ? 470 : 920;

      for (let pi = 0; pi < pellets; pi++) {
        const ang = isShotgun
          ? (baseAng + ((pi / (pellets - 1)) - 0.5) * spreadRad * 2 + (Math.random() - 0.5) * 0.025)
          : (baseAng + (Math.random() - 0.5) * spreadRad * 2);
        const dx = Math.cos(ang);
        const dy = Math.sin(ang);

        const wallHit = wd.raycastSolidBlocker(ox, oy, dx, dy, maxRange);
        let endT = wallHit.t;
        let endX = wallHit.x;
        let endY = wallHit.y;

        const zHit = global.ZombieSys.raycastHit(ox, oy, dx, dy, endT);
        if (zHit) {
          endT = zHit.t; endX = zHit.x; endY = zHit.y;
          const distFalloff = isShotgun ? Math.max(0.45, 1.0 - (endT / 520) * 0.55) : 1.0;
          const dmg = Math.round((isShotgun ? 28 : 42) * distFalloff);
          const kb = isShotgun ? 18 : 12;
          global.ZombieSys.damageZombie(zHit.zombie, dmg, zHit.zone, dx >= 0 ? 1 : -1, kb, game, { armorPiercing: isShotgun });
        } else if (wallHit.kind === 'ground') {
          if (global.VfxSys) global.VfxSys.spawnSparks(endX, endY, -dx, 4, '#fde047');
        }

        if (global.VfxSys) {
          global.VfxSys.addTracer(ox, oy, endX, endY, isShotgun ? '#fdba74' : '#fef08a', isShotgun ? 2.2 : 2.0);
        }
      }

      // Loud gunshot alerts zombies down the highway / yard!
      global.ZombieSys.alertBySound(p.x, isShotgun ? 720 : 560, true);
    },

    performMelee(p, game) {
      if (p.stamina < 12) return;
      p.stamina = Math.max(0, p.stamina - 16);
      p.weaponRaisedT = Math.max(p.weaponRaisedT || 0, 3.8);
      p.weaponReady = true;
      p.meleeSwing = 1.0;
      p.meleeCd = 0.46;
      p.reloading = false;
      p.actionTask = null;

      let hitAny = false;
      let hitFinisher = false;
      const zs = global.ZombieSys.zombies;
      for (let i = 0; i < zs.length; i++) {
        const z = zs[i];
        if (z.dead) continue;
        const dx = (z.x - p.x) * p.facing;
        if (dx >= -20 && dx <= 98) {
          hitAny = true;
          z.pouncePhase = 'none';
          // Tactical knife/shove finisher deals extra damage to already wounded or crippled enemies!
          const isFinish = (z.hp <= 52 || z.crippleTimer > 0);
          if (isFinish) hitFinisher = true;
          const dmg = isFinish ? 56 : 34;
          global.ZombieSys.damageZombie(z, dmg, 'torso', p.facing, 54, game, { isMelee: true });
        }
      }
      if (global.VfxSys && global.VfxSys.addSlashArc) {
        const sc = global.WorldData ? global.WorldData.getEntityScaleMult() : 1;
        global.VfxSys.addSlashArc(p.x + p.facing * 26 * sc, p.y - (p.crouching ? 56 : 86) * sc, p.facing, hitFinisher);
      }
      if (global.AudioSys) global.AudioSys.playKnifeSlash(hitAny);
      if (hitAny) {
        game.hitstop = Math.max(game.hitstop, hitFinisher ? 0.055 : 0.030);
        game.addShake(hitFinisher ? 6.2 : 4.6, 0.13);
      }
    },

    useMedkit(p) {
      if (p.medkits <= 0 || p.hp >= p.maxHp || p.actionTask) return false;
      p.reloading = false;
      p.actionTask = { kind: 'medkit', label: 'ПЕРЕВЯЗКА', t: 0, dur: 1.45, pose: 'kneel_inspect' };
      if (global.AudioSys) global.AudioSys.playTrunkWork();
      return true;
    },

    damage(amount, game, pushDir) {
      const p = game.player;
      if (!p || p.invuln > 0 || game.ended) return;
      p.actionTask = null;
      p.hp = Math.max(0, p.hp - amount);
      p.invuln = 0.72;
      p.hurtFlash = 1.0;
      if (pushDir) p.x = global.WorldData.resolveEntityX(p.x, p.x + pushDir * 24);
      game.addShake(7.5, 0.18);
      if (global.AudioSys) global.AudioSys.playHurt();
      if (p.hp <= 0) game.finish(false);
    }
  };

  global.PlayerSys = PlayerSys;
})(window);
