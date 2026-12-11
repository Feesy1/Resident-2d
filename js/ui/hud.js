(function (global) {
  'use strict';

  // ============================================================================
  // MINIMAL SURVIVAL HUD, CLEAN CROSSHAIR & ILLUSTRATED RESIDENT-EVIL BACKPACK
  // - ZERO yellow reload ring around crosshair!
  // - Hand-inked comic-novel item illustrations + clickable Evidence Inspector!
  // ============================================================================

  const ICON = {
    pistol:     './assets/slice/icon_pistol.webp?v=s7',
    ammo:       './assets/slice/icon_ammo.webp?v=s7',
    medkit:     './assets/slice/icon_medkit.webp?v=s7',
    flashlight: './assets/slice/icon_flashlight.webp?v=s7',
    clipboard:  './assets/slice/icon_clipboard.webp?v=s7',
    radio_tape: './assets/slice/icon_radio_tape.webp?v=s7'
  };

  const HudSys = {
    backpackOpen: false,
    pauseOpen: false,
    selectedItemId: 'pistol',
    _whisperTimer: 0,

    init() {
      const bind = (id, fn) => { const el = document.getElementById(id); if (el) el.addEventListener('click', fn); };
      bind('btn-start-game', () => global.Game && global.Game.startNew(false));
      bind('btn-continue-game', () => global.Game && global.Game.continueFromSave());
      bind('btn-retry', () => global.Game && global.Game.startNew(false));
      bind('btn-skip-cutscene', () => global.CutsceneSys && global.Game && global.CutsceneSys.skip(global.Game));
      bind('btn-open-bag', () => this.toggleBackpack());
      bind('btn-close-bag', () => this.closeModals());
      bind('btn-pause', () => this.togglePause());
      bind('btn-pause-close', () => this.setPause(false));
      bind('btn-pause-resume', () => this.setPause(false));
      bind('btn-pause-load', () => {
        if (global.Game && global.SaveSystem && global.SaveSystem.hasSave()) {
          this.setPause(false);
          global.Game.continueFromSave();
        }
      });
      bind('btn-pause-mute', () => this._toggleMute());
      bind('btn-pause-fs', () => global.Game && global.Game.toggleFullscreen());
      bind('btn-pause-menu', () => {
        this.setPause(false);
        if (global.Game && global.Game.returnToTitle) global.Game.returnToTitle();
      });
      bind('btn-fullscreen', () => global.Game && global.Game.toggleFullscreen());
      bind('btn-lock-landscape', () => global.Game && global.Game.requestLandscapeFullscreen());
      bind('btn-mute', () => this._toggleMute());
      bind('qs-flashlight', () => {
        const p = global.Game && global.Game.player;
        if (p) { p.flashlightOn = !p.flashlightOn; if (global.AudioSys) global.AudioSys.playFlashlight(); }
      });
      bind('qs-medkit', () => global.Game && global.Game.player && global.PlayerSys.useMedkit(global.Game.player));
      bind('qs-bag', () => this.toggleBackpack());
      this._els = {
        whisper: document.getElementById('whisper-bar'),
        zTag: document.getElementById('zone-tag'),
        stEl: document.getElementById('stealth-pill'),
        hpFill: document.getElementById('bar-hp'),
        hpVal: document.getElementById('val-hp'),
        smFill: document.getElementById('bar-stamina'),
        wName: document.getElementById('weapon-name'),
        aMag: document.getElementById('ammo-mag'),
        aRes: document.getElementById('ammo-res'),
        aWrap: document.getElementById('ammo-readout'),
        qFl: document.getElementById('qs-flashlight'),
        qMed: document.getElementById('qs-medkit'),
        qMedV: document.getElementById('qs-medkit-val'),
        tcCrouch: document.getElementById('tc-crouch'),
        tcInt: document.getElementById('tc-interact'),
        tcRel: document.getElementById('tc-reload')
      };
      this._prev = {};
      this.syncFullscreenBtn();
    },

    _toggleMute() {
      if (!global.AudioSys) return;
      global.AudioSys.setMuted(!global.AudioSys.muted);
      const txt = global.AudioSys.muted ? 'ЗВУК: ВЫКЛ' : 'ЗВУК: ВКЛ';
      const b = document.getElementById('btn-mute');
      if (b) b.textContent = txt;
      const pb = document.getElementById('btn-pause-mute');
      if (pb) pb.textContent = txt;
    },

    syncFullscreenBtn() {
      const btn = document.getElementById('btn-fullscreen');
      if (!btn) return;
      const active = !!(document.fullscreenElement || document.webkitFullscreenElement);
      btn.classList.toggle('is-active', active);
      btn.title = active ? 'Выйти из полного экрана' : 'Полный экран';
    },

    showWhisper(text, dur) {
      const el = document.getElementById('whisper-bar');
      if (!el) return;
      el.textContent = text;
      el.classList.remove('hidden');
      this._whisperTimer = dur || 4.4;
    },

    toggleBackpack() {
      const game = global.Game;
      if (!game || !game.running || game.ended || this.pauseOpen) return;
      this.backpackOpen = !this.backpackOpen;
      const m = document.getElementById('modal-backpack');
      if (m) m.classList.toggle('hidden', !this.backpackOpen);
      if (this.backpackOpen) this.renderBackpack();
      this._syncCursor();
    },

    setPause(open) {
      const game = global.Game;
      if (open && (!game || !game.running || game.ended)) return;
      this.pauseOpen = !!open;
      if (this.pauseOpen) {
        this.backpackOpen = false;
        const mb = document.getElementById('modal-backpack');
        if (mb) mb.classList.add('hidden');
        if (global.SaveSystem) global.SaveSystem.syncTitleContinueBtn();
        const pm = document.getElementById('btn-pause-mute');
        if (pm && global.AudioSys) pm.textContent = global.AudioSys.muted ? 'ЗВУК: ВЫКЛ' : 'ЗВУК: ВКЛ';
      }
      const mp = document.getElementById('modal-pause');
      if (mp) mp.classList.toggle('hidden', !this.pauseOpen);
      if (global.AudioSys && global.AudioSys.playUiClick) global.AudioSys.playUiClick();
      this._syncCursor();
    },

    togglePause() {
      this.setPause(!this.pauseOpen);
    },

    closeModals() {
      this.backpackOpen = false;
      this.pauseOpen = false;
      const mb = document.getElementById('modal-backpack');
      if (mb) mb.classList.add('hidden');
      const mp = document.getElementById('modal-pause');
      if (mp) mp.classList.add('hidden');
      this._syncCursor();
    },

    isModalOpen() {
      return this.backpackOpen || this.pauseOpen;
    },

    _syncCursor() {
      const root = document.getElementById('game-root');
      const game = global.Game;
      if (!root || !game) return;
      const inCutscene = !!(global.CutsceneSys && global.CutsceneSys.active);
      const showReticle = game.running && !game.ended && !inCutscene && !this.isModalOpen();
      root.classList.toggle('playing', showReticle);
    },

    _buildBackpackItems(p) {
      const list = [
        {
          id: 'pistol',
          title: 'Табельный 9мм',
          badge: p.mag.pistol + ' / ' + p.magCap.pistol,
          kind: 'СЛУЖЕБНОЕ ОРУЖИЕ',
          icon: ICON.pistol,
          desc: 'Стандартный полицейский пистолет калибра 9×19 мм. В темноте и под дождём стрелять стоит только наверняка — точный выстрел в голову останавливает заражённого сразу, а выстрел по ногам сбивает темп атаки.',
          actionLabel: (p.mag.pistol < p.magCap.pistol && p.reserve.pistol > 0) ? 'Перезарядить обойму' : null,
          onAction: () => { global.PlayerSys.startReload(p); this.closeModals(); }
        },
        {
          id: 'ammo',
          title: 'Патроны 9×19 мм',
          badge: '×' + p.reserve.pistol,
          kind: 'БОЕПРИПАСЫ',
          icon: ICON.ammo,
          desc: 'Остаток штатных боеприпасов в подсумке. Каждая пуля на счету: выстрел разносится по пустой трассе и привлекает всех тварей в радиусе полусотни метров.'
        },
        {
          id: 'flashlight',
          title: 'Тактический фонарь',
          badge: p.flashlightOn ? 'ВКЛ' : 'ВЫКЛ',
          kind: 'СНАРЯЖЕНИЕ',
          icon: ICON.flashlight,
          desc: 'Армейский алюминиевый фонарь. Пробивает провал темноты у разбитого седана, но прямой луч света провоцирует заражённых и выдаёт твою позицию издалека.',
          actionLabel: p.flashlightOn ? 'Выключить фонарь' : 'Включить фонарь',
          onAction: () => {
            p.flashlightOn = !p.flashlightOn;
            if (global.AudioSys) global.AudioSys.playFlashlight();
            this.renderBackpack();
          }
        }
      ];

      if (p.medkits > 0) {
        list.push({
          id: 'medkit',
          title: 'Полевая аптечка',
          badge: '×' + p.medkits,
          kind: 'МЕДИЦИНА',
          icon: ICON.medkit,
          desc: 'Бинты, жгут и антисептик из багажника. Восстанавливает +55 единиц здоровья. Лучше использовать в укрытии, пока никто не дышит в спину.',
          actionLabel: p.hp < p.maxHp ? 'Использовать (+55 ОЗ)' : 'Здоровье в норме',
          disabledAction: p.hp >= p.maxHp,
          onAction: () => {
            if (global.PlayerSys.useMedkit(p)) this.renderBackpack();
          }
        });
      }

      if (p.evidence.includes('dispatch_clipboard')) {
        list.push({
          id: 'dispatch_clipboard',
          title: 'Сводка вызова 911',
          badge: 'УЛИКА',
          kind: 'ДОКУМЕНТ • 02:04',
          icon: ICON.clipboard,
          desc: '«ПАТРУЛЬ 4-12 (Алекс / Орлов). Сектор 4, Шоссе 41. Сработала тревожная кнопка на "АЗС 24", затем — ДТП в 200 метрах южнее. Военный кордон у КПП не отвечает. Приказ: проверить брошенный красный седан, избегать контакта с агрессивными гражданскими.»'
        });
      }

      if (p.evidence.includes('partner_radio')) {
        list.push({
          id: 'partner_radio',
          title: 'Рация и кассета Орлова',
          badge: 'УЛИКА',
          kind: 'АУДИОЗАПИСЬ • 02:14',
          icon: ICON.radio_tape,
          desc: '«…если слышишь меня, не подходи к красному седану с включённым фонарём… в темноте у бампера кто-то затаился… водитель оставил электронный пропуск карантина в багажнике, без него калитка у "АЗС 24" не откроется… а у заправки ходит наш бывший опер в броне…»',
          actionLabel: 'Прослушать эфир',
          onAction: () => {
            if (global.AudioSys) global.AudioSys.playRadioStatic();
            this.showWhisper('КАССЕТА ОРЛОВА: «…пропуск от ворот "АЗС 24" в багажнике красного седана, берегись твари в броне…»', 5.5);
          }
        });
      }

      if (p.evidence.includes('sedan_pass')) {
        list.push({
          id: 'sedan_pass',
          title: 'Пропуск карантина «АЗС 24»',
          badge: 'УЛИКА',
          kind: 'ДОКУМЕНТ ВОДИТЕЛЯ',
          icon: ICON.clipboard,
          desc: 'Промокший спецпропуск сотрудника санитарного кордона с пометкой от руки: «Образец вырвался при перевозке на 41-м км. Пробило ограждение со стороны леса. Всем экипажам — перекрыть АЗС 24 и ждать зачистки.»'
        });
      }

      return list;
    },

    renderBackpack() {
      const p = global.Game && global.Game.player;
      const grid = document.getElementById('inv-grid');
      const insp = document.getElementById('inv-inspector');
      if (!p || !grid || !insp) return;

      const items = this._buildBackpackItems(p);
      let sel = items.find((it) => it.id === this.selectedItemId) || items[0];
      if (sel) this.selectedItemId = sel.id;

      grid.innerHTML = '';
      items.forEach((it) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'inv-tile' + (sel && it.id === sel.id ? ' is-selected' : '');
        btn.innerHTML =
          '<img class="inv-icon" src="' + it.icon + '" alt="" />' +
          '<span class="inv-badge">' + it.badge + '</span>' +
          '<span class="inv-name">' + it.title + '</span>';
        btn.addEventListener('click', () => {
          this.selectedItemId = it.id;
          this.renderBackpack();
        });
        grid.appendChild(btn);
      });

      if (sel) {
        insp.innerHTML =
          '<div class="insp-art-wrap"><img class="insp-art" src="' + sel.icon + '" alt="" /></div>' +
          '<div class="insp-kind">' + sel.kind + '</div>' +
          '<div class="insp-title">' + sel.title + '</div>' +
          '<p class="insp-desc">' + sel.desc + '</p>' +
          (sel.actionLabel ? '<button id="insp-act-btn" class="btn-primary insp-btn" type="button"' + (sel.disabledAction ? ' disabled' : '') + '>' + sel.actionLabel + '</button>' : '');
        const actBtn = document.getElementById('insp-act-btn');
        if (actBtn && sel.onAction && !sel.disabledAction) {
          actBtn.addEventListener('click', sel.onAction);
        }
      }
    },

    update(dt, game) {
      const p = game.player;
      const wd = global.WorldData;
      if (!p || !wd) return;
      const els = this._els || {};
      const prev = this._prev || (this._prev = {});

      if (this._whisperTimer > 0) {
        this._whisperTimer -= dt;
        if (this._whisperTimer <= 0 && els.whisper) {
          els.whisper.classList.add('hidden');
        }
      }

      // Dirty-checked HUD updates -> ZERO DOM writes & ZERO layout invalidations during steady gameplay!
      if (els.zTag) {
        const zTxt = wd.sceneId === 'highway_41'
          ? (p.x < wd.panelW ? 'ШОССЕ 41 • ПАТРУЛЬ 4-12' : 'ШОССЕ 41 • ПРОЛОМ И ПОДХОД К «АЗС 24»')
          : (wd.sceneName || 'СЕКТОР');
        if (prev.zTxt !== zTxt) { prev.zTxt = zTxt; els.zTag.textContent = zTxt; }
        const isSafe = !!wd.isSafeRoom;
        if (prev.isSafe !== isSafe) { prev.isSafe = isSafe; els.zTag.classList.toggle('is-safe', isSafe); }
      }

      if (els.stEl) {
        const hid = !wd.isPlayerInCover(p);
        if (prev.stHid !== hid) { prev.stHid = hid; els.stEl.classList.toggle('hidden', hid); }
      }

      const hpPct = Math.max(0, Math.min(100, (p.hp / p.maxHp) * 100)).toFixed(1) + '%';
      if (els.hpFill && prev.hpPct !== hpPct) { prev.hpPct = hpPct; els.hpFill.style.width = hpPct; }
      const hpInt = String(Math.ceil(p.hp));
      if (els.hpVal && prev.hpInt !== hpInt) { prev.hpInt = hpInt; els.hpVal.textContent = hpInt; }

      const smPct = Math.max(0, Math.min(100, (p.stamina / p.maxStamina) * 100)).toFixed(1) + '%';
      if (els.smFill && prev.smPct !== smPct) { prev.smPct = smPct; els.smFill.style.width = smPct; }

      const wTxt = p.reloading ? 'ПЕРЕЗАРЯДКА...' : 'ТАБЕЛЬНЫЙ 9ММ';
      if (els.wName && prev.wTxt !== wTxt) { prev.wTxt = wTxt; els.wName.textContent = wTxt; }
      const magN = p.mag.pistol || 0;
      if (els.aMag && prev.magN !== magN) { prev.magN = magN; els.aMag.textContent = String(magN); }
      const resN = p.reserve.pistol || 0;
      if (els.aRes && prev.resN !== resN) { prev.resN = resN; els.aRes.textContent = String(resN); }
      const isLow = magN <= 2;
      if (els.aWrap && prev.isLow !== isLow) { prev.isLow = isLow; els.aWrap.classList.toggle('is-low', isLow); }

      const flOn = !!p.flashlightOn;
      if (els.qFl && prev.flOn !== flOn) { prev.flOn = flOn; els.qFl.classList.toggle('is-on', flOn); }
      const medN = p.medkits || 0;
      if (prev.medN !== medN) {
        prev.medN = medN;
        if (els.qMed) els.qMed.classList.toggle('is-empty', medN <= 0);
        if (els.qMedV) els.qMedV.textContent = '×' + medN;
      }

      // Sync mobile touch button states only when changed
      const cr = !!p.crouching;
      if (els.tcCrouch && prev.cr !== cr) { prev.cr = cr; els.tcCrouch.classList.toggle('is-active', cr); }
      if (els.tcInt) {
        const it = game.activeInteract;
        const intTxt = it ? (it.shortLabel || 'ОСМОТР').toUpperCase() : 'ОСМОТР';
        const intRdy = !!it;
        if (prev.intRdy !== intRdy) { prev.intRdy = intRdy; els.tcInt.classList.toggle('is-ready', intRdy); }
        if (prev.intTxt !== intTxt) { prev.intTxt = intTxt; els.tcInt.textContent = intTxt; }
      }
      if (els.tcRel) {
        const needRel = !p.reloading && magN < (p.magCap.pistol || 8) && resN > 0;
        if (prev.needRel !== needRel) { prev.needRel = needRel; els.tcRel.classList.toggle('is-active', needRel); }
      }
    },

    // Razor-clean minimal aiming crosshair (pixel-snapped, zero fuzzy blur!)
    renderCrosshair(oc, game) {
      if (!game.running || game.ended || this.isModalOpen()) return;
      const inp = global.InputSys;
      const p = game.player;
      if (!inp || !p || inp.isTouch) return;

      const x = Math.round(inp.mouseScreenX) + 0.5;
      const y = Math.round(inp.mouseScreenY) + 0.5;
      const gap = Math.round(Math.max(4, Math.min(26, p.reticleSpread || 8)));
      const len = 7;

      let onHead = false;
      const wx = x + game.cameraX;
      const wy = y + (game.cameraY || 0);
      const zs = global.ZombieSys ? global.ZombieSys.zombies : [];
      for (let i = 0; i < zs.length; i++) {
        const z = zs[i];
        if (z.dead || !z._hitboxes) continue;
        const h = z._hitboxes.head;
        if (Math.hypot(wx - h.x, wy - h.y) <= h.r + 3) { onHead = true; break; }
      }

      oc.save();
      oc.strokeStyle = onHead ? '#dc2626' : 'rgba(241, 245, 249, 0.85)';
      oc.lineWidth = onHead ? 1.8 : 1.35;
      oc.beginPath();
      oc.moveTo(x - gap - len, y); oc.lineTo(x - gap, y);
      oc.moveTo(x + gap, y); oc.lineTo(x + gap + len, y);
      oc.moveTo(x, y - gap - len); oc.lineTo(x, y - gap);
      oc.moveTo(x, y + gap); oc.lineTo(x, y + gap + len);
      oc.stroke();

      oc.fillStyle = onHead ? '#dc2626' : '#f8fafc';
      oc.beginPath(); oc.arc(x, y, onHead ? 2.1 : 1.4, 0, Math.PI * 2); oc.fill();
      oc.restore();
    },

    showDebrief(victory, game) {
      const m = document.getElementById('modal-debrief');
      if (!m) return;
      const wd = global.WorldData;
      const p = game.player;
      document.getElementById('debrief-title').textContent = victory
        ? 'УЧАСТОК ПРОЙДЕН • ВПЕРЕДИ «АЗС 24»'
        : 'СВЯЗЬ С ПАТРУЛЁМ 4-12 ПРЕРВАНА';
      document.getElementById('debrief-sub').textContent = victory
        ? 'Ты прорвался через кордон к «АЗС 24», собрав улики по следу напарника. Ночной лес за ограждением всё ещё шевелится — впереди заправка.'
        : 'В темноте на Шоссе 41 каждая пуля и каждый луч фонаря имеют цену. Используй укрытия и целься в голову.';
      document.getElementById('stat-kills').textContent = String(game.kills || 0);
      const sec = Math.round(game.elapsed || 0);
      document.getElementById('stat-time').textContent = Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0');
      document.getElementById('stat-evidence').textContent = (p ? p.evidence.length : 0) + ' / 3';
      m.classList.remove('hidden');
      this._syncCursor();
    }
  };

  global.HudSys = HudSys;
})(window);
