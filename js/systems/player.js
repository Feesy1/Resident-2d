(function (global) {
  'use strict';

  // ============================================================================
  // PLAYER CONTROLLER: FREE MOUSE AIM, PRECISION BALLISTICS, STAMINA, BACKPACK
  // ============================================================================

  const PlayerSys = {
    create() {
      const wd = global.WorldData;
      return {
        x: wd.wx(0, 0.27),
        y: wd.groundY,
        vx: 0,
        facing: 1,
        floor: 0,
        onStairs: null,
        crouching: false,
        crouchToggled: false,

        hp: 100,
        maxHp: 100,
        armor: 0,
        maxArmor: 60,
        stamina: 100,
        maxStamina: 100,
        invuln: 0,
        hurtFlash: 0,

        // Free mouse aim state
        aimWorldX: wd.wx(0, 0.55),
        aimWorldY: wd.groundY - 82,
        aimPitchDeg: 0,
        aimRad: 0,
        reticleSpread: 8,
        weaponReady: true,
        flashlightOn: false,

        // Weapons & exact tactical ammo
        activeWeapon: 'pistol', // 'pistol' | 'doublebarrel'
        ownedWeapons: ['pistol'],
        mag: { pistol: 8, doublebarrel: 0 },
        magCap: { pistol: 8, doublebarrel: 2 },
        reserve: { pistol: 4, doublebarrel: 0 }, // Tense 12 total starting 9mm!
        reloading: false,
        reloadTimer: 0,
        reloadTotal: 1.15,
        fireCd: 0,
        shotKick: 0,
        recoilVisual: 0,
        muzzleFlash: 0,
        meleeSwing: 0,
        meleeCd: 0,
        doorReach: 0,

        // Real survival backpack items
        hasCrowbar: false,
        hasSilencer: false,
        silencerAttached: false,
        hasKeycard: false,
        medkits: 0,
        shells: 2, // Brass distraction shells [G]
        trophies: [] // 'incasso_case', 'cdc_drive', 'volkov_blueprint'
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
      if (p.doorReach > 0 && !game.isTransitioning()) p.doorReach = Math.max(0, p.doorReach - dt * 4.5);

      if (game.isUiBlocked() || game.isTransitioning()) {
        p.vx = 0;
        return;
      }

      // Reload completion
      if (p.reloading) {
        p.reloadTimer -= dt;
        if (p.reloadTimer <= 0) {
          p.reloading = false;
          const wid = p.activeWeapon;
          const need = p.magCap[wid] - p.mag[wid];
          const take = Math.min(need, p.reserve[wid]);
          p.mag[wid] += take;
          p.reserve[wid] -= take;
        }
      }

      // 1. FREE MOUSE AIMING (computes world cursor, auto-facing, and exact pitch angle!)
      const shoulderY = p.y - (p.crouching ? 62 : 98) * wd.getEntityScaleMult(wd.scene);
      p.aimWorldX = inp.mouseScreenX + game.cameraX;
      p.aimWorldY = inp.mouseScreenY;
      const adx = p.aimWorldX - p.x;
      const ady = p.aimWorldY - shoulderY;
      if (Math.abs(adx) > 10) {
        p.facing = adx >= 0 ? 1 : -1;
      }
      const horiz = Math.max(18, Math.abs(adx));
      // Positive pitchDeg = aiming UP (cursor above shoulder -> ady < 0)
      const rawPitchDeg = Math.atan2(-ady, horiz) * (180 / Math.PI);
      p.aimPitchDeg = Math.max(-46, Math.min(48, rawPitchDeg));
      const pRad = p.aimPitchDeg * (Math.PI / 180);
      p.aimRad = p.facing > 0 ? -pRad : (Math.PI + pRad);

      // 2. MOVEMENT, CROUCH & STAMINA SPRINT (NO superhero anime lightning dash!)
      if (inp.consume('KeyC')) p.crouchToggled = !p.crouchToggled;
      const left = !!(inp.keys.KeyA || inp.keys.ArrowLeft);
      const right = !!(inp.keys.KeyD || inp.keys.ArrowRight);
      const holdCrouch = !!(inp.keys.KeyS || inp.keys.ArrowDown);
      p.crouching = !p.onStairs && (holdCrouch || p.crouchToggled);

      let mx = 0;
      if (left && !right) mx = -1;
      else if (right && !left) mx = 1;

      const wantSprint = !!(inp.keys.ShiftLeft || inp.keys.ShiftRight) && mx !== 0 && !p.crouching && !p.reloading && p.stamina > 8;
      if (wantSprint) {
        p.stamina = Math.max(0, p.stamina - dt * 28);
      } else {
        p.stamina = Math.min(p.maxStamina, p.stamina + dt * (mx === 0 ? 24 : 13));
      }

      const baseSpd = p.crouching ? 105 : (wantSprint ? 248 : 168);
      const scaleSpd = wd.scene !== 'exterior' ? 1.18 : 1.0;
      const targetVx = mx * baseSpd * scaleSpd;
      p.vx += (targetVx - p.vx) * Math.min(1, dt * 15);
      if (Math.abs(p.vx) < 3 && mx === 0) p.vx = 0;

      const prevX = p.x;
      p.x = wd.resolveEntityX(prevX, p.x + p.vx * dt, true, p);
      if (Math.abs(p.x - prevX) < 0.02 && mx !== 0) p.vx = 0;

      // Exact Motel Staircase Elevation
      this._updateElevation(p, dt, inp, wd);

      // Dynamic Reticle Accuracy Bloom (crouch + still = razor pinpoint headshot!)
      const moveBloom = Math.abs(p.vx) > 20 ? (wantSprint ? 16 : 8) : 0;
      const baseSpread = p.activeWeapon === 'doublebarrel' ? 24 : (p.crouching ? 4 : 8);
      const tgtSpread = baseSpread + moveBloom + p.recoilVisual * 1.4;
      p.reticleSpread += (tgtSpread - p.reticleSpread) * Math.min(1, dt * 14);

      // 3. TACTICAL HOTKEYS
      if (inp.consume('KeyF')) {
        p.flashlightOn = !p.flashlightOn;
        if (global.AudioSys) global.AudioSys.playFlashlight();
      }
      if (inp.consume('KeyR')) this.startReload(p);
      if (inp.consume('KeyH')) this.useMedkit(p);
      if (inp.consume('KeyG')) this.throwDecoy(p, wd);
      if (inp.consume('Digit1')) this.selectWeapon(p, 'pistol');
      if (inp.consume('Digit2') && p.ownedWeapons.includes('doublebarrel')) this.selectWeapon(p, 'doublebarrel');
      if (inp.wheelDelta !== 0 && p.ownedWeapons.length > 1) {
        const idx = (p.ownedWeapons.indexOf(p.activeWeapon) + (inp.wheelDelta > 0 ? 1 : -1) + p.ownedWeapons.length) % p.ownedWeapons.length;
        this.selectWeapon(p, p.ownedWeapons[idx]);
      }

      // 4. MELEE SHOVE / CROWBAR STRIKE ([V] or Right-Click!)
      if ((inp.consume('KeyV') || inp.rightJustPressed) && p.meleeCd <= 0) {
        this.performMelee(p, game);
      }

      // 5. FREE-AIM FIRING (Left Click or Space)
      if ((inp.mouseJustPressed || inp.consume('Space')) && p.fireCd <= 0 && !p.reloading && p.meleeSwing <= 0) {
        this.fire(p, game);
      }

      // 6. INTERACT [E]
      if (inp.consume('KeyE')) {
        game.tryInteract();
      }
    },

    _updateElevation(p, dt, inp, wd) {
      if (wd.scene !== 'exterior') {
        p.floor = 0; p.onStairs = null; p.y = wd.getActiveGroundY(wd.scene); return;
      }
      const upHeld = !!(inp.keys.KeyW || inp.keys.ArrowUp);
      const downHeld = !!(inp.keys.KeyS || inp.keys.ArrowDown);
      const lsApp = wd.wx(3, 0.222), lsBot = wd.wx(3, 0.246), lsTop = wd.wx(3, 0.448);
      const rsTop = wd.wx(3, 0.842), rsBot = wd.wx(3, 0.946), rsExt = wd.wx(3, 0.968);

      if (p.floor === 0 && !p.onStairs) {
        if (upHeld && Math.abs(p.x - lsBot) < 58) { p.onStairs = 'left'; p.crouching = false; }
        else if (upHeld && Math.abs(p.x - rsBot) < 58) { p.onStairs = 'right'; p.crouching = false; }
      }
      if (p.onStairs === 'left') {
        p.crouching = false;
        if (p.x <= lsBot) {
          const t0 = Math.max(0, Math.min(1, (p.x - lsApp) / Math.max(1, lsBot - lsApp)));
          p.y = wd.groundY + (wd.stairBotY - wd.groundY) * t0;
        } else {
          const t = Math.max(0, Math.min(1, (p.x - lsBot) / Math.max(1, lsTop - lsBot)));
          p.y = wd.stairBotY + (wd.balconyY - wd.stairBotY) * t;
        }
        if (p.x >= lsTop) { p.floor = 1; p.onStairs = null; p.y = wd.balconyY; }
        else if (p.x < lsApp - 4) { p.floor = 0; p.onStairs = null; p.y = wd.groundY; }
        return;
      }
      if (p.onStairs === 'right') {
        p.crouching = false;
        if (p.x >= rsBot) {
          const t0 = Math.max(0, Math.min(1, (rsExt - p.x) / Math.max(1, rsExt - rsBot)));
          p.y = wd.groundY + (wd.stairBotY - wd.groundY) * t0;
        } else {
          const t = Math.max(0, Math.min(1, (rsBot - p.x) / Math.max(1, rsBot - rsTop)));
          p.y = wd.stairBotY + (wd.balconyY - wd.stairBotY) * t;
        }
        if (p.x <= rsTop) { p.floor = 1; p.onStairs = null; p.y = wd.balconyY; }
        else if (p.x > rsExt + 4) { p.floor = 0; p.onStairs = null; p.y = wd.groundY; }
        return;
      }
      if (p.floor === 1) {
        p.y = wd.balconyY;
        if (p.x < lsTop) p.onStairs = 'left';
        else if (p.x > rsTop) p.onStairs = 'right';
        else if (downHeld && Math.abs(p.x - lsTop) < 36) p.onStairs = 'left';
        return;
      }
      p.y = wd.groundY;
    },

    selectWeapon(p, wid) {
      if (p.activeWeapon === wid || !p.ownedWeapons.includes(wid)) return;
      p.activeWeapon = wid;
      p.reloading = false;
      p.fireCd = 0.14;
      if (global.AudioSys) global.AudioSys.playPickup();
    },

    startReload(p) {
      if (p.reloading) return;
      const wid = p.activeWeapon;
      if (p.mag[wid] >= p.magCap[wid] || p.reserve[wid] <= 0) return;
      p.reloading = true;
      p.reloadTotal = wid === 'doublebarrel' ? 1.35 : 1.15;
      p.reloadTimer = p.reloadTotal;
      if (global.AudioSys) global.AudioSys.playReload();
    },

    fire(p, game) {
      const wid = p.activeWeapon;
      const wd = global.WorldData;
      if ((p.mag[wid] || 0) <= 0) {
        if ((p.reserve[wid] || 0) > 0) {
          this.startReload(p);
        } else {
          p.fireCd = 0.25;
          if (global.AudioSys) global.AudioSys.playDryClick();
          if (global.VfxSys) global.VfxSys.addCue(p.x, p.y - 135, 'ПУСТО — ЛОМ [V / ПКМ]', '#f87171', wd.scene);
        }
        return;
      }

      p.mag[wid] -= 1;
      p.weaponReady = true;
      p.shotKick = 1.0;

      const isShotgun = wid === 'doublebarrel';
      const silenced = !isShotgun && p.hasSilencer && p.silencerAttached;
      p.fireCd = isShotgun ? 0.44 : 0.24;
      p.muzzleFlash = silenced ? 0.035 : 0.075;
      p.recoilVisual = Math.min(18, p.recoilVisual + (isShotgun ? 14 : 6.5));

      if (global.AudioSys) {
        if (isShotgun) global.AudioSys.playShotgun();
        else global.AudioSys.playPistol(silenced);
      }
      game.addShake(isShotgun ? 6.5 : (silenced ? 1.4 : 3.0), isShotgun ? 0.16 : 0.09);

      const muz = global.StageWebGL && global.StageWebGL.lastHeroMuzzle;
      const sc = wd.getEntityScaleMult(wd.scene);
      // Use live WebGL muzzle only if it matches current facing (handles instant 180-deg mouse flicks!)
      const muzMatchesFacing = !!(muz && ((muz.worldX - p.x) * p.facing >= -6));
      const ox = muzMatchesFacing ? muz.worldX : (p.x + p.facing * 42 * sc);
      const oy = muzMatchesFacing ? muz.worldY : (p.y - (p.crouching ? 64 : 98) * sc);
      const baseAng = Math.atan2(p.aimWorldY - oy, p.aimWorldX - ox);

      // Physical bouncing brass / red shotgun shell casing!
      if (global.VfxSys) {
        global.VfxSys.spawnShell(
          ox - p.facing * 14 * sc, oy - 4,
          -p.facing * (70 + Math.random() * 55), -135 - Math.random() * 55,
          p.y - 2, wd.scene, isShotgun
        );
      }

      const pellets = isShotgun ? 6 : 1;
      const spreadRad = isShotgun ? 0.16 : Math.max(0.004, (p.reticleSpread - 4) * 0.0022);
      const maxRange = isShotgun ? 540 : 920;
      const dmgPerPellet = isShotgun ? 34 : (silenced ? 36 : 42);

      for (let k = 0; k < pellets; k++) {
        const ang = baseAng + (Math.random() - 0.5) * spreadRad * 2;
        const dx = Math.cos(ang);
        const dy = Math.sin(ang);

        const wallHit = wd.raycastSolidBlocker(ox, oy, dx, dy, maxRange, p.floor);
        let endT = wallHit.t;
        let endX = wallHit.x;
        let endY = wallHit.y;

        // 1. Check live FK zombie hitboxes FIRST so bullets stop inside a zombie instead of igniting props far behind!
        const zHit = global.ZombieSys.raycastHit(ox, oy, dx, dy, endT, wd.scene, p.floor);
        if (zHit) {
          endT = zHit.t; endX = zHit.x; endY = zHit.y;
        }

        // 2. Check shootable destructibles (fuel spill, lamps, windows!) ONLY in front of endT!
        const dHit = wd.checkRayDestructibles(ox, oy, dx, dy, endT, game);
        if (dHit && dHit.t < endT) {
          endT = dHit.t; endX = dHit.x; endY = dHit.y;
        } else if (zHit) {
          global.ZombieSys.damageZombie(zHit.zombie, dmgPerPellet, zHit.zone, dx >= 0 ? 1 : -1, isShotgun ? 24 : 10, game, false);
        } else if (wallHit.kind === 'metal' || wallHit.kind === 'ground') {
          if (global.VfxSys) global.VfxSys.spawnSparks(endX, endY, -dx, 5, '#fde047', wd.scene);
        }

        if (global.VfxSys) {
          global.VfxSys.addTracer(ox, oy, endX, endY, silenced ? 'rgba(203, 213, 225, 0.55)' : '#fef08a', isShotgun ? 1.8 : 2.2);
        }
      }

      // Gunshot noise alerts zombies (Silencer reduces noise dramatically!)
      const noiseRad = isShotgun ? 720 : (silenced ? 130 : 540);
      global.ZombieSys.alertBySound(p.x, p.floor, noiseRad, wd.scene, !silenced);
    },

    performMelee(p, game) {
      const wd = global.WorldData;
      if (p.stamina < 12) return;
      p.stamina = Math.max(0, p.stamina - 18);
      p.meleeSwing = 1.0;
      p.meleeCd = p.hasCrowbar ? 0.42 : 0.50;
      p.reloading = false;

      const reach = p.hasCrowbar ? 115 : 88;
      const dmg = p.hasCrowbar ? 52 : 22;
      const kb = p.hasCrowbar ? 54 : 42;
      let hitAny = false;

      const zs = global.ZombieSys.zombies;
      for (let i = 0; i < zs.length; i++) {
        const z = zs[i];
        if (z.dead || z.scene !== wd.scene || z.floor !== p.floor) continue;
        const dx = (z.x - p.x) * p.facing;
        if (dx >= -16 && dx <= reach) {
          hitAny = true;
          z.pouncePhase = 'none'; // Can interrupt a lunging zombie with a well-timed shove/crowbar!
          global.ZombieSys.damageZombie(z, dmg, 'torso', p.facing, kb, game, false);
        }
      }
      if (global.AudioSys) {
        if (hitAny && p.hasCrowbar) global.AudioSys.playCrowbar();
        else global.AudioSys.playDoor(true);
      }
      if (hitAny) game.addShake(4.5, 0.12);
    },

    throwDecoy(p, wd) {
      if (p.shells <= 0) return;
      p.shells -= 1;
      const tx = wd.resolveEntityX(p.x, p.x + p.facing * 270, true, p);
      wd.decoys.push({
        x: p.x + p.facing * 20, y: p.y - 76,
        sx: p.x + p.facing * 20, sy: p.y - 76,
        tx, ty: p.y - 4, t: 0, dur: 0.42, floor: p.floor, scene: wd.scene
      });
      if (global.AudioSys) global.AudioSys.playShellDrop();
    },

    useMedkit(p) {
      if (p.medkits <= 0 || p.hp >= p.maxHp) return false;
      p.medkits -= 1;
      const heal = 55;
      p.hp = Math.min(p.maxHp, p.hp + heal);
      if (global.AudioSys) global.AudioSys.playPickup();
      if (global.VfxSys) global.VfxSys.addCue(p.x, p.y - 135, '+' + heal + ' ОЗ', '#4ade80', global.WorldData.scene);
      return true;
    },

    damage(amount, game, pushDir) {
      const p = game.player;
      if (!p || p.invuln > 0 || game.ended) return;
      let eff = amount;
      if (p.armor > 0) {
        const abs = Math.min(p.armor, Math.max(1, Math.round(amount * 0.55)));
        p.armor = Math.max(0, p.armor - abs);
        eff = Math.max(1, amount - abs);
        if (global.VfxSys) global.VfxSys.spawnSparks(p.x, p.y - 78, -pushDir, 7, '#38bdf8', global.WorldData.scene);
      }
      p.hp = Math.max(0, p.hp - eff);
      p.invuln = 0.72;
      p.hurtFlash = 1.0;
      if (pushDir) p.x = global.WorldData.resolveEntityX(p.x, p.x + pushDir * 24, true, p);
      game.addShake(7.5, 0.18);
      if (global.AudioSys) global.AudioSys.playHurt();
      if (p.hp <= 0) game.finish(false);
    }
  };

  global.PlayerSys = PlayerSys;
})(window);
