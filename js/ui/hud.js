(function (global) {
  'use strict';

  // ============================================================================
  // MINIMALIST SURVIVAL-HORROR HUD, NATIVE DOM WORLD PROMPTS & CONTEXTUAL RETICLE
  // - Razor-sharp native vector DOM [E] prompt & whisper-thin hairline progress bar
  //   (ZERO 720p Canvas text blur! ZERO spinning % circle!)
  // - Contextual crosshair: quiet subtle dot while exploring unarmed -> sharp
  //   precision reticle ONLY when aiming (RMB) or weapon drawn!
  // - Concise dark obsidian-slate Evidence dossiers (RE2 / Alan Wake 2 style)
  // ============================================================================

  const ICON = {
    pistol:      './assets/slice/icon_pistol.webp?v=s26',
    shotgun:     './assets/slice/icon_shotgun.webp?v=s26',
    ammo:        './assets/slice/icon_ammo.webp?v=s26',
    shells:      './assets/slice/icon_shells.webp?v=s26',
    medkit:      './assets/slice/icon_medkit.webp?v=s26',
    flashlight:  './assets/slice/icon_flashlight.webp?v=s26',
    flare:       './assets/slice/icon_flare.webp?v=s26',
    boltcutters: './assets/slice/icon_boltcutters.webp?v=s26',
    clipboard:   './assets/slice/icon_clipboard.webp?v=s26',
    radio_tape:  './assets/slice/icon_radio_tape.webp?v=s26'
  };

  // Tight, punchy 2-line dossiers — readable at a glance, zero wall of text!
  const EVIDENCE_DB = {
    dispatch_clipboard: {
      title: 'Сводка вызова 911',
      kind: 'ДОКУМЕНТ • 02:04',
      icon: ICON.clipboard,
      desc: 'Тревожная кнопка на «АЗС 24», следом — ДТП в 200 м южнее. Напарник Орлов выдвинулся вперёд и пропал со связи.'
    },
    sedan_pass: {
      title: 'Пропуск карантина «АЗС 24»',
      kind: 'КЛЮЧ-КАРТА • КОРДОН',
      icon: ICON.clipboard,
      desc: 'Служебный пропуск санитарного кордона с пометкой: «Ограждение прорвано со стороны леса, ворота заблокированы». Открывает калитку к «АЗС 24».'
    },
    partner_radio: {
      title: 'Диктофон Орлова (Борт 4-12)',
      kind: 'АУДИОЗАПИСЬ',
      icon: ICON.radio_tape,
      desc: '«Машину зажали у заправки. В магазине прячется девушка, а в подсобке лежат дробовик и кусачки. Я пробиваюсь к участку.»'
    },
    azs_shift_log: {
      title: 'Журнал смены «АЗС 24»',
      kind: 'ЗАПИСЬ • 01:48',
      icon: ICON.clipboard,
      desc: '«Фура ушла в кювет и перекрыла трассу. Охранник запер дробовик и кусачки в подсобке за дверью "СКЛАД", но сам не вернулся.»'
    },
    azs_boltcutters: {
      title: 'Тяжёлые кусачки',
      kind: 'ИНСТРУМЕНТ',
      icon: ICON.boltcutters,
      desc: 'Стальные кусачки. Перекусывают цепь на решётке к будке КПП-41 и на боковом проходе за завалом.'
    },
    doublebarrel: {
      title: 'Помповый дробовик 12К',
      kind: 'ОРУЖИЕ • [2]',
      icon: ICON.shotgun,
      desc: 'Высокая убойная сила вблизи и пробитие бронежилетов. Переключение: [1] / [2] или колесо мыши.'
    }
  };

  const HudSys = {
    backpackOpen: false,
    pauseOpen: false,
    evidenceOpen: false,
    _activeEvId: null,
    selectedItemId: 'pistol',
    _whisperTimer: 0,

    init() {
      const bind = (id, fn) => { const el = document.getElementById(id); if (el) el.addEventListener('click', fn); };
      bind('btn-start-game', () => global.Game && global.Game.startNew());
      bind('btn-continue-game', () => global.Game && global.Game.continueFromSave());
      bind('btn-retry', () => global.Game && global.Game.startNew());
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
      bind('qs-flare', () => global.Game && global.Game.player && global.PlayerSys.throwFlare && global.PlayerSys.throwFlare(global.Game.player, global.Game));
      bind('qs-medkit', () => global.Game && global.Game.player && global.PlayerSys.useMedkit(global.Game.player));
      bind('qs-bag', () => this.toggleBackpack());
      bind('hud-weapon-box', () => global.Game && global.Game.player && global.PlayerSys.cycleWeapon && global.PlayerSys.cycleWeapon(global.Game.player));
      bind('ev-btn-close', () => this.closeEvidenceCard());

      this._els = {
        whisper: document.getElementById('whisper-bar'),
        zTag: document.getElementById('zone-tag'),
        stEl: document.getElementById('stealth-pill'),
        hpFill: document.getElementById('bar-hp'),
        hpVal: document.getElementById('val-hp'),
        smFill: document.getElementById('bar-stamina'),
        wName: document.getElementById('weapon-name'),
        wSwap: document.getElementById('weapon-swap-hint'),
        aMag: document.getElementById('ammo-mag'),
        aRes: document.getElementById('ammo-res'),
        aWrap: document.getElementById('ammo-readout'),
        qFl: document.getElementById('qs-flashlight'),
        qFlare: document.getElementById('qs-flare'),
        qFlareV: document.getElementById('qs-flare-val'),
        qMed: document.getElementById('qs-medkit'),
        qMedV: document.getElementById('qs-medkit-val'),
        tcCrouch: document.getElementById('tc-crouch'),
        tcFlare: document.getElementById('tc-flare'),
        tcWeapon: document.getElementById('tc-weapon'),
        tcInt: document.getElementById('tc-interact'),
        tcRel: document.getElementById('tc-reload'),
        wp: document.getElementById('world-prompt'),
        wpTxt: document.getElementById('world-prompt-text'),
        wab: document.getElementById('world-action-bar'),
        wabLabel: document.getElementById('world-action-label'),
        wabFill: document.getElementById('world-action-fill')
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
      this._whisperTimer = dur || 4.2;
    },

    toggleBackpack() {
      const game = global.Game;
      if (!game || !game.running || game.ended || this.pauseOpen) return;
      this.backpackOpen = !this.backpackOpen;
      const m = document.getElementById('modal-backpack');
      if (m) m.classList.toggle('hidden', !this.backpackOpen);
      if (this.backpackOpen) this.renderBackpack();
      if (global.AudioSys && global.AudioSys.playUiClick) global.AudioSys.playUiClick();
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

    showEvidenceCard(itemId) {
      const spec = EVIDENCE_DB[itemId];
      const modal = document.getElementById('modal-evidence');
      if (!spec || !modal) return false;
      this.backpackOpen = false;
      this.pauseOpen = false;
      const mb = document.getElementById('modal-backpack');
      if (mb) mb.classList.add('hidden');
      const mp = document.getElementById('modal-pause');
      if (mp) mp.classList.add('hidden');

      this._activeEvId = itemId;
      this.evidenceOpen = true;
      const kindEl = document.getElementById('ev-kind');
      const artEl = document.getElementById('ev-art');
      const titleEl = document.getElementById('ev-title');
      const descEl = document.getElementById('ev-desc');
      if (kindEl) kindEl.textContent = spec.kind;
      if (artEl) artEl.src = spec.icon;
      if (titleEl) titleEl.textContent = spec.title;
      if (descEl) descEl.textContent = spec.desc;
      modal.classList.remove('hidden');
      if (global.AudioSys && global.AudioSys.playPickup) global.AudioSys.playPickup();
      this._syncCursor();
      return true;
    },

    closeEvidenceCard() {
      this.evidenceOpen = false;
      this._activeEvId = null;
      const modal = document.getElementById('modal-evidence');
      if (modal) modal.classList.add('hidden');
      if (global.AudioSys && global.AudioSys.playUiClick) global.AudioSys.playUiClick();
      this._syncCursor();
    },

    closeModals() {
      this.backpackOpen = false;
      this.pauseOpen = false;
      this.evidenceOpen = false;
      this._activeEvId = null;
      const mb = document.getElementById('modal-backpack');
      if (mb) mb.classList.add('hidden');
      const mp = document.getElementById('modal-pause');
      if (mp) mp.classList.add('hidden');
      const me = document.getElementById('modal-evidence');
      if (me) me.classList.add('hidden');
      this._syncCursor();
    },

    isModalOpen() {
      return this.backpackOpen || this.pauseOpen || this.evidenceOpen;
    },

    _syncCursor() {
      const root = document.getElementById('game-root');
      const game = global.Game;
      if (!root || !game) return;
      const inStory = !!(global.StoryDirector && global.StoryDirector.isBlocking());
      const activePlay = game.running && !game.ended && !inStory && !this.isModalOpen();
      root.classList.toggle('playing', activePlay);
      if (!activePlay) {
        root.classList.remove('is-armed', 'on-head');
      }
    },

    _buildBackpackItems(p) {
      const list = [
        {
          id: 'pistol',
          title: 'Табельный 9мм',
          badge: (p.activeWeapon === 'pistol' ? '★ ' : '') + (p.mag.pistol || 0) + ' / ' + (p.magCap.pistol || 8),
          kind: 'ОРУЖИЕ • [1]',
          icon: ICON.pistol,
          desc: 'Служебный пистолет 9×19 мм. Удерживай ПКМ для точного выстрела в голову.',
          actionLabel: p.activeWeapon !== 'pistol'
            ? 'Взять [1]'
            : ((p.mag.pistol < p.magCap.pistol && p.reserve.pistol > 0) ? 'Перезарядить' : null),
          onAction: () => {
            if (p.activeWeapon !== 'pistol') { global.PlayerSys.switchWeapon(p, 'pistol'); this.renderBackpack(); }
            else { global.PlayerSys.startReload(p); this.closeModals(); }
          }
        }
      ];

      if (Array.isArray(p.ownedWeapons) && p.ownedWeapons.includes('doublebarrel')) {
        list.push({
          id: 'doublebarrel',
          title: 'Дробовик 12К',
          badge: (p.activeWeapon === 'doublebarrel' ? '★ ' : '') + (p.mag.doublebarrel || 0) + ' / ' + (p.magCap.doublebarrel || 4),
          kind: 'ОРУЖИЕ • [2]',
          icon: ICON.shotgun,
          desc: EVIDENCE_DB.doublebarrel.desc,
          actionLabel: p.activeWeapon !== 'doublebarrel'
            ? 'Взять [2]'
            : (((p.mag.doublebarrel || 0) < (p.magCap.doublebarrel || 4) && (p.reserve.doublebarrel || 0) > 0) ? 'Зарядить' : null),
          onAction: () => {
            if (p.activeWeapon !== 'doublebarrel') { global.PlayerSys.switchWeapon(p, 'doublebarrel'); this.renderBackpack(); }
            else { global.PlayerSys.startReload(p); this.closeModals(); }
          }
        });
        list.push({
          id: 'shells',
          title: 'Картечь 12К',
          badge: '×' + (p.reserve.doublebarrel || 0),
          kind: 'БОЕПРИПАСЫ',
          icon: ICON.shells,
          desc: 'Редкие патроны 12-го калибра. Береги для бронированных целей.'
        });
      }

      list.push(
        {
          id: 'ammo',
          title: 'Патроны 9×19 мм',
          badge: '×' + (p.reserve.pistol || 0),
          kind: 'БОЕПРИПАСЫ',
          icon: ICON.ammo,
          desc: 'Запасные патроны 9мм. Звук выстрела слышен по всему участку.'
        },
        {
          id: 'flashlight',
          title: 'Тактический фонарь',
          badge: p.flashlightOn ? 'ВКЛ' : 'ВЫКЛ',
          kind: 'СНАРЯЖЕНИЕ • [F]',
          icon: ICON.flashlight,
          desc: 'Алюминиевый полицейский фонарь. Освещает темноту, но свет привлекает заражённых.',
          actionLabel: p.flashlightOn ? 'Выключить' : 'Включить',
          onAction: () => {
            p.flashlightOn = !p.flashlightOn;
            if (global.AudioSys) global.AudioSys.playFlashlight();
            this.renderBackpack();
          }
        }
      );

      if ((p.flares || 0) > 0) {
        list.push({
          id: 'flare',
          title: 'Дорожный фаер',
          badge: '×' + p.flares,
          kind: 'РАСХОДНИК • [G]',
          icon: ICON.flare,
          desc: 'Освещает темноту и отвлекает патрулирующих заражённых.',
          actionLabel: 'Бросить [G]',
          onAction: () => {
            this.closeModals();
            if (global.PlayerSys.throwFlare) global.PlayerSys.throwFlare(p, global.Game);
          }
        });
      }

      if (p.medkits > 0) {
        list.push({
          id: 'medkit',
          title: 'Полевая аптечка',
          badge: '×' + p.medkits,
          kind: 'МЕДИЦИНА • [H]',
          icon: ICON.medkit,
          desc: 'Восстанавливает +55 ОЗ. Перевязка занимает ~1.4 секунды.',
          actionLabel: p.hp < p.maxHp ? 'Использовать' : 'Здоровье в норме',
          disabledAction: p.hp >= p.maxHp,
          onAction: () => {
            if (global.PlayerSys.useMedkit(p)) this.renderBackpack();
          }
        });
      }

      if (Array.isArray(p.tools) && p.tools.includes('azs_boltcutters')) {
        list.push({
          id: 'azs_boltcutters',
          title: EVIDENCE_DB.azs_boltcutters.title,
          badge: 'ИНСТР.',
          kind: EVIDENCE_DB.azs_boltcutters.kind,
          icon: ICON.boltcutters,
          desc: EVIDENCE_DB.azs_boltcutters.desc
        });
      }

      const evKeys = ['dispatch_clipboard', 'sedan_pass', 'partner_radio', 'azs_shift_log'];
      for (let i = 0; i < evKeys.length; i++) {
        const k = evKeys[i];
        if (!p.evidence.includes(k)) continue;
        const spec = EVIDENCE_DB[k];
        if (!spec) continue;
        list.push({
          id: k,
          title: spec.title,
          badge: 'УЛИКА',
          kind: spec.kind,
          icon: spec.icon,
          desc: spec.desc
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
          if (global.AudioSys && global.AudioSys.playUiClick) global.AudioSys.playUiClick();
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

    // Razor-sharp native vector DOM positioning for [E] prompt & whisper-thin hairline action bar!
    updateWorldUi(game) {
      const els = this._els || {};
      const wd = global.WorldData;
      const p = game && game.player;
      const inp = global.InputSys;
      if (!els.wp || !els.wab || !wd) return;

      const inStory = !!(global.StoryDirector && global.StoryDirector.active);
      const inDoor = !!(global.SceneManager && global.SceneManager.isTransitioning());
      const canShow = !!(game && game.running && !game.ended && p && !inStory && !inDoor && !this.isModalOpen());
      const isTouch = !!(inp && inp.isTouch);
      const vw = game.viewW || 1280;
      const vh = game.viewH || 720;
      const camX = game.cameraX || 0;
      const camY = game.cameraY || 0;

      // 1. Hairline Action Progress Bar (replaces hated % circle!)
      const act = canShow ? p.actionTask : null;
      if (act) {
        const frac = Math.max(0, Math.min(1, act.t / Math.max(0.1, act.dur)));
        const sc = wd.getScaleAtY(p.y);
        const ax = (act.targetX !== undefined ? (p.x * 0.65 + act.targetX * 0.35) : p.x);
        const ay = p.y - (p.crouching ? 115 : 162) * sc;
        const pctX = Math.max(8, Math.min(92, ((ax - camX) / vw) * 100));
        const pctY = Math.max(10, Math.min(86, ((ay - camY) / vh) * 100));
        els.wab.classList.remove('hidden');
        els.wab.style.left = pctX.toFixed(2) + '%';
        els.wab.style.top = pctY.toFixed(2) + '%';
        if (els.wabLabel && this._prev.wabLbl !== act.label) {
          this._prev.wabLbl = act.label;
          els.wabLabel.textContent = act.label;
        }
        if (els.wabFill) els.wabFill.style.width = (frac * 100).toFixed(1) + '%';
        els.wp.classList.add('hidden');
        return;
      }
      els.wab.classList.add('hidden');

      // 2. Crisp Native Vector [E] Interaction Prompt
      const it = (canShow && !isTouch) ? game.activeInteract : null;
      if (it) {
        const ix = wd.getInteractableX(it);
        const iy = wd.getInteractableY(it);
        const sc = wd.getScaleAtY(iy);
        const py = iy + (it.pyOff !== undefined ? it.pyOff : (-136 * sc));
        const pctX = Math.max(11, Math.min(89, ((ix - camX) / vw) * 100));
        const pctY = Math.max(10, Math.min(82, ((py - camY) / vh) * 100));
        els.wp.classList.remove('hidden');
        els.wp.style.left = pctX.toFixed(2) + '%';
        els.wp.style.top = pctY.toFixed(2) + '%';
        if (els.wpTxt && this._prev.wpTxt !== it.label) {
          this._prev.wpTxt = it.label;
          els.wpTxt.textContent = it.label;
        }
      } else {
        els.wp.classList.add('hidden');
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

      if (els.zTag) {
        const zTxt = wd.sceneId === 'highway_41'
          ? (p.x < wd.panelW ? 'ШОССЕ 41 • ПАТРУЛЬ 4-12' : 'ШОССЕ 41 • КПП-41')
          : (wd.sceneName || 'СЕКТОР');
        if (prev.zTxt !== zTxt) { prev.zTxt = zTxt; els.zTag.textContent = zTxt; }
        const isSafe = !!wd.isSafeRoom;
        if (prev.isSafe !== isSafe) { prev.isSafe = isSafe; els.zTag.classList.toggle('is-safe', isSafe); }
      }

      if (els.stEl) {
        const inCov = wd.isPlayerInCover(p);
        let spotted = false;
        if (!wd.isSafeRoom && global.ZombieSys && Array.isArray(global.ZombieSys.zombies)) {
          const zs = global.ZombieSys.zombies;
          for (let i = 0; i < zs.length; i++) {
            const z = zs[i];
            if (!z.dead && (z.aiState === 'aggro' || z.aiState === 'roar') && Math.abs(z.x - p.x) < 580) {
              spotted = true; break;
            }
          }
        }
        const stMode = inCov ? (p.flashlightOn ? 'cover_lit' : 'cover') : (spotted ? 'alert' : 'none');
        if (prev.stMode !== stMode) {
          prev.stMode = stMode;
          els.stEl.classList.toggle('hidden', stMode === 'none');
          els.stEl.classList.toggle('is-alert', stMode === 'alert' || stMode === 'cover_lit');
          if (stMode === 'cover') els.stEl.textContent = 'СКРЫТ';
          else if (stMode === 'cover_lit') els.stEl.textContent = 'ФОНАРЬ ВЫДАЁТ';
          else if (stMode === 'alert') els.stEl.textContent = 'ОБНАРУЖЕН';
        }
      }

      const injured = (p.hp <= 35 && !game.ended);
      if (prev.injured !== injured && document.body) {
        prev.injured = injured;
        document.body.classList.toggle('is-injured', injured);
      }

      const hpPct = Math.max(0, Math.min(100, (p.hp / p.maxHp) * 100)).toFixed(1) + '%';
      if (els.hpFill && prev.hpPct !== hpPct) { prev.hpPct = hpPct; els.hpFill.style.width = hpPct; }
      const hpInt = String(Math.ceil(p.hp));
      if (els.hpVal && prev.hpInt !== hpInt) { prev.hpInt = hpInt; els.hpVal.textContent = hpInt; }

      const smPct = Math.max(0, Math.min(100, (p.stamina / p.maxStamina) * 100)).toFixed(1) + '%';
      if (els.smFill && prev.smPct !== smPct) { prev.smPct = smPct; els.smFill.style.width = smPct; }

      const wid = p.activeWeapon || 'pistol';
      const hasShotgun = !!(Array.isArray(p.ownedWeapons) && p.ownedWeapons.includes('doublebarrel'));
      const wLabel = wid === 'doublebarrel' ? 'ДРОБОВИК 12К' : 'ТАБЕЛЬНЫЙ 9ММ';
      const wTxt = p.reloading ? 'ПЕРЕЗАРЯДКА...' : wLabel;
      if (els.wName && prev.wTxt !== wTxt) { prev.wTxt = wTxt; els.wName.textContent = wTxt; }
      if (els.wSwap && prev.hasShotgun !== hasShotgun) {
        prev.hasShotgun = hasShotgun;
        els.wSwap.classList.toggle('hidden', !hasShotgun);
      }
      const magN = (p.mag && p.mag[wid]) || 0;
      const capN = (p.magCap && p.magCap[wid]) || (wid === 'doublebarrel' ? 4 : 8);
      if (els.aMag && prev.magN !== magN) { prev.magN = magN; els.aMag.textContent = String(magN); }
      const resN = (p.reserve && p.reserve[wid]) || 0;
      if (els.aRes && prev.resN !== resN) { prev.resN = resN; els.aRes.textContent = String(resN); }
      const isLow = magN <= (wid === 'doublebarrel' ? 1 : 2);
      if (els.aWrap && prev.isLow !== isLow) { prev.isLow = isLow; els.aWrap.classList.toggle('is-low', isLow); }

      const flOn = !!p.flashlightOn;
      if (els.qFl && prev.flOn !== flOn) { prev.flOn = flOn; els.qFl.classList.toggle('is-on', flOn); }
      const flareN = p.flares || 0;
      if (prev.flareN !== flareN) {
        prev.flareN = flareN;
        if (els.qFlare) els.qFlare.classList.toggle('is-empty', flareN <= 0);
        if (els.qFlareV) els.qFlareV.textContent = 'ФАЕР ×' + flareN;
        if (els.tcFlare) {
          els.tcFlare.classList.toggle('hidden', flareN <= 0);
          els.tcFlare.textContent = 'ФАЕР ×' + flareN;
        }
      }
      const medN = p.medkits || 0;
      if (prev.medN !== medN) {
        prev.medN = medN;
        if (els.qMed) els.qMed.classList.toggle('is-empty', medN <= 0);
        if (els.qMedV) els.qMedV.textContent = 'АПТ ×' + medN;
      }

      const cr = !!p.crouching;
      if (els.tcCrouch && prev.cr !== cr) { prev.cr = cr; els.tcCrouch.classList.toggle('is-active', cr); }
      if (els.tcWeapon) {
        const wKey = hasShotgun ? (wid === 'doublebarrel' ? '9ММ' : '12К') : '';
        if (prev.tcW !== wKey) {
          prev.tcW = wKey;
          els.tcWeapon.classList.toggle('hidden', !hasShotgun);
          if (wKey) els.tcWeapon.textContent = wKey;
        }
      }
      if (els.tcInt) {
        const it = game.activeInteract;
        const intTxt = it ? (it.shortLabel || 'ОСМОТР').toUpperCase() : 'ОСМОТР';
        const intRdy = !!it;
        if (prev.intRdy !== intRdy) { prev.intRdy = intRdy; els.tcInt.classList.toggle('is-ready', intRdy); }
        if (prev.intTxt !== intTxt) { prev.intTxt = intTxt; els.tcInt.textContent = intTxt; }
      }
      if (els.tcRel) {
        const needRel = !p.reloading && magN < capN && resN > 0;
        if (prev.needRel !== needRel) { prev.needRel = needRel; els.tcRel.classList.toggle('is-active', needRel); }
      }
    },

    // Contextual cursor: quiet minimal dot while walking calmly -> sharp thin crosshair ONLY when aiming or armed!
    renderCrosshair(oc, game) {
      const root = this._rootEl || (this._rootEl = document.getElementById('game-root'));
      if (!root) return;
      const inp = global.InputSys;
      const p = game.player;
      if (!this._prev) this._prev = {};

      if (!game.running || game.ended || this.isModalOpen() || !inp || !p || inp.isTouch) {
        if (this._prev.armed) { this._prev.armed = false; root.classList.remove('is-armed'); }
        if (this._prev.onHead) { this._prev.onHead = false; root.classList.remove('on-head'); }
        return;
      }

      const armed = !!(p.aiming || p.weaponReady);
      if (this._prev.armed !== armed) {
        this._prev.armed = armed;
        root.classList.toggle('is-armed', armed);
      }

      let onHead = false;
      if (armed) {
        const wx = inp.mouseScreenX + game.cameraX;
        const wy = inp.mouseScreenY + (game.cameraY || 0);
        const zs = global.ZombieSys ? global.ZombieSys.zombies : [];
        for (let i = 0; i < zs.length; i++) {
          const z = zs[i];
          if (z.dead || !z._hitboxes) continue;
          const h = z._hitboxes.head;
          if (Math.hypot(wx - h.x, wy - h.y) <= h.r + 3) { onHead = true; break; }
        }
      }
      if (this._prev.onHead !== onHead) {
        this._prev.onHead = onHead;
        root.classList.toggle('on-head', onHead);
      }
    },

    showDebrief(victory, game) {
      const m = document.getElementById('modal-debrief');
      if (!m) return;
      const t = document.getElementById('debrief-title');
      const s = document.getElementById('debrief-sub');
      const p = game.player;
      if (t) t.textContent = victory ? 'ПРОРЫВ ЗА «АЗС 24»' : 'СМЕНА ОБОРВАЛАСЬ';
      if (s) {
        const savedKira = !!(global.WorldData && global.WorldData.choices && global.WorldData.choices.saved_kira === 'saved');
        s.textContent = victory
          ? (savedKira
            ? 'Цепь срезана — путь в город открыт, а Кира в безопасности в будке КПП-41. Продолжение: Акт II — Полицейский участок.'
            : 'Цепь срезана — путь в город открыт. Впереди Полицейский участок, где должен ждать напарник Орлов.')
          : 'Заражённые взяли верх. Экономь патроны, используй укрытия [C] и нож [V] в ближнем бою.';
      }
      const k = document.getElementById('stat-kills');
      if (k) k.textContent = String(game.kills || 0);
      const sec = Math.floor(game.elapsed || 0);
      const tm = document.getElementById('stat-time');
      if (tm) tm.textContent = Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0');
      const ev = document.getElementById('stat-evidence');
      if (ev) ev.textContent = (p ? p.evidence.length : 0) + ' / 4';
      m.classList.remove('hidden');
      this._syncCursor();
    }
  };

  global.HudSys = HudSys;
})(window);
