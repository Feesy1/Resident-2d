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
        if (!this._canvas) return;
        const rect = this._canvas.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return;
        const game = global.Game;
        const vw = (game && game.viewW) || 1280;
        const vh = (game && game.viewH) || 720;
        this.mouseScreenX = ((clientX - rect.left) / rect.width) * vw;
        this.mouseScreenY = ((clientY - rect.top) / rect.height) * vh;
        this.hasMovedMouse = true;
      };

      window.addEventListener('mousemove', (e) => updateMouse(e.clientX, e.clientY));

      window.addEventListener('mousedown', (e) => {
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

    _enableTouchMode() {
      if (this.isTouch) return;
      this.isTouch = true;
      if (document.body) document.body.classList.add('is-touch');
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

    _initTouchControls(updateMouse) {
      const forceTouch = /[?&]touch=1\b/.test(window.location.search || '');
      const coarse = forceTouch ||
                     (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) ||
                     ('ontouchstart' in window) ||
                     (navigator.maxTouchPoints > 0);
      if (coarse) this._enableTouchMode();

      const bindHold = (id, keyCode, onStartExtra) => {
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
          if (onStartExtra) onStartExtra();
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

      bindHold('tc-left', 'KeyA', () => {
        const game = global.Game;
        if (game && game.player) {
          this.mouseScreenX = (game.player.x - game.cameraX) - 220;
          this.mouseScreenY = (game.player.y - (game.player.crouching ? 62 : 98)) - (game.cameraY || 0);
        }
      });
      bindHold('tc-right', 'KeyD', () => {
        const game = global.Game;
        if (game && game.player) {
          this.mouseScreenX = (game.player.x - game.cameraX) + 220;
          this.mouseScreenY = (game.player.y - (game.player.crouching ? 62 : 98)) - (game.cameraY || 0);
        }
      });
      bindHold('tc-sprint', 'ShiftLeft');
      bindTap('tc-crouch', 'KeyC');
      bindTap('tc-reload', 'KeyR');
      bindTap('tc-shove', 'KeyV');
      bindTap('tc-interact', 'KeyE');

      const fireBtn = document.getElementById('tc-fire');
      if (fireBtn) {
        fireBtn.addEventListener('touchstart', (e) => {
          e.preventDefault();
          e.stopPropagation();
          this._enableTouchMode();
          if (global.AudioSys && global.AudioSys.unlock) global.AudioSys.unlock();
          this._aimAutoForTouch();
          this.mouseJustPressed = true;
          this.mouseDown = true;
          fireBtn.classList.add('is-pressed');
        }, { passive: false });
        const stopFire = (e) => {
          e.preventDefault();
          this.mouseDown = false;
          fireBtn.classList.remove('is-pressed');
        };
        fireBtn.addEventListener('touchend', stopFire, { passive: false });
        fireBtn.addEventListener('touchcancel', stopFire, { passive: false });
      }

      // Direct tap-to-aim & shoot anywhere on the open game canvas
      let aimTouchId = null;
      window.addEventListener('touchstart', (e) => {
        this._enableTouchMode();
        if (e.target && e.target.closest && e.target.closest('.ui-panel, .modal-card, .title-overlay, button, #touch-controls')) return;
        const t = e.changedTouches && e.changedTouches[0];
        if (!t) return;
        e.preventDefault();
        if (global.AudioSys && global.AudioSys.unlock) global.AudioSys.unlock();
        aimTouchId = t.identifier;
        updateMouse(t.clientX, t.clientY);
        this.mouseJustPressed = true;
        this.mouseDown = true;
      }, { passive: false });

      window.addEventListener('touchmove', (e) => {
        if (aimTouchId === null) return;
        for (let i = 0; i < e.changedTouches.length; i++) {
          const t = e.changedTouches[i];
          if (t.identifier === aimTouchId) {
            e.preventDefault();
            updateMouse(t.clientX, t.clientY);
            break;
          }
        }
      }, { passive: false });

      const endAimTouch = (e) => {
        if (aimTouchId === null) return;
        for (let i = 0; i < e.changedTouches.length; i++) {
          if (e.changedTouches[i].identifier === aimTouchId) {
            aimTouchId = null;
            this.mouseDown = false;
            break;
          }
        }
      };
      window.addEventListener('touchend', endAimTouch, { passive: true });
      window.addEventListener('touchcancel', endAimTouch, { passive: true });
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
