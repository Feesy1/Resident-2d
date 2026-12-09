(function (global) {
  'use strict';

  // Clean Three.js Orthographic Stage for DQS 2D-Skeleton Characters
  const StageWebGL = {
    ready: false,
    canvas: null,
    renderer: null,
    scene: null,
    camera: null,
    viewW: 1280,
    viewH: 720,
    _shakeX: 0,
    _shakeY: 0,
    _cameraX: 0,
    _drawSeq: 0,
    _usedCount: 0,
    _activeFrame: false,
    _weaponTex: {},
    _weaponAspect: {},
    lastHeroMuzzle: null,

    init(canvasEl) {
      const T = global.THREE;
      if (!T) return false;
      if (this.renderer) return true;
      this.canvas = canvasEl || document.getElementById('puppet-canvas');
      if (!this.canvas) return false;
      try {
        this.renderer = new T.WebGLRenderer({
          canvas: this.canvas,
          alpha: true,
          premultipliedAlpha: true,
          antialias: true,
          depth: false,
          stencil: false,
          preserveDrawingBuffer: false,
          powerPreference: 'high-performance'
        });
      } catch (e) {
        console.warn('[StageWebGL] WebGL init failed:', e);
        return false;
      }
      this.renderer.setClearColor(0x000000, 0);
      this.renderer.outputEncoding = T.sRGBEncoding;

      this.scene = new T.Scene();
      this.scene.autoUpdate = false;
      this.camera = new T.OrthographicCamera(0, 1280, 720, 0, -1000, 1000);
      this.camera.position.set(0, 0, 500);
      this.camera.lookAt(0, 0, 0);
      this.camera.updateMatrixWorld(true);
      this._buildCustomProps();
      this.ready = true;
      return true;
    },

    _buildCustomProps() {
      const T = global.THREE;
      // 1. Crisp hand-inked dark-comic Heavy Red Crowbar texture
      const cb = document.createElement('canvas');
      cb.width = 180; cb.height = 52;
      const cg = cb.getContext('2d');
      cg.lineCap = 'round'; cg.lineJoin = 'round';
      // Black comic outline
      cg.strokeStyle = '#090d16'; cg.lineWidth = 14;
      cg.beginPath();
      cg.moveTo(18, 28); cg.lineTo(132, 26); cg.quadraticCurveTo(156, 25, 162, 10);
      cg.moveTo(18, 28); cg.lineTo(8, 34);
      cg.stroke();
      // Matte red steel shaft
      cg.strokeStyle = '#991b1b'; cg.lineWidth = 8.5;
      cg.beginPath(); cg.moveTo(32, 28); cg.lineTo(126, 26); cg.stroke();
      cg.strokeStyle = '#dc2626'; cg.lineWidth = 3.2;
      cg.beginPath(); cg.moveTo(36, 25.5); cg.lineTo(124, 24); cg.stroke();
      // Steel forged hook & flat pry tip
      cg.strokeStyle = '#64748b'; cg.lineWidth = 8;
      cg.beginPath();
      cg.moveTo(126, 26); cg.quadraticCurveTo(154, 25, 162, 10);
      cg.moveTo(32, 28); cg.lineTo(10, 33);
      cg.stroke();
      cg.strokeStyle = '#cbd5e1'; cg.lineWidth = 2.5;
      cg.beginPath(); cg.moveTo(130, 23.5); cg.quadraticCurveTo(152, 22, 160, 10); cg.stroke();
      const cbTex = new T.CanvasTexture(cb);
      cbTex.encoding = T.sRGBEncoding;
      cbTex.minFilter = T.LinearFilter;
      cbTex.magFilter = T.LinearFilter;
      cbTex.generateMipmaps = false;
      cbTex.needsUpdate = true;
      this._weaponTex.crowbar = cbTex;
      this._weaponAspect.crowbar = cb.width / cb.height;

      // 2. Crisp matte-black Tactical Pistol Suppressor cylinder
      const sp = document.createElement('canvas');
      sp.width = 76; sp.height = 24;
      const sg = sp.getContext('2d');
      sg.fillStyle = '#090d16';
      sg.fillRect(1, 3, 74, 18);
      sg.fillStyle = '#1e293b';
      sg.fillRect(3, 5, 70, 14);
      sg.fillStyle = '#475569';
      sg.fillRect(4, 6, 68, 4);
      sg.fillStyle = '#0f172a';
      sg.fillRect(4, 15, 68, 3);
      // Baffle knurling lines
      sg.fillStyle = '#334155';
      for (let x = 14; x < 64; x += 10) sg.fillRect(x, 6, 2, 12);
      const spTex = new T.CanvasTexture(sp);
      spTex.encoding = T.sRGBEncoding;
      spTex.minFilter = T.LinearFilter;
      spTex.magFilter = T.LinearFilter;
      spTex.generateMipmaps = false;
      spTex.needsUpdate = true;
      this._weaponTex.suppressor = spTex;
      this._weaponAspect.suppressor = sp.width / sp.height;
    },

    resize(w, h) {
      if (!this.renderer) return;
      const dpr = Math.max(1, Math.min(global.devicePixelRatio || 1, 2));
      const rw = Math.max(1, Math.floor(w * dpr));
      const rh = Math.max(1, Math.floor(h * dpr));
      if (this.viewW === w && this.viewH === h && this.canvas.width === rw && this.canvas.height === rh) return;
      this.viewW = w;
      this.viewH = h;
      this.renderer.setPixelRatio(dpr);
      this.renderer.setSize(w, h, false);
      this._applyCamera(w, h, this._shakeX, this._shakeY);
    },

    _applyCamera(w, h, sx, sy) {
      if (!this.camera) return;
      this.camera.left = -sx;
      this.camera.right = w - sx;
      this.camera.top = h + sy;
      this.camera.bottom = sy;
      this.camera.updateProjectionMatrix();
    },

    beginFrame(w, h, cameraX, shakeX, shakeY) {
      if (!this.ready) return;
      this._cameraX = cameraX || 0;
      this._shakeX = shakeX || 0;
      this._shakeY = shakeY || 0;
      this.resize(w, h);
      this._applyCamera(w, h, this._shakeX, this._shakeY);
      this._drawSeq = 0;
      this._usedCount = 0;
      this._activeFrame = true;
      this.lastHeroMuzzle = null;
      if (global.DQSRig && global.DQSRig.beginFrame) global.DQSRig.beginFrame();
    },

    endFrame() {
      if (!this.ready || !this._activeFrame) return;
      this._activeFrame = false;
      this.scene.updateMatrixWorld(true);
      this.renderer.render(this.scene, this.camera);
    }
  };

  global.StageWebGL = StageWebGL;
})(window);
