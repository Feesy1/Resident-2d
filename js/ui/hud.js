(function (global) {
  'use strict';

  // ============================================================================
  // MINIMAL SURVIVAL HUD, DYNAMIC AIM RETICLE & REAL BACKPACK INVENTORY
  // ============================================================================

  const ZONE_NAMES = [
    'ШОССЕ 41 • ВЫЗОВ 911',
    'СОСНОВЫЙ УЧАСТОК',
    'АЗС 24 • ЗАПРАВКА',
    'МОТЕЛЬ «ТИХАЯ ГАВАНЬ»',
    'ТУМАННАЯ ОКРАИНА',
    'БЛОКПОСТ КПП-7'
  ];

  const HudSys = {
    backpackOpen: false,
    breakerOpen: false,
    _whisperTimer: 0,

    init() {
      const bind = (id, fn) => { const el = document.getElementById(id); if (el) el.addEventListener('click', fn); };
      bind('btn-start-game', () => global.Game && global.Game.startNew());
      bind('btn-retry', () => global.Game && global.Game.startNew());
      bind('btn-open-bag', () => this.toggleBackpack());
      bind('btn-close-bag', () => this.closeModals());
      bind('btn-close-breaker', () => this.closeModals());
      bind('btn-mute', () => {
        if (!global.AudioSys) return;
        global.AudioSys.setMuted(!global.AudioSys.muted);
        const b = document.getElementById('btn-mute');
        if (b) b.textContent = global.AudioSys.muted ? 'ЗВУК: ВЫКЛ' : 'ЗВУК: ВКЛ';
      });
      bind('qs-flashlight', () => {
        const p = global.Game && global.Game.player;
        if (p) { p.flashlightOn = !p.flashlightOn; if (global.AudioSys) global.AudioSys.playFlashlight(); }
      });
      bind('qs-medkit', () => global.Game && global.Game.player && global.PlayerSys.useMedkit(global.Game.player));
      bind('qs-shell', () => global.Game && global.Game.player && global.PlayerSys.throwDecoy(global.Game.player, global.WorldData));
      bind('qs-bag', () => this.toggleBackpack());

      for (let i = 0; i < 3; i++) {
        bind('breaker-sw-' + i, () => global.Game && global.Game.toggleBreaker(i));
      }
    },

    showWhisper(text, dur) {
      const el = document.getElementById('whisper-bar');
      if (!el) return;
      el.textContent = text;
      el.classList.remove('hidden');
      this._whisperTimer = dur || 4.0;
    },

    toggleBackpack() {
      const game = global.Game;
      if (!game || !game.running || game.ended) return;
      if (this.breakerOpen) this.closeModals();
      this.backpackOpen = !this.backpackOpen;
      const m = document.getElementById('modal-backpack');
      if (m) m.classList.toggle('hidden', !this.backpackOpen);
      if (this.backpackOpen) this.renderBackpack();
      this._syncCursor();
    },

    openBreaker() {
      this.backpackOpen = false;
      this.breakerOpen = true;
      const mb = document.getElementById('modal-backpack');
      if (mb) mb.classList.add('hidden');
      const m = document.getElementById('modal-breaker');
      if (m) m.classList.remove('hidden');
      this.renderBreaker();
      this._syncCursor();
    },

    closeModals() {
      this.backpackOpen = false;
      this.breakerOpen = false;
      const mb = document.getElementById('modal-backpack');
      const mk = document.getElementById('modal-breaker');
      if (mb) mb.classList.add('hidden');
      if (mk) mk.classList.add('hidden');
      this._syncCursor();
    },

    isModalOpen() {
      return this.backpackOpen || this.breakerOpen;
    },

    _syncCursor() {
      const root = document.getElementById('game-root');
      const game = global.Game;
      if (!root || !game) return;
      const showReticle = game.running && !game.ended && !this.isModalOpen();
      root.classList.toggle('playing', showReticle);
    },

    renderBreaker() {
      const wd = global.WorldData;
      const v = (wd.breakerSwitches[0] ? 80 : 0) + (wd.breakerSwitches[1] ? 60 : 0) + (wd.breakerSwitches[2] ? 140 : 0);
      const el = document.getElementById('breaker-volts');
      if (el) {
        el.textContent = v + ' V / 220 V';
        el.classList.toggle('ok', v === 220);
        el.classList.toggle('over', v > 220);
      }
      for (let i = 0; i < 3; i++) {
        const b = document.getElementById('breaker-sw-' + i);
        if (b) b.classList.toggle('is-on', !!wd.breakerSwitches[i]);
      }
    },

    renderBackpack() {
      const p = global.Game && global.Game.player;
      const grid = document.getElementById('inv-grid');
      if (!p || !grid) return;

      const items = [
        {
          title: 'Табельный 9мм',
          sub: 'В обойме: ' + p.mag.pistol + ' • Запас: ' + p.reserve.pistol,
          active: p.activeWeapon === 'pistol',
          onClick: () => { global.PlayerSys.selectWeapon(p, 'pistol'); this.renderBackpack(); }
        }
      ];
      if (p.ownedWeapons.includes('doublebarrel')) {
        items.push({
          title: 'Двустволка 12к',
          sub: 'В стволах: ' + p.mag.doublebarrel + ' • Запас: ' + p.reserve.doublebarrel,
          active: p.activeWeapon === 'doublebarrel',
          onClick: () => { global.PlayerSys.selectWeapon(p, 'doublebarrel'); this.renderBackpack(); }
        });
      }
      if (p.hasSilencer) {
        items.push({
          title: p.silencerAttached ? 'Глушитель [НАДЕТ]' : 'Глушитель [СНЯТ]',
          sub: 'Кликни чтобы снять/надеть на 9мм',
          active: p.silencerAttached,
          onClick: () => {
            p.silencerAttached = !p.silencerAttached;
            if (global.AudioSys) global.AudioSys.playPickup();
            this.renderBackpack();
          }
        });
      }
      if (p.hasCrowbar) {
        items.push({ title: 'Тяжёлый лом', sub: 'Удар [V / ПКМ], взлом дверей и багажников', active: true });
      }
      if (p.medkits > 0) {
        items.push({
          title: 'Аптечка ×' + p.medkits,
          sub: 'Кликни или [H]: +55 ОЗ',
          onClick: () => { global.PlayerSys.useMedkit(p); this.renderBackpack(); }
        });
      }
      items.push({ title: 'Пустые гильзы ×' + p.shells, sub: 'Бросок [G] для отвлечения заражённых' });
      if (p.hasKeycard) {
        items.push({ title: 'Ключ-карта КПП-7', sub: 'Доступ к терминалу стальной решётки', active: true });
      }
      if (p.trophies.includes('incasso_case')) items.push({ title: 'Кейс инкассатора', sub: 'Редкая улика из разбитого седана', active: true });
      if (p.trophies.includes('cdc_drive')) items.push({ title: 'Флешка ЦКЗ', sub: 'Секретные данные вспышки из АЗС', active: true });
      if (p.trophies.includes('volkov_blueprint')) items.push({ title: 'Папка сержанта Волкова', sub: 'Протокол эвакуации КПП-7', active: true });

      grid.innerHTML = '';
      items.forEach((it) => {
        const div = document.createElement('div');
        div.className = 'inv-slot' + (it.onClick ? ' is-actionable' : '') + (it.active ? ' is-active' : '');
        div.innerHTML = '<div class="inv-title">' + it.title + '</div><div class="inv-sub">' + it.sub + '</div>';
        if (it.onClick) div.addEventListener('click', it.onClick);
        grid.appendChild(div);
      });
    },

    update(dt, game) {
      const p = game.player;
      const wd = global.WorldData;
      if (!p || !wd) return;

      if (this._whisperTimer > 0) {
        this._whisperTimer -= dt;
        if (this._whisperTimer <= 0) {
          const el = document.getElementById('whisper-bar');
          if (el) el.classList.add('hidden');
        }
      }

      // Zone name
      const zTag = document.getElementById('zone-tag');
      if (zTag) {
        if (wd.scene === 'int_gas') zTag.textContent = p.x > wd.ix(0.985) ? 'АЗС 24 • ПОДСОБКА' : 'АЗС 24 • ЗАЛ';
        else if (wd.scene === 'int_motel') zTag.textContent = 'МОТЕЛЬ • НОМЕР 204';
        else {
          const zi = Math.max(0, Math.min(5, Math.floor(p.x / wd.panelW)));
          zTag.textContent = ZONE_NAMES[zi] + (p.floor === 1 ? ' • 2 ЭТАЖ' : '');
        }
      }

      const stEl = document.getElementById('stealth-pill');
      if (stEl) stEl.classList.toggle('hidden', !wd.isPlayerInCover(p));

      // Vitals
      const hpFill = document.getElementById('bar-hp');
      const hpVal = document.getElementById('val-hp');
      if (hpFill) hpFill.style.width = Math.max(0, Math.min(100, (p.hp / p.maxHp) * 100)).toFixed(1) + '%';
      if (hpVal) hpVal.textContent = Math.ceil(p.hp);

      const arRow = document.getElementById('row-armor');
      const arFill = document.getElementById('bar-armor');
      const arVal = document.getElementById('val-armor');
      if (arRow) arRow.classList.toggle('hidden', p.armor <= 0);
      if (arFill) arFill.style.width = Math.max(0, Math.min(100, (p.armor / p.maxArmor) * 100)).toFixed(1) + '%';
      if (arVal) arVal.textContent = Math.ceil(p.armor);

      const smFill = document.getElementById('bar-stamina');
      if (smFill) smFill.style.width = Math.max(0, Math.min(100, (p.stamina / p.maxStamina) * 100)).toFixed(1) + '%';

      // Weapon readout
      const wid = p.activeWeapon;
      const wName = document.getElementById('weapon-name');
      const aMag = document.getElementById('ammo-mag');
      const aRes = document.getElementById('ammo-res');
      const aWrap = document.getElementById('ammo-readout');
      if (wName) wName.textContent = p.reloading ? 'ПЕРЕЗАРЯДКА...' : (wid === 'doublebarrel' ? 'ДВУСТВОЛКА 12К' : 'ТАБЕЛЬНЫЙ 9ММ');
      if (aMag) aMag.textContent = String(p.mag[wid] || 0);
      if (aRes) aRes.textContent = String(p.reserve[wid] || 0);
      if (aWrap) aWrap.classList.toggle('is-low', (p.mag[wid] || 0) <= 2);

      const tSil = document.getElementById('tag-silencer');
      const tCrow = document.getElementById('tag-crowbar');
      const tKey = document.getElementById('tag-keycard');
      if (tSil) { tSil.classList.toggle('hidden', !p.hasSilencer); tSil.classList.toggle('is-on', p.silencerAttached); }
      if (tCrow) tCrow.classList.toggle('hidden', !p.hasCrowbar);
      if (tKey) tKey.classList.toggle('hidden', !p.hasKeycard);

      // Quick slots
      const qFl = document.getElementById('qs-flashlight');
      if (qFl) qFl.classList.toggle('is-on', p.flashlightOn);
      const qMed = document.getElementById('qs-medkit');
      const qMedV = document.getElementById('qs-medkit-val');
      if (qMed) qMed.classList.toggle('is-empty', p.medkits <= 0);
      if (qMedV) qMedV.textContent = '×' + p.medkits;
      const qSh = document.getElementById('qs-shell');
      const qShV = document.getElementById('qs-shell-val');
      if (qSh) qSh.classList.toggle('is-empty', p.shells <= 0);
      if (qShV) qShV.textContent = '×' + p.shells;
    },

    // Draw crisp custom dynamic aiming crosshair directly on #fx-canvas!
    renderCrosshair(oc, game) {
      if (!game.running || game.ended || this.isModalOpen()) return;
      const inp = global.InputSys;
      const p = game.player;
      if (!inp || !p) return;

      const x = inp.mouseScreenX;
      const y = inp.mouseScreenY;
      const gap = Math.max(4, Math.min(28, p.reticleSpread || 8));
      const len = 7;

      // Subtle red tint when hovering directly over a zombie's live FK HEAD hitbox!
      let onHead = false;
      const wx = x + game.cameraX;
      const zs = global.ZombieSys ? global.ZombieSys.zombies : [];
      for (let i = 0; i < zs.length; i++) {
        const z = zs[i];
        if (z.dead || z.scene !== global.WorldData.scene || !z._hitboxes) continue;
        const h = z._hitboxes.head;
        if (Math.hypot(wx - h.x, y - h.y) <= h.r + 3) { onHead = true; break; }
      }

      oc.save();
      oc.strokeStyle = onHead ? '#ef4444' : 'rgba(241, 245, 249, 0.88)';
      oc.lineWidth = onHead ? 2.0 : 1.5;
      oc.beginPath();
      oc.moveTo(x - gap - len, y); oc.lineTo(x - gap, y);
      oc.moveTo(x + gap, y); oc.lineTo(x + gap + len, y);
      oc.moveTo(x, y - gap - len); oc.lineTo(x, y - gap);
      oc.moveTo(x, y + gap); oc.lineTo(x, y + gap + len);
      oc.stroke();

      oc.fillStyle = onHead ? '#ef4444' : '#f8fafc';
      oc.beginPath(); oc.arc(x, y, onHead ? 2.4 : 1.6, 0, Math.PI * 2); oc.fill();

      // Reload progress ring around cursor!
      if (p.reloading) {
        const prog = 1 - p.reloadTimer / Math.max(0.1, p.reloadTotal);
        oc.strokeStyle = '#facc15';
        oc.lineWidth = 2.2;
        oc.beginPath();
        oc.arc(x, y, gap + 10, -Math.PI * 0.5, -Math.PI * 0.5 + prog * Math.PI * 2);
        oc.stroke();
      }
      oc.restore();
    },

    showDebrief(victory, game) {
      const m = document.getElementById('modal-debrief');
      if (!m) return;
      document.getElementById('debrief-title').textContent = victory ? 'ЭВАКУАЦИЯ ЗАВЕРШЕНА' : 'ВЫ ПОГИБЛИ НА СМЕНЕ';
      document.getElementById('debrief-sub').textContent = victory
        ? 'Офицер Алекс прорвался через КПП-7. Собранные улики и данные доставлены командованию.'
        : 'Связь с патрулём 911 прервана. Попробуй действовать тише и беречь патроны для выстрелов в голову.';
      document.getElementById('stat-kills').textContent = String(game.kills || 0);
      const sec = Math.round(game.elapsed || 0);
      document.getElementById('stat-time').textContent = Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0');
      document.getElementById('stat-evidence').textContent = (game.player ? game.player.trophies.length : 0) + ' / 3';
      m.classList.remove('hidden');
      this._syncCursor();
    }
  };

  global.HudSys = HudSys;
})(window);
