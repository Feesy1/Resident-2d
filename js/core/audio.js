(function (global) {
  'use strict';

  // ============================================================================
  // SURVIVAL HORROR AUDIO ENGINE
  // Loads ALL 18 user studio WAVs (police pistol/reload/hit + walker groans/roar/
  // 12 footsteps) + procedural night rain with indoor muffling, dark ambient,
  // glass shatter, suppressed pistol, 12ga shotgun, crowbar & thunderstorm!
  // ============================================================================

  const STUDIO_WAVS = {
    pistol_shot:   './assets/dqs/police/audio/pistol_shot.wav',
    pistol_reload: './assets/dqs/police/audio/pistol_reload.wav',
    bullet_hit:    './assets/dqs/police/audio/bullet_hit.wav',
    z_groan_1:     './assets/dqs/walker/audio/groan_1.wav',
    z_groan_2:     './assets/dqs/walker/audio/groan_2.wav',
    z_roar:        './assets/dqs/walker/audio/roar.wav',
    step_01: './assets/dqs/walker/audio/step_01.wav',
    step_02: './assets/dqs/walker/audio/step_02.wav',
    step_03: './assets/dqs/walker/audio/step_03.wav',
    step_04: './assets/dqs/walker/audio/step_04.wav',
    step_05: './assets/dqs/walker/audio/step_05.wav',
    step_06: './assets/dqs/walker/audio/step_06.wav',
    step_07: './assets/dqs/walker/audio/step_07.wav',
    step_08: './assets/dqs/walker/audio/step_08.wav',
    step_09: './assets/dqs/walker/audio/step_09.wav',
    step_10: './assets/dqs/walker/audio/step_10.wav',
    step_11: './assets/dqs/walker/audio/step_11.wav',
    step_12: './assets/dqs/walker/audio/step_12.wav'
  };

  const AudioSys = {
    ctx: null,
    masterGain: null,
    sfxGain: null,
    ambGain: null,
    muted: false,
    buffers: {},
    _loadedWavs: false,
    _rainNode: null,
    _rainFilter: null,
    _rainGain: null,
    _droneNodes: null,
    _chimeTimer: null,
    _interiorMuffled: false,
    _throttles: {},
    _vocalLockUntil: 0,
    _activeVocalSrc: null,
    _humNode: null,
    _humGain: null,
    _voCueAudio: null,

    unlock() {
      const AC = global.AudioContext || global.webkitAudioContext;
      if (!AC) return;
      if (!this.ctx) {
        this.ctx = new AC();
        // Gentle cinema dynamics compressor so footsteps, shots, rain & SFX stay punchy on iPhone speakers!
        const comp = this.ctx.createDynamicsCompressor();
        comp.threshold.value = -14;
        comp.knee.value = 12;
        comp.ratio.value = 3.5;
        comp.attack.value = 0.005;
        comp.release.value = 0.14;
        comp.connect(this.ctx.destination);
        this._comp = comp;

        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.muted ? 0 : 1.0;
        this.masterGain.connect(comp);

        this.sfxGain = this.ctx.createGain();
        this.sfxGain.gain.value = 1.0;
        this.sfxGain.connect(this.masterGain);

        this.ambGain = this.ctx.createGain();
        this.ambGain.gain.value = 0.78;
        this.ambGain.connect(this.masterGain);

        this._buildRainBuffer();
        this._preloadStudioWavs();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      // Official iOS Safari Web Audio hardware unlock inside user tap gesture!
      try {
        const sBuf = this.ctx.createBuffer(1, 1, 22050);
        const sSrc = this.ctx.createBufferSource();
        sSrc.buffer = sBuf;
        sSrc.connect(this.ctx.destination);
        sSrc.start(0);
      } catch (_) {}
    },

    setMuted(m) {
      this.muted = !!m;
      if (this.masterGain && this.ctx) {
        this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 1.0, this.ctx.currentTime, 0.04);
      }
      if (global.CutsceneSys && global.CutsceneSys.setMuted) {
        global.CutsceneSys.setMuted(this.muted);
      }
      if (global.StoryDirector && global.StoryDirector.setMuted) {
        global.StoryDirector.setMuted(this.muted);
      }
      if (this._voCueAudio) {
        this._voCueAudio.muted = this.muted;
      }
    },

    _canPlay() {
      return !!(this.ctx && !this.muted && this.ctx.state === 'running');
    },

    _throttle(key, ms) {
      const now = performance.now();
      if (this._throttles[key] && now - this._throttles[key] < ms) return false;
      this._throttles[key] = now;
      return true;
    },

    _preloadStudioWavs() {
      if (this._loadedWavs || !this.ctx) return;
      this._loadedWavs = true;
      const keys = Object.keys(STUDIO_WAVS);
      let idx = 0;
      const next = () => {
        if (idx >= keys.length || !this.ctx) return;
        const key = keys[idx++];
        fetch(STUDIO_WAVS[key])
          .then((r) => r.ok ? r.arrayBuffer() : null)
          .then((ab) => (ab && this.ctx) ? this.ctx.decodeAudioData(ab) : null)
          .then((buf) => { if (buf) this.buffers[key] = buf; })
          .catch(() => {})
          .finally(next);
      };
      for (let w = 0; w < 3; w++) next();
    },

    _buildRainBuffer() {
      if (!this.ctx) return;
      const sr = this.ctx.sampleRate;
      const len = Math.floor(sr * 3.0);
      const buf = this.ctx.createBuffer(1, len, sr);
      const ch = buf.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.996 * b0 + w * 0.055;
        b1 = 0.96 * b1 + w * 0.095;
        b2 = 0.65 * b2 + w * 0.22;
        const drop = (Math.random() < 0.0014) ? (Math.random() * 0.24 - 0.12) : 0;
        const edgeFade = i < 400 ? (i / 400) : (i > len - 400 ? ((len - i) / 400) : 1);
        ch[i] = (b0 + b1 * 0.45 + b2 * 0.20 + drop) * 0.24 * edgeFade;
      }
      this.buffers.rain_loop = buf;
    },

    startAmbience() {
      this.unlock();
      if (!this.ctx || this._rainNode) return;
      const t = this.ctx.currentTime;
      if (this.buffers.rain_loop) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.buffers.rain_loop;
        src.loop = true;
        const flt = this.ctx.createBiquadFilter();
        flt.type = 'lowpass';
        flt.frequency.setValueAtTime(this._interiorMuffled ? 420 : 2500, t);
        const rg = this.ctx.createGain();
        rg.gain.setValueAtTime(0.001, t);
        rg.gain.linearRampToValueAtTime(this._interiorMuffled ? 0.065 : 0.24, t + 0.8);
        src.connect(flt); flt.connect(rg); rg.connect(this.ambGain);
        src.start(t);
        this._rainNode = src;
        this._rainFilter = flt;
        this._rainGain = rg;
      }
      // Barely-audible dark atmospheric tension drone (ZERO drums, ZERO upbeat rock!)
      const o1 = this.ctx.createOscillator();
      const o2 = this.ctx.createOscillator();
      o1.type = 'sine'; o1.frequency.setValueAtTime(55.0, t);
      o2.type = 'triangle'; o2.frequency.setValueAtTime(82.41, t);
      const df = this.ctx.createBiquadFilter();
      df.type = 'lowpass'; df.frequency.setValueAtTime(155, t);
      const dg = this.ctx.createGain();
      dg.gain.setValueAtTime(0.001, t);
      dg.gain.linearRampToValueAtTime(0.065, t + 1.4);
      o1.connect(df); o2.connect(df); df.connect(dg); dg.connect(this.ambGain);
      o1.start(t); o2.start(t);
      this._droneNodes = [o1, o2, df, dg];

      const notes = [293.66, 329.63, 349.23, 261.63, 220.0, 246.94];
      let idx = 0;
      this._chimeTimer = setInterval(() => {
        if (!this._canPlay()) return;
        const r = Math.random();
        // Silence IS part of the horror: ~35% tense silence dip, occasional rusty fence creak or lone dark note
        // (NO looping zombie groan in the ambient timer!)
        if (r < 0.34) {
          this.setSilenceDip(2.4);
        } else if (r < 0.58) {
          this.playMetalCreak();
        } else if (r < 0.76) {
          const now = this.ctx.currentTime;
          const fq = notes[(idx++) % notes.length];
          this._tone(fq, fq * 0.996, 3.2, 'sine', 0.026, now, this.ambGain, 540);
        }
      }, 7400);
    },

    // Intentional horror silence dip (before an off-screen wave emerges or during tense stillness)
    setSilenceDip(durSec) {
      if (!this.ctx || !this.ambGain || this.muted) return;
      const t = this.ctx.currentTime;
      const d = Math.max(0.8, durSec || 1.8);
      this.ambGain.gain.cancelScheduledValues(t);
      this.ambGain.gain.setTargetAtTime(0.14, t, 0.25);
      this.ambGain.gain.setTargetAtTime(0.65, t + d, 0.45);
    },

    setInteriorMuffle(isInterior) {
      this._interiorMuffled = !!isInterior;
      this._syncInteriorHum(!!isInterior);
      if (!this.ctx || !this._rainFilter || !this._rainGain) return;
      const t = this.ctx.currentTime;
      this._rainFilter.frequency.setTargetAtTime(isInterior ? 420 : 2600, t, 0.16);
      this._rainGain.gain.setTargetAtTime(isInterior ? 0.065 : 0.24, t, 0.16);
    },

    _playBuf(key, vol, rate, dest) {
      if (!this._canPlay() || !this.buffers[key]) return false;
      const src = this.ctx.createBufferSource();
      src.buffer = this.buffers[key];
      src.playbackRate.value = rate || 1.0;
      const g = this.ctx.createGain();
      g.gain.value = vol !== undefined ? vol : 0.7;
      src.connect(g);
      g.connect(dest || this.sfxGain);
      src.start();
      return true;
    },

    _tone(f0, f1, dur, type, vol, tStart, dest, lpFreq) {
      if (!this.ctx) return;
      const t = tStart !== undefined ? tStart : this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      osc.type = type || 'triangle';
      osc.frequency.setValueAtTime(f0, t);
      if (f1 && f1 !== f0) osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(vol, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      if (lpFreq) {
        const fl = this.ctx.createBiquadFilter();
        fl.type = 'lowpass'; fl.frequency.setValueAtTime(lpFreq, t);
        osc.connect(fl); fl.connect(g);
      } else {
        osc.connect(g);
      }
      g.connect(dest || this.sfxGain);
      osc.start(t); osc.stop(t + dur + 0.03);
    },

    _noise(dur, hpFreq, lpFreq, vol, tStart) {
      if (!this.ctx) return;
      const sr = this.ctx.sampleRate;
      const len = Math.max(64, Math.floor(sr * dur));
      const buf = this.ctx.createBuffer(1, len, sr);
      const ch = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        const env = Math.pow(1 - i / len, 1.8);
        ch[i] = (Math.random() * 2 - 1) * env;
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      let node = src;
      if (hpFreq) {
        const hp = this.ctx.createBiquadFilter();
        hp.type = 'highpass'; hp.frequency.value = hpFreq;
        node.connect(hp); node = hp;
      }
      if (lpFreq) {
        const lp = this.ctx.createBiquadFilter();
        lp.type = 'lowpass'; lp.frequency.value = lpFreq;
        node.connect(lp); node = lp;
      }
      const g = this.ctx.createGain();
      g.gain.value = vol;
      node.connect(g); g.connect(this.sfxGain);
      src.start(tStart !== undefined ? tStart : this.ctx.currentTime);
    },

    playPistol(silenced) {
      if (!this._canPlay()) return;
      if (silenced) {
        const t = this.ctx.currentTime;
        this._noise(0.075, 1100, 3400, 0.28, t);
        this._tone(360, 95, 0.06, 'triangle', 0.20, t, this.sfxGain, 900);
        return;
      }
      if (!this._playBuf('pistol_shot', 0.85, 0.96 + Math.random() * 0.08)) {
        this._noise(0.16, 220, 2600, 0.55);
        this._tone(180, 48, 0.12, 'sawtooth', 0.35);
      }
    },

    playShotgun() {
      if (!this._canPlay()) return;
      const t = this.ctx.currentTime;
      this._noise(0.32, 90, 1850, 0.78, t);
      this._tone(135, 34, 0.24, 'sawtooth', 0.50, t, this.sfxGain, 420);
      this._playBuf('pistol_shot', 0.45, 0.68);
    },

    playReload() {
      if (!this._canPlay()) return;
      if (!this._playBuf('pistol_reload', 0.82, 1.0)) {
        const t = this.ctx.currentTime;
        this._tone(680, 420, 0.06, 'square', 0.14, t);
        this._tone(920, 620, 0.06, 'square', 0.16, t + 0.32);
      }
    },

    playDryClick() {
      if (!this._canPlay() || !this._throttle('dry', 120)) return;
      this._tone(1250, 720, 0.035, 'square', 0.14);
    },

    playBulletHit(isHeadshot) {
      if (!this._canPlay() || !this._throttle('bhit', 35)) return;
      this._playBuf('bullet_hit', isHeadshot ? 0.95 : 0.68, isHeadshot ? 1.18 : (0.94 + Math.random() * 0.12));
      if (isHeadshot) {
        const t = this.ctx.currentTime;
        this._noise(0.11, 800, 3200, 0.34, t);
        this._tone(280, 88, 0.10, 'triangle', 0.26, t);
      }
    },

    _playVocalSlice(key, vol, rate, maxDur, panVal, lpFreq, cooldownMs, forceInterrupt) {
      if (!this._canPlay() || !this.buffers[key]) return false;
      const nowMs = performance.now();
      if (!forceInterrupt && nowMs < this._vocalLockUntil) return false;
      if (forceInterrupt && this._activeVocalSrc) {
        try { this._activeVocalSrc.stop(); } catch (_) {}
        this._activeVocalSrc = null;
      }
      const buf = this.buffers[key];
      const playRate = rate || 1.0;
      const dur = Math.min(maxDur || 1.7, (buf.duration / playRate) - 0.12);
      const maxOffset = Math.max(0, buf.duration - dur * playRate - 0.15);
      const offset = maxOffset > 0.2 ? Math.random() * Math.min(1.25, maxOffset) : 0;

      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = playRate;

      const t = this.ctx.currentTime;
      const g = this.ctx.createGain();
      const targetVol = vol !== undefined ? vol : 0.45;
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(targetVol, t + 0.06);
      g.gain.setValueAtTime(targetVol, t + Math.max(0.12, dur - 0.34));
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);

      let node = src;
      if (lpFreq) {
        const flt = this.ctx.createBiquadFilter();
        flt.type = 'lowpass';
        flt.frequency.setValueAtTime(lpFreq, t);
        node.connect(flt);
        node = flt;
      }
      node.connect(g);
      if (panVal && this.ctx.createStereoPanner) {
        const pan = this.ctx.createStereoPanner();
        pan.pan.value = Math.max(-0.9, Math.min(0.9, panVal));
        g.connect(pan);
        pan.connect(this.sfxGain);
      } else {
        g.connect(this.sfxGain);
      }

      src.onended = () => { if (this._activeVocalSrc === src) this._activeVocalSrc = null; };
      this._activeVocalSrc = src;
      this._vocalLockUntil = nowMs + Math.max(dur * 1000 + 600, cooldownMs || 3000);
      src.start(t, offset, dur * playRate);
      return true;
    },

    playZombieRoar() {
      if (!this._canPlay() || !this._throttle('zroar', 3400)) return;
      this._playVocalSlice('z_roar', 0.72, 0.92 + Math.random() * 0.14, 1.35, 0, 2600, 3200, true);
    },

    playZombieGroan() {
      if (!this._canPlay() || !this._throttle('zgroan', 9500)) return;
      const k = Math.random() < 0.5 ? 'z_groan_1' : 'z_groan_2';
      this._playVocalSlice(k, 0.34, 0.86 + Math.random() * 0.22, 1.55, 0, 1450, 9000, false);
    },

    playFootstep(isHero, distPx, isInterior) {
      if (!this._canPlay()) return;
      if (!this._throttle(isHero ? 'hstep' : 'zstep', isHero ? 160 : 120)) return;
      const idx = 1 + Math.floor(Math.random() * 12);
      const key = 'step_' + (idx < 10 ? '0' + idx : idx);
      const att = isHero ? 0.30 : Math.max(0.04, 0.32 * (1 - Math.min(1, (distPx || 0) / 520)));
      const rate = isHero ? (isInterior ? 1.16 : 1.06) : (0.86 + Math.random() * 0.16);
      this._playBuf(key, att, rate);
    },

    playFlashlight() {
      if (!this._canPlay()) return;
      this._tone(1680, 980, 0.028, 'square', 0.15);
    },

    playDoor(locked) {
      if (!this._canPlay()) return;
      const t = this.ctx.currentTime;
      if (locked) {
        this._tone(210, 140, 0.06, 'square', 0.18, t, this.sfxGain, 600);
        this._tone(190, 130, 0.07, 'square', 0.16, t + 0.09, this.sfxGain, 550);
      } else {
        this._tone(520, 260, 0.055, 'triangle', 0.22, t, this.sfxGain, 1400);
        this._tone(185, 295, 0.24, 'sawtooth', 0.07, t + 0.07, this.sfxGain, 480);
      }
    },

    playDoorBang(distPx) {
      if (!this._canPlay() || !this._throttle('dbang', 550)) return;
      const att = Math.max(0.05, 0.36 * (1 - Math.min(1, (distPx || 0) / 760)));
      const t = this.ctx.currentTime;
      this._tone(98, 42, 0.16, 'triangle', att, t, this.sfxGain, 260);
      this._noise(0.11, 120, 520, att * 0.7, t);
    },

    playCrowbar() {
      if (!this._canPlay()) return;
      const t = this.ctx.currentTime;
      this._tone(1120, 560, 0.14, 'sawtooth', 0.18, t, this.sfxGain, 2800);
      this._tone(1940, 1420, 0.19, 'triangle', 0.14, t + 0.04, this.sfxGain, 3400);
      this._noise(0.10, 900, 3600, 0.22, t);
    },

    playGlassShatter() {
      if (!this._canPlay()) return;
      const t = this.ctx.currentTime;
      this._noise(0.28, 2200, 7600, 0.44, t);
      const freqs = [2480, 3120, 1890, 3760, 2740, 4120];
      for (let i = 0; i < freqs.length; i++) {
        this._tone(freqs[i], freqs[i] * 0.78, 0.09 + Math.random() * 0.11, 'triangle', 0.11, t + i * 0.022);
      }
    },

    playShellDrop() {
      if (!this._canPlay() || !this._throttle('shell', 75)) return;
      const t = this.ctx.currentTime;
      this._tone(3400 + Math.random() * 500, 2900, 0.032, 'sine', 0.075, t);
      this._tone(3800 + Math.random() * 400, 3200, 0.026, 'sine', 0.05, t + 0.06);
    },

    playThunder() {
      if (!this._canPlay()) return;
      const t = this.ctx.currentTime;
      this._noise(1.9, 28, 240, 0.42, t);
      this._tone(68, 28, 1.5, 'sine', 0.26, t, this.ambGain, 130);
    },

    playExplosion() {
      if (!this._canPlay()) return;
      const t = this.ctx.currentTime;
      this._noise(0.85, 35, 920, 0.78, t);
      this._tone(96, 26, 0.65, 'sawtooth', 0.55, t, this.sfxGain, 260);
    },

    playGateMotor() {
      if (!this._canPlay()) return;
      const t = this.ctx.currentTime;
      this._tone(580, 820, 0.42, 'sawtooth', 0.11, t, this.sfxGain, 1200);
      this._tone(580, 820, 0.42, 'sawtooth', 0.11, t + 0.55, this.sfxGain, 1200);
      this._tone(72, 66, 3.8, 'sawtooth', 0.16, t + 0.15, this.sfxGain, 220);
    },

    playPickup() {
      if (!this._canPlay()) return;
      const t = this.ctx.currentTime;
      this._tone(520, 680, 0.07, 'triangle', 0.14, t);
      this._tone(740, 920, 0.09, 'triangle', 0.12, t + 0.06);
    },

    playHurt() {
      if (!this._canPlay() || !this._throttle('phurt', 180)) return;
      const t = this.ctx.currentTime;
      this._tone(160, 62, 0.18, 'sawtooth', 0.34, t, this.sfxGain, 420);
      this._noise(0.14, 150, 900, 0.28, t);
    },

    playBodyThud() {
      if (!this._canPlay() || !this._throttle('bthud', 120)) return;
      const t = this.ctx.currentTime;
      // Heavy wet body collapsing onto asphalt
      this._tone(86, 32, 0.22, 'triangle', 0.42, t, this.sfxGain, 220);
      this._noise(0.18, 60, 420, 0.34, t);
    },

    playRadioStatic() {
      if (!this._canPlay()) return;
      const t = this.ctx.currentTime;
      // Authentic VHF police radio squelch burst + crackling static tail
      this._tone(1280, 1140, 0.045, 'square', 0.12, t, this.sfxGain, 2400);
      this._noise(0.32, 900, 3200, 0.18, t + 0.04);
      this._tone(960, 880, 0.04, 'square', 0.09, t + 0.38, this.sfxGain, 2200);
    },

    playBatterySpark() {
      if (!this._canPlay()) return;
      const t = this.ctx.currentTime;
      // Metallic wrench snap + crisp electrical arc zzzap
      this._tone(1420, 680, 0.055, 'sawtooth', 0.18, t, this.sfxGain, 3200);
      this._noise(0.16, 1800, 6400, 0.30, t + 0.03);
      this._tone(210, 110, 0.09, 'square', 0.14, t + 0.05, this.sfxGain, 900);
    },

    playCarAlarmPulse() {
      if (!this._canPlay() || !this._throttle('calarm', 680)) return;
      const t = this.ctx.currentTime;
      this._tone(440, 435, 0.24, 'sawtooth', 0.16, t, this.sfxGain, 1150);
      this._tone(554, 548, 0.24, 'sawtooth', 0.14, t, this.sfxGain, 1250);
    },

    playDistantWoodGroan() {
      if (!this._canPlay() || !this._throttle('wgroan', 2800)) return;
      // Muffled ominous zombie groan from deep behind the pine fence
      this._playBuf('z_groan_1', 0.28, 0.74 + Math.random() * 0.08);
    },

    playMetalCreak() {
      if (!this._canPlay() || !this._throttle('mcreak', 3500)) return;
      const t = this.ctx.currentTime;
      // Rusty chain-link gate / highway guardrail groaning in night wind
      this._tone(195 + Math.random() * 45, 138, 1.35, 'sawtooth', 0.042, t, this.ambGain, 520);
      this._tone(410 + Math.random() * 60, 290, 1.05, 'triangle', 0.026, t + 0.14, this.ambGain, 780);
    },

    _playPannedBuf(key, vol, rate, panVal) {
      if (!this._canPlay() || !this.buffers[key]) return false;
      const src = this.ctx.createBufferSource();
      src.buffer = this.buffers[key];
      src.playbackRate.value = rate || 1.0;
      const g = this.ctx.createGain();
      g.gain.value = vol !== undefined ? vol : 0.55;
      src.connect(g);
      if (this.ctx.createStereoPanner) {
        const pan = this.ctx.createStereoPanner();
        pan.pan.value = Math.max(-0.9, Math.min(0.9, panVal || 0));
        g.connect(pan);
        pan.connect(this.sfxGain);
      } else {
        g.connect(this.sfxGain);
      }
      src.start();
      return true;
    },

    playOffscreenGroan(panDir, isBrute) {
      if (!this._canPlay() || !this._throttle('osgroan', 5000)) return;
      const k = Math.random() < 0.5 ? 'z_groan_1' : 'z_groan_2';
      const rate = isBrute ? 0.68 : (0.86 + Math.random() * 0.14);
      this._playVocalSlice(k, isBrute ? 0.46 : 0.36, rate, 1.65, (panDir || 1) * 0.82, 1150, 4800, false);
    },

    playOffscreenStep(panDir, isBrute) {
      if (!this._canPlay() || !this._throttle('osstep', 220)) return;
      const idx = 1 + Math.floor(Math.random() * 12);
      const key = 'step_' + (idx < 10 ? '0' + idx : idx);
      this._playPannedBuf(key, isBrute ? 0.48 : 0.34, isBrute ? 0.66 : 0.94, (panDir || 1) * 0.80);
      if (isBrute) {
        const t = this.ctx.currentTime;
        this._tone(74, 34, 0.16, 'sine', 0.24, t, this.sfxGain, 160);
      }
    },

    // Sharp horror stinger the exact instant an off-screen zombie steps into frame!
    playRevealStinger(isBrute) {
      if (!this._canPlay() || !this._throttle('stinger', 1600)) return;
      const t = this.ctx.currentTime;
      this._tone(isBrute ? 78 : 112, 32, 0.48, 'sawtooth', 0.36, t, this.sfxGain, 340);
      this._tone(isBrute ? 460 : 620, isBrute ? 290 : 390, 0.28, 'triangle', 0.16, t, this.sfxGain, 1450);
      this._noise(0.18, 280, 1900, 0.26, t);
    },

    playKnifeSlash(hit) {
      if (!this._canPlay()) return;
      const t = this.ctx.currentTime;
      // Crisp tactical blade/shove whoosh + wet heavy finisher impact
      this._noise(0.09, 1400, 5200, 0.22, t);
      if (hit) {
        this._tone(160, 52, 0.14, 'sawtooth', 0.32, t + 0.02, this.sfxGain, 480);
        this._noise(0.11, 220, 1400, 0.28, t + 0.02);
      }
    },

    playTrunkWork() {
      if (!this._canPlay() || !this._throttle('twork', 350)) return;
      const t = this.ctx.currentTime;
      this._tone(340, 210, 0.07, 'square', 0.11, t, this.sfxGain, 950);
      this._noise(0.10, 500, 2200, 0.12, t + 0.04);
    },

    // Authentic low-HP / stealth proximity double-thump heartbeat (lub-dub)
    playHeartbeat(intensity) {
      if (!this._canPlay() || !this._throttle('hbeat', 420)) return;
      const t = this.ctx.currentTime;
      const v = Math.max(0.10, Math.min(0.42, (intensity || 0.5) * 0.42));
      this._tone(62, 34, 0.11, 'sine', v, t, this.sfxGain, 130);
      this._tone(54, 30, 0.13, 'sine', v * 0.78, t + 0.17, this.sfxGain, 120);
      if (intensity > 0.55) {
        this._noise(0.24, 320, 1100, v * 0.22, t + 0.24);
      }
    },

    // Sharp eerie inhale/hiss telegraph before a zombie pounces
    playPounceWindup() {
      if (!this._canPlay() || !this._throttle('pwind', 380)) return;
      const t = this.ctx.currentTime;
      this._noise(0.16, 1200, 4200, 0.18, t);
      this._tone(260, 420, 0.18, 'sawtooth', 0.10, t, this.sfxGain, 920);
    },

    // Quarantine checkpoint electronic keycard terminal beep (locked buzz vs unlock chime)
    playKeycardBeep(ok) {
      if (!this._canPlay()) return;
      const t = this.ctx.currentTime;
      if (ok) {
        this._tone(880, 880, 0.08, 'sine', 0.16, t, this.sfxGain, 2400);
        this._tone(1320, 1320, 0.14, 'sine', 0.18, t + 0.10, this.sfxGain, 2800);
      } else {
        this._tone(240, 210, 0.11, 'square', 0.16, t, this.sfxGain, 700);
        this._tone(190, 165, 0.15, 'square', 0.16, t + 0.13, this.sfxGain, 650);
      }
    },

    // ========================================================================
    // INTRO CUTSCENE CINEMATIC CAR, PHONE, SIREN & DOOR FOLEY
    // ========================================================================
    _engineNodes: null,

    startCarEngine() {
      this.unlock();
      if (!this.ctx || this._engineNodes) return;
      const t = this.ctx.currentTime;
      const o1 = this.ctx.createOscillator();
      const o2 = this.ctx.createOscillator();
      o1.type = 'sawtooth'; o1.frequency.setValueAtTime(48, t);
      o2.type = 'triangle'; o2.frequency.setValueAtTime(96, t);
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass'; lp.frequency.setValueAtTime(145, t);
      const eg = this.ctx.createGain();
      eg.gain.setValueAtTime(0.001, t);
      eg.gain.linearRampToValueAtTime(0.11, t + 0.6);
      o1.connect(lp); o2.connect(lp); lp.connect(eg); eg.connect(this.sfxGain);
      o1.start(t); o2.start(t);
      this._engineNodes = { o1, o2, lp, eg };
    },

    setCarEngineRpm(mult) {
      if (!this.ctx || !this._engineNodes) return;
      const t = this.ctx.currentTime;
      const m = Math.max(0.55, Math.min(2.1, mult || 1.0));
      this._engineNodes.o1.frequency.setTargetAtTime(48 * m, t, 0.18);
      this._engineNodes.o2.frequency.setTargetAtTime(96 * m, t, 0.18);
      this._engineNodes.lp.frequency.setTargetAtTime(125 + m * 75, t, 0.18);
    },

    stopCarEngine() {
      if (!this.ctx || !this._engineNodes) return;
      const n = this._engineNodes;
      this._engineNodes = null;
      const t = this.ctx.currentTime;
      try {
        n.o1.frequency.setTargetAtTime(28, t, 0.14);
        n.o2.frequency.setTargetAtTime(52, t, 0.14);
        n.eg.gain.cancelScheduledValues(t);
        n.eg.gain.setTargetAtTime(0.0005, t, 0.14);
        n.o1.stop(t + 0.55);
        n.o2.stop(t + 0.55);
      } catch (_) {}
    },

    playWiperSwish() {
      if (!this._canPlay() || !this._throttle('wiper', 900)) return;
      const t = this.ctx.currentTime;
      this._noise(0.18, 320, 1150, 0.055, t);
    },

    playPhoneRing() {
      if (!this._canPlay()) return;
      const t = this.ctx.currentTime;
      // Muted dashboard vibration hum + police dispatch mobile double-ring
      this._tone(138, 132, 0.42, 'sawtooth', 0.075, t, this.sfxGain, 320);
      this._tone(880, 880, 0.14, 'sine', 0.08, t, this.sfxGain, 2200);
      this._tone(1174, 1174, 0.16, 'sine', 0.08, t + 0.16, this.sfxGain, 2200);
      this._tone(880, 880, 0.12, 'sine', 0.06, t + 0.36, this.sfxGain, 2200);
    },

    playPhonePickup() {
      if (!this._canPlay()) return;
      const t = this.ctx.currentTime;
      this._tone(640, 920, 0.045, 'triangle', 0.11, t, this.sfxGain, 1900);
      this._noise(0.24, 950, 2600, 0.075, t + 0.05);
    },

    playTireScreechAndSiren() {
      if (!this._canPlay()) return;
      const t = this.ctx.currentTime;
      // Wet tire skid + water spray
      this._noise(0.85, 680, 2400, 0.24, t);
      this._tone(860, 1280, 0.38, 'sawtooth', 0.07, t, this.sfxGain, 1700);
      this._tone(1280, 720, 0.44, 'sawtooth', 0.06, t + 0.36, this.sfxGain, 1500);
      // Brief atmospheric police siren yelp (wail up & down)
      this._tone(540, 1080, 0.55, 'triangle', 0.13, t + 0.28, this.sfxGain, 1450);
      this._tone(1080, 620, 0.65, 'triangle', 0.12, t + 0.83, this.sfxGain, 1450);
      this._tone(620, 1040, 0.45, 'triangle', 0.09, t + 1.48, this.sfxGain, 1300);
    },

    playCarBrakeStop() {
      if (!this._canPlay()) return;
      const t = this.ctx.currentTime;
      this._noise(0.95, 220, 1300, 0.15, t);
      this._tone(1120, 940, 0.45, 'sine', 0.032, t + 0.30, this.sfxGain, 1600);
    },

    playCarDoorOpen() {
      if (!this._canPlay()) return;
      const t = this.ctx.currentTime;
      this._tone(420, 240, 0.05, 'square', 0.13, t, this.sfxGain, 1100);
      this._tone(210, 285, 0.22, 'sawtooth', 0.055, t + 0.06, this.sfxGain, 560);
    },

    playCarDoorSlam() {
      if (!this._canPlay()) return;
      const t = this.ctx.currentTime;
      // Weighty steel car door slam
      this._tone(115, 36, 0.22, 'triangle', 0.42, t, this.sfxGain, 260);
      this._noise(0.14, 90, 950, 0.34, t);
      this._tone(340, 180, 0.055, 'square', 0.12, t + 0.02, this.sfxGain, 850);
    },

    // Heavy locked door handle rattle (Resident Evil style feedback)
    playDoorLocked() {
      if (!this._canPlay() || !this._throttle('dlock', 350)) return;
      const t = this.ctx.currentTime;
      this._tone(210, 140, 0.06, 'square', 0.16, t, this.sfxGain, 760);
      this._noise(0.06, 400, 1800, 0.16, t);
      this._tone(195, 130, 0.07, 'square', 0.15, t + 0.11, this.sfxGain, 720);
      this._noise(0.07, 360, 1650, 0.15, t + 0.11);
    },

    // Warm calm Safe-Room journal save chord (Resident Evil serenity beat)
    playSaveChime() {
      if (!this._canPlay()) return;
      const t = this.ctx.currentTime;
      this._tone(329.63, 329.63, 0.75, 'sine', 0.11, t, this.sfxGain, 1200);
      this._tone(440.00, 440.00, 0.85, 'sine', 0.10, t + 0.12, this.sfxGain, 1400);
      this._tone(523.25, 523.25, 1.05, 'sine', 0.09, t + 0.24, this.sfxGain, 1600);
    },

    // Clean subtle police-UI click
    playUiClick() {
      if (!this._canPlay()) return;
      const t = this.ctx.currentTime;
      this._tone(680, 420, 0.035, 'triangle', 0.09, t, this.sfxGain, 1800);
    },

    // Metallic kevlar/plate ricochet when 9mm hits Brute SWAT body armor!
    playArmorRicochet() {
      if (!this._canPlay() || !this._throttle('ricochet', 90)) return;
      const t = this.ctx.currentTime;
      this._tone(2150 + Math.random() * 450, 920, 0.14, 'sawtooth', 0.24, t, this.sfxGain, 4200);
      this._tone(3400 + Math.random() * 500, 1650, 0.10, 'triangle', 0.16, t + 0.015, this.sfxGain, 5200);
      this._noise(0.06, 1800, 6200, 0.22, t);
    },

    // Heavy 12-gauge Pump Shotgun blast + tactile pump rack clack-clack!
    playShotgun() {
      if (!this._canPlay()) return;
      const t = this.ctx.currentTime;
      this._noise(0.32, 70, 2800, 0.78, t);
      this._tone(135, 32, 0.26, 'sawtooth', 0.62, t, this.sfxGain, 360);
      this._tone(68, 22, 0.34, 'sine', 0.50, t, this.sfxGain, 140);
      // Distinct pump-action rack sound 0.36s after blast
      this._noise(0.065, 950, 3400, 0.22, t + 0.36);
      this._tone(420, 260, 0.05, 'square', 0.14, t + 0.36, this.sfxGain, 1350);
      this._noise(0.070, 1100, 3900, 0.25, t + 0.48);
      this._tone(520, 340, 0.05, 'square', 0.16, t + 0.48, this.sfxGain, 1600);
    },

    // Emergency road flare strike & chemical hiss
    playFlareThrow() {
      if (!this._canPlay()) return;
      const t = this.ctx.currentTime;
      this._noise(0.14, 1600, 5600, 0.26, t);
      this._tone(860, 380, 0.09, 'sawtooth', 0.11, t, this.sfxGain, 2400);
      this._noise(0.55, 1100, 4200, 0.12, t + 0.12);
    },

    // Heavy metallic boltcutters snap cutting rusty chain!
    playBoltcuttersSnap() {
      if (!this._canPlay()) return;
      const t = this.ctx.currentTime;
      this._tone(1680, 420, 0.09, 'sawtooth', 0.32, t, this.sfxGain, 3600);
      this._noise(0.12, 1200, 4800, 0.34, t);
      this._tone(310, 120, 0.22, 'triangle', 0.24, t + 0.09, this.sfxGain, 900);
      this._noise(0.18, 400, 1800, 0.18, t + 0.14);
    },

    // Subtle strained breathing when Alex is below 35% HP
    playInjuredBreath() {
      if (!this._canPlay() || !this._throttle('ibreath', 2600)) return;
      const t = this.ctx.currentTime;
      this._noise(0.45, 280, 1150, 0.09, t);
      this._noise(0.55, 220, 920, 0.075, t + 0.62);
    },

    // Short voiced reaction cue (e.g., empty clip, locked door, armor ricochet, tape playback)
    playVoiceCue(voName, throttleMs, vol) {
      if (!voName) return null;
      if (throttleMs && !this._throttle('vo_' + voName, throttleMs)) return null;
      if (global.StoryDirector && global.StoryDirector.active) return null;
      try {
        if (this._voCueAudio) {
          try { this._voCueAudio.pause(); } catch (_) {}
        }
        const a = new Audio('./assets/audio/vo/' + voName + '.mp3?v=s25');
        a.volume = vol !== undefined ? vol : 0.90;
        a.muted = !!this.muted;
        this._voCueAudio = a;
        const p = a.play();
        if (p && p.catch) p.catch(() => {});
        return a;
      } catch (_) {
        return null;
      }
    },

    stopVoiceCue() {
      if (this._voCueAudio) {
        try { this._voCueAudio.pause(); this._voCueAudio.currentTime = 0; } catch (_) {}
        this._voCueAudio = null;
      }
    },

    // Subtle indoor fluorescent/desk lamp 50Hz buzz when inside interior rooms!
    _syncInteriorHum(isInterior) {
      if (!this.ctx || !this.ambGain) return;
      const t = this.ctx.currentTime;
      if (isInterior) {
        if (!this._humNode) {
          const osc = this.ctx.createOscillator();
          osc.type = 'sawtooth';
          osc.frequency.value = 100;
          const lp = this.ctx.createBiquadFilter();
          lp.type = 'bandpass';
          lp.frequency.value = 120;
          lp.Q.value = 2.4;
          const g = this.ctx.createGain();
          g.gain.setValueAtTime(0.0001, t);
          osc.connect(lp); lp.connect(g); g.connect(this.ambGain);
          osc.start(t);
          this._humNode = osc;
          this._humGain = g;
        }
        this._humGain.gain.setTargetAtTime(0.032, t, 0.25);
      } else if (this._humGain) {
        this._humGain.gain.setTargetAtTime(0.0001, t, 0.22);
      }
    },

    shutdown() {
      try {
        if (this.masterGain && this.ctx) {
          this.masterGain.gain.cancelScheduledValues(this.ctx.currentTime);
          this.masterGain.gain.setValueAtTime(0, this.ctx.currentTime);
        }
        if (this.ctx && this.ctx.state !== 'closed') {
          this.ctx.suspend().catch(() => {});
        }
      } catch (_) {}
    }
  };

  window.addEventListener('pagehide', () => AudioSys.shutdown());
  window.addEventListener('beforeunload', () => AudioSys.shutdown());

  global.AudioSys = AudioSys;
})(window);
