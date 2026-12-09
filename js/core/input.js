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
