(function (global) {
  'use strict';

  // ============================================================================
  // RESIDENT 2D — IN-ENGINE STORY DIRECTOR (SCENES, DIALOGUE & MORAL CHOICES)
  // Drives scripted horror encounters (first zombie reveal, radio breakthroughs,
  // Orlov dialogues, and branching choices for the 3 endings) directly on the
  // live game stage — mobile-touch friendly and zero clunky popups!
  // ============================================================================

  const StoryDirector = {
    active: false,
    _steps: [],
    _idx: 0,
    _stepT: 0,
    _onComplete: null,
    _lockInput: true,
    _barsTarget: 0,
    _barsAlpha: 0,
    _activeLine: null,
    _activeChoice: null,
    _camFocusX: null,
    _moveTarget: null,
    _voAudio: null,

    _stopVoice() {
      if (this._voAudio) {
        try {
          this._voAudio.pause();
          this._voAudio.currentTime = 0;
        } catch (_) {}
        this._voAudio = null;
      }
    },

    setMuted(m) {
      if (this._voAudio) {
        this._voAudio.muted = !!m;
      }
    },

    _playVoice(voName, isRadio) {
      this._stopVoice();
      if (!voName) return;
      try {
        const a = new Audio('./assets/audio/vo/' + voName + '.mp3?v=s24');
        a.preload = 'auto';
        a.volume = isRadio ? 0.95 : 0.92;
        a.muted = !!(global.AudioSys && global.AudioSys.muted);
        this._voAudio = a;
        // Extend subtitle duration automatically if spoken voice clip is slightly longer
        a.addEventListener('loadedmetadata', () => {
          if (this._voAudio === a && this._activeLine && isFinite(a.duration) && a.duration > 0.3) {
            this._activeLine.dur = Math.max(this._activeLine.dur, a.duration + 0.35);
          }
        });
        const pr = a.play();
        if (pr && pr.catch) pr.catch(() => {});
      } catch (_) {}
    },

    init() {
      const overlay = document.getElementById('story-choice-overlay');
      if (overlay) {
        overlay.addEventListener('click', (e) => {
          const btn = e.target && e.target.closest ? e.target.closest('.story-choice-btn') : null;
          if (!btn || !this._activeChoice) return;
          const idx = parseInt(btn.getAttribute('data-idx'), 10);
          this._pickChoice(idx);
        });
      }
      // Allow clean screen tap anywhere during a dialogue beat on phones/PC to advance!
      const root = document.getElementById('game-root');
      if (root) {
        root.addEventListener('pointerdown', (e) => {
          if (!this.active || !this._activeLine || this._activeChoice) return;
          if (e.target && e.target.closest && e.target.closest('button')) return;
          if (this._stepT >= 0.35) {
            this._advance();
          }
        });
      }
    },

    isBlocking() {
      return !!(this.active && (this._lockInput || this._activeChoice));
    },

    play(steps, opts, onComplete) {
      if (!Array.isArray(steps) || !steps.length) {
        if (onComplete) onComplete();
        return;
      }
      const o = opts || {};
      this.active = true;
      this._steps = steps.slice();
      this._idx = -1;
      this._stepT = 0;
      this._onComplete = onComplete || null;
      this._lockInput = o.lockInput !== false;
      this._barsTarget = o.bars !== false ? 1 : 0;
      this._activeLine = null;
      this._activeChoice = null;
      this._camFocusX = null;
      this._moveTarget = null;
      this._hideChoiceUI();
      const hud = document.getElementById('hud');
      if (hud && this._lockInput) hud.classList.add('story-hidden');
      this._advance();
    },

    stop() {
      this._stopVoice();
      this.active = false;
      this._steps = [];
      this._idx = 0;
      this._activeLine = null;
      this._activeChoice = null;
      this._camFocusX = null;
      this._moveTarget = null;
      this._barsTarget = 0;
      this._hideChoiceUI();
      const hud = document.getElementById('hud');
      if (hud) hud.classList.remove('story-hidden');
    },

    _advance() {
      this._stopVoice();
      this._activeLine = null;
      this._activeChoice = null;
      this._moveTarget = null;
      this._hideChoiceUI();
      this._idx++;
      this._stepT = 0;

      while (this._idx < this._steps.length) {
        const s = this._steps[this._idx];
        if (!s) { this._idx++; continue; }

        if (s.type === 'bars') {
          this._barsTarget = s.show ? 1 : 0;
          this._idx++;
          continue;
        }
        if (s.type === 'setFlag') {
          if (global.WorldData) {
            if (!global.WorldData.storyFlags) global.WorldData.storyFlags = {};
            global.WorldData.storyFlags[s.key] = s.value !== undefined ? s.value : true;
          }
          this._idx++;
          continue;
        }
        if (s.type === 'sfx') {
          if (global.AudioSys && typeof global.AudioSys[s.fn] === 'function') {
            global.AudioSys[s.fn].apply(global.AudioSys, s.args || []);
          }
          this._idx++;
          continue;
        }
        if (s.type === 'faceHero') {
          if (global.Game && global.Game.player) {
            global.Game.player.facing = s.dir >= 0 ? 1 : -1;
          }
          this._idx++;
          continue;
        }
        if (s.type === 'cameraFocus') {
          this._camFocusX = (s.x === null || s.x === undefined) ? null : s.x;
          if (!s.hold) { this._idx++; continue; }
          return;
        }
        if (s.type === 'call') {
          if (typeof s.fn === 'function') s.fn(global.Game);
          this._idx++;
          continue;
        }
        if (s.type === 'say') {
          this._activeLine = {
            speaker: s.speaker || 'АЛЕКС',
            color: s.color || (s.radio ? '#7dd3fc' : '#fcd34d'),
            text: s.text || '',
            radio: !!s.radio,
            dur: s.dur || Math.max(2.6, Math.min(6.2, 1.4 + (s.text || '').length * 0.048)),
            auto: s.auto !== false
          };
          if (s.vo) {
            this._playVoice(s.vo, !!s.radio);
          } else if (s.radio && global.AudioSys && global.AudioSys.playRadioStatic) {
            global.AudioSys.playRadioStatic();
          }
          return;
        }
        if (s.type === 'choice') {
          this._activeChoice = s;
          this._showChoiceUI(s);
          return;
        }
        if (s.type === 'moveHero') {
          this._moveTarget = { x: s.x, speed: s.speed || 125 };
          return;
        }
        if (s.type === 'wait') {
          return;
        }
        this._idx++;
      }

      // Finished all steps cleanly!
      const cb = this._onComplete;
      this.stop();
      if (global.HudSys && global.HudSys._syncCursor) global.HudSys._syncCursor();
      if (cb) cb();
    },

    _showChoiceUI(step) {
      const box = document.getElementById('story-choice-overlay');
      const promptEl = document.getElementById('story-choice-prompt');
      const listEl = document.getElementById('story-choice-list');
      if (!box || !promptEl || !listEl) return;

      promptEl.textContent = step.prompt || 'ВЫБОР ДЕЙСТВИЯ';
      listEl.innerHTML = '';
      const opts = step.options || [];
      for (let i = 0; i < opts.length; i++) {
        const o = opts[i];
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'story-choice-btn';
        btn.setAttribute('data-idx', String(i));
        btn.innerHTML =
          '<span class="sc-key">' + (i + 1) + '</span>' +
          '<span class="sc-body"><strong>' + o.label + '</strong>' +
          (o.sub ? '<small>' + o.sub + '</small>' : '') + '</span>';
        listEl.appendChild(btn);
      }
      box.classList.remove('hidden');
      if (global.HudSys && global.HudSys._syncCursor) global.HudSys._syncCursor();
    },

    _hideChoiceUI() {
      const box = document.getElementById('story-choice-overlay');
      if (box) box.classList.add('hidden');
    },

    _pickChoice(idx) {
      const ch = this._activeChoice;
      if (!ch || !ch.options || !ch.options[idx]) return;
      const picked = ch.options[idx];
      if (global.AudioSys && global.AudioSys.playUiClick) global.AudioSys.playUiClick();
      if (picked.flag && global.WorldData) {
        if (!global.WorldData.choices) global.WorldData.choices = {};
        if (!global.WorldData.storyFlags) global.WorldData.storyFlags = {};
        global.WorldData.choices[picked.flag] = picked.value !== undefined ? picked.value : true;
        global.WorldData.storyFlags[picked.flag] = picked.value !== undefined ? picked.value : true;
      }
      if (Array.isArray(picked.next) && picked.next.length) {
        // Splice branch steps right after current choice!
        const args = [this._idx + 1, 0].concat(picked.next);
        Array.prototype.splice.apply(this._steps, args);
      }
      this._advance();
    },

    update(dt, game) {
      // Smoothly animate subtle cinema bars in/out even right after stop()
      const spd = 4.5;
      if (this._barsAlpha < this._barsTarget) {
        this._barsAlpha = Math.min(this._barsTarget, this._barsAlpha + dt * spd);
      } else if (this._barsAlpha > this._barsTarget) {
        this._barsAlpha = Math.max(this._barsTarget, this._barsAlpha - dt * spd);
      }

      if (!this.active) return;
      this._stepT += dt;
      const inp = global.InputSys;
      const cur = this._steps[this._idx];
      if (!cur) return;

      // Camera smooth focus override if active
      if (this._camFocusX !== null && global.WorldData) {
        const maxCam = Math.max(0, global.WorldData.worldWidth - game.viewW);
        const tgt = Math.max(0, Math.min(maxCam, this._camFocusX - game.viewW * 0.5));
        game.cameraX += (tgt - game.cameraX) * Math.min(1, dt * 4.5);
      }

      if (this._activeChoice) {
        if (inp) {
          if (inp.consume('Digit1')) this._pickChoice(0);
          else if (inp.consume('Digit2')) this._pickChoice(1);
          else if (inp.consume('Digit3')) this._pickChoice(2);
        }
        return;
      }

      if (this._activeLine) {
        const skipPressed = inp && (inp.consume('Space') || inp.consume('Enter') || inp.consume('KeyE'));
        if ((skipPressed && this._stepT >= 0.25) || (this._activeLine.auto && this._stepT >= this._activeLine.dur)) {
          this._advance();
        }
        return;
      }

      if (this._moveTarget && game.player) {
        const p = game.player;
        const dx = this._moveTarget.x - p.x;
        if (Math.abs(dx) <= 6) {
          p.x = this._moveTarget.x;
          p.vx = 0;
          this._advance();
        } else {
          const dir = dx > 0 ? 1 : -1;
          p.facing = dir;
          p.vx = dir * this._moveTarget.speed;
          p.x += p.vx * dt;
        }
        return;
      }

      if (cur.type === 'wait' || cur.type === 'cameraFocus') {
        const dur = cur.dur || cur.hold || 0.8;
        if (this._stepT >= dur) this._advance();
      }
    },

    renderOverlay(ctx, game) {
      const w = game.viewW;
      const h = game.viewH;
      const barH = Math.round(h * 0.056 * this._barsAlpha);

      if (barH > 0) {
        ctx.save();
        ctx.fillStyle = '#03050a';
        ctx.fillRect(0, 0, w, barH);
        ctx.fillRect(0, h - barH, w, barH);
        ctx.restore();
      }

      if (!this.active || !this._activeLine || this._activeChoice) return;
      const line = this._activeLine;
      const fade = Math.min(1, this._stepT / 0.18);

      ctx.save();
      ctx.globalAlpha = fade;
      const fontSize = Math.round(Math.max(13.5, Math.min(17.5, w * 0.0165)));
      ctx.font = '600 ' + fontSize + 'px "Segoe UI", system-ui, sans-serif';
      const maxW = Math.min(720, w - 56);
      const words = line.text.split(' ');
      const lines = [];
      let cur = '';
      for (let i = 0; i < words.length; i++) {
        const test = cur ? (cur + ' ' + words[i]) : words[i];
        if (ctx.measureText(test).width > maxW && cur) {
          lines.push(cur);
          cur = words[i];
        } else {
          cur = test;
        }
      }
      if (cur) lines.push(cur);

      const lineH = Math.round(fontSize * 1.38);
      const totalH = lines.length * lineH;
      const baseY = h - barH - totalH - 24;

      const grad = ctx.createLinearGradient(0, baseY - 38, 0, h - barH + 2);
      grad.addColorStop(0, 'rgba(3, 5, 10, 0)');
      grad.addColorStop(0.55, 'rgba(3, 5, 10, 0.56)');
      grad.addColorStop(1, 'rgba(3, 5, 10, 0.84)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, baseY - 38, w, (h - barH + 2) - (baseY - 38));

      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.shadowColor = 'rgba(0, 0, 0, 0.98)';
      ctx.shadowBlur = 10;
      ctx.lineWidth = 3.2;
      ctx.strokeStyle = 'rgba(3, 5, 10, 0.94)';

      const speakerTag = (line.radio ? '📡 ' : '') + line.speaker;
      ctx.font = '700 ' + Math.round(Math.max(10.5, fontSize * 0.68)) + 'px Consolas, monospace';
      ctx.strokeText(speakerTag, w * 0.5, baseY - 18);
      ctx.fillStyle = line.color;
      ctx.fillText(speakerTag, w * 0.5, baseY - 18);

      ctx.font = '600 ' + fontSize + 'px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = '#f8fafc';
      for (let i = 0; i < lines.length; i++) {
        const ly = baseY + i * lineH;
        ctx.strokeText(lines[i], w * 0.5, ly);
        ctx.fillText(lines[i], w * 0.5, ly);
      }

      // Subtle advance hint on bottom right
      ctx.font = '600 10.5px Consolas, monospace';
      ctx.fillStyle = 'rgba(203, 213, 225, 0.65)';
      ctx.textAlign = 'right';
      const isTouch = !!(global.InputSys && global.InputSys.isTouch);
      ctx.fillText(isTouch ? 'ТАП — ДАЛЕЕ ▸' : '[ПРОБЕЛ] ДАЛЕЕ ▸', w - 22, h - barH - 16);
      ctx.restore();
    }
  };

  global.StoryDirector = StoryDirector;
})(window);
