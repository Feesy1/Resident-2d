(function (global) {
  'use strict';

  // ============================================================================
  // OFFICER ALEX CONTROLLER — 2.5D DEPTH SURVIVAL HORROR LOCOMOTION & COMBAT
  // - Full WASD / Arrow 2.5D movement (walk UP off road into yards, curbs & doors!)
  // - C / Ctrl tactical crouch & cover behind cars
  // - Frame-rate independent exponential smoothing (silky at 60/144/240Hz!)
  // - Depth-scaled movement speeds matching 1:1 perspective & zero foot-sliding
  // ============================================================================

  const PlayerSys = {
    create() {
      const wd = global.WorldData;
      return {
        x: wd.wx(0, 0.315),
        y: wd.groundY,
        vx: 0,
        vy: 0,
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
        aimWorldX: wd.wx(0, 0.55),
        aimWorldY: wd.groundY - 84,
        aimPitchDeg: 0,
        aimRad: 0,
        reticleSpread: 8,
        aiming: false,
        weaponReady: false,
        weaponRaisedT: 0,
        flashlightOn: false,

        // Service 9mm Pistol + Unlockable 12ga Pump Shotgun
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
        actionPose: null,
        strugglePose: false,
        _heartbeatTimer: 0,
        _flipCd: 0,

        // Inventory, Tactical Flares, Tools & Case Evidence
        silencerAttached: false,
        medkits: 0,
        flares: 0,
        evidence: [],
        tools: []
      };
    },

    update(dt, game) {
      const p = game.player;
      const inp = global.InputSys;
      const wd = global.WorldData;
      if (!p || !inp || !wd) return;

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

      const rmbAim = !!(inp && !inp.isTouch && inp.rightDown && !p.reloading && !p.actionTask && !game.isUiBlocked());
      p.aiming = rmbAim || !!(inp && inp.touchAiming && !inp.touchAimCancel);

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
        const decay = wd.isSafeRoom ? 2.6 : 1.1;
        p.weaponRaisedT = Math.max(0, p.weaponRaisedT - dt * decay);
      }
      p.weaponReady = !!(p.aiming || p.reloading || p.meleeSwing > 0 || p.muzzleFlash > 0 || (p.weaponRaisedT || 0) > 0);

      if (game.isUiBlocked()) {
        p.vx = 0;
        p.vy = 0;
        return;
      }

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
      const sc = wd.getScaleAtY(p.y);
      const shoulderY = p.y - (p.crouching ? 62 : 98) * sc;
      p.aimWorldX = inp.mouseScreenX + game.cameraX;
      p.aimWorldY = inp.mouseScreenY + (game.cameraY || 0);
      const adx = p.aimWorldX - p.x;
      const ady = p.aimWorldY - shoulderY;

      // Facing follows mouse when aiming/weapon drawn/flashlight on, or follows walking direction smoothly when exploring!
      const left = !!(inp.keys.KeyA || inp.keys.ArrowLeft);
      const right = !!(inp.keys.KeyD || inp.keys.ArrowRight);
      const up = !!(inp.keys.KeyW || inp.keys.ArrowUp);
      const down = !!(inp.keys.KeyS || inp.keys.ArrowDown);

      if (p.weaponReady || p.flashlightOn) {
        const wantFacing = adx >= 0 ? 1 : -1;
        if (Math.abs(adx) > 28 && wantFacing !== p.facing && (p._flipCd || 0) <= 0) {
          p.facing = wantFacing;
          p._flipCd = 0.08;
        }
      } else {
        if (left && !right) p.facing = -1;
        else if (right && !left) p.facing = 1;
        else if (inp.hasMovedMouse && Math.abs(adx) > 48 && (p._flipCd || 0) <= 0) {
          const wf = adx >= 0 ? 1 : -1;
          if (wf !== p.facing) { p.facing = wf; p._flipCd = 0.14; }
        }
      }

      const horiz = Math.max(18, Math.abs(adx));
      const rawPitchDeg = Math.atan2(-ady, horiz) * (180 / Math.PI);
      p.aimPitchDeg = Math.max(-44, Math.min(46, rawPitchDeg));
      const pRad = p.aimPitchDeg * (Math.PI / 180);
      p.aimRad = p.facing > 0 ? -pRad : (Math.PI + pRad);

      // 2. 2.5D Depth Movement (WASD / Arrows) + Crouch (C / Control) + Sprint (Shift)
      if (inp.consume('KeyC')) p.crouchToggled = !p.crouchToggled;
      const holdCrouch = !!(inp.keys.ControlLeft || inp.keys.ControlRight);
      p.crouching = holdCrouch || p.crouchToggled;

      // Active timed action (real-time tension!)
      if (p.actionTask) {
        const act = p.actionTask;
        const bail = left || right || up || down || inp.mouseJustPressed || inp.keys.KeyV || inp.keys.KeyQ;
        if (bail) {
          p.actionTask = null;
          p.actionPose = null;
          if (global.HudSys) global.HudSys.showWhisper('Действие прервано', 1.4);
        } else {
          p.vx = 0; p.vy = 0;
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
              if (global.HudSys) global.HudSys.showWhisper('Перевязка завершена.', 2.4);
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
      let my = 0;
      if (inp.isTouch && (Math.abs(inp.touchMoveX || 0) > 0.1 || Math.abs(inp.touchMoveY || 0) > 0.1)) {
        mx = inp.touchMoveX || 0;
        my = inp.touchMoveY || 0;
      } else {
        if (left && !right) mx = -1;
        else if (right && !left) mx = 1;
        if (up && !down) my = -1;
        else if (down && !up) my = 1;
      }
      const mag = Math.hypot(mx, my);
      if (mag > 1) { mx /= mag; my /= mag; }
      const movingInput = mag > 0.05;

      const wantSprint = !!(inp.keys.ShiftLeft || inp.keys.ShiftRight) && movingInput && !p.crouching && !p.reloading && !p.aiming && p.stamina > 8;
      if (wantSprint) {
        p.stamina = Math.max(0, p.stamina - dt * 28);
      } else {
        p.stamina = Math.min(p.maxStamina, p.stamina + dt * (!movingInput ? 24 : 13));
      }

      const injuryDrag = p.hp <= 35 ? 0.78 : 1.0;
      const aimDrag = p.aiming ? 0.78 : 1.0;
      // Scale screen movement speed proportionally to perspective scale so strides stay 1:1 natural at ALL depths & inside full-screen rooms!
      const perspectiveSpd = Math.max(0.62, Math.min(1.52, sc));
      const baseSpd = (p.crouching ? 88 : (p.reloading ? 114 : (wantSprint ? 236 : 158))) * injuryDrag * aimDrag * perspectiveSpd;
      const targetVx = mx * baseSpd;
      const targetVy = my * baseSpd * 0.52;

      // Frame-rate independent exponential velocity smoothing (silky at 60/144/240Hz!)
      const alpha = 1 - Math.exp(-18.0 * dt);
      p.vx += (targetVx - p.vx) * alpha;
      p.vy += (targetVy - p.vy) * alpha;
      if (Math.abs(p.vx) < 2 && Math.abs(mx) < 0.05) p.vx = 0;
      if (Math.abs(p.vy) < 1.5 && Math.abs(my) < 0.05) p.vy = 0;

      const prevX = p.x;
      const prevY = p.y;
      let nextX = wd.resolveEntityX(prevX, p.x + p.vx * dt, true);
      let nextY = wd.resolveEntityY(prevY, p.y + p.vy * dt, nextX);

      // Soft physical body blocking by living zombies on the same depth plane
      if (!p.crouching && global.ZombieSys) {
        const zs = global.ZombieSys.zombies;
        for (let i = 0; i < zs.length; i++) {
          const z = zs[i];
          if (z.dead || z.offscreenCue || z.aiState === 'dormant') continue;
          if (Math.abs(z.y - nextY) > 26) continue;
          const isBrute = z.arch === 'brute';
          const blocks = isBrute ? (z.crippleTimer <= 0 && z.flinch <= 0.18) : !wantSprint;
          if (!blocks) continue;
          const minBody = (isBrute ? 50 : 32) * sc;
          const dPrev = prevX - z.x;
          const dNext = nextX - z.x;
          if (Math.abs(dNext) < minBody && Math.abs(dNext) < Math.abs(dPrev)) {
            nextX = z.x + (dPrev >= 0 ? minBody : -minBody);
          }
        }
      }

      p.x = wd.resolveEntityX(prevX, nextX, true);
      p.y = wd.resolveEntityY(prevY, nextY, p.x);
      if (Math.abs(p.x - prevX) < 0.01 && Math.abs(mx) > 0.1) p.vx = 0;
      if (Math.abs(p.y - prevY) < 0.01 && Math.abs(my) > 0.1) p.vy = 0;

      // Dynamic Heartbeat Tension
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
        }
      } else {
        p._heartbeatTimer = 0.25;
      }

      // Dynamic Reticle Bloom
      const moveSpd = Math.hypot(p.vx, p.vy);
      const moveBloom = moveSpd > 20 ? (wantSprint ? 15 : 6.0) : 0;
      const baseSpread = p.aiming ? (p.crouching ? 1.8 : 2.6) : (p.crouching ? 4.5 : 8.5);
      const tgtSpread = baseSpread + moveBloom + p.recoilVisual * 1.25;
      p.reticleSpread += (tgtSpread - p.reticleSpread) * (1 - Math.exp(-16.0 * dt));

      // 3. Tactical Hotkeys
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

      // 4. Emergency Knife / Shove ([V] or [Q])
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
        global.HudSys.showWhisper(wid === 'doublebarrel' ? 'Дробовик 12К' : 'Табельный 9мм', 1.6);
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
      const sc = wd ? wd.getScaleAtY(p.y) : 1;
      const dir = p.facing || 1;
      const sx = p.x + dir * 24 * sc;
      const sy = p.y - (p.crouching ? 52 : 84) * sc;
      if (global.VfxSys && global.VfxSys.spawnRoadFlare) {
        global.VfxSys.spawnRoadFlare(sx, sy, dir * 290 * sc, -175 * sc, p.y + 4);
      }
      if (global.AudioSys && global.AudioSys.playFlareThrow) global.AudioSys.playFlareThrow();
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
          if (global.AudioSys) global.AudioSys.playDryClick();
          if (global.HudSys) {
            const shoveHint = (global.InputSys && global.InputSys.isTouch) ? 'НОЖ' : '[V]';
            global.HudSys.showWhisper('Магазин пуст — оттолкни ' + shoveHint + ' или найди патроны.', 2.6);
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
      game.addShake(isShotgun ? 6.4 : 3.0, isShotgun ? 0.16 : 0.09);

      const muz = global.StageWebGL && global.StageWebGL.lastHeroMuzzle;
      const sc = wd.getScaleAtY(p.y);
      const muzMatchesFacing = !!(muz && ((muz.worldX - p.x) * p.facing >= -6));
      const ox = muzMatchesFacing ? muz.worldX : (p.x + p.facing * 44 * sc);
      const oy = muzMatchesFacing ? muz.worldY : (p.y - (p.crouching ? 62 : 98) * sc);
      const baseAng = Math.atan2(p.aimWorldY - oy, p.aimWorldX - ox);

      if (global.VfxSys) {
        global.VfxSys.spawnShell(
          ox - p.facing * 16 * sc, oy - 4,
          -p.facing * (72 + Math.random() * 54) * sc, -134 * sc - Math.random() * 48,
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

        const wallHit = wd.raycastSolidBlocker(ox, oy, dx, dy, maxRange, p.y);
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
          global.VfxSys.addTracer(ox, oy, endX, endY, isShotgun ? '#fdba74' : '#fef08a', isShotgun ? 2.1 : 1.8);
        }
      }

      global.ZombieSys.alertBySound(p.x, isShotgun ? 720 : 560, true);
    },

    performMelee(p, game) {
      if (p.stamina < 12) return;
      const wd = global.WorldData;
      const sc = wd ? wd.getScaleAtY(p.y) : 1;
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
        const dy = Math.abs(z.y - p.y);
        if (dx >= -22 * sc && dx <= 104 * sc && dy <= 44 * sc) {
          hitAny = true;
          z.pouncePhase = 'none';
          const isFinish = (z.hp <= 52 || z.crippleTimer > 0);
          if (isFinish) hitFinisher = true;
          const dmg = isFinish ? 56 : 34;
          global.ZombieSys.damageZombie(z, dmg, 'torso', p.facing, 54 * sc, game, { isMelee: true });
        }
      }
      if (global.VfxSys && global.VfxSys.addSlashArc) {
        global.VfxSys.addSlashArc(p.x + p.facing * 26 * sc, p.y - (p.crouching ? 56 : 86) * sc, p.facing, hitFinisher);
      }
      if (global.AudioSys) global.AudioSys.playKnifeSlash(hitAny);
      if (hitAny) {
        game.hitstop = Math.max(game.hitstop, hitFinisher ? 0.055 : 0.030);
        game.addShake(hitFinisher ? 5.8 : 4.2, 0.13);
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
      if (pushDir) p.x = global.WorldData.resolveEntityX(p.x, p.x + pushDir * 24, true);
      game.addShake(7.0, 0.18);
      if (global.AudioSys) global.AudioSys.playHurt();
      if (p.hp <= 0) game.finish(false);
    }
  };

  global.PlayerSys = PlayerSys;
})(window);
