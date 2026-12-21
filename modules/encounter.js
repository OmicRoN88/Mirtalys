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
    state.encounter.logs[id] = { damage: 0, heal: 0, kills: 0 };
  }
  return state.encounter.logs[id];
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
    const ia = a.initiative || 0;
    const ib = b.initiative || 0;
    if (ia !== ib) return ib - ia;
    const oa = typeof a.orderIndex === 'number' ? a.orderIndex : 0;
    const ob = typeof b.orderIndex === 'number' ? b.orderIndex : 0;
    return oa - ob;
  });
}

function sortCombatants(arr) {
  const enc = state.encounter;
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

function adjustMaxHp(combatant, delta) {
  if (typeof combatant.baseMaxHp !== 'number') combatant.baseMaxHp = combatant.maxHp;
  if (delta > 0) {
    combatant.maxHp += delta;
    combatant.hp = Math.min(combatant.maxHp, combatant.hp + delta);
    addHistory(`${combatant.name}: макс. ХП +${delta} (теперь ${combatant.maxHp})`);
  } else {
    const amount = -delta;
    const dec = Math.min(amount, combatant.maxHp - 1);
    combatant.maxHp -= dec;
    combatant.hp = Math.max(0, Math.min(combatant.hp - amount, combatant.maxHp));
    addHistory(`${combatant.name}: макс. ХП −${dec} (теперь ${combatant.maxHp})`);
  }
}

function showHpDialog(combatant, onDone) {
  const overlay = document.createElement('div');
  overlay.className = 'dialog-overlay';
  overlay.innerHTML = `
    <div class="dialog">
      <p>${escapeHtml(combatant.name)}<br>
        HP: ${combatant.hp}/${combatant.maxHp}${combatant.tempHp ? ` <span style="color:var(--accent);">THP: ${combatant.tempHp}</span>` : ''}
      </p>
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
  input.focus();
  const close = () => overlay.remove();
  const readVal = () => {
    const val = parseInt(input.value, 10);
    return (!isNaN(val) && val > 0) ? val : null;
  };

  overlay.querySelector('[data-cancel]').addEventListener('click', close);
  overlay.addEventListener('click', e => { if (e.target === overlay) close(); });

  overlay.querySelector('[data-damage]').addEventListener('click', () => {
    const val = readVal();
    if (val === null) return;
    applyDamage(combatant, val, null);
    addHistory(`${combatant.name}: урон ${val}`);
    persist();
    close();
    onDone();
  });

  overlay.querySelector('[data-heal]').addEventListener('click', () => {
    const val = readVal();
    if (val === null) return;
    const healed = applyHeal(combatant, val, null);
    addHistory(`${combatant.name}: исцеление ${healed}`);
    persist();
    close();
    onDone();
  });

  overlay.querySelector('[data-thp]').addEventListener('click', () => {
    const val = readVal();
    if (val === null) return;
    combatant.tempHp = val;
    addHistory(`${combatant.name}: временные ХП ${val}`);
    persist();
    close();
    onDone();
  });

  overlay.querySelector('[data-max-up]').addEventListener('click', () => {
    const val = readVal();
    if (val === null) return;
    adjustMaxHp(combatant, val);
    persist();
    close();
    onDone();
  });

  overlay.querySelector('[data-max-down]').addEventListener('click', () => {
    const val = readVal();
    if (val === null) return;
    adjustMaxHp(combatant, -val);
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
      <p>${escapeHtml(combatant.name)} — КД: <b id="ac-display">${combatant.ac}</b> <span id="ac-shield-icon" style="color: var(--gold);">${combatant.shield ? '🛡' : ''}</span></p>
      <div style="display: flex; gap: 8px; justify-content: center; margin-bottom: 16px; flex-wrap: wrap;">
        <button class="danger" data-ac="-2">−2 КД</button>
        <button class="danger" data-ac="-1">−1 КД</button>
        <button class="success-btn" data-ac="+1">+1 КД</button>
        <button class="success-btn" data-ac="+2">+2 КД</button>
        <button class="${combatant.shield ? 'success-btn' : 'warn'}" data-ac="shield" aria-pressed="${combatant.shield ? 'true' : 'false'}">🛡 Щит +2</button>
      </div>
      <div class="dialog-actions">
        <button class="secondary" data-cancel>Закрыть</button>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);
  const acDisplay = overlay.querySelector('#ac-display');
  const shieldIcon = overlay.querySelector('#ac-shield-icon');
  const shieldBtn = overlay.querySelector('[data-ac="shield"]');
  if (combatant.shield) shieldBtn.textContent = '🛡 Щит +2 ✓';

  const close = () => {
    overlay.remove();
    onDone();
  };

  overlay.querySelector('[data-cancel]').addEventListener('click', close);
  overlay.addEventListener('click', e => { if (e.target === overlay) close(); });

  overlay.querySelectorAll('[data-ac]').forEach(btn => {
    btn.addEventListener('click', () => {
      const val = btn.dataset.ac;
      if (val === 'shield') {
        if (combatant.shield) {
          combatant.shield = false;
          combatant.ac -= 2;
          addHistory(`${combatant.name}: щит снят (КД ${combatant.ac})`);
        } else {
          combatant.shield = true;
          combatant.ac += 2;
          addHistory(`${combatant.name}: щит надет (КД ${combatant.ac})`);
        }
        shieldBtn.textContent = combatant.shield ? '🛡 Щит +2 ✓' : '🛡 Щит +2';
        shieldBtn.className = combatant.shield ? 'success-btn' : 'warn';
        shieldBtn.setAttribute('aria-pressed', combatant.shield ? 'true' : 'false');
        shieldIcon.textContent = combatant.shield ? '🛡' : '';
      } else {
        combatant.ac += parseInt(val, 10);
        addHistory(`${combatant.name}: КД изменён на ${combatant.ac}`);
      }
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
  const isMassiveDeath = !target.isEnemy && damageToHp >= currentHp + maxHp;
  const newHp = currentHp - damageToHp;

  if (newHp <= 0) {
    target.hp = 0;

    if (target.isEnemy) {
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
      dlg.querySelector('[data-ok]').addEventListener('click', () => dlg.remove());
      dlg.addEventListener('click', e => { if (e.target === dlg) dlg.remove(); });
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
    } else if (target.status === 'dead' && !target.isEnemy) {
      target.status = 'alive';
    }
  }

  if (sourceLog) sourceLog.heal += healed;
  return healed;
}

/* ============================================================
   МОДАЛКА УРОНА / ИСЦЕЛЕНИЯ
   ============================================================ */

let damageMode = 'damage';
let damageSourceId = null;

function calcDamageValue(row, baseVal, roundFn) {
  let val = baseVal;
  if (damageMode === 'damage') {
    const resistCb = row.querySelector('[data-resist]');
    const saveCb = row.querySelector('[data-save-success]');
    if (resistCb && resistCb.checked) val = roundFn(val / 2);
    if (saveCb && saveCb.checked) val = roundFn(val / 2);
  }
  return val;
}

function updateDamagePreview() {
  const list = $('damage-targets-list');
  const valInput = $('damage-value');
  if (!list || !valInput) return;
  const baseVal = parseInt(valInput.value, 10);
  const enc = state.encounter;
  const source = enc.combatants.find(c => c.id === damageSourceId);
  const roundFn = source && source.isEnemy ? Math.floor : Math.ceil;
  list.querySelectorAll('.enc-target-row').forEach(row => {
    const calc = row.querySelector('[data-calc-dmg]');
    if (!calc) return;
    const targetCheckbox = row.querySelector('[data-damage-target]');
    if (!targetCheckbox || !targetCheckbox.checked || targetCheckbox.disabled || isNaN(baseVal) || baseVal <= 0) {
      calc.textContent = '';
      return;
    }
    calc.textContent = calcDamageValue(row, baseVal, roundFn);
  });
}

function openDamageModal(sourceId, mode) {
  damageMode = mode;
  damageSourceId = sourceId;
  const modal = $('modal-damage');
  const list = $('damage-targets-list');
  const title = $('damage-modal-title');
  const valInput = $('damage-value');
  const errEl = $('damage-error');
  if (!modal || !list) return;

  if (title) title.textContent = mode === 'damage' ? 'Нанести урон' : 'Исцелить';
  if (valInput) valInput.value = '1';
  if (errEl) errEl.textContent = '';

  const enc = state.encounter;
  const source = enc.combatants.find(c => c.id === sourceId);
  const sourceIsEnemy = source ? source.isEnemy : false;

  const sorted = sortByInitiative(enc.combatants);

  const ordered = sorted.sort((a, b) => {
    if (sourceIsEnemy) {
      if (a.isEnemy !== b.isEnemy) return a.isEnemy ? 1 : -1;
    } else {
      if (a.isEnemy !== b.isEnemy) return a.isEnemy ? -1 : 1;
    }
    return 0;
  });

  list.innerHTML = ordered.map(c => {
    const dead = isDead(c);
    const nameClass = c.isEnemy ? 'enc-target-enemy' : 'enc-target-player';
    const thpHtml = c.tempHp > 0
      ? `<span class="enc-target-thp">(+${c.tempHp} THP)</span>`
      : '';
    // Галочки показываем только в режиме урона
    const checkboxes = (mode === 'damage')
      ? `<label class="enc-dmg-check"><input type="checkbox" data-resist="${c.id}"> Сопротивление</label>
         <label class="enc-dmg-check"><input type="checkbox" data-save-success="${c.id}"> Успех спасброска</label>`
      : '';
    return `
      <div class="enc-target-row ${dead ? 'already' : ''}">
        <label class="enc-target-pick">
          <input type="checkbox" data-damage-target="${c.id}" ${dead ? 'disabled' : ''}>
          <span class="enc-target-name ${nameClass}">${escapeHtml(c.name)}</span>
          <span class="enc-target-hp">HP ${c.hp}/${c.maxHp}</span>
          ${thpHtml}
        </label>
        <span class="enc-target-checks">${checkboxes}${mode === 'damage' ? `<span class="enc-calc-dmg" data-calc-dmg="${c.id}"></span>` : ''}</span>
        ${dead ? '<span class="hint">(мертв)</span>' : ''}
      </div>
    `;
  }).join('');

  modal.style.display = 'flex';
  updateDamagePreview();
}

function confirmDamage() {
  const list = $('damage-targets-list');
  const valInput = $('damage-value');
  const errEl = $('damage-error');
  if (!list || !valInput) return;
  if (errEl) errEl.textContent = '';

  const baseVal = parseInt(valInput.value, 10);
  if (isNaN(baseVal) || baseVal <= 0) {
    if (errEl) errEl.textContent = 'Введите значение больше 0';
    return;
  }

  const enc = state.encounter;
  const source = enc.combatants.find(c => c.id === damageSourceId);
  const sourceIsEnemy = source ? source.isEnemy : false;
  const sourceLog = source ? getLogEntry(source.id) : null;

  // Округление: игрок вверх, враг вниз
  const roundFn = sourceIsEnemy ? Math.floor : Math.ceil;

  let applied = 0;
  const results = [];
  list.querySelectorAll('.enc-target-row').forEach(row => {
    const targetCheckbox = row.querySelector('[data-damage-target]');
    if (!targetCheckbox || !targetCheckbox.checked || targetCheckbox.disabled) return;

    const targetId = targetCheckbox.dataset.damageTarget;
    const target = enc.combatants.find(c => c.id === targetId);
    if (!target) return;

    // Итоговый урон с учётом галочек
    if (damageMode === 'damage') {
      const val = calcDamageValue(row, baseVal, roundFn);
      applyDamage(target, val, sourceLog);
      results.push({ name: target.name, value: val });
    } else {
      const healed = applyHeal(target, baseVal, sourceLog);
      results.push({ name: target.name, value: healed });
    }
    applied++;
  });

  if (!applied) {
    if (errEl) errEl.textContent = 'Выберите хотя бы одну цель';
    return;
  }

  const sourceName = source ? source.name : 'Неизвестный';
  if (damageMode === 'damage') {
    if (results.length === 1) addHistory(`${sourceName} наносит ${results[0].value} урона: ${results[0].name}`);
    else addHistory(`${sourceName} наносит урон: ${results.map(r => `${r.name} — ${r.value}`).join(', ')}`);
  } else {
    if (results.length === 1) addHistory(`${sourceName} исцеляет ${results[0].name} на ${results[0].value}`);
    else addHistory(`${sourceName} исцеляет: ${results.map(r => `${r.name} — ${r.value}`).join(', ')}`);
  }

  persist();
  $('modal-damage').style.display = 'none';
  renderEncounter();
}

/* ============================================================
   ОТРИСОВКА
   ============================================================ */

export function renderEncounter() {
  const container = $('encounter-list');
  const roundEl = $('encounter-round');
  const nextBtn = $('btn-next-turn');
  const finishBtn = $('btn-finish-enc');
  if (!container) return;

  const enc = state.encounter;
  enc.combatants.forEach(c => {
    resetOldResources(c, enc.round);
  });

  if (nextBtn) {
    if (enc.active) {
      nextBtn.textContent = 'Следующий ход';
      nextBtn.className = 'success-btn';
    } else {
      nextBtn.textContent = 'Начать бой';
      nextBtn.className = 'warn';
    }
  }

  if (finishBtn) {
    finishBtn.textContent = enc.finished ? 'Логи' : 'Закончить';
    finishBtn.className = 'secondary small';
  }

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
    const expanded = c.expanded === true;
    const hpClass = getHpColorClass(c);
    const lowHp = c.hp > 0 && c.hp <= c.maxHp * 0.5;
    const incap = isIncapacitated(c);

    let rowClass = 'encounter-row';
    rowClass += c.isEnemy ? ' enemy' : ' player';
    if (dead) rowClass += ' dead';
    if (surprised) rowClass += ' surprised';
    if (isActive) rowClass += ' active';
    if (!expanded) rowClass += ' collapsed';

    let statusBadges = '';
    if (dead) statusBadges += `<span class="enc-status danger">Мертв</span>`;
    if (surprised) statusBadges += `<span class="enc-status muted">Неожиданность</span>`;
    if (unconscious) statusBadges += `<span class="enc-status danger">Без сознания</span>`;
    if (stable) statusBadges += `<span class="enc-status warning">Стабилизирован</span>`;
    if (c.reaction) statusBadges += `<span class="enc-status enc-reaction-spent">реакция</span>`;
    if (c.conditions) {
      c.conditions.forEach(cond => {
        statusBadges += `<span class="enc-status warning">${escapeHtml(cond)}</span>`;
      });
    }

    let deathSavesHtml = '';
    if (unconscious && !c.isEnemy) {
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

    const sortedIdx = sorted.findIndex(x => x.id === c.id);
    const upDisabled = sortedIdx <= 0;
    const downDisabled = sortedIdx >= sorted.length - 1;
    const hpBase = typeof c.baseMaxHp === 'number' ? c.baseMaxHp : c.maxHp;
    const maxHpDelta = c.maxHp - hpBase;
    const maxHpDeltaHtml = maxHpDelta !== 0
      ? ` <span class="enc-hp-max-delta">макс. ${maxHpDelta > 0 ? '+' : ''}${maxHpDelta}</span>`
      : '';

    const expandedPart = expanded ? `
      <div class="enc-extra-row">
        <div class="enc-move-buttons">
          <button class="small secondary" data-move-up="${c.id}" ${upDisabled ? 'disabled style="opacity:0.3; cursor:not-allowed;"' : ''}>▲</button>
          <button class="small secondary" data-move-down="${c.id}" ${downDisabled ? 'disabled style="opacity:0.3; cursor:not-allowed;"' : ''}>▼</button>
        </div>
        <div class="enc-expanded-content">
          <div class="enc-actions">
            ${!incap ? `<button class="small danger" data-damage="${c.id}">Урон</button>
                        <button class="small success-btn" data-heal="${c.id}">Исцеление</button>` : ''}
            <select class="enc-condition-select" data-cond="${c.id}" title="Состояние">
              <option value="">Состояние</option>
              ${CONDITIONS.map(cond => `<option value="${escapeAttr(cond)}">${escapeHtml(cond)}</option>`).join('')}
            </select>
            <button class="small secondary enc-reaction-btn${c.reaction ? ' spent' : ''}" data-reaction="${c.id}" title="Отметить потраченную реакцию">Реакция</button>
            ${!incap ? `<button class="small ${c.concentration ? 'success-btn' : 'secondary'} enc-concentration-btn" data-concentration="${c.id}" title="Держит концентрацию">Концентрация</button>` : ''}
            ${(unconscious || stable) && !c.isEnemy ? `<button class="small warn" data-stabilize="${c.id}">Стабилизирован</button>` : ''}
            <button class="small secondary enc-remove-btn" data-remove="${c.id}" title="Удалить из боя" aria-label="Удалить из боя">🗑</button>
          </div>
          ${c.conditions && c.conditions.length ? `
            <div class="enc-active-conditions">
              ${c.conditions.map((cond, i) => `
                <span class="enc-condition-tag">${escapeHtml(cond)} <button class="small danger" data-remove-cond="${c.id}" data-cond-idx="${i}" style="padding: 0 4px; font-size: 0.7rem;">×</button></span>
              `).join('')}
            </div>
          ` : ''}
          ${deathSavesHtml}
        </div>
      </div>
    ` : '';

    const thpHtml = c.tempHp > 0 ? `; <span style="color: var(--accent);">THP: ${c.tempHp}</span>` : '';
    const concentrationBadge = c.concentration ? `<span class="enc-concentration-badge" title="Концентрация">Концентрация</span>` : '';
    const passiveHtml = c.passivePerception
      ? `<span class="enc-passive" title="Пассивное восприятие">👁 ${c.passivePerception}</span>`
      : '';

    const row = document.createElement('div');
    row.className = rowClass;

    row.innerHTML = `
      <div class="enc-main">
        <div class="enc-head" data-toggle="${c.id}" style="cursor: pointer;">
          <span class="enc-initiative-inline">
            <input type="number" class="enc-init-input" data-init="${c.id}" value="${c.initiative || ''}" placeholder="Иниц." onclick="event.stopPropagation()">
          </span>
          <span class="enc-name">${escapeHtml(c.name)}</span>
          <span class="enc-stats">
            <b class="enc-hp-clickable ${hpClass}${maxHpDelta !== 0 ? ' hp-max-modified' : ''}" data-hp-click="${c.id}">HP: ${c.hp}/${c.maxHp}${maxHpDeltaHtml}${thpHtml}</b>
            <b class="enc-ac-clickable" data-ac-click="${c.id}">КД: ${c.ac}${c.shield ? ' <span class="enc-shield-icon" title="Щит надет">🛡</span>' : ''}</b>
            ${passiveHtml}
            ${lowHp ? '<span class="enc-bloodied">Окровавлен</span>' : ''}
          </span>
          ${concentrationBadge}
          <span class="enc-arrow">${expanded ? '▲' : '▼'}</span>
        </div>
        ${statusBadges ? `<div class="enc-statuses">${statusBadges}</div>` : ''}
        ${expandedPart}
      </div>
    `;
    container.appendChild(row);
  });

  // ---------- Обработчики ----------

  container.querySelectorAll('[data-toggle]').forEach(el => {
    el.addEventListener('click', (e) => {
      if (e.target.closest('button, input, select')) return;
      const c = enc.combatants.find(x => x.id === el.dataset.toggle);
      if (!c) return;
      c.expanded = !c.expanded;
      persist();
      renderEncounter();
    });
  });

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

  container.querySelectorAll('[data-init]').forEach(el => {
    el.addEventListener('change', () => {
      const c = enc.combatants.find(x => x.id === el.dataset.init);
      if (c) {
        c.initiative = parseInt(el.value, 10) || 0;
        persist();
        renderEncounter();
      }
    });
  });

  container.querySelectorAll('[data-move-up]').forEach(el => {
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      moveCombatant(el.dataset.moveUp, -1);
    });
  });
  container.querySelectorAll('[data-move-down]').forEach(el => {
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      moveCombatant(el.dataset.moveDown, 1);
    });
  });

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

  container.querySelectorAll('[data-cond]').forEach(el => {
    el.addEventListener('change', () => {
      const c = enc.combatants.find(x => x.id === el.dataset.cond);
      if (!c || !el.value) return;
      if (!Array.isArray(c.conditions)) c.conditions = [];
      if (!c.conditions.includes(el.value)) c.conditions.push(el.value);
      addHistory(`${c.name}: состояние «${el.value}»`);
      el.value = '';
      persist();
      renderEncounter();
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

  container.querySelectorAll('[data-damage]').forEach(el => {
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      openDamageModal(el.dataset.damage, 'damage');
    });
  });

  container.querySelectorAll('[data-heal]').forEach(el => {
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      openDamageModal(el.dataset.heal, 'heal');
    });
  });

  container.querySelectorAll('[data-remove]').forEach(el => {
    el.addEventListener('click', async (e) => {
      e.stopPropagation();
      const c = enc.combatants.find(x => x.id === el.dataset.remove);
      if (!c) return;
      const ok = await showConfirm(`Удалить «${c.name}» из боя?`, 'Удалить', 'Отмена');
      if (!ok) return;
      enc.combatants = enc.combatants.filter(x => x.id !== el.dataset.remove);
      if (enc.turnIndex >= enc.combatants.length) enc.turnIndex = 0;
      persist();
      renderEncounter();
    });
  });
}

/* ============================================================
   ПЕРЕМЕЩЕНИЕ В СПИСКЕ
   ============================================================ */

function moveCombatant(id, direction) {
  const enc = state.encounter;
  const sorted = sortCombatants(enc.combatants);
  const idx = sorted.findIndex(c => c.id === id);
  if (idx === -1) return;
  const newIdx = idx + direction;
  if (newIdx < 0 || newIdx >= sorted.length) return;

  const a = sorted[idx];
  const b = sorted[newIdx];

  const temp = a.orderIndex;
  a.orderIndex = b.orderIndex;
  b.orderIndex = temp;

  if ((a.initiative || 0) !== (b.initiative || 0)) {
    const arrA = enc.combatants.indexOf(a);
    const arrB = enc.combatants.indexOf(b);
    if (arrA !== -1 && arrB !== -1) {
      [enc.combatants[arrA], enc.combatants[arrB]] = [enc.combatants[arrB], enc.combatants[arrA]];
    }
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

  enc.combatants.forEach(c => { c.expanded = false; });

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

  const current = sorted[enc.turnIndex];
  if (current) current.expanded = true;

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
   ЗАКОНЧИТЬ / ЛОГИ / СБРОС
   ============================================================ */

export function finishEncounter() {
  const enc = state.encounter;
  if (enc.finished) openLogsModal();
  else {
    enc.finished = true;
    persist();
    renderEncounter();
    openLogsModal();
  }
}

function openLogsModal() {
  const modal = $('modal-logs');
  const content = $('logs-content');
  if (!modal || !content) return;

  const enc = state.encounter;
  ensureLogs();

  const players = enc.combatants.filter(c => !c.isEnemy);
  const rows = players.map(c => {
    const log = getLogEntry(c.id);
    return `<tr>
      <td>${escapeHtml(c.name)}</td>
      <td>${log.damage}</td>
      <td>${log.heal}</td>
      <td>${log.kills}</td>
    </tr>`;
  }).join('');

  content.innerHTML = players.length ? `
    <table class="logs-table">
      <thead><tr><th>Игрок</th><th>Нанесено урона</th><th>Исцелено</th><th>Убийств</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
  ` : '<div class="empty">Нет игроков в бою</div>';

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
    surpriseSide: null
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

  const btnNext = $('btn-next-turn');
  if (btnNext) btnNext.addEventListener('click', () => {
    const enc = state.encounter;
    if (!enc.active) {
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

  const damageValueInput = $('damage-value');
  if (damageValueInput) damageValueInput.addEventListener('input', updateDamagePreview);
  const damageTargetsList = $('damage-targets-list');
  if (damageTargetsList) damageTargetsList.addEventListener('change', updateDamagePreview);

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

  const btnConfirmDamage = $('btn-confirm-damage');
  if (btnConfirmDamage) btnConfirmDamage.addEventListener('click', confirmDamage);
  const btnCancelDamage = $('btn-cancel-damage');
  if (btnCancelDamage) btnCancelDamage.addEventListener('click', () => {
    $('modal-damage').style.display = 'none';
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
