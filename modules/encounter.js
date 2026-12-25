/* ============================================================
   ENCOUNTER.JS — Боевой трекер
   ============================================================ */

import {
  $, state, persist,
  escapeHtml, escapeAttr, cssEscape
} from './core.js';

import { showConfirm } from './dialogi.js';

/* ============================================================
   КОНСТАНТЫ
   ============================================================ */

const CONDITIONS = [
  'Бессознательный', 'Испуганный', 'Истощение', 'Невидимый',
  'Недееспособный', 'Оглохший', 'Окаменевший', 'Опрокинутый',
  'Опутанный', 'Ослеплённый', 'Отравленный', 'Очарованный',
  'Ошеломлённый', 'Парализованный', 'Схваченный'
];

const INCAPACITATED_CONDITIONS = [
  'Бессознательный', 'Недееспособный', 'Окаменевший',
  'Ошеломлённый', 'Парализованный'
];

/* ============================================================
   ВСПОМОГАТЕЛЬНЫЕ
   ============================================================ */

function isIncapacitated(c) {
  if (isDead(c)) return true;
  if (isUnconscious(c)) return true;
  if (isStable(c)) return true;
  return c.conditions && c.conditions.some(cond => INCAPACITATED_CONDITIONS.includes(cond));
}

function isDead(c) { return c.status === 'dead'; }
function isUnconscious(c) { return c.status === 'unconscious'; }
function isStable(c) { return c.status === 'stable'; }
function isNpc(c) { return !!(c && c.isNpc); }
function isPlayerCharacter(c) { return !c.isEnemy && !isNpc(c); }

const SHIELD_SVG = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M12 2 L20 5 V11 C20 16 16.5 20 12 22 C7.5 20 4 16 4 11 V5 Z"/></svg>';
const BLOOD_DROP_SVG = '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="M12 2 C12 2 5 10 5 15 A7 7 0 0 0 19 15 C19 10 12 2 12 2 Z"/></svg>';

let condPopupTargetId = null;

function closeCondPopup() {
  const popup = $('enc-cond-popup');
  if (popup) {
    popup.hidden = true;
    popup.innerHTML = '';
  }
  condPopupTargetId = null;
}

function openCondPopup(combatantId, anchor) {
  const popup = $('enc-cond-popup');
  if (!popup) return;
  const c = state.encounter.combatants.find(x => x.id === combatantId);
  if (!c) return;
  if (condPopupTargetId === combatantId && !popup.hidden) {
    closeCondPopup();
    return;
  }
  condPopupTargetId = combatantId;
  popup.innerHTML = CONDITIONS.map(cond =>
    `<button type="button" class="enc-cond-option" data-cond-option="${escapeAttr(cond)}">${escapeHtml(cond)}</button>`
  ).join('');
  popup.hidden = false;
  const rect = anchor.getBoundingClientRect();
  const popupWidth = popup.offsetWidth || 200;
  const popupHeight = popup.offsetHeight || 240;
  let left = rect.left;
  if (left + popupWidth > window.innerWidth - 8) {
    left = Math.max(8, window.innerWidth - popupWidth - 8);
  }
  let top = rect.bottom + 6;
  if (top + popupHeight > window.innerHeight - 8) {
    top = Math.max(8, rect.top - popupHeight - 6);
  }
  popup.style.left = left + 'px';
  popup.style.top = top + 'px';
}

function getActiveCombatant() {
  const enc = state.encounter;
  if (!enc.active) return null;
  const sorted = sortCombatants(enc.combatants);
  return sorted[enc.turnIndex] || null;
}

function isSurprised(c) {
  const enc = state.encounter;
  if (enc.round !== 1) return false;
  if (!enc.surpriseSide) return false;
  if (enc.surpriseSide === 'players' && c.isEnemy) return true;
  if (enc.surpriseSide === 'enemies' && !c.isEnemy) return true;
  return false;
}

function mustSkipTurn(c) {
  if (isDead(c)) return true;
  if (isSurprised(c)) return true;
  if (isUnconscious(c)) return false;
  if (isStable(c)) return true;
  return c.conditions && c.conditions.some(cond => INCAPACITATED_CONDITIONS.includes(cond));
}

function rollD20() {
  return Math.floor(Math.random() * 20) + 1;
}

function resetOldResources(c, currentRound) {
  if (!c.usedRound) c.usedRound = { action: 0, bonus: 0, reaction: 0 };
  if (c.usedRound.action < currentRound) c.action = false;
  if (c.usedRound.bonus < currentRound) c.bonus = false;
  if (c.usedRound.reaction < currentRound) c.reaction = false;
}

function getHpColorClass(c) {
  if (c.hp >= c.maxHp) return 'hp-full';
  if (c.hp > c.maxHp * 0.5) return 'hp-mid';
  return 'hp-low';
}

function ensureLogs() {
  if (!state.encounter.logs) state.encounter.logs = {};
}

function ensureHistory() {
  if (!Array.isArray(state.encounter.history)) state.encounter.history = [];
}

function addHistory(text) {
  ensureHistory();
  const history = state.encounter.history;
  history.push({ round: state.encounter.round || 1, text });
  if (history.length > 1000) history.shift();
}

function getLogEntry(id) {
  ensureLogs();
  if (!state.encounter.logs[id]) {
    state.encounter.logs[id] = { damage: 0, taken: 0, heal: 0, kills: 0 };
  }
  const entry = state.encounter.logs[id];
  if (typeof entry.damage !== 'number') entry.damage = 0;
  if (typeof entry.taken !== 'number') entry.taken = 0;
  if (typeof entry.heal !== 'number') entry.heal = 0;
  if (typeof entry.kills !== 'number') entry.kills = 0;
  return entry;
}

function ensureDeathSaves(c) {
  if (!c.deathSaves) c.deathSaves = { successes: 0, failures: 0 };
  if (typeof c.lastSaveRound !== 'number') c.lastSaveRound = 0;
}

/* ============================================================
   СОРТИРОВКА
   ============================================================ */

function sortByInitiative(arr) {
  return [...arr].sort((a, b) => {
    const oa = typeof a.orderIndex === 'number' ? a.orderIndex : 0;
    const ob = typeof b.orderIndex === 'number' ? b.orderIndex : 0;
    if (state.encounter.manualOrder) return oa - ob;
    const ia = a.initiative || 0;
    const ib = b.initiative || 0;
    if (ia !== ib) return ib - ia;
    return oa - ob;
  });
}

function sortCombatants(arr) {
  const enc = state.encounter;
  if (enc.manualOrder) return sortByInitiative(arr);
  const base = sortByInitiative(arr);
  if (enc.round !== 1 || !enc.surpriseSide) return base;

  const activeGroup = [];
  const surprisedGroup = [];
  base.forEach(c => {
    if (isSurprised(c)) surprisedGroup.push(c);
    else activeGroup.push(c);
  });
  return [...activeGroup, ...surprisedGroup];
}

/* ============================================================
   МИНИ-ДИАЛОГ: HP / THP
   ============================================================ */

function adjustMaxHp(combatant, delta, sourceLog = null, sourceName = '') {
  if (typeof combatant.baseMaxHp !== 'number') combatant.baseMaxHp = combatant.maxHp;
  const prefix = sourceName ? `${sourceName}: ` : '';
  if (delta > 0) {
    combatant.maxHp += delta;
    combatant.hp = Math.min(combatant.maxHp, combatant.hp + delta);
    if (sourceLog) sourceLog.heal += delta;
    addHistory(`${prefix}${combatant.name}: макс. ХП +${delta} (теперь ${combatant.maxHp})`);
  } else {
    const amount = -delta;
    const dec = Math.min(amount, combatant.maxHp - 1);
    combatant.maxHp -= dec;
    combatant.hp = Math.max(0, Math.min(combatant.hp - amount, combatant.maxHp));
    if (sourceLog) sourceLog.damage += dec;
    addHistory(`${prefix}${combatant.name}: макс. ХП −${dec} (теперь ${combatant.maxHp})`);
  }
}

function showHpDialog(combatant, onDone) {
  const enc = state.encounter;
  const active = getActiveCombatant();
  let sourceId = active ? active.id : null;
  const sourceParticipants = sortCombatants(enc.combatants);
  const overlay = document.createElement('div');
  overlay.className = 'dialog-overlay';
  overlay.innerHTML = `
    <div class="dialog enc-hp-dialog">
      <p>${escapeHtml(combatant.name)}<br>
        HP: ${combatant.hp}/${combatant.maxHp}${combatant.tempHp ? ` <span style="color:var(--accent);">THP: ${combatant.tempHp}</span>` : ''}
      </p>
      <div class="enc-hp-source-row">
        <button type="button" class="secondary small enc-source-btn" data-source-toggle>Источник</button>
        <span class="enc-source-current" data-source-current></span>
      </div>
      <div class="enc-source-panel" data-source-panel hidden>
        <div class="enc-source-title">Источник действия</div>
        <div class="enc-source-list">
          ${sourceParticipants.map(c => `
            <label class="enc-source-option">
              <input type="checkbox" data-source-option="${escapeAttr(c.id)}" ${c.id === sourceId ? 'checked' : ''}>
              <span class="enc-source-name ${c.isEnemy ? 'enc-target-enemy' : isNpc(c) ? 'enc-target-npc' : 'enc-target-player'}">${escapeHtml(c.name)}</span>
              <span class="enc-source-hp">HP ${c.hp}/${c.maxHp}</span>
            </label>`).join('')}
        </div>
      </div>
      <input type="number" id="hp-dialog-input" min="0" placeholder="Значение" style="margin-bottom: 16px;">
      <div class="dialog-actions" style="flex-wrap: wrap;">
        <button class="secondary" data-cancel>Отмена</button>
        <button class="danger" data-damage>Урон</button>
        <button class="success-btn" data-heal>Исцеление</button>
        <button class="warn" data-thp>Временные ХП</button>
        <button class="success-btn" data-max-up title="Увеличить максимальное и текущее ХП">↑ Макс. ХП</button>
        <button class="danger" data-max-down title="Уменьшить максимальное и текущее ХП">↓ Макс. ХП</button>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);
  const input = overlay.querySelector('#hp-dialog-input');
  const sourceBtn = overlay.querySelector('[data-source-toggle]');
  const sourceCurrent = overlay.querySelector('[data-source-current]');
  const sourcePanel = overlay.querySelector('[data-source-panel]');
  const sourceOptions = [...overlay.querySelectorAll('[data-source-option]')];

  const getSource = () => (sourceId ? enc.combatants.find(c => c.id === sourceId) || null : null);
  const updateSourceLabel = () => {
    const source = getSource();
    if (sourceCurrent) sourceCurrent.textContent = source ? source.name : 'не выбран';
  };
  updateSourceLabel();

  sourceBtn.addEventListener('click', () => {
    sourcePanel.hidden = !sourcePanel.hidden;
  });
  sourceOptions.forEach(cb => {
    cb.addEventListener('change', () => {
      if (!cb.checked) {
        sourceId = null;
        updateSourceLabel();
        return;
      }
      sourceId = cb.dataset.sourceOption;
      sourceOptions.forEach(other => { if (other !== cb) other.checked = false; });
      updateSourceLabel();
      input.focus();
    });
  });

  input.focus();
  const onKey = e => { if (e.key === 'Escape') close(); };
  const close = () => {
    document.removeEventListener('keydown', onKey);
    overlay.remove();
  };
  document.addEventListener('keydown', onKey);
  const readVal = () => {
    const val = parseInt(input.value, 10);
    return (!isNaN(val) && val > 0) ? val : null;
  };

  const getSourceLogData = () => {
    const source = getSource();
    return {
      source,
      sourceName: source ? source.name : '',
      sourceLog: source ? getLogEntry(source.id) : null
    };
  };

  overlay.querySelector('[data-cancel]').addEventListener('click', close);

  overlay.querySelector('[data-damage]').addEventListener('click', () => {
    const val = readVal();
    if (val === null) return;
    const { sourceName, sourceLog } = getSourceLogData();
    applyDamage(combatant, val, sourceLog);
    if (sourceName) addHistory(`${sourceName} наносит ${val} урона: ${combatant.name}`);
    else addHistory(`${combatant.name}: урон ${val}`);
    persist();
    close();
    onDone();
  });

  overlay.querySelector('[data-heal]').addEventListener('click', () => {
    const val = readVal();
    if (val === null) return;
    const { sourceName, sourceLog } = getSourceLogData();
    const healed = applyHeal(combatant, val, sourceLog);
    if (sourceName) addHistory(`${sourceName} исцеляет ${combatant.name} на ${healed}`);
    else addHistory(`${combatant.name}: исцеление ${healed}`);
    persist();
    close();
    onDone();
  });

  overlay.querySelector('[data-thp]').addEventListener('click', () => {
    const val = readVal();
    if (val === null) return;
    const { sourceName, sourceLog } = getSourceLogData();
    combatant.tempHp = val;
    if (sourceLog) sourceLog.heal += val;
    if (sourceName) addHistory(`${sourceName} исцеляет ${combatant.name} (временные ХП): +${val}`);
    else addHistory(`${combatant.name}: временные ХП ${val}`);
    persist();
    close();
    onDone();
  });

  overlay.querySelector('[data-max-up]').addEventListener('click', () => {
    const val = readVal();
    if (val === null) return;
    const { sourceName, sourceLog } = getSourceLogData();
    adjustMaxHp(combatant, val, sourceLog, sourceName);
    persist();
    close();
    onDone();
  });

  overlay.querySelector('[data-max-down]').addEventListener('click', () => {
    const val = readVal();
    if (val === null) return;
    const { sourceName, sourceLog } = getSourceLogData();
    adjustMaxHp(combatant, -val, sourceLog, sourceName);
    persist();
    close();
    onDone();
  });
}

/* ============================================================
   МИНИ-ДИАЛОГ: КД
   ============================================================ */

function showAcDialog(combatant, onDone) {
  const overlay = document.createElement('div');
  overlay.className = 'dialog-overlay';
  overlay.innerHTML = `
    <div class="dialog">
      <p>${escapeHtml(combatant.name)} — КД: <b id="ac-display">${combatant.ac}</b></p>
      <div style="display: flex; gap: 8px; justify-content: center; margin-bottom: 16px; flex-wrap: wrap;">
        <button class="danger" data-ac="-2">−2 КД</button>
        <button class="danger" data-ac="-1">−1 КД</button>
        <button class="success-btn" data-ac="+1">+1 КД</button>
        <button class="success-btn" data-ac="+2">+2 КД</button>
      </div>
      <div class="dialog-actions">
        <button class="secondary" data-cancel>Закрыть</button>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);
  const acDisplay = overlay.querySelector('#ac-display');
  const onKey = e => { if (e.key === 'Escape') close(); };
  const close = () => {
    document.removeEventListener('keydown', onKey);
    overlay.remove();
    onDone();
  };
  document.addEventListener('keydown', onKey);

  overlay.querySelector('[data-cancel]').addEventListener('click', close);

  overlay.querySelectorAll('[data-ac]').forEach(btn => {
    btn.addEventListener('click', () => {
      combatant.ac += parseInt(btn.dataset.ac, 10);
      addHistory(`${combatant.name}: КД изменён на ${combatant.ac}`);
      acDisplay.textContent = combatant.ac;
      persist();
    });
  });
}

/* ============================================================
   ЛОГИКА УРОНА / ИСЦЕЛЕНИЯ
   ============================================================ */

function applyDamage(target, val, sourceLog) {
  let dmg = val;

  if (target.tempHp > 0) {
    const absorbed = Math.min(target.tempHp, dmg);
    target.tempHp -= absorbed;
    dmg -= absorbed;
  }

  const damageToHp = dmg;
  const currentHp = target.hp;
  const maxHp = target.maxHp;
  const isPlayer = isPlayerCharacter(target);
  const isMassiveDeath = isPlayer && damageToHp >= currentHp + maxHp;
  const newHp = currentHp - damageToHp;

  if (newHp <= 0) {
    target.hp = 0;

    if (target.isEnemy || isNpc(target)) {
      if (target.status !== 'dead') {
        target.status = 'dead';
        if (sourceLog) sourceLog.kills += 1;
      }
    } else {
      if (isMassiveDeath) {
        target.status = 'dead';
        if (sourceLog) sourceLog.kills += 1;
      } else if (target.status === 'unconscious' || target.status === 'stable') {
        ensureDeathSaves(target);
        target.deathSaves.failures = Math.min(3, target.deathSaves.failures + 2);
        if (target.deathSaves.failures >= 3) {
          target.status = 'dead';
          if (sourceLog) sourceLog.kills += 1;
        }
      } else {
        target.status = 'unconscious';
        ensureDeathSaves(target);
      }
    }
  } else {
    target.hp = newHp;
  }

  if (isIncapacitated(target)) target.concentration = false;
  if (sourceLog) sourceLog.damage += val;
  if (val > 0) getLogEntry(target.id).taken += val;

  if (target.concentration && val > 0) {
    const dc = Math.max(10, Math.floor(val / 2));
    setTimeout(() => {
      const dlg = document.createElement('div');
      dlg.className = 'dialog-overlay';
      dlg.innerHTML = `
        <div class="dialog">
          <p><b>${escapeHtml(target.name)}</b> поддерживает концентрацию.</p>
          <p style="color: var(--warning); font-weight: 600;">Требуется проверка Телосложения СЛ ${dc}</p>
          <div class="dialog-actions"><button data-ok>Понятно</button></div>
        </div>
      `;
      document.body.appendChild(dlg);
      const closeDlg = () => { document.removeEventListener('keydown', onEsc); dlg.remove(); };
      const onEsc = e => { if (e.key === 'Escape') closeDlg(); };
      document.addEventListener('keydown', onEsc);
      dlg.querySelector('[data-ok]').addEventListener('click', closeDlg);
    }, 100);
  }
}

function applyHeal(target, val, sourceLog) {
  const wasUnconscious = isUnconscious(target) || isStable(target);
  const before = target.hp;
  target.hp = Math.min(target.maxHp, target.hp + val);
  const healed = target.hp - before;

  if (target.hp > 0) {
    if (wasUnconscious) {
      target.status = 'alive';
      target.deathSaves = { successes: 0, failures: 0 };
      target.lastSaveRound = 0;
      if (!Array.isArray(target.conditions)) target.conditions = [];
      if (!target.conditions.includes('Опрокинутый')) {
        target.conditions.push('Опрокинутый');
      }
    } else if (target.status === 'dead' && isPlayerCharacter(target)) {
      target.status = 'alive';
    }
  }

  if (sourceLog) sourceLog.heal += healed;
  return healed;
}

/* ============================================================
   ОТРИСОВКА
   ============================================================ */

export function renderEncounter() {
  const container = $('encounter-list');
  const roundEl = $('encounter-round');
  const nextBtn = $('btn-next-turn');
  const finishBtn = $('btn-finish-enc');
  const lockBtn = $('btn-enc-lock');
  if (!container) return;
  closeCondPopup();

  const enc = state.encounter;
  const locked = !!enc.positionsLocked;
  enc.combatants.forEach(c => {
    resetOldResources(c, enc.round);
  });

  if (nextBtn) {
    if (enc.finished) {
      nextBtn.textContent = 'Логи боя';
      nextBtn.className = 'warn';
    } else if (enc.active) {
      nextBtn.textContent = 'Следующий ход';
      nextBtn.className = 'warn';
    } else {
      nextBtn.textContent = 'Начать бой';
      nextBtn.className = 'warn';
    }
  }

  if (finishBtn) {
    finishBtn.textContent = 'Завершить';
    finishBtn.className = 'secondary small';
  }

  if (lockBtn) {
    lockBtn.textContent = locked ? '🔒' : '🔓';
    lockBtn.title = locked ? 'Порядок зафиксирован (нажмите, чтобы снять)' : 'Зафиксировать порядок';
    lockBtn.classList.toggle('locked', locked);
    lockBtn.setAttribute('aria-pressed', locked ? 'true' : 'false');
  }

  container.className = 'encounter-list' + (locked ? ' positions-locked' : '');

  if (!enc.combatants.length) {
    container.innerHTML = '<div class="empty">Нет участников боя</div>';
    if (roundEl) roundEl.textContent = 'Бой не начат';
    return;
  }

  if (roundEl) {
    roundEl.textContent = enc.active ? `Раунд №${enc.round}` : 'Бой не начат';
  }

  const sorted = sortCombatants(enc.combatants);
  const activeId = enc.active && sorted[enc.turnIndex] ? sorted[enc.turnIndex].id : null;

  container.innerHTML = '';
  sorted.forEach((c) => {
    const isActive = c.id === activeId;
    const dead = isDead(c);
    const unconscious = isUnconscious(c);
    const stable = isStable(c);
    const surprised = isSurprised(c);
    const hpClass = getHpColorClass(c);
    const lowHp = c.hp > 0 && c.hp <= c.maxHp * 0.5;
    const incap = isIncapacitated(c);
    const npc = isNpc(c);

    let rowClass = 'encounter-row';
    rowClass += c.isEnemy ? ' enemy' : (npc ? ' npc' : ' player');
    if (dead) rowClass += ' dead';
    if (surprised) rowClass += ' surprised';
    if (isActive) rowClass += ' active';

    let statusBadges = '';
    if (dead) statusBadges += `<span class="enc-status danger">Мертв</span>`;
    if (surprised) statusBadges += `<span class="enc-status muted">Неожиданность</span>`;
    if (unconscious) statusBadges += `<span class="enc-status danger">Без сознания</span>`;
    if (stable) statusBadges += `<span class="enc-status warning">Стабилизирован</span>`;

    let deathSavesHtml = '';
    if (unconscious && isPlayerCharacter(c)) {
      ensureDeathSaves(c);
      const canAdd = c.lastSaveRound !== enc.round;
      const btnStyle = canAdd ? '' : 'disabled style="opacity:0.4; cursor:not-allowed;"';
      deathSavesHtml = `
        <div class="death-saves">
          <div class="death-save-row">
            <span class="death-save-label success-label">Успехи</span>
            <div class="death-save-cells">${[0,1,2].map(i => `<span class="death-cell ${i < c.deathSaves.successes ? 'filled success' : ''}"></span>`).join('')}</div>
            <button class="small success-btn" data-save="${c.id}" data-save-type="success" data-save-amount="1" ${btnStyle}>+1</button>
            <button class="small success-btn" data-save="${c.id}" data-save-type="success" data-save-amount="2" ${btnStyle}>+2</button>
            ${!canAdd ? '<span class="death-save-hint" style="color:var(--text-dim);">уже бросали</span>' : ''}
          </div>
          <div class="death-save-row">
            <span class="death-save-label failure-label">Провалы</span>
            <div class="death-save-cells">${[0,1,2].map(i => `<span class="death-cell ${i < c.deathSaves.failures ? 'filled failure' : ''}"></span>`).join('')}</div>
            <button class="small danger" data-save="${c.id}" data-save-type="failure" data-save-amount="1" ${btnStyle}>+1</button>
            <button class="small danger" data-save="${c.id}" data-save-type="failure" data-save-amount="2" ${btnStyle}>+2</button>
          </div>
        </div>
      `;
    }

    const hpBase = typeof c.baseMaxHp === 'number' ? c.baseMaxHp : c.maxHp;
    const maxHpDelta = c.maxHp - hpBase;
    const maxHpDeltaHtml = maxHpDelta !== 0
      ? ` <span class="enc-hp-max-delta">макс. ${maxHpDelta > 0 ? '+' : ''}${maxHpDelta}</span>`
      : '';

    const condChipsHtml = (Array.isArray(c.conditions) ? c.conditions : [])
      .map((cond, i) => `<span class="enc-status warning enc-cond-badge">${escapeHtml(cond)} <button type="button" class="enc-cond-remove" data-remove-cond="${c.id}" data-cond-idx="${i}" title="Снять состояние" aria-label="Снять состояние">×</button></span>`)
      .join('');

    const thpHtml = c.tempHp > 0 ? `; <span style="color: var(--accent);">THP: ${c.tempHp}</span>` : '';
    const initiativeHtml = locked ? '' : `
      <span class="enc-initiative-inline">
        <input type="number" class="enc-init-input" data-init="${c.id}" value="${c.initiative || ''}" placeholder="Иниц." onclick="event.stopPropagation()">
      </span>`;

    const row = document.createElement('div');
    row.className = rowClass;
    row.dataset.combatantId = c.id;
    if (!locked) row.setAttribute('draggable', 'true');

    row.innerHTML = `
      <div class="enc-main">
        <div class="enc-head">
          ${initiativeHtml}
          <span class="enc-name">${escapeHtml(c.name)}</span>
          <span class="enc-stats">
            <b class="enc-hp-clickable ${hpClass}${maxHpDelta !== 0 ? ' hp-max-modified' : ''}" data-hp-click="${c.id}">HP: ${c.hp}/${c.maxHp}${maxHpDeltaHtml}${thpHtml}</b>
            <span class="enc-ac-wrap">
              <b class="enc-ac-clickable" data-ac-click="${c.id}">КД: ${c.ac}</b>
              <button type="button" class="enc-shield-toggle${c.shield ? ' shield-on' : ''}" data-shield-toggle="${c.id}" title="${c.shield ? 'Щит надет (+2 КД). Нажмите, чтобы снять' : 'Щит снят. Нажмите, чтобы надеть (+2 КД)'}" aria-pressed="${c.shield ? 'true' : 'false'}" aria-label="Щит">${SHIELD_SVG}</button>
            </span>
            ${lowHp ? `<span class="enc-bloodied" title="Окровавлен" aria-label="Окровавлен">${BLOOD_DROP_SVG}</span>` : ''}
          </span>
          <div class="enc-actions">
            <button class="small secondary enc-reaction-btn${c.reaction ? ' spent' : ''}" data-reaction="${c.id}" title="Отметить потраченную реакцию">Реак.</button>
            ${!incap ? `<button class="small ${c.concentration ? 'active' : 'secondary'} enc-concentration-btn" data-concentration="${c.id}" title="Держит концентрацию" aria-pressed="${c.concentration ? 'true' : 'false'}">Конц.</button>` : ''}
            ${(unconscious || stable) && isPlayerCharacter(c) ? `<button class="small warn" data-stabilize="${c.id}">Стабилизирован</button>` : ''}
            <span class="enc-cond-chips">${condChipsHtml}</span>
            <button type="button" class="small secondary enc-cond-add-btn" data-cond-toggle="${c.id}" title="Добавить состояние" aria-label="Добавить состояние">+</button>
            <button class="small secondary enc-remove-btn" data-remove="${c.id}" title="Удалить из боя" aria-label="Удалить из боя">🗑</button>
          </div>
        </div>
        ${statusBadges ? `<div class="enc-statuses">${statusBadges}</div>` : ''}
        ${deathSavesHtml}
      </div>
    `;
    container.appendChild(row);
  });

  // ---------- Обработчики ----------

  container.querySelectorAll('[data-hp-click]').forEach(el => {
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      const c = enc.combatants.find(x => x.id === el.dataset.hpClick);
      if (!c) return;
      showHpDialog(c, renderEncounter);
    });
  });

  container.querySelectorAll('[data-ac-click]').forEach(el => {
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      const c = enc.combatants.find(x => x.id === el.dataset.acClick);
      if (!c) return;
      showAcDialog(c, renderEncounter);
    });
  });

  container.querySelectorAll('[data-shield-toggle]').forEach(el => {
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      const c = enc.combatants.find(x => x.id === el.dataset.shieldToggle);
      if (!c) return;
      if (c.shield) {
        c.shield = false;
        c.ac -= 2;
        addHistory(`${c.name}: щит снят (КД ${c.ac})`);
      } else {
        c.shield = true;
        c.ac += 2;
        addHistory(`${c.name}: щит надет (КД ${c.ac})`);
      }
      persist();
      renderEncounter();
    });
  });

  container.querySelectorAll('[data-init]').forEach(el => {
    el.addEventListener('change', () => {
      const c = enc.combatants.find(x => x.id === el.dataset.init);
      if (c) {
        c.initiative = parseInt(el.value, 10) || 0;
        enc.manualOrder = false;
        persist();
        renderEncounter();
      }
    });
  });

  if (!locked) {
    const rows = [...container.querySelectorAll('.encounter-row')];
    let dragId = null;
    const clearDragMarks = () => {
      rows.forEach(r => r.classList.remove('drag-over-top', 'drag-over-bottom'));
    };
    rows.forEach(row => {
      const rowId = row.dataset.combatantId;
      row.addEventListener('dragstart', (e) => {
        if (enc.positionsLocked) { e.preventDefault(); return; }
        dragId = rowId;
        row.classList.add('dragging');
        if (e.dataTransfer) {
          e.dataTransfer.effectAllowed = 'move';
          try { e.dataTransfer.setData('text/plain', rowId); } catch (_) {}
        }
      });
      row.addEventListener('dragend', () => {
        dragId = null;
        row.classList.remove('dragging');
        clearDragMarks();
      });
      row.addEventListener('dragover', (e) => {
        if (enc.positionsLocked || !dragId || dragId === rowId) return;
        e.preventDefault();
        if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
        const rect = row.getBoundingClientRect();
        const after = e.clientY > rect.top + rect.height / 2;
        clearDragMarks();
        row.classList.add(after ? 'drag-over-bottom' : 'drag-over-top');
      });
      row.addEventListener('dragleave', (e) => {
        if (!row.contains(e.relatedTarget)) {
          row.classList.remove('drag-over-top', 'drag-over-bottom');
        }
      });
      row.addEventListener('drop', (e) => {
        if (enc.positionsLocked || !dragId || dragId === rowId) return;
        e.preventDefault();
        const rect = row.getBoundingClientRect();
        const after = e.clientY > rect.top + rect.height / 2;
        const sourceId = dragId;
        dragId = null;
        clearDragMarks();
        row.classList.remove('dragging');
        moveCombatantByDrop(sourceId, rowId, after);
      });
    });
  }

  container.querySelectorAll('[data-reaction]').forEach(el => {
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      const c = enc.combatants.find(x => x.id === el.dataset.reaction);
      if (!c) return;
      c.reaction = !c.reaction;
      if (!c.usedRound) c.usedRound = { action: 0, bonus: 0, reaction: 0 };
      c.usedRound.reaction = c.reaction ? enc.round : 0;
      addHistory(`${c.name}: реакция ${c.reaction ? 'потрачена' : 'возвращена'}`);
      persist();
      renderEncounter();
    });
  });

  container.querySelectorAll('[data-concentration]').forEach(el => {
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      const c = enc.combatants.find(x => x.id === el.dataset.concentration);
      if (!c) return;
      c.concentration = !c.concentration;
      addHistory(`${c.name}: концентрация ${c.concentration ? 'включена' : 'снята'}`);
      persist();
      renderEncounter();
    });
  });

  container.querySelectorAll('[data-cond-toggle]').forEach(el => {
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      openCondPopup(el.dataset.condToggle, el);
    });
  });

  container.querySelectorAll('[data-remove-cond]').forEach(el => {
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      const c = enc.combatants.find(x => x.id === el.dataset.removeCond);
      if (!c || !Array.isArray(c.conditions)) return;
      const idx = parseInt(el.dataset.condIdx, 10);
      const removed = c.conditions[idx];
      c.conditions.splice(idx, 1);
      if (removed) addHistory(`${c.name}: снято состояние «${removed}»`);
      persist();
      renderEncounter();
    });
  });

  container.querySelectorAll('[data-save]').forEach(el => {
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      const c = enc.combatants.find(x => x.id === el.dataset.save);
      if (!c) return;
      ensureDeathSaves(c);
      if (c.lastSaveRound === enc.round) return;
      const amount = parseInt(el.dataset.saveAmount, 10) || 1;
      const type = el.dataset.saveType;
      if (type === 'success') c.deathSaves.successes = Math.min(3, c.deathSaves.successes + amount);
      else c.deathSaves.failures = Math.min(3, c.deathSaves.failures + amount);
      c.lastSaveRound = enc.round;
      if (c.deathSaves.successes >= 3) c.status = 'stable';
      if (c.deathSaves.failures >= 3) c.status = 'dead';
      persist();
      renderEncounter();
    });
  });

  container.querySelectorAll('[data-stabilize]').forEach(el => {
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      const c = enc.combatants.find(x => x.id === el.dataset.stabilize);
      if (!c) return;
      c.status = 'stable';
      c.deathSaves = { successes: 0, failures: 0 };
      c.lastSaveRound = 0;
      c.concentration = false;
      addHistory(`${c.name}: стабилизирован`);
      persist();
      renderEncounter();
    });
  });

  container.querySelectorAll('[data-remove]').forEach(el => {
    el.addEventListener('click', async (e) => {
      e.stopPropagation();
      const c = enc.combatants.find(x => x.id === el.dataset.remove);
      if (!c) return;
      const ok = await showConfirm(`Удалить «${c.name}» из боя?`, 'Удалить', 'Отмена');
      if (!ok) return;
      const sortedBefore = sortCombatants(enc.combatants);
      const activeBefore = enc.active ? sortedBefore[enc.turnIndex] : null;
      enc.combatants = enc.combatants.filter(x => x.id !== el.dataset.remove);
      if (activeBefore && enc.combatants.some(x => x.id === activeBefore.id)) {
        const sortedAfter = sortCombatants(enc.combatants);
        enc.turnIndex = Math.max(0, sortedAfter.findIndex(x => x.id === activeBefore.id));
      }
      if (enc.turnIndex >= enc.combatants.length) enc.turnIndex = 0;
      persist();
      renderEncounter();
    });
  });
}

/* ============================================================
   ПЕРЕМЕЩЕНИЕ В СПИСКЕ (DRAG-AND-DROP)
   ============================================================ */

function moveCombatantByDrop(draggedId, targetId, insertAfter) {
  const enc = state.encounter;
  if (enc.positionsLocked) return;
  const sorted = sortCombatants(enc.combatants);
  const dragged = sorted.find(c => c.id === draggedId);
  const target = sorted.find(c => c.id === targetId);
  if (!dragged || !target || dragged.id === target.id) return;

  const active = enc.active ? sorted[enc.turnIndex] : null;
  const without = sorted.filter(c => c.id !== draggedId);
  let targetIdx = without.findIndex(c => c.id === targetId);
  if (targetIdx === -1) return;
  if (insertAfter) targetIdx += 1;
  without.splice(targetIdx, 0, dragged);
  without.forEach((c, i) => { c.orderIndex = i + 1; });
  enc.manualOrder = true;
  if (enc.active && active) {
    const newActiveIdx = without.findIndex(c => c.id === active.id);
    enc.turnIndex = newActiveIdx >= 0 ? newActiveIdx : 0;
  }
  persist();
  renderEncounter();
}

/* ============================================================
   СЛЕДУЮЩИЙ ХОД
   ============================================================ */

export function nextTurn() {
  const enc = state.encounter;
  if (!enc.combatants.length) return;

  const sorted = sortCombatants(enc.combatants);

  if (!enc.active) {
    enc.active = true;
    enc.round = 1;
    const first = sorted.findIndex(c => !mustSkipTurn(c));
    enc.turnIndex = first >= 0 ? first : 0;
  } else {
    let nextIdx = enc.turnIndex + 1;
    let guard = 0;
    while (guard < 1000) {
      if (nextIdx >= sorted.length) {
        nextIdx = 0;
        enc.round += 1;
      }
      const c = sorted[nextIdx];
      if (mustSkipTurn(c)) {
        nextIdx++;
        guard++;
        continue;
      }
      enc.turnIndex = nextIdx;
      break;
    }
  }

  enc.combatants.forEach(c => {
    resetOldResources(c, enc.round);
  });

  persist();
  renderEncounter();
}

/* ============================================================
   МОДАЛКА «НАЧАТЬ БОЙ»
   ============================================================ */

function openStartBattleModal() {
  const modal = $('modal-start-battle');
  if (!modal) return;
  modal.style.display = 'flex';
}

function startBattle(surpriseSide) {
  const enc = state.encounter;
  enc.surpriseSide = surpriseSide;
  $('modal-start-battle').style.display = 'none';
  nextTurn();
}

/* ============================================================
   ДОБАВЛЕНИЕ ИГРОКОВ
   ============================================================ */

export function openAddPlayersModal() {
  const modal = $('modal-add-players');
  const list = $('add-players-list');
  if (!modal || !list) return;

  const players = state.members.filter(m => m.type === 'Игрок' && !m.fired);
  if (!players.length) {
    list.innerHTML = '<div class="empty">Нет игроков в составе</div>';
  } else {
    list.innerHTML = players.map(p => {
      const alreadyIn = state.encounter.combatants.some(c => c.refId === p.id);
      return `
        <label class="add-player-row ${alreadyIn ? 'already' : ''}">
          <input type="checkbox" data-add-player="${p.id}" ${alreadyIn ? 'disabled' : ''}>
          <span>${escapeHtml(p.name)}</span>
          <span class="hint">HP ${p.hp || 10}/${p.maxHp || 10}, КД ${p.ac || 10}</span>
          ${alreadyIn ? '<span class="hint">(уже в бою)</span>' : ''}
        </label>
      `;
    }).join('');
  }

  modal.style.display = 'flex';
}

export function confirmAddPlayers() {
  const list = $('add-players-list');
  if (!list) return;

  const maxOrder = Math.max(0, ...state.encounter.combatants.map(c => c.orderIndex || 0));

  let counter = maxOrder + 1;
  list.querySelectorAll('[data-add-player]').forEach(el => {
    if (el.checked && !el.disabled) {
      const playerId = el.dataset.addPlayer;
      const player = state.members.find(m => m.id === playerId);
      if (!player) return;
      state.encounter.combatants.push({
        id: Date.now() + '_' + Math.random().toString(36).slice(2, 6),
        refId: player.id,
        name: player.name,
        isEnemy: false,
        initiative: 0,
        hp: player.hp || 10,
        maxHp: player.maxHp || 10,
        baseMaxHp: player.maxHp || 10,
        tempHp: 0,
        ac: player.ac || 10,
        passivePerception: player.passivePerception || 10,
        shield: false,
        action: false,
        bonus: false,
        reaction: false,
        concentration: false,
        status: 'alive',
        conditions: [],
        expanded: false,
        orderIndex: counter++,
        usedRound: { action: 0, bonus: 0, reaction: 0 },
        deathSaves: { successes: 0, failures: 0 },
        lastSaveRound: 0
      });
    }
  });

  persist();
  $('modal-add-players').style.display = 'none';
  renderEncounter();
}

/* ============================================================
   ДОБАВЛЕНИЕ ВРАГА
   ============================================================ */

export function openAddEnemyModal() {
  const modal = $('modal-add-enemy');
  if (!modal) return;
  $('enemy-name').value = 'Гоблин';
  $('enemy-count').value = '1';
  $('enemy-hp').value = '7';
  $('enemy-ac').value = '15';
  $('enemy-init-bonus').value = '0';
  $('enemy-roll-d20').checked = true;
  const errEl = $('enemy-error');
  if (errEl) errEl.textContent = '';
  modal.style.display = 'flex';
}

export function confirmAddEnemy() {
  const errEl = $('enemy-error');
  if (errEl) errEl.textContent = '';

  const name = $('enemy-name').value.trim();
  const count = parseInt($('enemy-count').value, 10);
  const hp = parseInt($('enemy-hp').value, 10);
  const ac = parseInt($('enemy-ac').value, 10);
  const initBonus = parseInt($('enemy-init-bonus').value, 10) || 0;
  const rollD20Checked = $('enemy-roll-d20').checked;

  if (!name) { if (errEl) errEl.textContent = 'Введите имя'; return; }
  if (isNaN(count) || count < 1) { if (errEl) errEl.textContent = 'Количество должно быть ≥ 1'; return; }
  if (isNaN(hp) || hp < 1) { if (errEl) errEl.textContent = 'HP должно быть ≥ 1'; return; }
  if (isNaN(ac) || ac < 1) { if (errEl) errEl.textContent = 'КД должно быть ≥ 1'; return; }

  const maxOrder = Math.max(0, ...state.encounter.combatants.map(c => c.orderIndex || 0));
  let counter = maxOrder + 1;

  for (let i = 1; i <= count; i++) {
    const displayName = count > 1 ? `${name} ${i}` : name;
    const initiative = rollD20Checked ? (rollD20() + initBonus) : 0;
    state.encounter.combatants.push({
      id: Date.now() + '_' + Math.random().toString(36).slice(2, 6) + '_' + i,
      refId: null,
      name: displayName,
      isEnemy: true,
      initiative,
      hp,
      maxHp: hp,
      baseMaxHp: hp,
      tempHp: 0,
      ac,
      shield: false,
      action: false,
      bonus: false,
      reaction: false,
      concentration: false,
      status: 'alive',
      conditions: [],
      expanded: false,
      orderIndex: counter++,
      usedRound: { action: 0, bonus: 0, reaction: 0 }
    });
  }

  persist();
  $('modal-add-enemy').style.display = 'none';
  renderEncounter();
}

/* ============================================================
   ДОБАВЛЕНИЕ НИП
   ============================================================ */

export function openAddNpcModal() {
  const modal = $('modal-add-npc');
  if (!modal) return;
  $('npc-name').value = 'Стражник';
  $('npc-attitude').value = 'friendly';
  $('npc-count').value = '1';
  $('npc-hp').value = '11';
  $('npc-ac').value = '12';
  $('npc-init-bonus').value = '0';
  $('npc-roll-d20').checked = true;
  const errEl = $('npc-error');
  if (errEl) errEl.textContent = '';
  modal.style.display = 'flex';
}

export function confirmAddNpc() {
  const errEl = $('npc-error');
  if (errEl) errEl.textContent = '';

  const name = $('npc-name').value.trim();
  const attitude = $('npc-attitude').value === 'neutral' ? 'neutral' : 'friendly';
  const count = parseInt($('npc-count').value, 10);
  const hp = parseInt($('npc-hp').value, 10);
  const ac = parseInt($('npc-ac').value, 10);
  const initBonus = parseInt($('npc-init-bonus').value, 10) || 0;
  const rollD20Checked = $('npc-roll-d20').checked;

  if (!name) { if (errEl) errEl.textContent = 'Введите имя'; return; }
  if (isNaN(count) || count < 1) { if (errEl) errEl.textContent = 'Количество должно быть ≥ 1'; return; }
  if (isNaN(hp) || hp < 1) { if (errEl) errEl.textContent = 'HP должно быть ≥ 1'; return; }
  if (isNaN(ac) || ac < 1) { if (errEl) errEl.textContent = 'КД должно быть ≥ 1'; return; }

  const maxOrder = Math.max(0, ...state.encounter.combatants.map(c => c.orderIndex || 0));
  let counter = maxOrder + 1;

  for (let i = 1; i <= count; i++) {
    const displayName = count > 1 ? `${name} ${i}` : name;
    const initiative = rollD20Checked ? (rollD20() + initBonus) : 0;
    state.encounter.combatants.push({
      id: Date.now() + '_' + Math.random().toString(36).slice(2, 6) + '_n' + i,
      refId: null,
      name: displayName,
      isEnemy: false,
      isNpc: true,
      npcAttitude: attitude,
      initiative,
      hp,
      maxHp: hp,
      baseMaxHp: hp,
      tempHp: 0,
      ac,
      shield: false,
      action: false,
      bonus: false,
      reaction: false,
      concentration: false,
      status: 'alive',
      conditions: [],
      expanded: false,
      orderIndex: counter++,
      usedRound: { action: 0, bonus: 0, reaction: 0 }
    });
  }

  persist();
  $('modal-add-npc').style.display = 'none';
  renderEncounter();
}

/* ============================================================
   АОЕ УРОН
   ============================================================ */

let aoeSourceId = null;
let aoeTargetIds = [];
let aoeTargetFlags = {};

function resetAoEState() {
  aoeSourceId = null;
  aoeTargetIds = [];
  aoeTargetFlags = {};
}

function getAoeRoundFn(source) {
  return source && source.isEnemy ? Math.floor : Math.ceil;
}

function calcAoeFinalDamage(baseVal, flags, source) {
  let val = baseVal;
  const roundFn = getAoeRoundFn(source);
  if (flags && flags.resist) val = roundFn(val / 2);
  if (flags && flags.saveSuccess) val = roundFn(val / 2);
  return Math.max(0, val);
}

function renderAoETargetOptions() {
  const container = $('aoe-target-options');
  if (!container) return;
  const enc = state.encounter;
  if (!aoeSourceId) {
    container.innerHTML = '<div class="hint">Сначала выберите источник (белая плитка).</div>';
    return;
  }
  if (!aoeTargetIds.length) {
    container.innerHTML = '<div class="hint">Выберите цели (розовые плитки). Можно выбрать и самого источника, нажав на него ещё раз.</div>';
    return;
  }
  const source = enc.combatants.find(c => c.id === aoeSourceId);
  const input = $('aoe-damage-value');
  const baseVal = input ? parseInt(input.value, 10) : NaN;
  const hasVal = Number.isFinite(baseVal) && baseVal > 0;
  container.innerHTML = aoeTargetIds.map(id => {
    const c = enc.combatants.find(x => x.id === id);
    if (!c) return '';
    const flags = aoeTargetFlags[id] || { saveSuccess: false, resist: false };
    const finalVal = hasVal ? calcAoeFinalDamage(baseVal, flags, source) : null;
    const sourceMark = id === aoeSourceId ? ' <span class="hint">(источник)</span>' : '';
    return `<div class="aoe-target-option">
      <span class="aoe-target-option-name">${escapeHtml(c.name)}${sourceMark}</span>
      <label class="aoe-check"><input type="checkbox" data-aoe-save="${escapeAttr(id)}" ${flags.saveSuccess ? 'checked' : ''}> Успех спасброска</label>
      <label class="aoe-check"><input type="checkbox" data-aoe-resist="${escapeAttr(id)}" ${flags.resist ? 'checked' : ''}> Сопротивление</label>
      <span class="aoe-target-result">${finalVal !== null ? `Получит: ${finalVal}` : ''}</span>
    </div>`;
  }).join('');
}

function renderAoETargets() {
  const grid = $('aoe-targets-grid');
  if (!grid) return;
  const sorted = sortCombatants(state.encounter.combatants);
  if (!sorted.length) {
    grid.innerHTML = '<div class="empty">Нет участников боя</div>';
    renderAoETargetOptions();
    return;
  }
  grid.innerHTML = sorted.map(c => {
    const isSource = c.id === aoeSourceId;
    const isTarget = aoeTargetIds.includes(c.id);
    let selClass = '';
    if (isSource) selClass += ' selected-source';
    if (isTarget) selClass += ' selected-target';
    const selected = isSource || isTarget;
    const team = c.isEnemy ? 'enemy' : (isNpc(c) ? 'npc' : 'player');
    return `<button type="button" class="aoe-tile ${team}${selClass}" data-aoe-target="${escapeAttr(c.id)}" aria-pressed="${selected ? 'true' : 'false'}">
      <span class="aoe-tile-name">${escapeHtml(c.name)}</span>
      <span class="aoe-tile-hp">HP ${c.hp}/${c.maxHp}</span>
    </button>`;
  }).join('');
  renderAoETargetOptions();
}

export function openAoEDamageModal() {
  const modal = $('modal-aoe-damage');
  if (!modal) return;
  resetAoEState();
  const input = $('aoe-damage-value');
  if (input) input.value = '';
  const errEl = $('aoe-error');
  if (errEl) errEl.textContent = '';
  renderAoETargets();
  modal.style.display = 'flex';
}

function cancelAoEDamage() {
  resetAoEState();
  const input = $('aoe-damage-value');
  if (input) input.value = '';
  const errEl = $('aoe-error');
  if (errEl) errEl.textContent = '';
  renderAoETargets();
}

function confirmAoEDamage() {
  const errEl = $('aoe-error');
  if (errEl) errEl.textContent = '';
  const input = $('aoe-damage-value');
  const val = input ? parseInt(input.value, 10) : NaN;
  if (isNaN(val) || val <= 0) {
    if (errEl) errEl.textContent = 'Введите значение больше 0';
    return;
  }
  if (!aoeSourceId || !aoeTargetIds.length) {
    if (errEl) errEl.textContent = 'Выберите источник и хотя бы одну цель';
    return;
  }
  const enc = state.encounter;
  const source = enc.combatants.find(c => c.id === aoeSourceId);
  const targets = aoeTargetIds
    .map(id => enc.combatants.find(c => c.id === id))
    .filter(Boolean);
  if (!source || !targets.length) {
    if (errEl) errEl.textContent = 'Выберите источник и хотя бы одну цель';
    return;
  }
  const sourceLog = getLogEntry(source.id);
  const resultParts = [];
  targets.forEach(t => {
    const flags = aoeTargetFlags[t.id] || {};
    const finalVal = calcAoeFinalDamage(val, flags, source);
    applyDamage(t, finalVal, sourceLog);
    const marks = [];
    if (flags.saveSuccess) marks.push('спасбросок');
    if (flags.resist) marks.push('сопротивление');
    resultParts.push(`${t.name} — ${finalVal}${marks.length ? ` (${marks.join(', ')})` : ''}`);
  });
  addHistory(`${source.name} наносит ${val} урона (АОЕ): ${resultParts.join(', ')}`);
  persist();
  $('modal-aoe-damage').style.display = 'none';
  resetAoEState();
  renderEncounter();
}

/* ============================================================
   ЗАКОНЧИТЬ / ЛОГИ / СБРОС
   ============================================================ */

export function finishEncounter() {
  const enc = state.encounter;
  if (enc.finished) return;
  enc.finished = true;
  persist();
  renderEncounter();
  openLogsModal();
}

function openLogsModal() {
  const modal = $('modal-logs');
  const content = $('logs-content');
  if (!modal || !content) return;

  const enc = state.encounter;
  ensureLogs();

  const sorted = sortCombatants(enc.combatants);
  const players = sorted.filter(c => !c.isEnemy);
  const enemies = sorted.filter(c => c.isEnemy);

  const renderTeam = (title, list, teamClass) => {
    const entries = list.map(c => ({ c, log: getLogEntry(c.id) }));
    const maxDamage = Math.max(0, ...entries.map(x => x.log.damage || 0));
    const maxTaken = Math.max(0, ...entries.map(x => x.log.taken || 0));
    const maxHeal = Math.max(0, ...entries.map(x => x.log.heal || 0));
    const maxKills = Math.max(0, ...entries.map(x => x.log.kills || 0));
    const bestClass = (value, max) => (value > 0 && value === max ? 'logs-best' : '');
    const rows = entries.map(({ c, log }) => {
      const cls = c.isEnemy ? 'enc-target-enemy' : (isNpc(c) ? 'enc-target-npc' : 'enc-target-player');
      const damage = log.damage || 0;
      const taken = log.taken || 0;
      const heal = log.heal || 0;
      const kills = log.kills || 0;
      return `<tr>
        <td class="${cls}">${escapeHtml(c.name)}${isNpc(c) ? ' <span class="hint">(НИП)</span>' : ''}</td>
        <td class="${bestClass(damage, maxDamage)}">${damage}</td>
        <td class="${bestClass(taken, maxTaken)}">${taken}</td>
        <td class="${bestClass(heal, maxHeal)}">${heal}</td>
        <td class="${bestClass(kills, maxKills)}">${kills}</td>
      </tr>`;
    }).join('');
    return `
      <div class="logs-team">
        <div class="logs-team-title ${teamClass}">${title}</div>
        ${list.length ? `
          <table class="logs-table">
            <thead><tr><th>Участник</th><th>Нанесено урона</th><th>Получено урона</th><th>Исцелено</th><th>Убийств</th></tr></thead>
            <tbody>${rows}</tbody>
          </table>
        ` : `<div class="empty">Нет ${teamClass === 'enemies' ? 'врагов' : 'игроков'} в бою</div>`}
      </div>`;
  };

  content.innerHTML = sorted.length
    ? renderTeam('Игроки', players, 'players') + renderTeam('Враги', enemies, 'enemies')
    : '<div class="empty">Нет участников в бою</div>';

  modal.style.display = 'flex';
}

function openHistoryModal() {
  const modal = $('modal-encounter-history');
  const content = $('encounter-history-content');
  if (!modal || !content) return;
  ensureHistory();
  const entries = state.encounter.history;
  if (!entries.length) {
    content.innerHTML = '<div class="empty">История боя пуста</div>';
  } else {
    const groups = [];
    entries.forEach(entry => {
      const round = entry.round || 1;
      let group = groups[groups.length - 1];
      if (!group || group.round !== round) {
        group = { round, items: [] };
        groups.push(group);
      }
      group.items.push(entry.text);
    });
    content.innerHTML = groups.map(group =>
      `<div class="enc-history-round">Раунд ${group.round}</div>` +
      group.items.map(text => `<div class="enc-history-item">${escapeHtml(text || '')}</div>`).join('')
    ).join('');
  }
  modal.style.display = 'flex';
}

export async function resetEncounter() {
  const ok = await showConfirm('Сбросить бой полностью? История, список участников и логи будут очищены.', 'Сбросить', 'Отмена');
  if (!ok) return;
  state.encounter = {
    active: false, round: 1, turnIndex: 0,
    combatants: [], finished: false, logs: {}, history: [],
    surpriseSide: null, positionsLocked: false, manualOrder: false
  };
  persist();
  $('modal-logs').style.display = 'none';
  $('modal-encounter-history').style.display = 'none';
  renderEncounter();
}

/* ============================================================
   ИНИЦИАЛИЗАЦИЯ
   ============================================================ */

export function initEncounterHandlers() {
  const btnPlayers = $('btn-add-players-enc');
  if (btnPlayers) btnPlayers.addEventListener('click', openAddPlayersModal);

  const btnEnemy = $('btn-add-enemy-enc');
  if (btnEnemy) btnEnemy.addEventListener('click', openAddEnemyModal);

  const btnNpc = $('btn-add-npc-enc');
  if (btnNpc) btnNpc.addEventListener('click', openAddNpcModal);

  const btnAoe = $('btn-aoe-damage-enc');
  if (btnAoe) btnAoe.addEventListener('click', openAoEDamageModal);
  const aoeGrid = $('aoe-targets-grid');
  if (aoeGrid) {
    aoeGrid.addEventListener('click', (e) => {
      const tile = e.target.closest('[data-aoe-target]');
      if (!tile) return;
      const id = tile.dataset.aoeTarget;
      if (!aoeSourceId) {
        aoeSourceId = id;
      } else {
        const idx = aoeTargetIds.indexOf(id);
        if (idx !== -1) {
          aoeTargetIds.splice(idx, 1);
          delete aoeTargetFlags[id];
        } else {
          aoeTargetIds.push(id);
          aoeTargetFlags[id] = { saveSuccess: false, resist: false };
        }
      }
      renderAoETargets();
    });
  }
  const aoeOptions = $('aoe-target-options');
  if (aoeOptions) {
    aoeOptions.addEventListener('change', (e) => {
      const saveCb = e.target.closest('[data-aoe-save]');
      if (saveCb) {
        const id = saveCb.dataset.aoeSave;
        if (!aoeTargetFlags[id]) aoeTargetFlags[id] = { saveSuccess: false, resist: false };
        aoeTargetFlags[id].saveSuccess = saveCb.checked;
        renderAoETargetOptions();
        return;
      }
      const resistCb = e.target.closest('[data-aoe-resist]');
      if (resistCb) {
        const id = resistCb.dataset.aoeResist;
        if (!aoeTargetFlags[id]) aoeTargetFlags[id] = { saveSuccess: false, resist: false };
        aoeTargetFlags[id].resist = resistCb.checked;
        renderAoETargetOptions();
      }
    });
  }
  const aoeDamageInput = $('aoe-damage-value');
  if (aoeDamageInput) {
    aoeDamageInput.addEventListener('input', renderAoETargetOptions);
  }
  const btnConfirmAoe = $('btn-confirm-aoe');
  if (btnConfirmAoe) btnConfirmAoe.addEventListener('click', confirmAoEDamage);
  const btnCancelAoe = $('btn-cancel-aoe');
  if (btnCancelAoe) btnCancelAoe.addEventListener('click', cancelAoEDamage);

  const condPopup = $('enc-cond-popup');
  if (condPopup) {
    condPopup.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-cond-option]');
      if (!btn) return;
      const c = state.encounter.combatants.find(x => x.id === condPopupTargetId);
      const cond = btn.dataset.condOption;
      if (c && cond) {
        if (!Array.isArray(c.conditions)) c.conditions = [];
        if (!c.conditions.includes(cond)) {
          c.conditions.push(cond);
          addHistory(`${c.name}: состояние «${cond}»`);
          persist();
        }
      }
      closeCondPopup();
      renderEncounter();
    });
    document.addEventListener('click', (e) => {
      if (condPopup.hidden) return;
      if (!e.target.closest('#enc-cond-popup') && !e.target.closest('[data-cond-toggle]')) {
        closeCondPopup();
      }
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeCondPopup();
    });
  }

  const btnOptions = $('btn-enc-options');
  const optionsMenu = $('enc-options-menu');
  if (btnOptions && optionsMenu) {
    const closeOptions = () => {
      if (!optionsMenu.hidden) {
        optionsMenu.hidden = true;
        btnOptions.setAttribute('aria-expanded', 'false');
      }
    };
    btnOptions.addEventListener('click', (e) => {
      e.stopPropagation();
      optionsMenu.hidden = !optionsMenu.hidden;
      btnOptions.setAttribute('aria-expanded', optionsMenu.hidden ? 'false' : 'true');
    });
    optionsMenu.addEventListener('click', (e) => {
      if (e.target.closest('button')) closeOptions();
    });
    document.addEventListener('click', (e) => {
      if (optionsMenu.hidden) return;
      if (!e.target.closest('.enc-options')) closeOptions();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeOptions();
    });
  }

  const btnLock = $('btn-enc-lock');
  if (btnLock) btnLock.addEventListener('click', () => {
    state.encounter.positionsLocked = !state.encounter.positionsLocked;
    persist();
    renderEncounter();
  });

  const btnNext = $('btn-next-turn');
  if (btnNext) btnNext.addEventListener('click', () => {
    const enc = state.encounter;
    if (enc.finished) {
      openLogsModal();
    } else if (!enc.active) {
      openStartBattleModal();
    } else {
      nextTurn();
    }
  });

  const btnFinish = $('btn-finish-enc');
  if (btnFinish) btnFinish.addEventListener('click', finishEncounter);

  const btnHistory = $('btn-encounter-history');
  if (btnHistory) btnHistory.addEventListener('click', openHistoryModal);
  const btnCloseHistory = $('btn-close-encounter-history');
  if (btnCloseHistory) btnCloseHistory.addEventListener('click', () => {
    $('modal-encounter-history').style.display = 'none';
  });

  const btnConfirmPlayers = $('btn-confirm-add-players');
  if (btnConfirmPlayers) btnConfirmPlayers.addEventListener('click', confirmAddPlayers);
  const btnCancelPlayers = $('btn-cancel-add-players');
  if (btnCancelPlayers) btnCancelPlayers.addEventListener('click', () => {
    $('modal-add-players').style.display = 'none';
  });

  const btnConfirmEnemy = $('btn-confirm-add-enemy');
  if (btnConfirmEnemy) btnConfirmEnemy.addEventListener('click', confirmAddEnemy);
  const btnCancelEnemy = $('btn-cancel-add-enemy');
  if (btnCancelEnemy) btnCancelEnemy.addEventListener('click', () => {
    $('modal-add-enemy').style.display = 'none';
  });

  const btnConfirmNpc = $('btn-confirm-add-npc');
  if (btnConfirmNpc) btnConfirmNpc.addEventListener('click', confirmAddNpc);
  const btnCancelNpc = $('btn-cancel-add-npc');
  if (btnCancelNpc) btnCancelNpc.addEventListener('click', () => {
    $('modal-add-npc').style.display = 'none';
  });

  const btnResetFromLogs = $('btn-reset-from-logs');
  if (btnResetFromLogs) btnResetFromLogs.addEventListener('click', resetEncounter);
  const btnCloseLogs = $('btn-close-logs');
  if (btnCloseLogs) btnCloseLogs.addEventListener('click', () => {
    $('modal-logs').style.display = 'none';
  });

  const btnNormal = $('btn-start-normal');
  if (btnNormal) btnNormal.addEventListener('click', () => startBattle(null));
  const btnSurprisePlayers = $('btn-start-surprise-players');
  if (btnSurprisePlayers) btnSurprisePlayers.addEventListener('click', () => startBattle('players'));
  const btnSurpriseEnemies = $('btn-start-surprise-enemies');
  if (btnSurpriseEnemies) btnSurpriseEnemies.addEventListener('click', () => startBattle('enemies'));
}
