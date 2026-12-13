(function (global) {
  'use strict';

  // ============================================================================
  // STANDALONE 2D DUAL-QUATERNION SKINNING (DQS) RIG ENGINE
  // Preserves 100% of Police Officer (police_v2) and Zombie Walker (walker_v6)
  // models, animations, 15 facial expressions & studio footstep timings.
  // Enhanced for Free-Aim Survival:
  //   - Smooth real-time mouse pitch aiming across chest, head & arms
  //   - Visible tactical suppressor mounted on pistol muzzle
  //   - Visible Double-Barrel Shotgun & Crowbar melee swing
  //   - Live FK-driven Head / Torso / Legs hitboxes every frame!
  // ============================================================================

  const CANVAS_W = 896.0;
  const CANVAS_H = 1200.0;
  const POT_W = 1024.0;
  const POT_H = 2048.0;
  // WebP DQS layers are pre-scaled 0.5x (448x600) and blitted 1:1 into 512x1024 POT
  // -> 4x less mobile GPU RAM & 4x faster upload, while staying 2.5x supersampled on screen!
  const TEX_DRAW_W = 448;
  const TEX_DRAW_H = 600;
  const TEX_POT_W = 512;
  const TEX_POT_H = 1024;
  const VER = '?v=s26';

  const DQS_BASE = './assets/dqs/';
  const HERO_BASE = './assets/dqs/police/';
  const WALKER_BASE = './assets/dqs/walker/';
  const COP_WALKER_BASE = './assets/dqs/walker_cop/';

  function loadAtlasTexture(url) {
    const T = global.THREE;
    return new Promise(function (resolve, reject) {
      const img = new Image();
      img.onload = function () {
        const tex = new T.Texture(img);
        // Full-res 896x1200 zero-bleed atlas (24px pad) + trilinear + max aniso + -0.85 LOD bias in shader:
        // matches world prop sharpness 1:1 on 1440p with ZERO bleed & ZERO aliasing!
        tex.generateMipmaps = true;
        tex.minFilter = T.LinearMipmapLinearFilter;
        tex.magFilter = T.LinearFilter;
        if (global.StageWebGL && global.StageWebGL.renderer && global.StageWebGL.renderer.capabilities) {
          tex.anisotropy = Math.min(16, global.StageWebGL.renderer.capabilities.getMaxAnisotropy() || 1);
        }
        tex.needsUpdate = true;
        resolve(tex);
      };
      img.onerror = function () { reject(new Error('Atlas tex failed: ' + url)); };
      img.src = url + VER;
    });
  }

  function calcAtlasUvDelta(atlasInfo, baseKey, swapKey) {
    if (!atlasInfo || !atlasInfo.rects) return [0, 0];
    const r0 = atlasInfo.rects[baseKey];
    const r1 = atlasInfo.rects[swapKey];
    if (!r0 || !r1) return [0, 0];
    // r = [sx0, sy0, ax, ay, cw, ch]; both share exact same sx0/sy0 union bbox!
    const du = (r1[2] - r0[2]) / atlasInfo.w;
    const dv = -(r1[3] - r0[3]) / atlasInfo.h;
    return [du, dv];
  }

  const POLICE_LOWER_BONES = {
    pelvis: true,
    thigh_R: true, shin_R: true, foot_R: true, toe_R: true,
    thigh_L: true, shin_L: true, foot_L: true, toe_L: true
  };

  const WEAPON_SPECS = {
    pistol:       { len: 62,  grip: [0.22, 0.44], muz: [0.98, 0.24], ox: 0,  oy: 0 },
    doublebarrel: { len: 114, grip: [0.24, 0.58], muz: [0.99, 0.34], ox: -8, oy: 1 },
    crowbar:      { len: 92,  grip: [0.22, 0.54], muz: [0.96, 0.28], ox: 6,  oy: 2, isMelee: true }
  };

  function fetchJson(url) {
    return fetch(url + VER).then(function (res) {
      if (!res.ok) throw new Error('DQS fetch failed ' + url + ': ' + res.status);
      return res.json();
    });
  }

  function loadDqsTexture(url) {
    const T = global.THREE;
    return new Promise(function (resolve, reject) {
      const img = new Image();
      img.onload = function () {
        // Blit 448x600 WebP at 1:1 NATIVE PIXELS into 512x1024 POT canvas (exact 0.5x of 896x1200/1024x2048)
        // -> razor-crisp mipmaps, 4x less VRAM & instant mobile GPU upload!
        const pot = document.createElement('canvas');
        pot.width = TEX_POT_W;
        pot.height = TEX_POT_H;
        const g = pot.getContext('2d');
        g.clearRect(0, 0, TEX_POT_W, TEX_POT_H);
        g.drawImage(img, 0, 0, TEX_DRAW_W, TEX_DRAW_H);

        const tex = new T.CanvasTexture(pot);
        tex.generateMipmaps = true;
        tex.minFilter = T.LinearMipmapLinearFilter;
        tex.magFilter = T.LinearFilter;
        if (global.StageWebGL && global.StageWebGL.renderer && global.StageWebGL.renderer.capabilities) {
          tex.anisotropy = Math.min(16, global.StageWebGL.renderer.capabilities.getMaxAnisotropy() || 1);
        }
        tex.needsUpdate = true;
        resolve(tex);
      };
      img.onerror = function () { reject(new Error('DQS tex failed: ' + url)); };
      img.src = url + VER;
    });
  }

  function loadSimpleTex(url) {
    const T = global.THREE;
    return new Promise(function (resolve) {
      const img = new Image();
      img.onload = function () {
        const tex = new T.Texture(img);
        tex.minFilter = T.LinearFilter;
        tex.magFilter = T.LinearFilter;
        tex.generateMipmaps = false;
        tex.needsUpdate = true;
        resolve(tex);
      };
      img.onerror = function () { resolve(null); };
      img.src = url + VER;
    });
  }

  function buildTacticalKnifeTex() {
    const T = global.THREE;
    const c = document.createElement('canvas');
    c.width = 128; c.height = 48;
    const g = c.getContext('2d');
    g.fillStyle = '#181e28';
    g.strokeStyle = '#070b12';
    g.lineWidth = 3;
    g.beginPath();
    if (g.roundRect) g.roundRect(6, 18, 36, 13, 4);
    else g.rect(6, 18, 36, 13);
    g.fill(); g.stroke();
    g.strokeStyle = '#334155';
    g.lineWidth = 2;
    for (let x = 14; x <= 34; x += 6) { g.beginPath(); g.moveTo(x, 20); g.lineTo(x, 29); g.stroke(); }
    g.fillStyle = '#475569';
    g.strokeStyle = '#070b12';
    g.lineWidth = 2.5;
    g.fillRect(40, 12, 8, 25);
    g.strokeRect(40, 12, 8, 25);
    const gr = g.createLinearGradient(48, 13, 120, 32);
    gr.addColorStop(0, '#64748b');
    gr.addColorStop(0.55, '#cbd5e1');
    gr.addColorStop(1, '#f8fafc');
    g.fillStyle = gr;
    g.beginPath();
    g.moveTo(48, 15);
    g.lineTo(106, 15);
    g.lineTo(122, 23);
    g.lineTo(104, 32);
    g.lineTo(48, 30);
    g.closePath();
    g.fill();
    g.strokeStyle = '#070b12';
    g.lineWidth = 2.6;
    g.stroke();
    g.strokeStyle = '#ffffff';
    g.lineWidth = 1.6;
    g.beginPath();
    g.moveTo(52, 27.5); g.lineTo(104, 29); g.lineTo(118, 23.5);
    g.stroke();
    const tex = new T.CanvasTexture(c);
    tex.minFilter = T.LinearFilter;
    tex.magFilter = T.LinearFilter;
    tex.needsUpdate = true;
    return tex;
  }

  function buildFlashlightTex() {
    const T = global.THREE;
    const c = document.createElement('canvas');
    c.width = 96; c.height = 36;
    const g = c.getContext('2d');
    // Dark knurled anodized aluminum police Maglite body
    const bodyG = g.createLinearGradient(0, 10, 0, 26);
    bodyG.addColorStop(0, '#475569');
    bodyG.addColorStop(0.45, '#1e293b');
    bodyG.addColorStop(1, '#090d14');
    g.fillStyle = bodyG;
    g.strokeStyle = '#04060a';
    g.lineWidth = 2.6;
    g.beginPath();
    if (g.roundRect) g.roundRect(8, 12, 54, 12, 3);
    else g.rect(8, 12, 54, 12);
    g.fill(); g.stroke();
    // Subtle tactical grip knurling & side switch button
    g.strokeStyle = '#334155';
    g.lineWidth = 1.6;
    for (let x = 16; x <= 44; x += 6) { g.beginPath(); g.moveTo(x, 14); g.lineTo(x, 22); g.stroke(); }
    g.fillStyle = '#94a3b8';
    g.fillRect(51, 9, 7, 3.5);
    // Flared aluminum lamp head bezel
    g.fillStyle = '#334155';
    g.strokeStyle = '#04060a';
    g.lineWidth = 2.6;
    g.beginPath();
    g.moveTo(60, 11);
    g.lineTo(78, 7);
    g.lineTo(84, 7);
    g.lineTo(84, 29);
    g.lineTo(78, 29);
    g.lineTo(60, 25);
    g.closePath();
    g.fill(); g.stroke();
    // Bright glowing front lens glass
    const lensG = g.createLinearGradient(83, 8, 91, 28);
    lensG.addColorStop(0, '#fffbeb');
    lensG.addColorStop(0.6, '#fef08a');
    lensG.addColorStop(1, '#cbd5e1');
    g.fillStyle = lensG;
    g.fillRect(83, 9, 5, 18);
    const tex = new T.CanvasTexture(c);
    tex.minFilter = T.LinearFilter;
    tex.magFilter = T.LinearFilter;
    tex.needsUpdate = true;
    return tex;
  }

  function makeDqsMaterial(tex) {
    if (global.StageWebGL && global.StageWebGL.createDqsMaterial) {
      return global.StageWebGL.createDqsMaterial(tex);
    }
    const T = global.THREE;
    return new T.MeshBasicMaterial({
      map: tex || null,
      transparent: true,
      alphaTest: 0.008,
      depthTest: false,
      depthWrite: false,
      side: T.DoubleSide
    });
  }

  function buildStaticLayerTemplate(layerDesc, atlasInfo, rectKey) {
    const verts = layerDesc.vertices;
    const tris = layerDesc.triangles;
    const boneNames = layerDesc.bones_bound;
    const weightsObj = layerDesc.weights;
    const nVerts = verts.length;
    const k = boneNames.length;
    const rect = (atlasInfo && atlasInfo.rects && rectKey) ? atlasInfo.rects[rectKey] : null;
    const aw = atlasInfo ? atlasInfo.w : POT_W;
    const ah = atlasInfo ? atlasInfo.h : POT_H;

    const restXY = new Float32Array(nVerts * 2);
    const uvArr = new Float32Array(nVerts * 2);
    for (let i = 0; i < nVerts; i++) {
      const vx = verts[i][0];
      const vy = verts[i][1];
      restXY[i * 2] = vx;
      restXY[i * 2 + 1] = vy;
      if (rect) {
        // Exact UV inside packed sprite-sheet atlas!
        // srcScale = 1.0 for full-res 896x1200 atlases (hero/walker), 0.5 for 448x600 (cop)
        const srcScale = (atlasInfo && atlasInfo.srcScale) ? atlasInfo.srcScale : 0.5;
        const sx = vx * srcScale;
        const sy = vy * srcScale;
        uvArr[i * 2] = (rect[2] + (sx - rect[0])) / aw;
        uvArr[i * 2 + 1] = 1.0 - (rect[3] + (sy - rect[1])) / ah;
      } else {
        uvArr[i * 2] = vx / POT_W;
        uvArr[i * 2 + 1] = 1.0 - (vy / POT_H);
      }
    }

    const indices = new Uint16Array(tris.length * 3);
    for (let i = 0; i < tris.length; i++) {
      const i0 = tris[i][0], i1 = tris[i][1], i2 = tris[i][2];
      // Guarantee strict GL CCW FrontSide winding for flipSign = +1 (avoids Three.js 2-pass DoubleSide!)
      const v0 = verts[i0], v1 = verts[i1], v2 = verts[i2];
      const areaYDown = (v1[0] - v0[0]) * (v2[1] - v0[1]) - (v1[1] - v0[1]) * (v2[0] - v0[0]);
      indices[i * 3] = i0;
      if (areaYDown > 0) {
        indices[i * 3 + 1] = i2;
        indices[i * 3 + 2] = i1;
      } else {
        indices[i * 3 + 1] = i1;
        indices[i * 3 + 2] = i2;
      }
    }

    const rawWeights = new Array(k);
    for (let bi = 0; bi < k; bi++) {
      const arr = weightsObj[boneNames[bi]];
      rawWeights[bi] = arr && arr.length === nVerts ? arr : new Array(nVerts).fill(0);
    }

    const singleBone = new Int16Array(nVerts);
    const multiOff = new Uint32Array(nVerts);
    const multiLen = new Uint8Array(nVerts);
    const mBoneList = [];
    const mWeightList = [];

    for (let i = 0; i < nVerts; i++) {
      let cnt = 0;
      let lastBi = 0;
      for (let bi = 0; bi < k; bi++) {
        if (rawWeights[bi][i] > 1e-6) {
          cnt++;
          lastBi = bi;
        }
      }
      if (cnt === 1) {
        singleBone[i] = lastBi;
      } else if (cnt === 0) {
        singleBone[i] = 0;
      } else {
        singleBone[i] = -1;
        multiOff[i] = mBoneList.length;
        multiLen[i] = cnt;
        for (let bi = 0; bi < k; bi++) {
          const w = rawWeights[bi][i];
          if (w > 1e-6) {
            mBoneList.push(bi);
            mWeightList.push(w);
          }
        }
      }
    }

    return {
      nVerts: nVerts,
      restXY: restXY,
      uvArr: uvArr,
      indices: indices,
      boneNames: boneNames,
      singleBone: singleBone,
      multiOff: multiOff,
      multiLen: multiLen,
      mBones: new Uint8Array(mBoneList),
      mWeights: new Float32Array(mWeightList),
      _bCos: new Float32Array(k),
      _bSin: new Float32Array(k),
      _bTx: new Float32Array(k),
      _bTy: new Float32Array(k),
      _bRR: new Float32Array(k),
      _bRI: new Float32Array(k),
      _bDR: new Float32Array(k),
      _bDI: new Float32Array(k)
    };
  }

  function solveFK(bones, angles, offsets, outSolved) {
    const solved = outSolved || {};
    for (let i = 0; i < bones.length; i++) {
      const b = bones[i];
      const locDeg = angles[b.name] || 0;
      const locOff = offsets ? offsets[b.name] : null;
      const ox = locOff ? locOff[0] : 0;
      const oy = locOff ? locOff[1] : 0;
      let wHeadX, wHeadY, wDeg;
      if (!b.parent) {
        wDeg = locDeg;
        wHeadX = b.head[0] + ox;
        wHeadY = b.head[1] + oy;
      } else {
        const ps = solved[b.parent];
        const cp = Math.cos(ps.rad);
        const sp = Math.sin(ps.rad);
        const relX = (b.head[0] - ps.restHead[0]) + ox;
        const relY = (b.head[1] - ps.restHead[1]) + oy;
        wHeadX = ps.worldHead[0] + relX * cp + relY * sp;
        wHeadY = ps.worldHead[1] - relX * sp + relY * cp;
        wDeg = ps.worldDeg + locDeg;
      }
      const wRad = wDeg * (Math.PI / 180.0);
      const cw = Math.cos(wRad);
      const sw = Math.sin(wRad);
      const sx = b.tail ? (b.tail[0] - b.head[0]) : 0;
      const sy = b.tail ? (b.tail[1] - b.head[1]) : 0;
      let slot = solved[b.name];
      if (!slot) {
        slot = { restHead: b.head, worldHead: [0, 0], worldTail: [0, 0], worldDeg: 0, rad: 0 };
        solved[b.name] = slot;
      }
      slot.restHead = b.head;
      slot.worldHead[0] = wHeadX;
      slot.worldHead[1] = wHeadY;
      slot.worldTail[0] = wHeadX + sx * cw + sy * sw;
      slot.worldTail[1] = wHeadY - sx * sw + sy * cw;
      slot.worldDeg = wDeg;
      slot.rad = wRad;
    }
    return solved;
  }

  function deformLayerDQS(tpl, fk, outPos3, footX, footY, scalePx, flipSign) {
    const N = tpl.nVerts;
    const rest = tpl.restXY;
    const bNames = tpl.boneNames;
    const k = bNames.length;
    const refRad = fk[bNames[0]].rad;

    const bCos = tpl._bCos;
    const bSin = tpl._bSin;
    const bTx = tpl._bTx;
    const bTy = tpl._bTy;
    const bRR = tpl._bRR;
    const bRI = tpl._bRI;
    const bDR = tpl._bDR;
    const bDI = tpl._bDI;

    for (let bi = 0; bi < k; bi++) {
      const tr = fk[bNames[bi]];
      let rad = tr.rad;
      while (rad - refRad > Math.PI) rad -= Math.PI * 2;
      while (rad - refRad < -Math.PI) rad += Math.PI * 2;
      const c = Math.cos(rad);
      const s = Math.sin(rad);
      const tx = tr.worldHead[0] - (tr.restHead[0] * c + tr.restHead[1] * s);
      const ty = tr.worldHead[1] - (-tr.restHead[0] * s + tr.restHead[1] * c);
      const rr = Math.cos(rad * 0.5);
      const ri = -Math.sin(rad * 0.5);
      bCos[bi] = c; bSin[bi] = s;
      bTx[bi] = tx; bTy[bi] = ty;
      bRR[bi] = rr; bRI[bi] = ri;
      bDR[bi] = 0.5 * (tx * rr + ty * ri);
      bDI[bi] = 0.5 * (ty * rr - tx * ri);
    }

    const singleBone = tpl.singleBone;
    const multiOff = tpl.multiOff;
    const multiLen = tpl.multiLen;
    const mBones = tpl.mBones;
    const mWeights = tpl.mWeights;
    const scX = scalePx * flipSign;

    for (let i = 0; i < N; i++) {
      const vx = rest[i * 2];
      const vy = rest[i * 2 + 1];
      let dx, dy;
      const sb = singleBone[i];
      if (sb >= 0) {
        dx = vx * bCos[sb] + vy * bSin[sb] + bTx[sb];
        dy = -vx * bSin[sb] + vy * bCos[sb] + bTy[sb];
      } else {
        let qrR = 0, qrI = 0, qdR = 0, qdI = 0;
        const off = multiOff[i];
        const end = off + multiLen[i];
        for (let p = off; p < end; p++) {
          const bi = mBones[p];
          const w = mWeights[p];
          qrR += w * bRR[bi];
          qrI += w * bRI[bi];
          qdR += w * bDR[bi];
          qdI += w * bDI[bi];
        }
        const n2 = qrR * qrR + qrI * qrI;
        const safeN2 = n2 > 1e-8 ? n2 : 1e-8;
        const invN = 1.0 / Math.sqrt(safeN2);
        const rnR = qrR * invN;
        const rnI = qrI * invN;
        const rotR = rnR * rnR - rnI * rnI;
        const rotI = 2.0 * rnR * rnI;
        const tX = (2.0 * (qdR * qrR - qdI * qrI)) / safeN2;
        const tY = (2.0 * (qdR * qrI + qdI * qrR)) / safeN2;
        dx = vx * rotR - vy * rotI + tX;
        dy = vx * rotI + vy * rotR + tY;
      }
      const p3 = i * 3;
      outPos3[p3] = (dx - footX) * scX;
      outPos3[p3 + 1] = (footY - dy) * scalePx;
      outPos3[p3 + 2] = 0.0;
    }
  }

  function sampleClipInto(asset, animName, timeSec, outAngles, outOffsets) {
    const anim = asset.animations[animName];
    if (!anim) return null;
    const kfs = anim.keyframes;
    const dur = anim.duration_sec;

    let t;
    if (anim.loop) {
      t = ((timeSec % dur) + dur) % dur;
    } else if (anim.hold_last_frame && anim.draw_duration_sec && timeSec > anim.draw_duration_sec) {
      const holdLen = Math.max(0.05, dur - anim.draw_duration_sec);
      t = anim.draw_duration_sec + ((timeSec - anim.draw_duration_sec) % holdLen);
    } else {
      t = Math.max(0, Math.min(dur, timeSec));
    }

    let lo = 0;
    let hi = kfs.length - 1;
    while (lo < hi - 1) {
      const mid = (lo + hi) >> 1;
      if (kfs[mid].t <= t) lo = mid;
      else hi = mid;
    }
    const a = kfs[lo];
    const b = kfs[hi];
    const span = b.t - a.t;
    const raw = span > 1e-5 ? Math.max(0, Math.min(1, (t - a.t) / span)) : 0;
    const inv = 1 - raw;

    const bones = asset.bones;
    const angA = a.angles_deg;
    const angB = b.angles_deg;
    for (let i = 0; i < bones.length; i++) {
      const bn = bones[i].name;
      outAngles[bn] = ((angA && angA[bn]) || 0) * inv + ((angB && angB[bn]) || 0) * raw;
    }

    for (const k in outOffsets) delete outOffsets[k];
    const offA = a.offsets_xy;
    const offB = b.offsets_xy;
    if (offA) {
      for (const ok in offA) {
        const p0 = offA[ok];
        const p1 = (offB && offB[ok]) || null;
        const vx = p0[0] * inv + (p1 ? p1[0] * raw : 0);
        const vy = p0[1] * inv + (p1 ? p1[1] * raw : 0);
        if (Math.abs(vx) > 0.001 || Math.abs(vy) > 0.001) outOffsets[ok] = [vx, vy];
      }
    }
    if (offB) {
      for (const ok in offB) {
        if (offA && offA[ok]) continue;
        const p1 = offB[ok];
        const vx = p1[0] * raw;
        const vy = p1[1] * raw;
        if (Math.abs(vx) > 0.001 || Math.abs(vy) > 0.001) outOffsets[ok] = [vx, vy];
      }
    }

    const refKf = raw < 0.5 ? a : b;
    const slideBackPx = (a.slide_back_px !== undefined || b.slide_back_px !== undefined)
      ? ((a.slide_back_px || 0) * inv + (b.slide_back_px || 0) * raw)
      : 0;
    return { t: t, dur: dur, raw: raw, refKf: refKf, slideBackPx: slideBackPx };
  }

  function startStateBlend(st, durSec, upperOnly) {
    st.blendFromAngles = {};
    for (const k in st.poseAngles) st.blendFromAngles[k] = st.poseAngles[k];
    st.blendFromOffsets = {};
    for (const k in st.poseOffsets) {
      const v = st.poseOffsets[k];
      st.blendFromOffsets[k] = [v[0], v[1]];
    }
    st.blendT = 0;
    st.blendDur = Math.max(0.04, durSec || 0.14);
    st.blendUpperOnly = !!upperOnly;
    st.blendActive = true;
  }

  function applyStateBlend(asset, st, tgtAngles, tgtOffsets, dt) {
    const bones = asset.bones;
    if (st.blendActive) {
      st.blendT += dt;
      const u = Math.min(1, st.blendT / st.blendDur);
      const w = u * u * (3 - 2 * u);
      const inv = 1 - w;
      const skipLower = !!st.blendUpperOnly;
      for (let i = 0; i < bones.length; i++) {
        const bn = bones[i].name;
        if (skipLower && POLICE_LOWER_BONES[bn]) st.poseAngles[bn] = tgtAngles[bn] || 0;
        else st.poseAngles[bn] = (st.blendFromAngles[bn] || 0) * inv + (tgtAngles[bn] || 0) * w;
      }
      st.poseOffsets = {};
      for (const ok in st.blendFromOffsets) {
        if (skipLower && POLICE_LOWER_BONES[ok]) continue;
        const p0 = st.blendFromOffsets[ok];
        const p1 = tgtOffsets[ok];
        const vx = p0[0] * inv + (p1 ? p1[0] * w : 0);
        const vy = p0[1] * inv + (p1 ? p1[1] * w : 0);
        if (Math.abs(vx) > 0.001 || Math.abs(vy) > 0.001) st.poseOffsets[ok] = [vx, vy];
      }
      for (const ok in tgtOffsets) {
        if (skipLower && POLICE_LOWER_BONES[ok]) {
          st.poseOffsets[ok] = [tgtOffsets[ok][0], tgtOffsets[ok][1]];
          continue;
        }
        if (st.blendFromOffsets[ok]) continue;
        const p1 = tgtOffsets[ok];
        const vx = p1[0] * w;
        const vy = p1[1] * w;
        if (Math.abs(vx) > 0.001 || Math.abs(vy) > 0.001) st.poseOffsets[ok] = [vx, vy];
      }
      if (u >= 1) { st.blendActive = false; st.blendUpperOnly = false; }
    } else {
      for (let i = 0; i < bones.length; i++) {
        const bn = bones[i].name;
        st.poseAngles[bn] = tgtAngles[bn] || 0;
      }
      st.poseOffsets = {};
      for (const ok in tgtOffsets) st.poseOffsets[ok] = [tgtOffsets[ok][0], tgtOffsets[ok][1]];
    }
  }

  function computeGroundedFootY(fk, baseFootY, restLowestFootY, lockStrength) {
    let lowY = -1e9;
    const names = ['foot_R', 'foot_L', 'toe_R', 'toe_L'];
    for (let i = 0; i < names.length; i++) {
      const b = fk[names[i]];
      if (!b) continue;
      if (b.worldHead[1] > lowY) lowY = b.worldHead[1];
      if (b.worldTail[1] > lowY) lowY = b.worldTail[1];
    }
    if (lowY < 0) return baseFootY;
    const solePad = baseFootY - restLowestFootY;
    const lockedY = lowY + solePad;
    const k = lockStrength !== undefined ? lockStrength : 1.0;
    return baseFootY + (lockedY - baseFootY) * k;
  }

  const _tgtAngA = {};
  const _tgtOffA = {};
  const _tgtAngB = {};
  const _tgtOffB = {};
  const _tmpFk = {};
  const _slideFkOverride = {};
  let _sharedPlaneGeo = null;

  const DQSRig = {
    ready: false,
    heroAsset: null,
    walkerAsset: null,
    copWalkerAsset: null,
    _pools: { hero: [], walker: [], walker_cop: [] },
    _used: { hero: 0, walker: 0, walker_cop: 0 },
    _heroState: null,

    preloadAll(onProgress) {
      if (this.ready) { if (onProgress) onProgress(1); return Promise.resolve(); }
      if (this._loadPromise) return this._loadPromise;

      // ULTRA-FAST 4-REQUEST PARALLEL LOAD (replaces 56 sequential waterfall HTTP requests & 47 canvases!)
      let doneSteps = 0;
      const totalSteps = 4;
      const tick = function () {
        doneSteps++;
        if (onProgress) onProgress(Math.min(0.99, doneSteps / totalSteps));
      };

      const pBundle = fetchJson(DQS_BASE + 'dqs_bundle.json').then((d) => { tick(); return d; });
      const pHeroTex = loadAtlasTexture(HERO_BASE + 'hero_atlas.webp').then((t) => { tick(); return t; });
      const pWalkTex = loadAtlasTexture(WALKER_BASE + 'walker_atlas.webp').then((t) => { tick(); return t; });
      const pCopTex = loadAtlasTexture(COP_WALKER_BASE + 'cop_atlas.webp').then((t) => { tick(); return t; });

      this._loadPromise = Promise.all([pBundle, pHeroTex, pWalkTex, pCopTex]).then(([bundle, heroTex, walkTex, copTex]) => {
        // 1. Build Hero asset from packed atlas
        const hRig = bundle.hero.rig;
        const hAtlas = bundle.hero.atlas;
        const hTemplates = {};
        const hTextures = {};
        const hLayers = Object.keys(hRig.layers);
        for (let i = 0; i < hLayers.length; i++) {
          const ln = hLayers[i];
          hTemplates[ln] = buildStaticLayerTemplate(hRig.layers[ln], hAtlas, ln);
          hTextures[ln] = heroTex;
        }
        const legEmptyUv = calcAtlasUvDelta(hAtlas, 'leg_right', 'leg_right_empty');
        this.heroAsset = {
          id: 'police', isZombie: false, nativeFacing: 1,
          footPivot: [448.0, 1162.0], pixelHeight: 1104.0, targetPx: 176.0,
          bones: hRig.bones, renderOrder: hRig.render_order,
          pistolAnchors: hRig.pistol_vfx_anchors_rest || { bone: 'prop_R', muzzle_xy: [395, 912], eject_xy: [408, 804], magwell_xy: [288, 760] },
          layerTemplates: hTemplates, layerTextures: hTextures,
          atlasSize: [hAtlas.w, hAtlas.h],
          swapUvOffsets: { leg_right_empty: legEmptyUv },
          animations: bundle.hero.animations
        };

        // 2. Build Walker asset from packed atlas
        const wRig = bundle.walker.rig;
        const aggroCtrl = bundle.walker.aggroCtrl;
        const wAtlas = bundle.walker.atlas;
        const wBones = wRig.bones.concat(aggroCtrl.aux_bones || []);
        const wOrder = aggroCtrl.render_order_with_neck || wRig.render_order;
        const wTemplates = {};
        const wTextures = {};
        const wLayers = Object.keys(wRig.layers);
        if (wLayers.indexOf('neck_tendons') === -1) wLayers.push('neck_tendons');
        for (let i = 0; i < wLayers.length; i++) {
          const ln = wLayers[i];
          let desc;
          if (ln === 'neck_tendons' && aggroCtrl.neck_tendons_layer) desc = aggroCtrl.neck_tendons_layer;
          else if (ln === 'head' && aggroCtrl.head_expanded_layer) desc = aggroCtrl.head_expanded_layer;
          else {
            const base = wRig.layers[ln];
            const ov = aggroCtrl.layer_weight_overrides && aggroCtrl.layer_weight_overrides[ln];
            desc = ov ? Object.assign({}, base, { bones_bound: ov.bones_bound, weights: ov.weights }) : base;
          }
          if (!desc) continue;
          wTemplates[ln] = buildStaticLayerTemplate(desc, wAtlas, ln);
          wTextures[ln] = walkTex;
        }
        const wHeadUv = {
          neutral: calcAtlasUvDelta(wAtlas, 'head', 'head_neutral'),
          aggro:   calcAtlasUvDelta(wAtlas, 'head', 'head_aggro'),
          pain:    calcAtlasUvDelta(wAtlas, 'head', 'head_pain'),
          dead:    calcAtlasUvDelta(wAtlas, 'head', 'head_dead')
        };
        this.walkerAsset = {
          id: 'walker', isZombie: true, nativeFacing: -1,
          footPivot: [468.0, 1172.0], pixelHeight: 1114.0, targetPx: 162.0,
          bones: wBones, renderOrder: wOrder,
          layerTemplates: wTemplates, layerTextures: wTextures,
          atlasSize: [wAtlas.w, wAtlas.h],
          headUvOffsets: wHeadUv,
          animations: bundle.walker.animations
        };

        // 3. Build Police Cop Zombie asset from packed atlas
        const cRig = bundle.cop.rig;
        const cAtlas = bundle.cop.atlas;
        const cTemplates = {};
        const cTextures = {};
        const cLayers = Object.keys(cRig.layers);
        for (let i = 0; i < cLayers.length; i++) {
          const ln = cLayers[i];
          const rk = (ln === 'head' && !cAtlas.rects.head) ? 'head_neutral' : ln;
          cTemplates[ln] = buildStaticLayerTemplate(cRig.layers[ln], cAtlas, rk);
          cTextures[ln] = copTex;
        }
        const cBaseHead = cAtlas.rects.head ? 'head' : 'head_neutral';
        const cHeadUv = {
          neutral: calcAtlasUvDelta(cAtlas, cBaseHead, 'head_neutral'),
          aggro:   calcAtlasUvDelta(cAtlas, cBaseHead, 'head_aggro'),
          dead:    calcAtlasUvDelta(cAtlas, cBaseHead, 'head_dead')
        };
        this.copWalkerAsset = {
          id: 'walker_cop', isZombie: true, isCopZombie: true, nativeFacing: -1,
          footPivot: [468.0, 1182.0], pixelHeight: this.walkerAsset.pixelHeight, targetPx: this.walkerAsset.targetPx,
          bones: wBones, renderOrder: cRig.render_order,
          layerTemplates: cTemplates, layerTextures: cTextures,
          atlasSize: [cAtlas.w, cAtlas.h],
          headUvOffsets: cHeadUv,
          animations: bundle.walker.animations
        };

        this.knifeTex = buildTacticalKnifeTex();
        this.flashTex = buildFlashlightTex();
        this.ready = true;
        if (onProgress) onProgress(1);
      });
      return this._loadPromise;
    },

    _createPoolRec(asset) {
      const T = global.THREE;
      const root = new T.Group();
      root.visible = false;
      const layers = {};
      const keys = Object.keys(asset.layerTemplates);
      for (let i = 0; i < keys.length; i++) {
        const ln = keys[i];
        const tpl = asset.layerTemplates[ln];
        const geo = new T.BufferGeometry();
        const posArr = new Float32Array(tpl.nVerts * 3);
        geo.setAttribute('position', new T.BufferAttribute(posArr, 3));
        geo.setAttribute('uv', new T.BufferAttribute(tpl.uvArr, 2));
        geo.setIndex(new T.BufferAttribute(tpl.indices, 1));
        const mat = makeDqsMaterial(asset.layerTextures[ln]);
        if (mat.uniforms && mat.uniforms.uTexel && asset.atlasSize) {
          mat.uniforms.uTexel.value.set(1.0 / asset.atlasSize[0], 1.0 / asset.atlasSize[1]);
        }
        const mesh = new T.Mesh(geo, mat);
        mesh.frustumCulled = false;
        mesh.visible = false;
        root.add(mesh);
        layers[ln] = { mesh: mesh, geo: geo, mat: mat, posArr: posArr, tpl: tpl };
      }

      let weapMesh = null;
      let supMesh = null;
      let knifeMesh = null;
      let flashMesh = null;
      if (!_sharedPlaneGeo) _sharedPlaneGeo = new T.PlaneGeometry(1, 1);
      if (!asset.isZombie) {
        weapMesh = new T.Mesh(_sharedPlaneGeo, makeDqsMaterial(null));
        weapMesh.frustumCulled = false; weapMesh.visible = false;
        root.add(weapMesh);

        supMesh = new T.Mesh(_sharedPlaneGeo, makeDqsMaterial(null));
        supMesh.frustumCulled = false; supMesh.visible = false;
        root.add(supMesh);

        knifeMesh = new T.Mesh(_sharedPlaneGeo, makeDqsMaterial(this.knifeTex || null));
        knifeMesh.frustumCulled = false; knifeMesh.visible = false;
        root.add(knifeMesh);

        flashMesh = new T.Mesh(_sharedPlaneGeo, makeDqsMaterial(this.flashTex || null));
        flashMesh.frustumCulled = false; flashMesh.visible = false;
        root.add(flashMesh);
      }

      const sp = global.StageWebGL;
      if (sp && sp.scene) sp.scene.add(root);
      return {
        asset: asset, root: root, layers: layers,
        weapMesh: weapMesh, supMesh: supMesh, knifeMesh: knifeMesh, flashMesh: flashMesh
      };
    },

    _acquire(kind) {
      const sp = global.StageWebGL;
      if (!sp || !sp._activeFrame || !sp.scene) return null;
      const asset = kind === 'hero' ? this.heroAsset : (kind === 'walker_cop' ? this.copWalkerAsset : this.walkerAsset);
      if (!asset) return null;
      const pool = this._pools[kind];
      const idx = this._used[kind]++;
      let rec = pool[idx];
      if (!rec) {
        rec = this._createPoolRec(asset);
        pool[idx] = rec;
      } else if (rec.root.parent !== sp.scene) {
        sp.scene.add(rec.root);
      }
      rec.root.visible = true;
      sp._usedCount++;
      return rec;
    },

    beginFrame() {
      ['hero', 'walker', 'walker_cop'].forEach((kind) => {
        const pool = this._pools[kind];
        for (let i = 0; i < pool.length; i++) pool[i].root.visible = false;
        this._used[kind] = 0;
      });
    },

    resetHeroState() {
      this._heroState = null;
    },

    snapHolstered() {
      if (this._heroState) {
        this._heroState.drawT = 0;
        this._heroState.shootT = 0.38;
        this._heroState.mode = 'holster_idle';
        this._heroState.blendActive = false;
      }
    },

    _getHeroState(time) {
      if (!this._heroState && this.heroAsset) {
        const poseAngles = {};
        for (let i = 0; i < this.heroAsset.bones.length; i++) poseAngles[this.heroAsset.bones[i].name] = 0;
        this._heroState = {
          mode: 'holster_idle', walkT: 0, crouchWalkT: 0, shootT: 0.38, drawT: 0.0, flashRaise: 0.0,
          lastTime: time, prevShotKick: 0, prevWalkPhase: 0, prevWeaponId: 'pistol',
          crouchBlend: 0, smoothPitch: 0,
          blendActive: false, blendT: 0, blendDur: 0.11, blendUpperOnly: false,
          blendFromAngles: {}, blendFromOffsets: {},
          poseAngles: poseAngles, poseOffsets: {}
        };
      }
      return this._heroState;
    },

    _getPoliceRenderOrder(rec, pistolVisible, holsterFrontOver, magVisible, showExternalWeapon) {
      if (pistolVisible) {
        if (holsterFrontOver) {
          return ['arm_left', 'leg_left', 'torso', 'leg_right', 'belt_pouches', 'prop_pistol_compact', 'holster_front', 'head', 'arm_right', 'vest_straps'];
        }
        const gun = ['prop_pistol_frame', 'prop_pistol_slide'];
        if (magVisible && rec.layers.prop_pistol_mag) {
          return ['arm_left', 'prop_pistol_mag', 'leg_left', 'torso', 'leg_right', 'belt_pouches', 'head'].concat(gun, ['arm_right', 'vest_straps']);
        }
        return ['arm_left', 'leg_left', 'torso', 'leg_right', 'belt_pouches', 'head'].concat(gun, ['arm_right', 'vest_straps']);
      }
      if (showExternalWeapon) {
        return ['arm_left', 'leg_left', 'torso', 'leg_right', 'belt_pouches', 'head', '__EXT_WEAP__', 'arm_right', 'vest_straps'];
      }
      return rec.asset.renderOrder;
    },

    // ========================================================================
    // 1. POLICE OFFICER HERO (FREE MOUSE AIM + SUPPRESSOR + SHOTGUN + CROWBAR)
    // ========================================================================
    queueHero(p, opts) {
      const sp = global.StageWebGL;
      if (!sp || !sp._activeFrame || !this.ready || !this.heroAsset || !p) return false;
      const rec = this._acquire('hero');
      if (!rec) return false;

      const asset = this.heroAsset;
      const time = opts.time || 0;
      const st = this._getHeroState(time);
      const rawDt = time - st.lastTime;
      const dt = (rawDt > 0 && rawDt < 0.12) ? rawDt : 0.016;
      st.lastTime = time;

      const facing = (p.facing || 1) >= 0 ? 1 : -1;
      const flipSign = facing === asset.nativeFacing ? 1.0 : -1.0;
      const scaleMultEarly = opts.scaleMult || 1.0;
      const moveMag = Math.hypot(p.vx || 0, (p.vy || 0) * 1.45);
      const moving = moveMag > 10 && !p.strugglePose;
      const meleeSwing = p.meleeSwing || 0;
      const wid = p.activeWeapon || 'pistol';
      const useNativePistol = (wid === 'pistol');
      const ws = WEAPON_SPECS[wid] || WEAPON_SPECS.pistol;

      const curKick = p.shotKick || 0;
      const freshShot = (curKick > st.prevShotKick + 0.12);
      if (freshShot) st.shootT = 0.072;
      st.prevShotKick = curKick;

      const isReloading = !!(p.reloading && !ws.isMelee);
      const isFiringAnim = !!(!ws.isMelee && !isReloading && (st.shootT < 0.34 || (p.muzzleFlash || 0) > 0));
      const wantDrawn = !useNativePistol || isReloading || isFiringAnim || meleeSwing > 0 || !!p.weaponReady;

      if (!useNativePistol || freshShot || isFiringAnim || isReloading) {
        st.drawT = 1.45;
      } else if (wantDrawn) {
        st.drawT = Math.min(1.45, st.drawT + dt * 3.8);
      } else {
        st.drawT = Math.max(0, st.drawT - dt * 2.6);
      }
      const isHolstered = !!(useNativePistol && st.drawT <= 0.04);
      const isDrawing = !!(useNativePistol && st.drawT > 0.04 && st.drawT < 1.44);

      // Smooth tactical flashlight arm draw / lower animation (0 -> 1 over ~0.22s!)
      const wantFlash = !!(p.flashlightOn && !p.actionPose && !p.strugglePose && !isReloading);
      const flTarget = wantFlash ? 1.0 : 0.0;
      st.flashRaise = (st.flashRaise || 0) + (flTarget - (st.flashRaise || 0)) * (1 - Math.exp(-14.0 * dt));
      if (st.flashRaise < 0.005) st.flashRaise = 0;

      if (moving) {
        // EXACT measured 1:1 root-motion walk lock (walk = 93.0 px/s, pistol_walk = 76.6 px/s at scale 1.0)
        const clipName = isHolstered ? 'walk' : 'pistol_walk';
        const natSpd = (isHolstered ? 93.0 : 76.6) * Math.max(0.55, scaleMultEarly);
        const speedScale = Math.max(0.35, Math.min(2.75, moveMag / Math.max(12, natSpd)));
        const walkDir = ((p.vx || 0) * facing < -6) ? -1 : 1;
        const walkDur = asset.animations[clipName].duration_sec;
        st.walkT = ((st.walkT + dt * speedScale * walkDir) % walkDur + walkDur) % walkDur;
        if (p.crouching) {
          st.crouchWalkT = (st.crouchWalkT || 0) + dt * (moveMag / Math.max(24, 62 * scaleMultEarly)) * walkDir * Math.PI * 2;
        }
        const phase = st.walkT / walkDur;
        const prevP = st.prevWalkPhase;
        const crossed = function (mark) {
          if (walkDir > 0) return (prevP < mark && phase >= mark) || (prevP > phase && (mark > prevP || mark <= phase));
          return (prevP > mark && phase <= mark) || (prevP < phase && (mark < prevP || mark >= phase));
        };
        if (!p.crouching && (crossed(0.06) || crossed(0.56))) {
          if (global.AudioSys && global.AudioSys.playFootstep) {
            global.AudioSys.playFootstep(true, 0, opts.isInterior);
          }
        }
        st.prevWalkPhase = phase;
      }

      if (isFiringAnim) st.shootT += dt * 1.15;

      const nextMode = isReloading ? 'reload'
        : (meleeSwing > 0 ? 'melee'
          : (isFiringAnim ? (moving ? 'run_shoot' : 'shoot')
            : (isDrawing ? (moving ? 'draw_walk' : 'draw')
              : (isHolstered ? (moving ? 'holster_walk' : 'holster_idle')
                : (moving ? 'walk' : 'idle')))));

      if (nextMode !== st.mode || wid !== st.prevWeaponId) {
        const moveModes = { walk: 1, run_shoot: 1, reload: 1, holster_walk: 1, draw_walk: 1 };
        const upperOnly = !!(moving && moveModes[st.mode] && moveModes[nextMode]);
        startStateBlend(st, (nextMode === 'shoot' || nextMode === 'run_shoot' || nextMode === 'melee') ? 0.05 : 0.10, upperOnly);
        st.mode = nextMode;
        st.prevWeaponId = wid;
      }

      let holsterEmpty = useNativePistol && !isHolstered;
      let pistolVisible = useNativePistol && !isHolstered;
      let holsterFrontOver = false;
      let magVisible = false;
      let slideBackPx = 0;
      let rightArmVariant = isHolstered ? 'arm_right' : 'arm_right_trigger_grip';

      if (isReloading) {
        const relDur = asset.animations.pistol_reload.duration_sec;
        const prog = Math.max(0, Math.min(1, 1 - (p.reloadTimer / Math.max(0.1, p.reloadTotal))));
        const resUp = sampleClipInto(asset, 'pistol_reload', prog * relDur, _tgtAngA, _tgtOffA);
        if (moving) {
          sampleClipInto(asset, 'pistol_walk', st.walkT, _tgtAngB, _tgtOffB);
          for (const bn in POLICE_LOWER_BONES) _tgtAngA[bn] = _tgtAngB[bn];
          if (_tgtOffB.pelvis) _tgtOffA.pelvis = _tgtOffB.pelvis;
        }
        if (resUp && useNativePistol) {
          holsterEmpty = !!resUp.refKf.holster_empty;
          pistolVisible = !!resUp.refKf.pistol_visible;
          holsterFrontOver = !!resUp.refKf.holster_front_over;
          magVisible = !!resUp.refKf.mag_visible;
          slideBackPx = resUp.slideBackPx;
          rightArmVariant = resUp.refKf.right_arm_variant || 'arm_right_trigger_grip';
        }
      } else if (isFiringAnim) {
        const resUp = sampleClipInto(asset, 'pistol_shoot', Math.min(0.38, st.shootT), _tgtAngA, _tgtOffA);
        if (moving) {
          sampleClipInto(asset, 'pistol_walk', st.walkT, _tgtAngB, _tgtOffB);
          for (const bn in POLICE_LOWER_BONES) _tgtAngA[bn] = _tgtAngB[bn];
          if (_tgtOffB.pelvis) _tgtOffA.pelvis = _tgtOffB.pelvis;
        }
        if (resUp && useNativePistol) {
          holsterEmpty = true; pistolVisible = true;
          slideBackPx = resUp.slideBackPx;
          rightArmVariant = resUp.refKf.right_arm_variant || 'arm_right_trigger_grip';
        }
      } else if (isDrawing) {
        const resD = sampleClipInto(asset, 'pistol_draw', st.drawT, _tgtAngA, _tgtOffA);
        if (moving) {
          sampleClipInto(asset, 'walk', st.walkT % asset.animations.walk.duration_sec, _tgtAngB, _tgtOffB);
          for (const bn in POLICE_LOWER_BONES) _tgtAngA[bn] = _tgtAngB[bn];
          if (_tgtOffB.pelvis) _tgtOffA.pelvis = _tgtOffB.pelvis;
        }
        if (resD && resD.refKf) {
          holsterEmpty = !!resD.refKf.holster_empty;
          pistolVisible = !!resD.refKf.pistol_visible;
          holsterFrontOver = !!resD.refKf.holster_front_over;
          rightArmVariant = resD.refKf.right_arm_variant || 'arm_right';
        }
      } else if (isHolstered) {
        if (moving) {
          sampleClipInto(asset, 'walk', st.walkT % asset.animations.walk.duration_sec, _tgtAngA, _tgtOffA);
        } else {
          sampleClipInto(asset, 'pistol_draw', 0.0, _tgtAngA, _tgtOffA);
          _tgtAngA.chest = Math.sin(time * 2.0) * 1.3;
          _tgtAngA.head = Math.sin(time * 2.0 - 0.5) * 0.8;
          _tgtAngA.upper_arm_R = -2.0 + Math.sin(time * 2.0) * 0.8;
          _tgtAngA.upper_arm_L = 3.0 - Math.sin(time * 2.0) * 0.8;
        }
        holsterEmpty = false; pistolVisible = false; rightArmVariant = 'arm_right';
      } else if (moving) {
        const resW = sampleClipInto(asset, 'pistol_walk', st.walkT, _tgtAngA, _tgtOffA);
        if (resW && useNativePistol) {
          holsterEmpty = true; pistolVisible = true;
          rightArmVariant = resW.refKf.right_arm_variant || 'arm_right_trigger_grip';
        }
      } else {
        const holdT = 1.45 + ((time * 0.85) % 0.95);
        const resI = sampleClipInto(asset, 'pistol_draw', holdT, _tgtAngA, _tgtOffA);
        if (resI && useNativePistol) {
          holsterEmpty = true; pistolVisible = true;
          rightArmVariant = resI.refKf.right_arm_variant || 'arm_right_trigger_grip';
        }
      }

      // Native tactical two-handed shove / pistol-whip pushback (uses police_v2 hero_grapple angles — ZERO crowbar!)
      let meleeExtraRot = 0;
      if (meleeSwing > 0) {
        const tn = 1 - meleeSwing;
        const thrust = Math.sin(tn * Math.PI);
        _tgtAngA.pelvis = (_tgtAngA.pelvis || 0) + 6 * thrust;
        _tgtAngA.spine_lower = (_tgtAngA.spine_lower || 0) - 8 * thrust;
        _tgtAngA.chest = (_tgtAngA.chest || 0) - 10 * thrust;
        _tgtAngA.head = (_tgtAngA.head || 0) + 6 * thrust;
        _tgtAngA.upper_arm_R = (_tgtAngA.upper_arm_R || 82) + 26 * thrust;
        _tgtAngA.forearm_R = (_tgtAngA.forearm_R || 14) + 22 * thrust;
        _tgtAngA.upper_arm_L = (_tgtAngA.upper_arm_L || 12) + 34 * thrust;
        _tgtAngA.forearm_L = (_tgtAngA.forearm_L || 90) - 18 * thrust;
        const prevP = _tgtOffA.pelvis || [0, 0];
        _tgtOffA.pelvis = [prevP[0] + 22 * thrust, prevP[1] + 10 * thrust];
      }

      if (!useNativePistol) {
        holsterEmpty = false; pistolVisible = false; holsterFrontOver = false; magVisible = false; slideBackPx = 0;
      }

      // TRUE SMOOTH MOUSE FREE-AIM PITCH (chest + head + arms track cursor for BOTH gun AND held flashlight!)
      const activePose = p.actionPose || null;
      const holdingFlashSolo = !!(isHolstered && st.flashRaise > 0.02);
      const targetPitch = ((!isHolstered || holdingFlashSolo) && !isReloading && meleeSwing <= 0 && !activePose && !p.strugglePose)
        ? Math.max(-46, Math.min(48, p.aimPitchDeg || 0))
        : (activePose === 'kneel_inspect' ? -32 : (activePose === 'stand_work' ? -18 : 0));
      if (st.lastFacing !== undefined && st.lastFacing !== facing) {
        st.smoothPitch = st.smoothPitch * 0.65 + targetPitch * 0.35;
      }
      st.lastFacing = facing;
      st.smoothPitch += (targetPitch - st.smoothPitch) * (1 - Math.exp(-22.0 * dt));

      // Dedicated held-flashlight arm raise when gun is holstered! (Exact horizontal chest-level police Maglite hold!)
      if (holdingFlashSolo && !activePose && !p.strugglePose) {
        const fr = st.flashRaise;
        const invF = 1 - fr;
        _tgtAngA.upper_arm_R = (_tgtAngA.upper_arm_R || 0) * invF + (84 + st.smoothPitch * 0.65) * fr;
        _tgtAngA.forearm_R   = (_tgtAngA.forearm_R || 0) * invF + (16 + st.smoothPitch * 0.25) * fr;
        _tgtAngA.chest       = (_tgtAngA.chest || 0) + (-5 + st.smoothPitch * 0.14) * fr;
        _tgtAngA.head        = (_tgtAngA.head || 0) + (4 + st.smoothPitch * 0.30) * fr;
      } else if (!isHolstered && Math.abs(st.smoothPitch) > 0.15) {
        const pd = st.smoothPitch;
        _tgtAngA.chest = (_tgtAngA.chest || 0) + pd * 0.14;
        _tgtAngA.head = (_tgtAngA.head || 0) + pd * 0.34;
        _tgtAngA.upper_arm_R = (_tgtAngA.upper_arm_R || 0) + pd * 0.62;
        _tgtAngA.forearm_R = (_tgtAngA.forearm_R || 0) + pd * 0.24;
        _tgtAngA.upper_arm_L = (_tgtAngA.upper_arm_L || 0) + pd * 0.56;
        _tgtAngA.forearm_L = (_tgtAngA.forearm_L || 0) + pd * 0.28;
      }

      // First-Encounter Ground Struggle / Grapple Pose (knocked back onto knee, bracing infected off chest!)
      if (p.strugglePose) {
        const trem = Math.sin(time * 28.0) * 3.5;
        _tgtAngA.pelvis      = 24;
        _tgtAngA.spine_lower = 16;
        _tgtAngA.chest       = 18 + trem * 0.5;
        _tgtAngA.head        = -18 + trem * 0.4;
        _tgtAngA.upper_arm_R = 98 + trem;
        _tgtAngA.forearm_R   = 32 - trem;
        _tgtAngA.upper_arm_L = 88 - trem;
        _tgtAngA.forearm_L   = 40 + trem;
        _tgtAngA.thigh_L     = 72; _tgtAngA.shin_L = -94; _tgtAngA.foot_L = 22;
        _tgtAngA.thigh_R     = 28; _tgtAngA.shin_R = -96; _tgtAngA.foot_R = 54;
        _tgtOffA.pelvis      = [-24, 155];
      }

      // Realistic Grounded Tactical Crouch & Dedicated Bent-Knee Stealth Crouch-Walk!
      // Verified FK sign convention for police_v2 (+X forward):
      //   thigh > 0 swings knee FORWARD, shin < 0 bends knee BACKWARD, foot > 0 keeps sole level,
      //   pelvis/spine/chest < 0 leans torso FORWARD, head > 0 lifts gaze level ahead.
      const wantCrouch = (p.crouching || activePose === 'kneel_inspect') ? 1 : 0;
      st.crouchBlend += (wantCrouch - st.crouchBlend) * Math.min(1, dt * 13);
      if (st.crouchBlend > 0.01) {
        const cb = st.crouchBlend;
        const inv = 1 - cb;
        let cThighL, cShinL, cFootL, cThighR, cShinR, cFootR, cPelvisBob = 0;
        if (moving && activePose !== 'kneel_inspect') {
          // Dedicated stealth crouch-walk cycle (replaces standing walk legs -> ZERO crab-splits!)
          const phi = st.crouchWalkT || 0;
          const s = Math.sin(phi);
          const c = Math.cos(phi);
          cThighL = 62 + 18 * s;
          cShinL  = -90 - 12 * Math.max(0, -c);
          cFootL  = 22 + 12 * Math.max(0, -s);
          cThighR = 56 - 18 * s;
          cShinR  = -90 - 12 * Math.max(0, c);
          cFootR  = 22 + 12 * Math.max(0, s);
          cPelvisBob = 10 * Math.abs(c);
          // Subtle low arm balance when holstered crouch-walking
          if (isHolstered) {
            _tgtAngA.upper_arm_R = (_tgtAngA.upper_arm_R || 0) * inv + (10 - 10 * s) * cb;
            _tgtAngA.forearm_R   = (_tgtAngA.forearm_R || 0) * inv + (18 + 6 * s) * cb;
            _tgtAngA.upper_arm_L = (_tgtAngA.upper_arm_L || 0) * inv + (-6 + 10 * s) * cb;
            _tgtAngA.forearm_L   = (_tgtAngA.forearm_L || 0) * inv + (14 - 6 * s) * cb;
          }
        } else {
          // Stationary deep tactical crouch (front knee forward, rear knee folded cleanly underneath)
          cThighL = 78;
          cShinL  = -86;
          cFootL  = 14;
          cThighR = 48;
          cShinR  = -102;
          cFootR  = 48;
        }
        // Blend lower-body angles INTO the crouch pose (never add standing stride on top!)
        _tgtAngA.pelvis      = (_tgtAngA.pelvis || 0) * inv + (-6) * cb;
        _tgtAngA.thigh_L     = (_tgtAngA.thigh_L || 0) * inv + cThighL * cb;
        _tgtAngA.shin_L      = (_tgtAngA.shin_L || 0) * inv + cShinL * cb;
        _tgtAngA.foot_L      = (_tgtAngA.foot_L || 0) * inv + cFootL * cb;
        _tgtAngA.thigh_R     = (_tgtAngA.thigh_R || 0) * inv + cThighR * cb;
        _tgtAngA.shin_R      = (_tgtAngA.shin_R || 0) * inv + cShinR * cb;
        _tgtAngA.foot_R      = (_tgtAngA.foot_R || 0) * inv + cFootR * cb;
        // Subtle forward combat hunch while keeping head level on target
        _tgtAngA.spine_lower = (_tgtAngA.spine_lower || 0) - 12 * cb;
        _tgtAngA.chest       = (_tgtAngA.chest || 0) - 12 * cb;
        _tgtAngA.head        = (_tgtAngA.head || 0) + 22 * cb;
        // Subtle grounded pelvis bob (computeGroundedFootY automatically drops hero to true crouched boot height!)
        const prevPelv = _tgtOffA.pelvis || [0, 0];
        _tgtOffA.pelvis = [prevPelv[0] * inv, prevPelv[1] * inv + cPelvisBob * cb];
      }

      // Physical inspection / trunk-working hand animation (replaces stiff mannequin!)
      if (activePose) {
        const workWig = Math.sin(time * 9.5);
        if (activePose === 'kneel_inspect') {
          _tgtAngA.chest = (_tgtAngA.chest || 0) - 14 + workWig * 2.5;
          _tgtAngA.head = (_tgtAngA.head || 0) - 8;
          _tgtAngA.upper_arm_L = (_tgtAngA.upper_arm_L || 0) + 42 + workWig * 12;
          _tgtAngA.forearm_L = (_tgtAngA.forearm_L || 0) + 18 - workWig * 10;
        } else {
          _tgtAngA.chest = (_tgtAngA.chest || 0) - 9 + workWig * 2.0;
          _tgtAngA.head = (_tgtAngA.head || 0) + 4;
          _tgtAngA.upper_arm_L = (_tgtAngA.upper_arm_L || 0) + 44 + workWig * 10;
          _tgtAngA.forearm_L = (_tgtAngA.forearm_L || 0) + 18 - workWig * 8;
        }
      } else if ((p.doorReach || 0) > 0.01) {
        const da = Math.min(1, p.doorReach);
        _tgtAngA.chest = (_tgtAngA.chest || 0) - 8 * da;
        _tgtAngA.upper_arm_R = (_tgtAngA.upper_arm_R || 0) + 44 * da;
        _tgtAngA.forearm_R = (_tgtAngA.forearm_R || 0) + 18 * da;
      }

      // Hurt flinch + dynamic injured limp/hunch when HP <= 35%
      if ((p.hp || 100) <= 35 && !activePose) {
        const limp = moving ? Math.sin((st.walkT || 0) * 6.0) : Math.sin(time * 2.6);
        _tgtAngA.spine_lower = (_tgtAngA.spine_lower || 0) - 5.5;
        _tgtAngA.chest = (_tgtAngA.chest || 0) - 7.0 - Math.max(0, limp) * 3.5;
        _tgtAngA.head = (_tgtAngA.head || 0) + 6.5;
        if (moving && !p.crouching) {
          const prevP = _tgtOffA.pelvis || [0, 0];
          _tgtOffA.pelvis = [prevP[0], prevP[1] + Math.max(0, limp) * 18];
        }
      }
      const hFl = p.hurtFlash || 0;
      if (hFl > 0.04) {
        _tgtAngA.chest = (_tgtAngA.chest || 0) + hFl * 12;
        _tgtAngA.head = (_tgtAngA.head || 0) + hFl * 8;
      }

      applyStateBlend(asset, st, _tgtAngA, _tgtOffA, dt);

      const fk = solveFK(asset.bones, st.poseAngles, st.poseOffsets, _tmpFk);
      const scaleMult = opts.scaleMult || 1.0;
      const scalePx = (asset.targetPx * scaleMult) / asset.pixelHeight;
      const sx = p.x - sp._cameraX;
      const sy = (sp.worldH || 720) - p.y;
      // TRUE DYNAMIC 2.5D Y-SORTING (behind cars when y < carY, in front when y >= carY!)
      const wdRef = global.WorldData;
      const baseOrd = wdRef && wdRef.getDepthOrder ? wdRef.getDepthOrder(p.y) : (1200 + (++sp._drawSeq) * 30);

      rec.root.position.set(sx, sy, 0);
      rec.root.rotation.z = 0;
      rec.root.scale.set(1, 1, 1);

      const footX = asset.footPivot[0];
      const footLock = p.strugglePose ? 0.0 : (st.crouchBlend > 0.05 ? 1.0 : 0.94);
      const footY = computeGroundedFootY(fk, asset.footPivot[1], 1134.0, footLock) - 48.0 * st.crouchBlend;
      const blinkAlpha = (p.invuln > 0 && Math.floor(time * 22) % 2 === 0) ? 0.62 : 1.0;
      const isHurt = hFl > 0.16;

      for (const k in rec.layers) rec.layers[k].mesh.visible = false;
      if (rec.weapMesh) rec.weapMesh.visible = false;
      if (rec.supMesh) rec.supMesh.visible = false;
      if (rec.knifeMesh) rec.knifeMesh.visible = false;
      if (rec.flashMesh) rec.flashMesh.visible = false;

      const order = this._getPoliceRenderOrder(rec, pistolVisible, holsterFrontOver, magVisible, !useNativePistol);
      let extWeapOrd = baseOrd + 7;
      const L = opts.light || { r: 1, g: 1, b: 1 };
      const wantSide = flipSign >= 0 ? global.THREE.FrontSide : global.THREE.BackSide;

      for (let oi = 0; oi < order.length; oi++) {
        const ln = order[oi];
        if (ln === '__EXT_WEAP__') { extWeapOrd = baseOrd + oi + 1; continue; }
        const activeKey = (ln === 'arm_right' && rightArmVariant && rec.layers[rightArmVariant]) ? rightArmVariant : ln;
        const lm = rec.layers[activeKey];
        if (!lm) continue;

        let useFk = fk;
        if (ln === 'prop_pistol_slide' && Math.abs(slideBackPx) > 0.05 && fk.prop_R) {
          const pr = fk.prop_R;
          for (const fkKey in fk) _slideFkOverride[fkKey] = fk[fkKey];
          _slideFkOverride.prop_R = {
            restHead: pr.restHead,
            worldHead: [pr.worldHead[0] - slideBackPx * Math.sin(pr.rad), pr.worldHead[1] - slideBackPx * Math.cos(pr.rad)],
            worldDeg: pr.worldDeg, rad: pr.rad
          };
          useFk = _slideFkOverride;
        }

        deformLayerDQS(lm.tpl, useFk, lm.posArr, footX, footY, scalePx, flipSign);
        lm.geo.attributes.position.needsUpdate = true;

        const activeTex = asset.layerTextures[activeKey];
        let uvOffX = 0, uvOffY = 0;
        if (ln === 'leg_right' && holsterEmpty && asset.swapUvOffsets && asset.swapUvOffsets.leg_right_empty) {
          uvOffX = asset.swapUvOffsets.leg_right_empty[0];
          uvOffY = asset.swapUvOffsets.leg_right_empty[1];
        }
        if (lm.mat.uniforms) {
          lm.mat.uniforms.uMap.value = activeTex;
          if (lm.mat.uniforms.uUvOffset) lm.mat.uniforms.uUvOffset.value.set(uvOffX, uvOffY);
          lm.mat.uniforms.uTint.value.set(1.0, 1.0, 1.0);
          lm.mat.uniforms.uOpacity.value = blinkAlpha;
          lm.mat.uniforms.uFlash.value = isHurt ? 0.9 : 0.0;
        } else {
          if (lm.mat.map !== activeTex) { lm.mat.map = activeTex; lm.mat.needsUpdate = true; }
          lm.mat.opacity = blinkAlpha;
        }
        lm.mat.side = wantSide;
        lm.mesh.renderOrder = baseOrd + oi + 1;
        lm.mesh.visible = true;
      }

      // Render crisp tactical police knife blade right in Alex's hand during melee slash!
      if (meleeSwing > 0.04 && rec.knifeMesh && this.knifeTex && fk.forearm_R) {
        const hand = fk.forearm_R.worldTail || fk.forearm_R.worldHead;
        const kx = (hand[0] - footX) * scalePx * flipSign;
        const ky = (footY - hand[1]) * scalePx;
        const tn = 1 - meleeSwing;
        const slashRot = (0.78 - tn * 1.75) * flipSign;
        rec.knifeMesh.position.set(kx + Math.cos(slashRot) * 14 * flipSign, ky + Math.sin(slashRot) * 14, 0);
        rec.knifeMesh.rotation.z = slashRot;
        rec.knifeMesh.scale.set(42 * scaleMult * flipSign, 16 * scaleMult, 1);
        rec.knifeMesh.material.side = wantSide;
        if (rec.knifeMesh.material.uniforms) {
          rec.knifeMesh.material.uniforms.uMap.value = this.knifeTex;
          rec.knifeMesh.material.uniforms.uTint.value.set(1.05, 1.05, 1.08);
          rec.knifeMesh.material.uniforms.uOpacity.value = blinkAlpha;
          rec.knifeMesh.material.uniforms.uFlash.value = isHurt ? 0.9 : 0.0;
        }
        rec.knifeMesh.renderOrder = baseOrd + 19;
        rec.knifeMesh.visible = true;
      }

      // Render visible tactical aluminum flashlight in Alex's hand + output exact lens tip world position!
      const pitchRad = (st.smoothPitch * Math.PI) / 180.0;
      const aimWorldRad = facing > 0 ? -pitchRad : (Math.PI + pitchRad); // Screen Y-down angle!
      sp.lastHeroFlashlight = { worldX: p.x, worldY: p.y - 94 * scaleMult, aimRad: aimWorldRad, active: false, gain: 0 };

      if (st.flashRaise > 0.04 && rec.flashMesh && this.flashTex) {
        const handBone = isHolstered ? (fk.forearm_R || fk.upper_arm_R) : (fk.forearm_L || fk.forearm_R);
        if (handBone) {
          const handPt = handBone.worldTail || handBone.worldHead;
          const hx = (handPt[0] - footX) * scalePx * flipSign;
          const hy = (footY - handPt[1]) * scalePx;
          const flW = 34 * scaleMult;
          const flH = 12.5 * scaleMult;
          // Angle in Y-up Three.js local coords matches pitchRad!
          const flRot = pitchRad * flipSign;
          const dirX = Math.cos(flRot) * flipSign;
          const dirY = Math.sin(flRot) * flipSign;
          const cx = hx + dirX * flW * 0.34;
          const cy = hy + dirY * flW * 0.34;
          rec.flashMesh.position.set(cx, cy, 0);
          rec.flashMesh.rotation.z = flRot;
          rec.flashMesh.scale.set(flW * flipSign, flH, 1);
          rec.flashMesh.material.side = wantSide;
          if (rec.flashMesh.material.uniforms) {
            rec.flashMesh.material.uniforms.uMap.value = this.flashTex;
            rec.flashMesh.material.uniforms.uTint.value.set(1.0, 1.0, 1.0);
            rec.flashMesh.material.uniforms.uOpacity.value = blinkAlpha * Math.min(1, st.flashRaise * 2.2);
            rec.flashMesh.material.uniforms.uFlash.value = isHurt ? 0.9 : 0.0;
          }
          rec.flashMesh.renderOrder = isHolstered ? (baseOrd + 18) : (baseOrd + 17);
          rec.flashMesh.visible = true;

          // Exact front glass lens tip in world coordinates (Y-down)!
          const tipLocX = hx + dirX * flW * 0.84;
          const tipLocY = hy + dirY * flW * 0.84;
          sp.lastHeroFlashlight = {
            worldX: p.x + tipLocX,
            worldY: p.y - tipLocY,
            aimRad: aimWorldRad,
            active: st.flashRaise > 0.20,
            gain: Math.min(1, Math.max(0, (st.flashRaise - 0.15) / 0.85))
          };
        }
      }

      // Compute exact muzzle world position + visible suppressor / shotgun / crowbar!
      const pr = fk.prop_R;

      if (useNativePistol && pr && asset.pistolAnchors) {
        const c = Math.cos(pr.rad);
        const s = Math.sin(pr.rad);
        const dx = asset.pistolAnchors.muzzle_xy[0] - pr.restHead[0];
        const dy = asset.pistolAnchors.muzzle_xy[1] - pr.restHead[1];
        const mxRig = pr.worldHead[0] + dx * c + dy * s;
        const myRig = pr.worldHead[1] - dx * s + dy * c;
        let mLocX = (mxRig - footX) * scalePx * flipSign;
        let mLocY = (footY - myRig) * scalePx;

        // Visible Tactical Suppressor cylinder bolted right onto barrel muzzle!
        if (pistolVisible && p.silencerAttached && rec.supMesh && sp._weaponTex.suppressor) {
          const sTex = sp._weaponTex.suppressor;
          if (rec.supMesh.material.uniforms) {
            rec.supMesh.material.uniforms.uMap.value = sTex;
            rec.supMesh.material.uniforms.uTint.value.set(1.0, 1.0, 1.0);
            rec.supMesh.material.uniforms.uOpacity.value = blinkAlpha;
            rec.supMesh.material.uniforms.uFlash.value = isHurt ? 0.9 : 0.0;
          } else {
            if (rec.supMesh.material.map !== sTex) { rec.supMesh.material.map = sTex; rec.supMesh.material.needsUpdate = true; }
            if (rec.supMesh.material.color) rec.supMesh.material.color.setRGB(L.r, L.g, L.b);
            rec.supMesh.material.opacity = blinkAlpha;
          }
          const sW = 24 * scaleMult;
          const sH = 7.5 * scaleMult;
          const barrelRot = (pr.rad - Math.PI * 0.5) * flipSign;
          rec.supMesh.position.set(
            mLocX + Math.cos(barrelRot) * sW * 0.44 * flipSign,
            mLocY + Math.sin(barrelRot) * sW * 0.44 * flipSign,
            0
          );
          rec.supMesh.rotation.z = barrelRot;
          rec.supMesh.scale.set(sW * flipSign, sH, 1);
          rec.supMesh.material.side = wantSide;
          rec.supMesh.renderOrder = baseOrd + 15;
          rec.supMesh.visible = true;
          // Shift muzzle VFX & flashlight origin to suppressor tip!
          mLocX += Math.cos(barrelRot) * sW * 0.90 * flipSign;
          mLocY += Math.sin(barrelRot) * sW * 0.90 * flipSign;
        }

        sp.lastHeroMuzzle = {
          worldX: p.x + mLocX,
          worldY: p.y - mLocY,
          screenX: sx + mLocX,
          screenY: (p.y - mLocY) - (sp.cameraY || 0),
          aimRad: aimWorldRad,
          drawn: pistolVisible
        };
      } else if (!useNativePistol && pr && rec.weapMesh) {
        let wTex = sp._weaponTex[wid];
        let wAsp = sp._weaponAspect[wid] || 2.5;
        if (!wTex && global.WeaponsArt && global.WeaponsArt.getCanvasTexture) {
          const wc = global.WeaponsArt.getCanvasTexture(wid === 'doublebarrel' ? 'shotgun' : wid);
          if (wc) {
            const ct = new global.THREE.CanvasTexture(wc);
            ct.encoding = global.THREE.sRGBEncoding;
            ct.minFilter = global.THREE.LinearFilter;
            ct.magFilter = global.THREE.LinearFilter;
            ct.generateMipmaps = false;
            ct.needsUpdate = true;
            sp._weaponTex[wid] = ct;
            sp._weaponAspect[wid] = wc.width / Math.max(1, wc.height);
            wTex = ct;
            wAsp = sp._weaponAspect[wid];
          }
        }
        if (wTex) {
          if (rec.weapMesh.material.uniforms) {
            rec.weapMesh.material.uniforms.uMap.value = wTex;
            rec.weapMesh.material.uniforms.uTint.value.set(1.0, 1.0, 1.0);
            rec.weapMesh.material.uniforms.uOpacity.value = blinkAlpha;
            rec.weapMesh.material.uniforms.uFlash.value = isHurt ? 0.9 : 0.0;
          } else {
            if (rec.weapMesh.material.map !== wTex) { rec.weapMesh.material.map = wTex; rec.weapMesh.material.needsUpdate = true; }
            if (rec.weapMesh.material.color) rec.weapMesh.material.color.setRGB(isHurt ? 1.8 * L.r : L.r, isHurt ? 0.85 * L.g : L.g, isHurt ? 0.80 * L.b : L.b);
            rec.weapMesh.material.opacity = blinkAlpha;
          }

          const cP = Math.cos(pr.rad);
          const sP = Math.sin(pr.rad);
          const gDx = 330.0 - pr.restHead[0];
          const gDy = 762.0 - pr.restHead[1];
          const gRigX = pr.worldHead[0] + gDx * cP + gDy * sP;
          const gRigY = pr.worldHead[1] - gDx * sP + gDy * cP;
          const recoilPx = ws.isMelee ? 0 : Math.min(8, (p.recoilVisual || 0) * 0.55);
          const gripLocX = (gRigX - footX) * scalePx * flipSign + ((ws.ox || 0) - recoilPx) * scaleMult * flipSign;
          const gripLocY = (footY - gRigY) * scalePx + (ws.oy || 0) * scaleMult;

          const wDrawW = (ws.len || 110) * 0.84 * scaleMult;
          const wDrawH = wDrawW / Math.max(0.7, wAsp);
          const wRot = ((pr.rad - Math.PI * 0.5) * 0.85 + meleeExtraRot) * flipSign;
          const cR = Math.cos(wRot);
          const sR = Math.sin(wRot);
          const gOffX = (0.5 - ws.grip[0]) * wDrawW * flipSign;
          const gOffY = (ws.grip[1] - 0.5) * wDrawH;
          const wCenterX = gripLocX + gOffX * cR - gOffY * sR;
          const wCenterY = gripLocY + gOffX * sR + gOffY * cR;

          rec.weapMesh.position.set(wCenterX, wCenterY, 0);
          rec.weapMesh.rotation.z = wRot;
          rec.weapMesh.scale.set(wDrawW * flipSign, wDrawH, 1);
          rec.weapMesh.material.side = wantSide;
          rec.weapMesh.renderOrder = extWeapOrd;
          rec.weapMesh.visible = true;

          const mOffX = (ws.muz[0] - 0.5) * wDrawW * flipSign;
          const mOffY = (0.5 - ws.muz[1]) * wDrawH;
          const mLocX = wCenterX + mOffX * cR - mOffY * sR;
          const mLocY = wCenterY + mOffX * sR + mOffY * cR;
          sp.lastHeroMuzzle = {
            worldX: p.x + mLocX,
            worldY: p.y - mLocY,
            screenX: sx + mLocX,
            screenY: sp.viewH - (sy + mLocY),
            aimRad: aimWorldRad,
            drawn: true
          };
        }
      }
      return true;
    },

    // ========================================================================
    // 2. ZOMBIE WALKER & FULL ZOMBIE POLICE OFFICER (walker_v6 + walker_cop!)
    // ========================================================================
    queueZombie(z, opts) {
      const sp = global.StageWebGL;
      if (!sp || !sp._activeFrame || !this.ready || !this.walkerAsset || !z) return false;
      const useCop = (z.arch === 'brute' && !!this.copWalkerAsset);
      const rec = this._acquire(useCop ? 'walker_cop' : 'walker');
      if (!rec) return false;

      const asset = rec.asset;
      const time = opts.time || 0;
      const moving = !!z._isMoving;
      const speedMult = z.crippleTimer > 0 ? 0.52 : 1.0;

      let st = z._dqs;
      if (!st) {
        const poseAngles = {};
        for (let i = 0; i < asset.bones.length; i++) poseAngles[asset.bones[i].name] = 0;
        st = {
          state: 'walk', stateT: Math.random() * 2.4, lastTime: time,
          attackVariant: 0, lastAttackLunge: 0, prevStepCycle: 0,
          blendActive: false, blendT: 0, blendDur: 0.16,
          blendFromAngles: {}, blendFromOffsets: {},
          poseAngles: poseAngles, poseOffsets: {}, faceName: 'neutral'
        };
        z._dqs = st;
      }

      const rawDt = time - st.lastTime;
      const dt = (rawDt > 0 && rawDt < 0.12) ? rawDt : 0.016;
      st.lastTime = time;

      const heroX = opts.heroX !== undefined ? opts.heroX : 0;
      const distX = Math.abs(z.x - heroX);
      const attackLunge = z.attackLunge || 0;
      const flinch = z.flinch || 0;
      const aiState = z.aiState || 'calm';
      const pouncePhase = z.pouncePhase || 'none';
      const moveSpd = z._actualSpeed || (aiState === 'calm' ? 28 : 145);

      let desiredState = st.state;
      if (z.dead) {
        desiredState = 'dead';
      } else if (pouncePhase !== 'none') {
        desiredState = 'pounce';
      } else if (attackLunge > 0.01) {
        if (attackLunge > st.lastAttackLunge + 0.22) {
          st.attackVariant = (st.attackVariant + 1) % 2;
          startStateBlend(st, 0.07, false);
        }
        desiredState = 'aggro_attack';
      } else if (aiState === 'dormant') {
        desiredState = 'dormant';
      } else if (aiState === 'banger') {
        desiredState = 'banger';
      } else if (aiState === 'roar') {
        desiredState = 'aggro_transform';
      } else if (aiState === 'aggro') {
        desiredState = moving ? 'aggro_walk' : 'aggro_idle';
      } else {
        desiredState = moving ? 'walk' : 'idle';
      }

      if (desiredState !== st.state) {
        startStateBlend(st, (desiredState === 'pounce' || desiredState === 'aggro_attack') ? 0.06 : 0.16, false);
        st.state = desiredState;
        if (desiredState === 'aggro_walk' || desiredState === 'aggro_idle') st.stateT = 0;
      }
      st.lastAttackLunge = attackLunge;

      let faceName = st.faceName || 'neutral';
      const scaleMult = (opts.scaleMult || 1.0) * (z.scaleVar || 1.0);
      if (st.state === 'dead') {
        // Mathematically grounded 4-stage articulated skeletal collapse onto wet asphalt:
        // Knees buckle -> heavy slam flat -> ALL limbs (head, torso, arms, boots) rest flush on y=1110..1165
        // (ZERO legs sticking into the air, ZERO floating heels, ZERO cartoon X eyes!).
        const dtDead = Math.max(0, z.deadT || 0);
        const fallBack = ((z.deadDir || 1) * (z.facing || -1)) <= 0;
        const keys = fallBack ? [
          { t: 0.00, p: [10, 18],  a: { pelvis: -8,  spine_lower: -8, chest: -10, neck: -4, head: -14, upper_arm_R: -18, forearm_R: -10, upper_arm_L: -14, forearm_L: -8,  thigh_R: -14, shin_R: 26, foot_R: 0,   thigh_L: -10, shin_L: 24, foot_L: 0 } },
          { t: 0.20, p: [42, 168], a: { pelvis: -34, spine_lower: -6, chest: -6,  neck: -4, head: -16, upper_arm_R: 12,  forearm_R: 8,   upper_arm_L: -24, forearm_L: -10, thigh_R: -18, shin_R: 54, foot_R: 6,   thigh_L: -28, shin_L: 52, foot_L: -4 } },
          { t: 0.48, p: [90, 336], a: { pelvis: -82, spine_lower: -2, chest: -2,  neck: -2, head: -16, upper_arm_R: 52,  forearm_R: 18,  upper_arm_L: -48, forearm_L: -12, thigh_R: 22,  shin_R: -14, foot_R: 10, thigh_L: -16, shin_L: 12, foot_L: -6 } },
          { t: 0.72, p: [96, 344], a: { pelvis: -86, spine_lower: -2, chest: -2,  neck: -2, head: -16, upper_arm_R: 58,  forearm_R: 22,  upper_arm_L: -52, forearm_L: -14, thigh_R: 26,  shin_R: -16, foot_R: 10, thigh_L: -18, shin_L: 12, foot_L: -6 } }
        ] : [
          { t: 0.00, p: [-10, 22], a: { pelvis: 10,  spine_lower: 10, chest: 12,  neck: 4,  head: -8,  upper_arm_R: 18,  forearm_R: -12, upper_arm_L: -14, forearm_L: 8,   thigh_R: -16, shin_R: 30, foot_R: 0,   thigh_L: -12, shin_L: 26, foot_L: 0 } },
          { t: 0.20, p: [-40, 174],a: { pelvis: 38,  spine_lower: 6,  chest: 6,   neck: 2,  head: -10, upper_arm_R: 42,  forearm_R: -10, upper_arm_L: -32, forearm_L: 10,  thigh_R: -10, shin_R: 42, foot_R: 6,   thigh_L: -24, shin_L: 48, foot_L: 6 } },
          { t: 0.48, p: [-86, 336],a: { pelvis: 82,  spine_lower: -2, chest: -2,  neck: -2, head: -12, upper_arm_R: 60,  forearm_R: -8,  upper_arm_L: -46, forearm_L: 12,  thigh_R: 24,  shin_R: -14, foot_R: 12, thigh_L: -16, shin_L: 12, foot_L: 10 } },
          { t: 0.72, p: [-92, 344],a: { pelvis: 86,  spine_lower: -2, chest: -2,  neck: -2, head: -12, upper_arm_R: 64,  forearm_R: -8,  upper_arm_L: -48, forearm_L: 12,  thigh_R: 26,  shin_R: -16, foot_R: 12, thigh_L: -18, shin_L: 12, foot_L: 10 } }
        ];
        let kA = keys[0], kB = keys[keys.length - 1];
        for (let ki = 0; ki < keys.length - 1; ki++) {
          if (dtDead >= keys[ki].t && dtDead <= keys[ki + 1].t) { kA = keys[ki]; kB = keys[ki + 1]; break; }
        }
        if (dtDead >= keys[keys.length - 1].t) { kA = keys[keys.length - 1]; kB = kA; }
        const span = Math.max(1e-4, kB.t - kA.t);
        const lin = kA === kB ? 1 : Math.max(0, Math.min(1, (dtDead - kA.t) / span));
        const sm = lin * lin * (3 - 2 * lin);
        for (let i = 0; i < asset.bones.length; i++) {
          const bn = asset.bones[i].name;
          _tgtAngA[bn] = (kA.a[bn] || 0) * (1 - sm) + (kB.a[bn] || 0) * sm;
        }
        for (const k in _tgtOffA) delete _tgtOffA[k];
        _tgtOffA.pelvis = [
          kA.p[0] * (1 - sm) + kB.p[0] * sm,
          kA.p[1] * (1 - sm) + kB.p[1] * sm
        ];
        faceName = dtDead < 0.22 ? 'pain' : 'dead';
      } else if (st.state === 'dormant') {
        // Deep hunched feeding posture over the fallen victim beside the red sedan (verified walker_v6 FK!)
        sampleClipInto(asset, 'idle', 0.25, _tgtAngA, _tgtOffA);
        const feed = Math.sin(time * 2.4 + (z.phase || 0));
        const twitch = Math.sin(time * 5.6 + (z.phase || 0)) * 0.5;
        _tgtAngA.pelvis      = 14;
        _tgtAngA.spine_lower = 15 + feed * 2.2;
        _tgtAngA.chest       = 16 + feed * 2.0;
        _tgtAngA.neck        = 4;
        _tgtAngA.head        = 6 + feed * 4.5 + twitch * 2.5;
        _tgtAngA.upper_arm_R = -56 + feed * 7.0;
        _tgtAngA.forearm_R   = -12 - feed * 5.0;
        _tgtAngA.upper_arm_L = -128 - feed * 6.0;
        _tgtAngA.forearm_L   = -20 + feed * 4.5;
        _tgtAngA.thigh_R     = -72; _tgtAngA.shin_R = 88; _tgtAngA.foot_R = -24;
        _tgtAngA.thigh_L     = -54; _tgtAngA.shin_L = 84; _tgtAngA.foot_L = -32;
        _tgtOffA.pelvis = [0, 0];
        faceName = 'tense';
      } else if (st.state === 'banger') {
        // Heavy rhythmic shoulder/arm pounding (safe neck limits!)
        st.stateT += dt;
        sampleClipInto(asset, 'aggro_idle', st.stateT, _tgtAngA, _tgtOffA);
        const pound = Math.pow(Math.max(0, Math.sin(time * 4.2 + (z.phase || 0))), 3);
        _tgtAngA.chest = (_tgtAngA.chest || 0) + pound * 9;
        _tgtAngA.upper_arm_R = (_tgtAngA.upper_arm_R || 0) + 28 + pound * 26;
        _tgtAngA.upper_arm_L = (_tgtAngA.upper_arm_L || 0) + 20 + pound * 22;
        faceName = pound > 0.45 ? 'roar' : 'aggro_idle';
      } else if (st.state === 'pounce') {
        let pT = 0;
        if (pouncePhase === 'windup') pT = Math.min(0.11, ((z.pounceT || 0) / 0.16) * 0.11);
        else if (pouncePhase === 'leap') pT = 0.11 + Math.min(1, (z.pounceT || 0) / 0.38) * 0.45;
        else pT = 0.56 + Math.min(1, (z.pounceT || 0) / 0.18) * 0.16;
        const res = sampleClipInto(asset, 'aggro_attack', pT, _tgtAngA, _tgtOffA);
        faceName = (res && res.refKf && res.refKf.face_a) || (pouncePhase === 'leap' ? 'scream_apex' : 'roar_max');
      } else if (st.state === 'aggro_attack') {
        const atkProg = Math.max(0, Math.min(1, 1 - attackLunge));
        const atkT = st.attackVariant === 0 ? (1.80 + atkProg * 0.85) : (2.65 + atkProg * 0.90);
        const res = sampleClipInto(asset, 'aggro_attack', atkT, _tgtAngA, _tgtOffA);
        faceName = (res && res.refKf && res.refKf.face_a) || (atkProg > 0.25 && atkProg < 0.72 ? 'scream_apex' : 'roar_max');
      } else if (st.state === 'aggro_transform') {
        const roarT = Math.max(0, Math.min(2.95, z.roarT || 0));
        const res = sampleClipInto(asset, 'aggro_transform', roarT, _tgtAngA, _tgtOffA);
        faceName = (res && res.refKf && res.refKf.face_a) || (roarT >= 0.72 ? 'roar_max' : 'aggro');
      } else if (st.state === 'aggro_walk') {
        // EXACT measured 1:1 root-motion lock (aggro_walk natural 1x = 169.0 px/s * scaleMult -> ZERO moonwalking!)
        const aggroNat = 169.0 * Math.max(0.50, scaleMult);
        const aggroRate = Math.max(0.28, Math.min(1.65, moveSpd / Math.max(18, aggroNat)));
        st.stateT += dt * aggroRate;
        const res = sampleClipInto(asset, 'aggro_walk', st.stateT, _tgtAngA, _tgtOffA);
        _tgtAngA.spine_lower = (_tgtAngA.spine_lower || 0) - 4.0;
        _tgtAngA.chest = (_tgtAngA.chest || 0) - 4.5;
        _tgtAngA.head = (_tgtAngA.head || 0) + 5.0;
        faceName = (res && res.refKf && res.refKf.face_a) || ((Math.floor(time * 2.2 + (z.phase || 0)) % 3 === 0) ? 'roar' : 'combat');
        const stepCyc = Math.floor(st.stateT / 0.30);
        if (stepCyc !== st.prevStepCycle) {
          st.prevStepCycle = stepCyc;
          if (distX < 440 && global.AudioSys && global.AudioSys.playFootstep) {
            global.AudioSys.playFootstep(false, distX, opts.isInterior);
          }
        }
      } else if (st.state === 'aggro_idle') {
        st.stateT += dt * speedMult;
        const res = sampleClipInto(asset, 'aggro_idle', st.stateT, _tgtAngA, _tgtOffA);
        _tgtAngA.spine_lower = (_tgtAngA.spine_lower || 0) - 3.5;
        _tgtAngA.chest = (_tgtAngA.chest || 0) - 4.0;
        _tgtAngA.head = (_tgtAngA.head || 0) + 4.5;
        faceName = (res && res.refKf && res.refKf.face_a) || 'aggro_idle';
      } else if (st.state === 'walk') {
        // EXACT measured 1:1 root-motion lock (calm walk natural 1x = 13.9 px/s * scaleMult -> ZERO ice-skating!)
        const calmNat = 13.9 * Math.max(0.50, scaleMult);
        const calmRate = Math.max(0.25, Math.min(2.20, moveSpd / Math.max(5, calmNat)));
        st.stateT += dt * calmRate;
        const res = sampleClipInto(asset, 'walk', st.stateT, _tgtAngA, _tgtOffA);
        _tgtAngA.spine_lower = (_tgtAngA.spine_lower || 0) - 4.5;
        _tgtAngA.chest = (_tgtAngA.chest || 0) - 5.0;
        _tgtAngA.head = (_tgtAngA.head || 0) + 5.5;
        faceName = (res && res.refKf && res.refKf.face_a) || ((res && res.refKf && res.refKf.blink) ? 'blink' : 'neutral');
        const stepCyc = Math.floor(st.stateT / 1.50);
        if (stepCyc !== st.prevStepCycle) {
          st.prevStepCycle = stepCyc;
          if (distX < 480 && global.AudioSys && global.AudioSys.playFootstep) {
            global.AudioSys.playFootstep(false, distX, opts.isInterior);
          }
        }
      } else {
        st.stateT += dt * speedMult;
        const res = sampleClipInto(asset, 'idle', st.stateT, _tgtAngA, _tgtOffA);
        _tgtAngA.spine_lower = (_tgtAngA.spine_lower || 0) - 4.0;
        _tgtAngA.chest = (_tgtAngA.chest || 0) - 4.5;
        _tgtAngA.head = (_tgtAngA.head || 0) + 5.0;
        faceName = (res && res.refKf && res.refKf.face_a) || 'neutral';
      }

      // Wounded / crippled posture feedback directly on intact walker_v6 (strict safe angles!)
      if (!z.dead) {
        if (z.crippleTimer > 0) {
          _tgtAngA.chest = (_tgtAngA.chest || 0) + 6.5;
          _tgtAngA.shin_R = (_tgtAngA.shin_R || 0) + 14;
        }
        if ((z.woundStage || 0) >= 2 && st.state !== 'pounce') {
          _tgtAngA.chest = (_tgtAngA.chest || 0) + 4.0;
          _tgtAngA.head = (_tgtAngA.head || 0) - 2.5;
        }
        if (z.hitFlash > 0 || flinch > 0.08) {
          faceName = 'pain';
          const kick = Math.max(flinch, z.hitFlash > 0 ? 0.55 : 0);
          _tgtAngA.chest = (_tgtAngA.chest || 0) - kick * 8.5;
          _tgtAngA.head = (_tgtAngA.head || 0) + kick * 5.5;
        }
      }
      st.faceName = faceName;

      applyStateBlend(asset, st, _tgtAngA, _tgtOffA, dt);

      const fk = solveFK(asset.bones, st.poseAngles, st.poseOffsets, _tmpFk);
      const scalePx = (asset.targetPx * scaleMult) / asset.pixelHeight;
      const facing = (z.facing || -1) >= 0 ? 1 : -1;
      const flipSign = facing === asset.nativeFacing ? 1.0 : -1.0;

      const sx = z.x - sp._cameraX;
      const sy = (sp.worldH || 720) - (z.y - (z.jumpY || 0));
      // Dead corpses lie flat on asphalt (530..580, above blood pools 500..524, below all living feet!)
      // Living zombies use exact unified 2.5D Y-Sort depth order!
      const wdRef = global.WorldData;
      const baseOrd = z.dead
        ? (530 + ((z.id || 1) % 6) * 8)
        : ((wdRef && wdRef.getDepthOrder ? wdRef.getDepthOrder(z.y) : 1200) + ((z.id || 1) % 3));

      // ZERO cardboard root rotation on death — articulated bone collapse lies flat on asphalt!
      rec.root.position.set(sx, sy, 0);
      rec.root.rotation.z = 0;
      rec.root.scale.set(1, 1, 1);

      const footX = asset.footPivot[0];
      const footLock = z.dead ? 0.0 : ((st.state === 'pounce' && pouncePhase === 'leap') ? 0.0 : (st.state === 'aggro_walk' ? 0.68 : 0.94));
      const footY = computeGroundedFootY(fk, asset.footPivot[1], 1113.2, footLock);

      // Compute LIVE WORLD HEAD / TORSO / LEGS HITBOXES directly from solved FK bones!
      if (!z.dead) {
        const rigToWorld = (rx, ry) => ({
          x: z.x + (rx - footX) * scalePx * flipSign,
          y: z.y - (footY - ry) * scalePx
        });
        const hbHead = fk.head ? rigToWorld(
          (fk.head.worldHead[0] + fk.head.worldTail[0]) * 0.5,
          (fk.head.worldHead[1] + fk.head.worldTail[1]) * 0.5
        ) : { x: z.x, y: z.y - 114 * scaleMult };
        const hbChest = fk.chest ? rigToWorld(
          (fk.chest.worldHead[0] + fk.chest.worldTail[0]) * 0.5,
          (fk.chest.worldHead[1] + fk.chest.worldTail[1]) * 0.5
        ) : { x: z.x, y: z.y - 74 * scaleMult };
        const hbLegs = fk.pelvis ? rigToWorld(fk.pelvis.worldHead[0], fk.pelvis.worldHead[1] + 215) : { x: z.x, y: z.y - 32 * scaleMult };
        z._hitboxes = {
          head:  { x: hbHead.x,  y: hbHead.y,  r: 25 * scaleMult },
          torso: { x: hbChest.x, y: hbChest.y, w: 48 * scaleMult, h: 56 * scaleMult },
          legs:  { x: hbLegs.x,  y: hbLegs.y,  w: 48 * scaleMult, h: 52 * scaleMult }
        };
      }

      for (const k in rec.layers) rec.layers[k].mesh.visible = false;

      const L = opts.light || { r: 1, g: 1, b: 1 };
      const tint = z.tint || null;
      const isFlash = !z.dead && (z.hitFlash || 0) > 0;
      const wStage = z.woundStage || 0;
      const fadeAlpha = z.dead ? Math.max(0, 1 - Math.max(0, (z.deadT || 0) - 55.0) / 4.0) : 1.0;

      const order = asset.renderOrder;
      const wantSide = flipSign >= 0 ? global.THREE.FrontSide : global.THREE.BackSide;
      for (let oi = 0; oi < order.length; oi++) {
        const ln = order[oi];
        const lm = rec.layers[ln];
        if (!lm) continue;

        deformLayerDQS(lm.tpl, fk, lm.posArr, footX, footY, scalePx, flipSign);
        lm.geo.attributes.position.needsUpdate = true;

        const activeTex = asset.layerTextures[ln];
        let uvOffX = 0, uvOffY = 0;
        if (ln === 'head' && asset.headUvOffsets) {
          let headKey = 'neutral';
          if (faceName === 'dead') headKey = 'dead';
          else if (faceName === 'pain') headKey = asset.headUvOffsets.pain ? 'pain' : 'aggro';
          else if (faceName === 'neutral' || faceName === 'blink' || faceName === 'tense') headKey = 'neutral';
          else headKey = 'aggro';
          const delta = asset.headUvOffsets[headKey];
          if (delta) { uvOffX = delta[0]; uvOffY = delta[1]; }
        }
        let tr = 1, tg = 1, tb = 1;
        if (tint) {
          const ct = (ln === 'head' || ln === 'neck_tendons') ? tint.skin
            : ((ln === 'torso' || ln === 'arm_right' || ln === 'arm_left') ? tint.torso : tint.legs);
          if (ct) { tr = ct[0]; tg = ct[1]; tb = ct[2]; }
        }
        if (wStage >= 2) {
          const isT = (ln === 'torso' || ln === 'arm_right' || ln === 'arm_left');
          tr *= (isT ? 1.08 : 1.02); tg *= (isT ? 0.72 : 0.86); tb *= (isT ? 0.70 : 0.84);
        } else if (wStage === 1 && ln === 'torso') {
          tr *= 1.05; tg *= 0.85; tb *= 0.83;
        }
        // Recolor dead corpses smoothly into the cool wet-asphalt night scene palette (#1E2736)
        // so corpses blend naturally into the road and never steal focus from living threats!
        if (z.dead) {
          const dMix = Math.min(1, (z.deadT || 0) / 0.65);
          const lum = tr * 0.30 + tg * 0.56 + tb * 0.14;
          const coldR = lum * 0.62;
          const coldG = lum * 0.68;
          const coldB = lum * 0.82;
          tr = tr * (1 - dMix * 0.78) + coldR * (dMix * 0.78);
          tg = tg * (1 - dMix * 0.78) + coldG * (dMix * 0.78);
          tb = tb * (1 - dMix * 0.78) + coldB * (dMix * 0.78);
        }
        if (lm.mat.uniforms) {
          lm.mat.uniforms.uMap.value = activeTex;
          if (lm.mat.uniforms.uUvOffset) lm.mat.uniforms.uUvOffset.value.set(uvOffX, uvOffY);
          lm.mat.uniforms.uTint.value.set(tr, tg, tb);
          lm.mat.uniforms.uOpacity.value = fadeAlpha;
          lm.mat.uniforms.uFlash.value = isFlash ? 0.85 : 0.0;
        } else {
          if (lm.mat.map !== activeTex) { lm.mat.map = activeTex; lm.mat.needsUpdate = true; }
          lm.mat.opacity = fadeAlpha;
        }
        lm.mat.side = wantSide;
        lm.mesh.renderOrder = baseOrd + oi + 1;
        lm.mesh.visible = fadeAlpha > 0.01;
      }
      return true;
    }
  };

  global.DQSRig = DQSRig;
})(window);
