(function (global) {
  'use strict';

  // ============================================================================
  // RESIDENT 2D — IN-ENGINE STORY DIRECTOR (CINEMA SUBTITLES, STRUGGLE & CHOICES)
  // - Razor-sharp native vector DOM subtitles (ZERO blurry 720p Canvas text!)
  // - Real Foley radio squelch (ZERO robotic Silero TTS!)
  // - Supports interactive 'struggle' ground-grapple QTE step & smooth entity lunge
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
    _activeStruggle: null,
    _camFocusX: null,
    _moveTarget: null,

    setMuted() {},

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
      const root = document.getElementById('game-root');
      if (root) {
        root.addEventListener('pointerdown', (e) => {
          if (!this.active) return;
          if (this._activeStruggle) {
            this._completeStruggle();
            return;
          }
          if (!this._activeLine || this._activeChoice) return;
          if (e.target && e.target.closest && e.target.closest('button')) return;
          if (this._stepT >= 0.35) {
            this._advance();
          }
        });
      }
    },

    isBlocking() {
      return !!(this.active && (this._lockInput || this._activeChoice || this._activeStruggle));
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
      this._activeStruggle = null;
      this._camFocusX = null;
      this._moveTarget = null;
      this._hideChoiceUI();
      this._hideSubtitleUI();
      this._hideStruggleUI();
      const hud = document.getElementById('hud');
      if (hud && this._lockInput) hud.classList.add('story-hidden');
      this._advance();
    },

    stop() {
      this.active = false;
      this._steps = [];
      this._idx = 0;
      this._activeLine = null;
      this._activeChoice = null;
      this._activeStruggle = null;
      this._camFocusX = null;
      this._moveTarget = null;
      this._barsTarget = 0;
      this._hideChoiceUI();
      this._hideSubtitleUI();
      this._hideStruggleUI();
      if (global.Game && global.Game.player) global.Game.player.strugglePose = false;
      const hud = document.getElementById('hud');
      if (hud) hud.classList.remove('story-hidden');
    },

    _showSubtitleUI(line) {
      const box = document.getElementById('story-subtitles');
      const spk = document.getElementById('sub-speaker');
      const txt = document.getElementById('sub-text');
      const hint = document.getElementById('sub-hint');
      if (!box || !spk || !txt) return;
      spk.textContent = (line.radio ? 'РАЦИЯ • ' : '') + line.speaker;
      spk.style.color = line.color || '#d6b482';
      txt.textContent = line.text;
      if (hint) {
        const isTouch = !!(global.InputSys && global.InputSys.isTouch);
        hint.textContent = isTouch ? 'Нажми — далее' : 'Пробел — далее';
      }
      box.classList.remove('hidden');
    },

    _hideSubtitleUI() {
      const box = document.getElementById('story-subtitles');
      if (box) box.classList.add('hidden');
    },

    _showStruggleUI(label) {
      const el = document.getElementById('struggle-prompt');
      const tx = document.getElementById('struggle-text');
      if (!el || !tx) return;
      const isTouch = !!(global.InputSys && global.InputSys.isTouch);
      tx.textContent = label || (isTouch ? 'НАЖМИ НА ЭКРАН — ОТТОЛКНУТЬ!' : '[ПРОБЕЛ / V / ЛКМ] ОТТОЛКНУТЬ!');
      el.classList.remove('hidden');
    },

    _hideStruggleUI() {
      const el = document.getElementById('struggle-prompt');
      if (el) el.classList.add('hidden');
    },

    _completeStruggle() {
      const st = this._activeStruggle;
      if (!st) return;
      this._activeStruggle = null;
      this._hideStruggleUI();
      if (typeof st.onEscape === 'function') st.onEscape(global.Game);
      this._advance();
    },

    _advance() {
      this._activeLine = null;
      this._activeChoice = null;
      this._activeStruggle = null;
      this._moveTarget = null;
      this._hideChoiceUI();
      this._hideSubtitleUI();
      this._hideStruggleUI();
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
            color: s.color || (s.radio ? '#7dd3fc' : '#e2c592'),
            text: s.text || '',
            radio: !!s.radio,
            dur: s.dur || Math.max(2.6, Math.min(5.8, 1.5 + (s.text || '').length * 0.046)),
            auto: s.auto !== false
          };
          if (s.radio && global.AudioSys && global.AudioSys.playRadioStatic) {
            global.AudioSys.playRadioStatic();
          }
          this._showSubtitleUI(this._activeLine);
          return;
        }
        if (s.type === 'struggle') {
          this._activeStruggle = s;
          if (typeof s.onStart === 'function') s.onStart(global.Game);
          this._showStruggleUI(s.label);
          return;
        }
        if (s.type === 'choice') {
          this._activeChoice = s;
          this._showChoiceUI(s);
          return;
        }
        if (s.type === 'moveHero') {
          this._moveTarget = { x: s.x, y: s.y, speed: s.speed || 115 };
          return;
        }
        if (s.type === 'wait') {
          return;
        }
        this._idx++;
      }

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

      promptEl.textContent = step.prompt || 'ВЫБОР';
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
        const args = [this._idx + 1, 0].concat(picked.next);
        Array.prototype.splice.apply(this._steps, args);
      }
      this._advance();
    },

    update(dt, game) {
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

      if (this._camFocusX !== null && global.WorldData) {
        const maxCam = Math.max(0, global.WorldData.worldWidth - game.viewW);
        const tgt = Math.max(0, Math.min(maxCam, this._camFocusX - game.viewW * 0.5));
        game.cameraX += (tgt - game.cameraX) * (1 - Math.exp(-4.5 * dt));
      }

      if (this._activeStruggle) {
        const st = this._activeStruggle;
        if (typeof st.onTick === 'function') st.onTick(dt, this._stepT, game);
        const pressed = inp && (inp.consume('Space') || inp.consume('KeyV') || inp.consume('KeyE') || inp.mouseJustPressed);
        if ((pressed && this._stepT >= 0.22) || this._stepT >= (st.maxDur || 2.1)) {
          this._completeStruggle();
        }
        return;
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
        const dy = (this._moveTarget.y !== undefined ? (this._moveTarget.y - p.y) : 0);
        if (Math.hypot(dx, dy) <= 6) {
          p.x = this._moveTarget.x;
          if (this._moveTarget.y !== undefined) p.y = this._moveTarget.y;
          p.vx = 0; p.vy = 0;
          this._advance();
        } else {
          const dist = Math.max(1, Math.hypot(dx, dy));
          p.facing = dx >= 0 ? 1 : -1;
          p.vx = (dx / dist) * this._moveTarget.speed;
          p.vy = (dy / dist) * this._moveTarget.speed * 0.6;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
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
      const barH = Math.round(h * 0.052 * this._barsAlpha);
      if (barH > 0) {
        ctx.save();
        ctx.fillStyle = '#03050a';
        ctx.fillRect(0, 0, w, barH);
        ctx.fillRect(0, h - barH, w, barH);
        ctx.restore();
      }
    }
  };

  global.StoryDirector = StoryDirector;
})(window);
