(function (global) {
  'use strict';

  // ============================================================================
  // UNIFIED WEBGL2 2D NORMAL-MAPPED & EMISSIVE LIGHTING ENGINE
  // Renders ALL foreground world layers (Highway A & B, Patrol Cruiser, Red Sedan,
  // Concrete Barrier, Sawhorse, Partner Gear, Road Flare, Wet Blood Decals),
  // razor-sharp DQS Characters (police_v2 & walker_v6), AND smooth GPU volumetric
  // rain-mist haze through ONE shared 8-light pipeline!
  // ============================================================================

  const MAX_LIGHTS = 8;

  // Shared GLSL light uniform declarations & unified world-space lighting helper
  const GLSL_LIGHTS_DECL = `
    uniform vec4 uLightPos[${MAX_LIGHTS}]; // xy = worldPos, z = radius, w = heightZ
    uniform vec4 uLightCol[${MAX_LIGHTS}]; // rgb = color, a = intensity
    uniform vec4 uLightDir[${MAX_LIGHTS}]; // xy = spotDir (screen Y-down), z = cosInner, w = cosOuter (<-0.5 = point)
    uniform vec3 uAmbient;
    uniform float uLightning;
    uniform float uTime;
    uniform float uCamX;
    uniform float uViewH;
  `;

  // --------------------------------------------------------------------------
  // 1. WORLD 2D NORMAL-MAPPED + WET SPECULAR + MULTI-CHANNEL EMISSIVE SHADER
  // --------------------------------------------------------------------------
  const WORLD_VERT = `
    varying vec2 vUv;
    varying vec2 vWorldPos;
    uniform float uFlipX;
    uniform float uCamX;
    uniform float uViewH;
    void main() {
      vUv = uFlipX < 0.0 ? vec2(1.0 - uv.x, uv.y) : uv;
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vWorldPos = vec2(wp.x + uCamX, uViewH - wp.y);
      gl_Position = projectionMatrix * viewMatrix * wp;
    }
  `;

  const WORLD_FRAG = `
    precision highp float;
    varying vec2 vUv;
    varying vec2 vWorldPos;
    uniform sampler2D uMap;
    uniform sampler2D uNormalMap;
    uniform sampler2D uEmissiveMap;
    uniform float uHasNormal;
    uniform float uHasEmissive;
    uniform float uFlipX;
    uniform float uOpacity;
    uniform float uWetBoost;
    uniform vec3 uEmsColR;
    uniform vec3 uEmsColG;
    uniform vec3 uEmsColB;
    ${GLSL_LIGHTS_DECL}

    void main() {
      vec4 albedo = texture2D(uMap, vUv);
      if (albedo.a < 0.015) discard;

      vec3 N = vec3(0.0, 0.15, 0.98);
      float wetness = 0.16;
      if (uHasNormal > 0.5) {
        vec4 ns = texture2D(uNormalMap, vUv);
        vec3 nDec = ns.rgb * 2.0 - 1.0;
        N = normalize(vec3(nDec.x * uFlipX, nDec.y, max(0.28, nDec.z)));
        wetness = clamp(ns.a * uWetBoost, 0.0, 1.0);
      }

      // Unified stormy night ambient + storm lightning flash
      vec3 lit = uAmbient + uLightning * vec3(0.46, 0.56, 0.72);
      vec3 specSum = vec3(0.0);

      for (int i = 0; i < ${MAX_LIGHTS}; i++) {
        vec4 lp = uLightPos[i];
        vec4 lc = uLightCol[i];
        if (lc.a <= 0.001) continue;

        vec2 d2 = vWorldPos - lp.xy;
        float dist2 = dot(d2, d2);
        if (dist2 >= lp.z * lp.z) continue;
        float dist = sqrt(dist2);

        float att = clamp(1.0 - dist / max(1.0, lp.z), 0.0, 1.0);
        att = att * att * (3.0 - 2.0 * att);

        vec4 ld = uLightDir[i];
        if (ld.w > -0.5) {
          vec2 dir2 = d2 / max(dist, 0.001);
          float cAng = dot(dir2, ld.xy);
          att *= smoothstep(ld.w, ld.z, cAng);
        }
        if (att <= 0.001) continue;

        // Y-up vector from pixel toward light (in screen-down coords, light above => vWorldPos.y - lp.y > 0)
        vec3 L = normalize(vec3(lp.x - vWorldPos.x, vWorldPos.y - lp.y, lp.w));
        float ndl = max(0.0, dot(N, L));
        float diff = ndl * 0.80 + 0.20;
        lit += lc.rgb * (lc.a * att * diff);

        // Real wet-asphalt / wet-metal Blinn-Phong specular highlight (fast poly power, zero pow()!)
        if (wetness > 0.04) {
          vec3 H = normalize(L + vec3(0.0, 0.0, 1.0));
          float ndh = max(0.0, dot(N, H));
          if (ndh > 0.25) {
            float p2 = ndh * ndh;
            float p4 = p2 * p2;
            float p8 = p4 * p4;
            float sp = p8 * p8 * mix(1.0, p8 * p4, wetness);
            specSum += lc.rgb * (lc.a * att * sp * wetness * 0.72);
          }
        }
      }

      vec3 emsSum = vec3(0.0);
      if (uHasEmissive > 0.5) {
        vec3 e = texture2D(uEmissiveMap, vUv).rgb;
        emsSum = e.r * uEmsColR + e.g * uEmsColG + e.b * uEmsColB;
      }

      vec3 col = albedo.rgb * lit + specSum + emsSum;
      // Soft filmic shoulder keeps glowing bulbs rich and prevents harsh clipping
      col = col / (vec3(1.0) + col * 0.14);
      gl_FragColor = vec4(col, albedo.a * uOpacity);
    }
  `;

  // --------------------------------------------------------------------------
  // 2. RAZOR-SHARP UNSTRETCHED DQS CHARACTER SHADER (ZERO BLUR, ZERO SHIMMER,
  //    LIT BY THE EXACT SAME 8 GPU LIGHTS AS THE WORLD!)
  // --------------------------------------------------------------------------
  const DQS_VERT = `
    varying vec2 vUv;
    varying vec2 vWorldPos;
    varying vec2 vLocalPos;
    uniform vec2 uUvOffset;
    uniform float uCamX;
    uniform float uViewH;
    void main() {
      vUv = uv + uUvOffset;
      vLocalPos = position.xy;
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vWorldPos = vec2(wp.x + uCamX, uViewH - wp.y);
      gl_Position = projectionMatrix * viewMatrix * wp;
    }
  `;

  const DQS_FRAG = `
    precision highp float;
    varying vec2 vUv;
    varying vec2 vWorldPos;
    varying vec2 vLocalPos;
    uniform sampler2D uMap;
    uniform vec3 uTint;
    uniform float uOpacity;
    uniform float uFlash;
    uniform float uSharp;
    uniform vec2 uTexel;
    ${GLSL_LIGHTS_DECL}

    void main() {
      vec4 c0 = texture2D(uMap, vUv);
      if (c0.a < 0.02) discard;
      vec3 sharpRgb = c0.rgb;
      if (uSharp > 0.5) {
        vec3 cL = texture2D(uMap, vUv - vec2(uTexel.x, 0.0)).rgb;
        vec3 cR = texture2D(uMap, vUv + vec2(uTexel.x, 0.0)).rgb;
        vec3 cU = texture2D(uMap, vUv - vec2(0.0, uTexel.y)).rgb;
        vec3 cD = texture2D(uMap, vUv + vec2(0.0, uTexel.y)).rgb;
        vec3 avg = (cL + cR + cU + cD) * 0.25;
        sharpRgb = clamp(c0.rgb * 1.42 - avg * 0.42, 0.0, 1.0);
      }

      // Smooth cylindrical character normal so streetlamps & siren wrap around head/shoulders/vest!
      float nx = clamp(vLocalPos.x / 34.0, -0.75, 0.75);
      float ny = clamp((vLocalPos.y - 72.0) / 85.0, -0.35, 0.65);
      vec3 N = normalize(vec3(nx, ny, 0.85));

      vec3 lit = (uAmbient * 1.12) + uLightning * vec3(0.46, 0.56, 0.72);
      for (int i = 0; i < ${MAX_LIGHTS}; i++) {
        vec4 lp = uLightPos[i];
        vec4 lc = uLightCol[i];
        if (lc.a <= 0.001) continue;

        vec2 d2 = vWorldPos - lp.xy;
        float dist2 = dot(d2, d2);
        if (dist2 >= lp.z * lp.z) continue;
        float dist = sqrt(dist2);

        float att = clamp(1.0 - dist / max(1.0, lp.z), 0.0, 1.0);
        att = att * att * (3.0 - 2.0 * att);

        vec4 ld = uLightDir[i];
        if (ld.w > -0.5) {
          vec2 dir2 = d2 / max(dist, 0.001);
          float cAng = dot(dir2, ld.xy);
          att *= smoothstep(ld.w, ld.z, cAng);
        }
        if (att <= 0.001) continue;

        vec3 L = normalize(vec3(lp.x - vWorldPos.x, vWorldPos.y - lp.y, lp.w));
        float ndl = max(0.0, dot(N, L));
        float diff = ndl * 0.66 + 0.34;
        // Unified wet rim-light edge wrap so Police Siren (red/blue) & Road Flare
        // cast the exact same vivid colored highlight onto BOTH Officer Alex and Zombies!
        float edge = clamp(abs(nx) * 1.15, 0.0, 1.0);
        float sideMatch = smoothstep(-0.15, 0.75, sign(lp.x - vWorldPos.x) * nx);
        float rim = (edge * sqrt(edge)) * (0.35 + 0.65 * sideMatch) * 0.62;
        lit += lc.rgb * (lc.a * att * (diff + rim));
      }

      vec3 col = sharpRgb * uTint * lit;
      if (uFlash > 0.01) {
        col = mix(col, vec3(1.15, 0.45, 0.40), uFlash * 0.55);
      }
      col = col / (vec3(1.0) + col * 0.14);
      gl_FragColor = vec4(col, c0.a * uOpacity);
    }
  `;

  // --------------------------------------------------------------------------
  // 3. FULLSCREEN GPU VOLUMETRIC RAIN-MIST HAZE & OPTICAL BULB BLOOM SHADER
  //    (ZERO geometric Canvas triangles! Pure smooth physical scattering!)
  // --------------------------------------------------------------------------
  const HAZE_VERT = `
    varying vec2 vWorldPos;
    uniform float uCamX;
    uniform float uViewH;
    void main() {
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vWorldPos = vec2(wp.x + uCamX, uViewH - wp.y);
      gl_Position = projectionMatrix * viewMatrix * wp;
    }
  `;

  const HAZE_FRAG = `
    precision highp float;
    varying vec2 vWorldPos;
    uniform float uHazeGain[${MAX_LIGHTS}];
    uniform float uBloomRad[${MAX_LIGHTS}];
    uniform float uSpotPow[${MAX_LIGHTS}];
    ${GLSL_LIGHTS_DECL}

    void main() {
      vec3 sum = vec3(0.0);
      vec3 bloomOnly = vec3(0.0);
      for (int i = 0; i < ${MAX_LIGHTS}; i++) {
        vec4 lc = uLightCol[i];
        float gain = uHazeGain[i];
        if (lc.a <= 0.001 || gain <= 0.001) continue;

        vec4 lp = uLightPos[i];
        vec2 d2 = vWorldPos - lp.xy;
        float dist2 = dot(d2, d2);
        float maxR = lp.z * 1.05;
        if (dist2 > maxR * maxR) continue;
        float dist = sqrt(dist2);

        float bloomR = uBloomRad[i];
        if (bloomR > 0.5) {
          // Fast rational bloom falloff (4x faster than dual exp() on WebView & phones!)
          float u1 = dist / bloomR;
          float u2 = u1 * 0.38;
          float halo = 0.38 / (1.0 + u1 * u1) + 0.10 / (1.0 + u2 * u2);
          bloomOnly += lc.rgb * (lc.a * gain * halo);
        }

        if (i == 5 || i == 6) {
          vec4 ld = uLightDir[i];
          float rad = max(0.0, 1.0 - dist / max(1.0, lp.z));
          float radial = rad * rad;
          float vol = 0.0;
          if (ld.w > -0.5) {
            vec2 dir2 = d2 / max(dist, 0.001);
            float align = max(0.0, dot(dir2, ld.xy));
            float a2 = align * align;
            float a4 = a2 * a2;
            vol = a4 * a4 * radial * smoothstep(6.0, 28.0, dist);
          } else {
            vol = radial * 0.45;
          }
          sum += lc.rgb * (lc.a * gain * vol);
        }
      }

      vec3 total = sum + bloomOnly;
      float outA = clamp(max(total.r, max(total.g, total.b)) * 0.85, 0.0, 0.55);
      gl_FragColor = vec4(total, outA);
    }
  `;

  const StageWebGL = {
    ready: false,
    canvas: null,
    renderer: null,
    scene: null,
    camera: null,
    viewW: 1280,
    viewH: 720,
    worldH: 720,
    cameraY: 0,
    _shakeX: 0,
    _shakeY: 0,
    _cameraX: 0,
    _drawSeq: 0,
    _usedCount: 0,
    _activeFrame: false,
    _weaponTex: {},
    _weaponAspect: {},
    lastHeroMuzzle: null,

    // Shared GPU uniforms referenced by EVERY world & character ShaderMaterial!
    sharedUniforms: null,
    _hazeMesh: null,
    _hazeMat: null,
    _whiteTex: null,
    _flatNormalTex: null,
    _blackTex: null,

    isSoftwareGPU: false,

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
          antialias: false, // 2D alpha sprites do NOT need 4x MSAA -> massive fillrate speedup!
          depth: false,
          stencil: false,
          preserveDrawingBuffer: false,
          powerPreference: 'high-performance'
        });
      } catch (e) {
        console.warn('[StageWebGL] WebGL init failed:', e);
        return false;
      }
      // Detect CPU software WebGL (SwiftShader / llvmpipe / Basic Render Driver in embedded WebViews)
      try {
        const gl = this.renderer.getContext();
        const dbg = gl && gl.getExtension('WEBGL_debug_renderer_info');
        const rend = (dbg && gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) || (gl && gl.getParameter(gl.RENDERER)) || '';
        this.isSoftwareGPU = /swiftshader|llvmpipe|software|basic render|microsoft basic/i.test(String(rend));
      } catch (_) {}
      this.renderer.setClearColor(0x000000, 0);

      this.scene = new T.Scene();
      this.scene.autoUpdate = false;
      this.camera = new T.OrthographicCamera(0, 1280, 720, 0, -1000, 1000);
      this.camera.position.set(0, 0, 500);
      this.camera.lookAt(0, 0, 0);
      this.camera.updateMatrixWorld(true);

      this._initFallbackTextures();
      this._initSharedUniforms();
      this._initHazePass();
      this.ready = true;
      return true;
    },

    _makeSolidTex(r, g, b, a) {
      const T = global.THREE;
      const data = new Uint8Array([r, g, b, a]);
      const tex = new T.DataTexture(data, 1, 1, T.RGBAFormat);
      tex.needsUpdate = true;
      return tex;
    },

    _initFallbackTextures() {
      this._whiteTex = this._makeSolidTex(255, 255, 255, 255);
      this._flatNormalTex = this._makeSolidTex(128, 128, 255, 45);
      this._blackTex = this._makeSolidTex(0, 0, 0, 255);
    },

    _initSharedUniforms() {
      const T = global.THREE;
      const posArr = [];
      const colArr = [];
      const dirArr = [];
      const hazeGain = [];
      const bloomRad = [];
      const spotPow = [];
      for (let i = 0; i < MAX_LIGHTS; i++) {
        posArr.push(new T.Vector4(0, 0, 1, 80));
        colArr.push(new T.Vector4(0, 0, 0, 0));
        dirArr.push(new T.Vector4(0, 1, 0.5, -1));
        hazeGain.push(0);
        bloomRad.push(0);
        spotPow.push(6.0);
      }
      this.sharedUniforms = {
        uLightPos:  { value: posArr },
        uLightCol:  { value: colArr },
        uLightDir:  { value: dirArr },
        uHazeGain:  { value: hazeGain },
        uBloomRad:  { value: bloomRad },
        uSpotPow:   { value: spotPow },
        uAmbient:   { value: new T.Vector3(0.24, 0.30, 0.44) },
        uLightning: { value: 0.0 },
        uTime:      { value: 0.0 },
        uCamX:      { value: 0.0 },
        uViewH:     { value: 720.0 }
      };
    },

    _initHazePass() {
      const T = global.THREE;
      const su = this.sharedUniforms;
      const geo = new T.PlaneGeometry(1, 1);
      this._hazeMat = new T.ShaderMaterial({
        vertexShader: HAZE_VERT,
        fragmentShader: HAZE_FRAG,
        uniforms: {
          uLightPos:  su.uLightPos,
          uLightCol:  su.uLightCol,
          uLightDir:  su.uLightDir,
          uHazeGain:  su.uHazeGain,
          uBloomRad:  su.uBloomRad,
          uSpotPow:   su.uSpotPow,
          uAmbient:   su.uAmbient,
          uLightning: su.uLightning,
          uTime:      su.uTime,
          uCamX:      su.uCamX,
          uViewH:     su.uViewH
        },
        transparent: true,
        blending: T.CustomBlending,
        blendEquation: T.AddEquation,
        blendSrc: T.One,
        blendDst: T.One,
        blendEquationAlpha: T.AddEquation,
        blendSrcAlpha: T.Zero,
        blendDstAlpha: T.One,
        depthTest: false,
        depthWrite: false
      });
      this._hazeMesh = new T.Mesh(geo, this._hazeMat);
      this._hazeMesh.frustumCulled = false;
      this._hazeMesh.renderOrder = 6000;
      // On CPU software WebGL (SwiftShader / embedded WebView fallback), skip fullscreen 8-light haze pass for 2x+ FPS!
      this._hazeMesh.visible = !this.isSoftwareGPU;
      this.scene.add(this._hazeMesh);
    },

    // Update all 8 GPU lights once per frame!
    setLight(idx, wx, wy, radius, heightZ, r, g, b, intensity, spotDx, spotDy, cosInner, cosOuter, hazeGain, bloomRad, spotPow) {
      if (!this.sharedUniforms || idx < 0 || idx >= MAX_LIGHTS) return;
      const su = this.sharedUniforms;
      su.uLightPos.value[idx].set(wx, wy, radius, heightZ || 85);
      su.uLightCol.value[idx].set(r, g, b, intensity);
      if (cosOuter !== undefined && cosOuter > -0.5) {
        su.uLightDir.value[idx].set(spotDx, spotDy, cosInner, cosOuter);
      } else {
        su.uLightDir.value[idx].set(0, 1, 0, -2.0);
      }
      su.uHazeGain.value[idx] = hazeGain !== undefined ? hazeGain : 0.25;
      su.uBloomRad.value[idx] = bloomRad !== undefined ? bloomRad : 0.0;
      su.uSpotPow.value[idx] = spotPow !== undefined ? spotPow : 6.0;
    },

    clearLights() {
      if (!this.sharedUniforms) return;
      for (let i = 0; i < MAX_LIGHTS; i++) {
        this.sharedUniforms.uLightCol.value[i].set(0, 0, 0, 0);
        this.sharedUniforms.uHazeGain.value[i] = 0;
        this.sharedUniforms.uBloomRad.value[i] = 0;
      }
    },

    createWorldMaterial(albedoTex, normalTex, emissiveTex, wetBoost) {
      const T = global.THREE;
      const su = this.sharedUniforms;
      return new T.ShaderMaterial({
        vertexShader: WORLD_VERT,
        fragmentShader: WORLD_FRAG,
        uniforms: {
          uMap:         { value: albedoTex || this._whiteTex },
          uNormalMap:   { value: normalTex || this._flatNormalTex },
          uEmissiveMap: { value: emissiveTex || this._blackTex },
          uHasNormal:   { value: normalTex ? 1.0 : 0.0 },
          uHasEmissive: { value: emissiveTex ? 1.0 : 0.0 },
          uFlipX:       { value: 1.0 },
          uOpacity:     { value: 1.0 },
          uWetBoost:    { value: wetBoost !== undefined ? wetBoost : 1.0 },
          uEmsColR:     { value: new T.Vector3(0, 0, 0) },
          uEmsColG:     { value: new T.Vector3(0, 0, 0) },
          uEmsColB:     { value: new T.Vector3(0, 0, 0) },
          uLightPos:    su.uLightPos,
          uLightCol:    su.uLightCol,
          uLightDir:    su.uLightDir,
          uAmbient:     su.uAmbient,
          uLightning:   su.uLightning,
          uTime:        su.uTime,
          uCamX:        su.uCamX,
          uViewH:       su.uViewH
        },
        transparent: true,
        depthTest: false,
        depthWrite: false,
        side: T.FrontSide
      });
    },

    createDqsMaterial(tex) {
      const T = global.THREE;
      const su = this.sharedUniforms;
      return new T.ShaderMaterial({
        vertexShader: DQS_VERT,
        fragmentShader: DQS_FRAG,
        uniforms: {
          uMap:       { value: tex || this._whiteTex },
          uUvOffset:  { value: new T.Vector2(0, 0) },
          uTint:      { value: new T.Vector3(1, 1, 1) },
          uOpacity:   { value: 1.0 },
          uFlash:     { value: 0.0 },
          uSharp:     { value: this.isSoftwareGPU ? 0.0 : 1.0 },
          uTexel:     { value: new T.Vector2(1.0 / 1024.0, 1.0 / 1024.0) },
          uLightPos:  su.uLightPos,
          uLightCol:  su.uLightCol,
          uLightDir:  su.uLightDir,
          uAmbient:   su.uAmbient,
          uLightning: su.uLightning,
          uTime:      su.uTime,
          uCamX:      su.uCamX,
          uViewH:     su.uViewH
        },
        transparent: true,
        depthTest: false,
        depthWrite: false,
        side: T.FrontSide
      });
    },

    resize(w, h, worldH, camY) {
      if (!this.renderer) return;
      const wh = worldH || this.worldH || 720;
      const cy = camY !== undefined ? camY : (this.cameraY || 0);
      // Strictly >= 1.0x native CSS pixels everywhere (ZERO sub-res blur/soap!),
      // capped at 1.35x on HiDPI/2K/phones so 3 stacked canvases stay locked at 60+ FPS!
      const rawDpr = global.devicePixelRatio || 1;
      const dpr = this.isSoftwareGPU ? 1.0 : Math.max(1, Math.min(rawDpr, 1.35));
      const rw = Math.max(1, Math.floor(w * dpr));
      const rh = Math.max(1, Math.floor(h * dpr));
      if (this.viewW === w && this.viewH === h && this.worldH === wh && this.cameraY === cy && this.canvas.width === rw && this.canvas.height === rh) return;
      this.viewW = w;
      this.viewH = h;
      this.worldH = wh;
      this.cameraY = cy;
      this.renderer.setPixelRatio(dpr);
      this.renderer.setSize(w, h, false);
      this._applyCamera(w, h, this._shakeX, this._shakeY);
    },

    _applyCamera(w, h, sx, sy) {
      if (!this.camera) return;
      const wh = this.worldH || 720;
      const cy = this.cameraY || 0;
      this.camera.left = -sx;
      this.camera.right = w - sx;
      this.camera.top = (wh - cy) + sy;
      this.camera.bottom = (wh - cy - h) + sy;
      this.camera.updateProjectionMatrix();
    },

    beginFrame(w, h, cameraX, shakeX, shakeY, time, lightning, worldH, cameraY) {
      if (!this.ready) return;
      this._cameraX = cameraX || 0;
      this._shakeX = shakeX || 0;
      this._shakeY = shakeY || 0;
      this.resize(w, h, worldH, cameraY);
      this._applyCamera(w, h, this._shakeX, this._shakeY);
      this._drawSeq = 0;
      this._usedCount = 0;
      this._activeFrame = true;
      this.lastHeroMuzzle = null;

      if (this.sharedUniforms) {
        this.sharedUniforms.uCamX.value = this._cameraX;
        this.sharedUniforms.uViewH.value = this.worldH || 720;
        this.sharedUniforms.uTime.value = time || 0;
        this.sharedUniforms.uLightning.value = lightning || 0;
      }
      if (this._hazeMesh) {
        const wh = this.worldH || 720;
        const cy = this.cameraY || 0;
        this._hazeMesh.position.set(w * 0.5, (wh - cy) - h * 0.5, 0);
        this._hazeMesh.scale.set(w, h, 1);
      }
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
