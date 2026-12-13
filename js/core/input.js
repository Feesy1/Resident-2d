(function (global) {
  'use strict';

  const InputSys = {
    keys: {},
    justPressed: {},
    mouseScreenX: 740,
    mouseScreenY: 500,
    mouseDown: false,
    mouseJustPressed: false,
    rightDown: false,
    rightJustPressed: false,
    wheelDelta: 0,
    hasMovedMouse: false,
    isTouch: false,
    _modeLock: null,
    touchAiming: false,
    touchAimCancel: false,
    _aimDragged: false,
    _aimFacing: 1,
    _aimPitchDeg: 0,
    _rect: { left: 0, top: 0, width: 1280, height: 720 },

    updateRect() {
      const el = this._canvas || document.getElementById('game-root');
      if (!el || !el.getBoundingClientRect) return;
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        this._rect.left = r.left;
        this._rect.top = r.top;
        this._rect.width = r.width;
        this._rect.height = r.height;
      }
    },

    syncTouchAim(game) {
      if (!this.touchAiming || this.touchAimCancel || !game || !game.player) return;
      const p = game.player;
      if (!this._aimDragged) {
        this._aimAutoForTouch(p.facing);
        return;
      }
      const pitchRad = this._aimPitchDeg * (Math.PI / 180);
      const sc = global.WorldData ? global.WorldData.getScaleAtY(p.y) : 1;
      const shoulderY = p.y - (p.crouching ? 62 : 98) * sc;
      const aimDist = 300;
      const aimWX = p.x + this._aimFacing * Math.cos(pitchRad) * aimDist;
      const aimWY = shoulderY - Math.sin(pitchRad) * aimDist;
      this.mouseScreenX = aimWX - game.cameraX;
      this.mouseScreenY = aimWY - (game.cameraY || 0);
    },

    init(canvasEl) {
      this._canvas = canvasEl;

      window.addEventListener('keydown', (e) => {
        if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) {
          e.preventDefault();
        }
        if (!this.keys[e.code]) this.justPressed[e.code] = true;
        this.keys[e.code] = true;
      });

      window.addEventListener('keyup', (e) => {
        this.keys[e.code] = false;
      });

      window.addEventListener('blur', () => {
        this.keys = {};
        this.mouseDown = false;
        this.rightDown = false;
      });

      const updateMouse = (clientX, clientY) => {
        const rect = this._rect;
        if (!rect || rect.width <= 0 || rect.height <= 0) return;
        const game = global.Game;
        const vw = (game && game.viewW) || 1280;
        const vh = (game && game.viewH) || 720;
        this.mouseScreenX = ((clientX - rect.left) / rect.width) * vw;
        this.mouseScreenY = ((clientY - rect.top) / rect.height) * vh;
        this.hasMovedMouse = true;
      };

      this.updateRect();
      window.addEventListener('mousemove', (e) => updateMouse(e.clientX, e.clientY), { passive: true });

      window.addEventListener('pointerdown', (e) => {
        if (e.pointerType === 'mouse' && this._modeLock !== 'touch') {
          this._setTouchMode(false);
        }
      });

      window.addEventListener('mousedown', (e) => {
        if (this.isTouch) return;
        if (e.target && e.target.closest && e.target.closest('.ui-panel, .modal-card, .title-overlay, button')) return;
        updateMouse(e.clientX, e.clientY);
        if (global.AudioSys && global.AudioSys.unlock) global.AudioSys.unlock();
        if (e.button === 0) {
          if (!this.mouseDown) this.mouseJustPressed = true;
          this.mouseDown = true;
        } else if (e.button === 2) {
          if (!this.rightDown) this.rightJustPressed = true;
          this.rightDown = true;
        }
      });

      window.addEventListener('mouseup', (e) => {
        if (e.button === 0) this.mouseDown = false;
        if (e.button === 2) this.rightDown = false;
      });

      window.addEventListener('contextmenu', (e) => {
        if (e.target && (e.target.tagName === 'CANVAS' || e.target.id === 'game-root')) {
          e.preventDefault();
        }
      });

      window.addEventListener('wheel', (e) => {
        if (Math.abs(e.deltaY) > 4) this.wheelDelta += (e.deltaY > 0 ? 1 : -1);
      }, { passive: true });

      this._initTouchControls(updateMouse);
    },

    _setTouchMode(enabled) {
      const next = !!enabled;
      if (this.isTouch === next && document.body && document.body.classList.contains('is-touch') === next) return;
      this.isTouch = next;
      if (document.body) document.body.classList.toggle('is-touch', next);
      if (!next) {
        this.touchAiming = false;
        this.touchAimCancel = false;
      }
      if (global.Game && global.Game._resize) global.Game._resize(true);
    },

    _enableTouchMode() {
      if (this._modeLock === 'pc') return;
      this._setTouchMode(true);
    },

    _aimAutoForTouch(facingHint) {
      const game = global.Game;
      const p = game && game.player;
      const wd = global.WorldData;
      if (!game || !p || !wd) return;
      const zs = global.ZombieSys ? global.ZombieSys.zombies : [];
      let best = null;
      let bestDist = 760;
      for (let i = 0; i < zs.length; i++) {
        const z = zs[i];
        if (!z || z.dead) continue;
        const dx = z.x - p.x;
        const sx = z.x - game.cameraX;
        if (sx < -40 || sx > game.viewW + 40) continue;
        const d = Math.abs(dx);
        if (d < bestDist) {
          bestDist = d;
          best = z;
        }
      }
      const camY = game.cameraY || 0;
      if (best && best._hitboxes && best._hitboxes.head) {
        this.mouseScreenX = best._hitboxes.head.x - game.cameraX;
        this.mouseScreenY = (best._hitboxes.head.y + 4) - camY;
      } else if (best) {
        this.mouseScreenX = best.x - game.cameraX;
        this.mouseScreenY = (best.y - 108) - camY;
      } else {
        const dir = facingHint || p.facing || 1;
        this.mouseScreenX = (p.x - game.cameraX) + dir * 240;
        this.mouseScreenY = (p.y - (p.crouching ? 62 : 98)) - camY;
      }
    },

    _initTouchControls() {
      const qs = window.location.search || '';
      const forcePc = /[?&](pc=1|mode=pc)\b/i.test(qs);
      const forceTouch = /[?&](touch=1|mode=mobile)\b/i.test(qs);
      if (forcePc) {
        this._modeLock = 'pc';
        this._setTouchMode(false);
      } else if (forceTouch) {
        this._modeLock = 'touch';
        this._setTouchMode(true);
      } else {
        // Strict mobile detection: NEVER falsely trigger on Windows PCs with maxTouchPoints > 0!
        const hasCoarse = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
        const hasFine = !!(window.matchMedia && window.matchMedia('(pointer: fine)').matches);
        const mobileUa = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');
        if (mobileUa || (hasCoarse && !hasFine)) {
          this._setTouchMode(true);
        } else {
          this._setTouchMode(false);
        }
      }

      // Any real touch switches to touch mode unless explicitly locked to PC (?pc=1)
      window.addEventListener('touchstart', () => this._enableTouchMode(), { passive: true });

      const pointAimForward = (dir) => {
        const game = global.Game;
        if (!game || !game.player || this.touchAiming) return;
        const p = game.player;
        const sc = global.WorldData ? global.WorldData.getScaleAtY(p.y) : 1;
        this.mouseScreenX = (p.x - game.cameraX) + dir * 240;
        this.mouseScreenY = (p.y - (p.crouching ? 62 : 98) * sc) - (game.cameraY || 0);
      };

      // 1. Unified 2.5D Virtual Thumb Pad — glide in ALL directions (X + Depth Y!) without lifting!
      const movePad = document.getElementById('tc-move-pad');
      const moveKnob = document.getElementById('tc-move-knob');
      let moveTouchId = null;
      this.touchMoveX = 0;
      this.touchMoveY = 0;

      const applyMoveFromXY = (clientX, clientY) => {
        if (!movePad) return;
        const r = movePad.getBoundingClientRect();
        const cx = r.left + r.width * 0.5;
        const cy = r.top + r.height * 0.5;
        const maxR = Math.max(24, Math.min(r.width, r.height) * 0.38);
        const dx = clientX - cx;
        const dy = clientY - cy;
        const dist = Math.hypot(dx, dy);
        const normX = dist > 7 ? Math.max(-1, Math.min(1, dx / maxR)) : 0;
        const normY = dist > 7 ? Math.max(-1, Math.min(1, dy / maxR)) : 0;
        this.touchMoveX = normX;
        this.touchMoveY = normY;
        this.keys.KeyA = normX < -0.22;
        this.keys.KeyD = normX > 0.22;
        this.keys.KeyW = normY < -0.28;
        this.keys.KeyS = normY > 0.28;
        const clampK = dist > maxR ? (maxR / dist) : 1;
        if (moveKnob) {
          moveKnob.style.transform = 'translate(' + (dx * clampK).toFixed(1) + 'px,' + (dy * clampK).toFixed(1) + 'px)';
        }
        movePad.classList.add('is-active');
        if (Math.abs(normX) > 0.22) pointAimForward(normX < 0 ? -1 : 1);
      };

      const releaseMove = () => {
        moveTouchId = null;
        this.touchMoveX = 0;
        this.touchMoveY = 0;
        this.keys.KeyA = false;
        this.keys.KeyD = false;
        this.keys.KeyW = false;
        this.keys.KeyS = false;
        if (moveKnob) moveKnob.style.transform = '';
        if (movePad) movePad.classList.remove('is-active');
      };

      if (movePad) {
        movePad.addEventListener('touchstart', (e) => {
          e.preventDefault();
          e.stopPropagation();
          this._enableTouchMode();
          if (global.AudioSys && global.AudioSys.unlock) global.AudioSys.unlock();
          const t = e.changedTouches && e.changedTouches[0];
          if (!t) return;
          moveTouchId = t.identifier;
          applyMoveFromXY(t.clientX, t.clientY);
        }, { passive: false });

        movePad.addEventListener('touchmove', (e) => {
          if (moveTouchId === null) return;
          for (let i = 0; i < e.changedTouches.length; i++) {
            const t = e.changedTouches[i];
            if (t.identifier === moveTouchId) {
              e.preventDefault();
              e.stopPropagation();
              applyMoveFromXY(t.clientX, t.clientY);
              break;
            }
          }
        }, { passive: false });

        const onMoveEnd = (e) => {
          if (moveTouchId === null) return;
          for (let i = 0; i < e.changedTouches.length; i++) {
            if (e.changedTouches[i].identifier === moveTouchId) {
              e.preventDefault();
              releaseMove();
              break;
            }
          }
        };
        movePad.addEventListener('touchend', onMoveEnd, { passive: false });
        movePad.addEventListener('touchcancel', onMoveEnd, { passive: false });
      }

      const bindHold = (id, keyCode) => {
        const el = document.getElementById(id);
        if (!el) return;
        const down = (e) => {
          e.preventDefault();
          e.stopPropagation();
          this._enableTouchMode();
          if (global.AudioSys && global.AudioSys.unlock) global.AudioSys.unlock();
          if (!this.keys[keyCode]) this.justPressed[keyCode] = true;
          this.keys[keyCode] = true;
          el.classList.add('is-pressed');
        };
        const up = (e) => {
          e.preventDefault();
          e.stopPropagation();
          this.keys[keyCode] = false;
          el.classList.remove('is-pressed');
        };
        el.addEventListener('touchstart', down, { passive: false });
        el.addEventListener('touchend', up, { passive: false });
        el.addEventListener('touchcancel', up, { passive: false });
      };

      const bindTap = (id, keyCode) => {
        const el = document.getElementById(id);
        if (!el) return;
        el.addEventListener('touchstart', (e) => {
          e.preventDefault();
          e.stopPropagation();
          this._enableTouchMode();
          if (global.AudioSys && global.AudioSys.unlock) global.AudioSys.unlock();
          this.justPressed[keyCode] = true;
          el.classList.add('is-pressed');
        }, { passive: false });
        const release = (e) => {
          e.preventDefault();
          el.classList.remove('is-pressed');
        };
        el.addEventListener('touchend', release, { passive: false });
        el.addEventListener('touchcancel', release, { passive: false });
      };

      bindHold('tc-sprint', 'ShiftLeft');
      bindTap('tc-crouch', 'KeyC');
      bindTap('tc-flare', 'KeyG');
      bindTap('tc-weapon', 'KeyX');
      bindTap('tc-reload', 'KeyR');
      bindTap('tc-shove', 'KeyV');
      bindTap('tc-interact', 'KeyE');

      // 2. AIM-STICK ON «ОГОНЬ» BUTTON:
      //    - Hold & drag = live laser sight (head / chest / legs, left or right)
      //    - Drag onto «✕ ОТМЕНА» pill = cancel shot without wasting a bullet!
      //    - Release finger = fire 1 exact shot along the aimed laser!
      //    - Accidental touches on the open game canvas NEVER shoot!
      const fireBtn = document.getElementById('tc-fire');
      const fireKnob = document.getElementById('tc-fire-knob');
      const cancelEl = document.getElementById('tc-cancel');
      let fireTouchId = null;
      let fireOriginX = 0;
      let fireOriginY = 0;
      let fireDragged = false;
      let aimFacing = 1;

      const setAimVisual = (active, cancelled, kx, ky) => {
        this.touchAiming = active;
        this.touchAimCancel = cancelled;
        if (fireBtn) {
          fireBtn.classList.toggle('is-aiming', active && !cancelled);
          fireBtn.classList.toggle('is-cancel', active && cancelled);
        }
        if (fireKnob) {
          fireKnob.style.transform = active ? ('translate(' + kx.toFixed(1) + 'px,' + ky.toFixed(1) + 'px)') : '';
          fireKnob.textContent = active ? (cancelled ? '✕' : 'ЦЕЛЬ') : 'ОГОНЬ';
        }
        if (cancelEl) {
          cancelEl.classList.toggle('is-visible', active);
          cancelEl.classList.toggle('is-hot', active && cancelled);
        }
      };

      const updateAimFromTouch = (clientX, clientY) => {
        const dx = clientX - fireOriginX;
        const dy = clientY - fireOriginY;
        const dist = Math.hypot(dx, dy);
        if (dist >= 11) fireDragged = true;

        // Check if thumb entered «✕ ОТМЕНА» cancel zone (generous +18px hit pad)
        let inCancel = false;
        if (cancelEl) {
          const cr = cancelEl.getBoundingClientRect();
          const pad = 18;
          if (clientX >= cr.left - pad && clientX <= cr.right + pad &&
              clientY >= cr.top - pad && clientY <= cr.bottom + pad) {
            inCancel = true;
          }
        }

        const maxR = 28;
        const clampScale = dist > maxR ? (maxR / dist) : 1;
        setAimVisual(true, inCancel, dx * clampScale, dy * clampScale);

        if (inCancel) return;

        const game = global.Game;
        const p = game && game.player;
        if (!game || !p) return;

        if (!fireDragged) {
          this._aimDragged = false;
          this._aimAutoForTouch(p.facing);
          aimFacing = p.facing || 1;
          this._aimFacing = aimFacing;
          return;
        }

        // Only flip facing horizontally if user deliberately pulls left/right (> 18px)
        // so tiny vertical head/leg adjustments never accidentally spin the hero around!
        if (dx < -18) aimFacing = -1;
        else if (dx > 18) aimFacing = 1;

        this._aimDragged = true;
        this._aimFacing = aimFacing;
        this._aimPitchDeg = Math.max(-42, Math.min(44, (-dy / 44) * 44));
        this.syncTouchAim(game);
      };

      if (fireBtn) {
        fireBtn.addEventListener('touchstart', (e) => {
          e.preventDefault();
          e.stopPropagation();
          this._enableTouchMode();
          if (global.AudioSys && global.AudioSys.unlock) global.AudioSys.unlock();
          const t = e.changedTouches && e.changedTouches[0];
          if (!t) return;
          const game = global.Game;
          fireTouchId = t.identifier;
          fireOriginX = t.clientX;
          fireOriginY = t.clientY;
          fireDragged = false;
          aimFacing = (game && game.player && game.player.facing) || 1;
          setAimVisual(true, false, 0, 0);
          this._aimAutoForTouch(aimFacing);
        }, { passive: false });

        fireBtn.addEventListener('touchmove', (e) => {
          if (fireTouchId === null) return;
          for (let i = 0; i < e.changedTouches.length; i++) {
            const t = e.changedTouches[i];
            if (t.identifier === fireTouchId) {
              e.preventDefault();
              e.stopPropagation();
              updateAimFromTouch(t.clientX, t.clientY);
              break;
            }
          }
        }, { passive: false });

        const finishFire = (e, forceCancel) => {
          if (fireTouchId === null) return;
          for (let i = 0; i < e.changedTouches.length; i++) {
            const t = e.changedTouches[i];
            if (t.identifier === fireTouchId) {
              e.preventDefault();
              e.stopPropagation();
              if (!forceCancel) updateAimFromTouch(t.clientX, t.clientY);
              const cancelled = forceCancel || this.touchAimCancel;
              fireTouchId = null;
              setAimVisual(false, false, 0, 0);
              if (!cancelled) {
                this.mouseJustPressed = true;
              }
              break;
            }
          }
        };
        fireBtn.addEventListener('touchend', (e) => finishFire(e, false), { passive: false });
        fireBtn.addEventListener('touchcancel', (e) => finishFire(e, true), { passive: false });
      }
    },

    consume(code) {
      if (this.justPressed[code]) {
        this.justPressed[code] = false;
        return true;
      }
      return false;
    },

    endFrame() {
      for (const k in this.justPressed) this.justPressed[k] = false;
      this.mouseJustPressed = false;
      this.rightJustPressed = false;
      this.wheelDelta = 0;
    }
  };

  global.InputSys = InputSys;
})(window);
