(function (global) {
  'use strict';

  // ============================================================================
  // SURVIVAL HORROR AUDIO ENGINE — 100% REAL STUDIO FOLEY (ZERO SYNTH BEEPS!)
  // - 18 Studio WAVs (9mm pistol, reload, hit, zombie vocals, 12 wet footsteps)
  // - 28 Mastered Real Studio Foley MP3s (metal/wood doors, lock rattle, fabric
  //   search, real mechanical flashlight/UI switch, real radio squelch, thunder,
  //   12ga shotgun + pump rack, ricochet ping, chain snap, indoor boots, ambient)
  // - ZERO 8-bit oscillator beeps! ZERO robotic Silero TTS!
  // ============================================================================

  const STUDIO_AUDIO = {
    // Original Studio WAVs
    pistol_shot:      './assets/dqs/police/audio/pistol_shot.wav',
    pistol_reload:    './assets/dqs/police/audio/pistol_reload.wav',
    bullet_hit:       './assets/dqs/police/audio/bullet_hit.wav',
    z_groan_1:        './assets/dqs/walker/audio/groan_1.wav',
    z_groan_2:        './assets/dqs/walker/audio/groan_2.wav',
    z_roar:           './assets/dqs/walker/audio/roar.wav',
    step_01:          './assets/dqs/walker/audio/step_01.wav',
    step_02:          './assets/dqs/walker/audio/step_02.wav',
    step_03:          './assets/dqs/walker/audio/step_03.wav',
    step_04:          './assets/dqs/walker/audio/step_04.wav',
    step_05:          './assets/dqs/walker/audio/step_05.wav',
    step_06:          './assets/dqs/walker/audio/step_06.wav',
    step_07:          './assets/dqs/walker/audio/step_07.wav',
    step_08:          './assets/dqs/walker/audio/step_08.wav',
    step_09:          './assets/dqs/walker/audio/step_09.wav',
    step_10:          './assets/dqs/walker/audio/step_10.wav',
    step_11:          './assets/dqs/walker/audio/step_11.wav',
    step_12:          './assets/dqs/walker/audio/step_12.wav',

    // Mastered Real Studio Foley MP3s
    door_metal_open:  './assets/audio/sfx/door_metal_open.mp3?v=s26',
    door_metal_close: './assets/audio/sfx/door_metal_close.mp3?v=s26',
    door_wood_open:   './assets/audio/sfx/door_wood_open.mp3?v=s26',
    door_wood_close:  './assets/audio/sfx/door_wood_close.mp3?v=s26',
    door_locked:      './assets/audio/sfx/door_locked.mp3?v=s26',
    search_rustle:    './assets/audio/sfx/search_rustle.mp3?v=s26',
    flashlight_click: './assets/audio/sfx/flashlight_click.mp3?v=s26',
    ui_click:         './assets/audio/sfx/ui_click.mp3?v=s26',
    item_pickup:      './assets/audio/sfx/item_pickup.mp3?v=s26',
    journal_write:    './assets/audio/sfx/journal_write.mp3?v=s26',
    radio_squelch:    './assets/audio/sfx/radio_squelch.mp3?v=s26',
    metal_creak:      './assets/audio/sfx/metal_creak.mp3?v=s26',
    thunder:          './assets/audio/sfx/thunder.mp3?v=s26',
    generator_start:  './assets/audio/sfx/generator_start.mp3?v=s26',
    dry_click:        './assets/audio/sfx/dry_click.mp3?v=s26',
    shotgun_blast:    './assets/audio/sfx/shotgun_blast.mp3?v=s26',
    armor_ricochet:   './assets/audio/sfx/armor_ricochet.mp3?v=s26',
    flare_ignite:     './assets/audio/sfx/flare_ignite.mp3?v=s26',
    chain_snap:       './assets/audio/sfx/chain_snap.mp3?v=s26',
    body_thud:        './assets/audio/sfx/body_thud.mp3?v=s26',
    melee_whoosh:     './assets/audio/sfx/melee_whoosh.mp3?v=s26',
    melee_hit:        './assets/audio/sfx/melee_hit.mp3?v=s26',
    step_in_1:        './assets/audio/sfx/step_in_1.mp3?v=s26',
    step_in_2:        './assets/audio/sfx/step_in_2.mp3?v=s26',
    step_in_3:        './assets/audio/sfx/step_in_3.mp3?v=s26',
    step_in_4:        './assets/audio/sfx/step_in_4.mp3?v=s26',
    amb_night_bed:    './assets/audio/sfx/amb_night_bed.mp3?v=s26',
    reveal_hit:       './assets/audio/sfx/reveal_hit.mp3?v=s26'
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
    _ambBedNode: null,
    _ambBedGain: null,
    _creakTimer: null,
    _interiorMuffled: false,
    _throttles: {},
    _vocalLockUntil: 0,
    _activeVocalSrc: null,

    unlock() {
      const AC = global.AudioContext || global.webkitAudioContext;
      if (!AC) return;
      if (!this.ctx) {
        this.ctx = new AC();
        const comp = this.ctx.createDynamicsCompressor();
        comp.threshold.value = -14;
        comp.knee.value = 12;
        comp.ratio.value = 3.2;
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
        this.ambGain.gain.value = 0.80;
        this.ambGain.connect(this.masterGain);

        this._buildRainBuffer();
        this._preloadStudioAudio();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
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
      if (global.StoryDirector && global.StoryDirector.setMuted) {
        global.StoryDirector.setMuted(this.muted);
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

    _preloadStudioAudio() {
      if (this._loadedWavs || !this.ctx) return;
      this._loadedWavs = true;
      const keys = Object.keys(STUDIO_AUDIO);
      let idx = 0;
      const next = () => {
        if (idx >= keys.length || !this.ctx) return;
        const key = keys[idx++];
        fetch(STUDIO_AUDIO[key])
          .then((r) => r.ok ? r.arrayBuffer() : null)
          .then((ab) => (ab && this.ctx) ? this.ctx.decodeAudioData(ab) : null)
          .then((buf) => {
            if (buf) {
              this.buffers[key] = buf;
              if (key === 'amb_night_bed' && this._rainNode && !this._ambBedNode) {
                this._startAmbBedLoop();
              }
            }
          })
          .catch(() => {})
          .finally(next);
      };
      for (let w = 0; w < 4; w++) next();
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

    _startAmbBedLoop() {
      if (!this.ctx || !this.buffers.amb_night_bed || this._ambBedNode) return;
      const t = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = this.buffers.amb_night_bed;
      src.loop = true;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(this._interiorMuffled ? 0.14 : 0.20, t + 1.5);
      src.connect(g);
      g.connect(this.ambGain);
      src.start(t);
      this._ambBedNode = src;
      this._ambBedGain = g;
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
        flt.frequency.setValueAtTime(this._interiorMuffled ? 380 : 2500, t);
        const rg = this.ctx.createGain();
        rg.gain.setValueAtTime(0.001, t);
        rg.gain.linearRampToValueAtTime(this._interiorMuffled ? 0.055 : 0.23, t + 0.8);
        src.connect(flt); flt.connect(rg); rg.connect(this.ambGain);
        src.start(t);
        this._rainNode = src;
        this._rainFilter = flt;
        this._rainGain = rg;
      }
      if (this.buffers.amb_night_bed) {
        this._startAmbBedLoop();
      }
      // Subtle atmospheric horror rhythm: tense silence dips & real distant rusty fence creaks (ZERO synth chimes!)
      this._creakTimer = setInterval(() => {
        if (!this._canPlay() || this._interiorMuffled) return;
        const r = Math.random();
        if (r < 0.35) {
          this.setSilenceDip(2.2);
        } else if (r < 0.58) {
          this.playMetalCreak();
        }
      }, 9500);
    },

    setSilenceDip(durSec) {
      if (!this.ctx || !this.ambGain || this.muted) return;
      const t = this.ctx.currentTime;
      const d = Math.max(0.8, durSec || 1.8);
      this.ambGain.gain.cancelScheduledValues(t);
      this.ambGain.gain.setTargetAtTime(0.18, t, 0.25);
      this.ambGain.gain.setTargetAtTime(0.80, t + d, 0.55);
    },

    setInteriorMuffle(isInterior) {
      this._interiorMuffled = !!isInterior;
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      if (this._rainFilter && this._rainGain) {
        this._rainFilter.frequency.setTargetAtTime(isInterior ? 380 : 2500, t, 0.16);
        this._rainGain.gain.setTargetAtTime(isInterior ? 0.055 : 0.23, t, 0.16);
      }
      if (this._ambBedGain) {
        this._ambBedGain.gain.setTargetAtTime(isInterior ? 0.14 : 0.20, t, 0.20);
      }
    },

    _playBuf(key, vol, rate, dest, panVal) {
      if (!this._canPlay() || !this.buffers[key]) return false;
      const src = this.ctx.createBufferSource();
      src.buffer = this.buffers[key];
      src.playbackRate.value = rate || 1.0;
      const g = this.ctx.createGain();
      g.gain.value = vol !== undefined ? vol : 0.72;
      src.connect(g);
      if (panVal && this.ctx.createStereoPanner) {
        const pan = this.ctx.createStereoPanner();
        pan.pan.value = Math.max(-0.9, Math.min(0.9, panVal));
        g.connect(pan);
        pan.connect(dest || this.sfxGain);
      } else {
        g.connect(dest || this.sfxGain);
      }
      src.start();
      return true;
    },

    // Low-pass filtered sub-thump ONLY for organic heartbeat (real pulse feel, zero beep!)
    _subPulse(f0, f1, dur, vol, tStart) {
      if (!this.ctx) return;
      const t = tStart !== undefined ? tStart : this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f0, t);
      osc.frequency.exponentialRampToValueAtTime(Math.max(22, f1), t + dur);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(vol, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 120;
      osc.connect(lp); lp.connect(g); g.connect(this.sfxGain);
      osc.start(t); osc.stop(t + dur + 0.02);
    },

    // ---- WEAPONS & COMBAT (100% REAL SAMPLES) ----
    playPistol() {
      if (!this._canPlay()) return;
      this._playBuf('pistol_shot', 0.88, 0.96 + Math.random() * 0.08);
    },

    playShotgun() {
      if (!this._canPlay()) return;
      if (!this._playBuf('shotgun_blast', 0.92, 0.97 + Math.random() * 0.06)) {
        this._playBuf('pistol_shot', 0.85, 0.65);
      }
    },

    playReload() {
      if (!this._canPlay()) return;
      this._playBuf('pistol_reload', 0.82, 1.0);
    },

    playDryClick() {
      if (!this._canPlay() || !this._throttle('dry', 160)) return;
      this._playBuf('dry_click', 0.62, 0.96 + Math.random() * 0.08);
    },

    playBulletHit(isHeadshot) {
      if (!this._canPlay() || !this._throttle('bhit', 35)) return;
      this._playBuf('bullet_hit', isHeadshot ? 0.96 : 0.72, isHeadshot ? 1.16 : (0.94 + Math.random() * 0.12));
    },

    playArmorRicochet() {
      if (!this._canPlay() || !this._throttle('ricochet', 95)) return;
      this._playBuf('armor_ricochet', 0.72, 0.94 + Math.random() * 0.14);
    },

    playKnifeSlash(hit) {
      if (!this._canPlay()) return;
      this._playBuf('melee_whoosh', 0.56, 0.95 + Math.random() * 0.12);
      if (hit) this._playBuf('melee_hit', 0.78, 0.95 + Math.random() * 0.10);
    },

    playHurt() {
      if (!this._canPlay() || !this._throttle('phurt', 200)) return;
      this._playBuf('body_thud', 0.75, 1.10);
    },

    playBodyThud() {
      if (!this._canPlay() || !this._throttle('bthud', 140)) return;
      this._playBuf('body_thud', 0.78, 0.92 + Math.random() * 0.12);
    },

    playShellDrop() {
      // Kept intentionally silent/subtle rather than cheap sine ping
    },

    // ---- ZOMBIE VOCALS & FOOTSTEPS (100% REAL SAMPLES) ----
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
      const dur = Math.min(maxDur || 1.5, (buf.duration / playRate) - 0.10);
      const maxOffset = Math.max(0, buf.duration - dur * playRate - 0.12);
      const offset = maxOffset > 0.2 ? Math.random() * Math.min(1.1, maxOffset) : 0;

      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = playRate;

      const t = this.ctx.currentTime;
      const g = this.ctx.createGain();
      const targetVol = vol !== undefined ? vol : 0.45;
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(targetVol, t + 0.06);
      g.gain.setValueAtTime(targetVol, t + Math.max(0.12, dur - 0.30));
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
      if (!this._canPlay() || !this._throttle('zroar', 3000)) return;
      this._playVocalSlice('z_roar', 0.76, 0.92 + Math.random() * 0.12, 1.35, 0, 2600, 3000, true);
    },

    playZombieGroan() {
      if (!this._canPlay() || !this._throttle('zgroan', 11000)) return;
      const k = Math.random() < 0.5 ? 'z_groan_1' : 'z_groan_2';
      this._playVocalSlice(k, 0.32, 0.86 + Math.random() * 0.20, 1.45, 0, 1450, 9500, false);
    },

    playPounceWindup() {
      if (!this._canPlay() || !this._throttle('pwind', 1200)) return;
      this._playVocalSlice('z_roar', 0.48, 1.12, 0.55, 0, 2200, 900, false);
    },

    playFootstep(isHero, distPx, isInterior) {
      if (!this._canPlay()) return;
      if (!this._throttle(isHero ? 'hstep' : 'zstep', isHero ? 150 : 120)) return;
      if (isInterior) {
        const idx = 1 + Math.floor(Math.random() * 4);
        const att = isHero ? 0.32 : Math.max(0.05, 0.30 * (1 - Math.min(1, (distPx || 0) / 520)));
        this._playBuf('step_in_' + idx, att, 0.95 + Math.random() * 0.12);
        return;
      }
      const idx = 1 + Math.floor(Math.random() * 12);
      const key = 'step_' + (idx < 10 ? '0' + idx : idx);
      const att = isHero ? 0.30 : Math.max(0.04, 0.32 * (1 - Math.min(1, (distPx || 0) / 520)));
      const rate = isHero ? (1.02 + Math.random() * 0.08) : (0.84 + Math.random() * 0.14);
      this._playBuf(key, att, rate);
    },

    playOffscreenGroan(panDir, isBrute) {
      if (!this._canPlay() || !this._throttle('osgroan', 5000)) return;
      const k = Math.random() < 0.5 ? 'z_groan_1' : 'z_groan_2';
      const rate = isBrute ? 0.68 : (0.86 + Math.random() * 0.12);
      this._playVocalSlice(k, isBrute ? 0.48 : 0.36, rate, 1.6, (panDir || 1) * 0.80, 1150, 4600, false);
    },

    playOffscreenStep(panDir, isBrute) {
      if (!this._canPlay() || !this._throttle('osstep', 220)) return;
      const idx = 1 + Math.floor(Math.random() * 12);
      const key = 'step_' + (idx < 10 ? '0' + idx : idx);
      this._playBuf(key, isBrute ? 0.52 : 0.34, isBrute ? 0.68 : 0.94, this.sfxGain, (panDir || 1) * 0.78);
    },

    playRevealStinger() {
      if (!this._canPlay() || !this._throttle('stinger', 2200)) return;
      this._playBuf('reveal_hit', 0.68, 0.95);
    },

    // ---- WORLD INTERACTIONS, DOORS, GEAR & UI (100% REAL FOLEY — ZERO BEEPS!) ----
    playFlashlight() {
      if (!this._canPlay()) return;
      this._playBuf('flashlight_click', 0.58, 0.98 + Math.random() * 0.06);
    },

    playDoor(opening, isWood) {
      if (!this._canPlay()) return;
      const key = isWood
        ? (opening ? 'door_wood_open' : 'door_wood_close')
        : (opening ? 'door_metal_open' : 'door_metal_close');
      this._playBuf(key, 0.68, 0.96 + Math.random() * 0.08);
    },

    playDoorLocked() {
      if (!this._canPlay() || !this._throttle('dlock', 420)) return;
      this._playBuf('door_locked', 0.65, 0.96 + Math.random() * 0.08);
    },

    playTrunkWork() {
      if (!this._canPlay() || !this._throttle('twork', 450)) return;
      this._playBuf('search_rustle', 0.54, 0.94 + Math.random() * 0.12);
    },

    playPickup() {
      if (!this._canPlay()) return;
      this._playBuf('item_pickup', 0.54, 0.98 + Math.random() * 0.06);
    },

    playSaveChime() {
      if (!this._canPlay()) return;
      this._playBuf('journal_write', 0.58, 1.0);
    },

    playUiClick() {
      if (!this._canPlay() || !this._throttle('uiclick', 70)) return;
      this._playBuf('ui_click', 0.34, 1.0);
    },

    playRadioStatic() {
      if (!this._canPlay() || !this._throttle('radio', 500)) return;
      this._playBuf('radio_squelch', 0.44, 0.96 + Math.random() * 0.08);
    },

    playKeycardBeep(ok) {
      if (!this._canPlay()) return;
      this._playBuf(ok ? 'flashlight_click' : 'door_locked', 0.60, ok ? 1.15 : 0.95);
    },

    playGateMotor() {
      if (!this._canPlay()) return;
      this._playBuf('generator_start', 0.64, 0.95);
    },

    playFlareThrow() {
      if (!this._canPlay()) return;
      this._playBuf('flare_ignite', 0.66, 1.0);
    },

    playBoltcuttersSnap() {
      if (!this._canPlay()) return;
      this._playBuf('chain_snap', 0.78, 0.96);
    },

    playThunder() {
      if (!this._canPlay()) return;
      this._playBuf('thunder', 0.46, 0.92 + Math.random() * 0.14, this.ambGain);
    },

    playMetalCreak() {
      if (!this._canPlay() || !this._throttle('mcreak', 5000)) return;
      this._playBuf('metal_creak', 0.24, 0.90 + Math.random() * 0.18, this.ambGain);
    },

    playHeartbeat(intensity) {
      if (!this._canPlay() || !this._throttle('hbeat', 460)) return;
      const t = this.ctx.currentTime;
      const v = Math.max(0.10, Math.min(0.38, (intensity || 0.5) * 0.38));
      this._subPulse(58, 32, 0.11, v, t);
      this._subPulse(50, 28, 0.13, v * 0.76, t + 0.17);
    },

    playInjuredBreath() {
      // Kept subtle — no harsh white-noise hiss!
    },

    // Robotic Silero TTS deliberately retired — atmospheric radio/foley + crisp text only!
    playVoiceCue() { return null; },
    stopVoiceCue() {},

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
