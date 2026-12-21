/* ============================================================
   CHARACTER-SHEET.JS — Характеристики и навыки в карточке персонажа
   ============================================================ */

import {
  $, ABILITIES, SKILLS,
  createDefaultAbilities, createDefaultSkills, createDefaultSavingThrows,
  getProficiencyBonus, getAbilityModifier, getSkillModifier, getPassivePerception,
  getSavingThrowModifier, getEffectiveSpeed
} from './core.js';

function formatSigned(n) {
  return (n >= 0 ? '+' : '') + n;
}

function parseScore(value) {
  const n = parseInt(value, 10);
  return Number.isFinite(n) ? n : 10;
}

function buildExhaustionEffects(level, effectiveSpeed) {
  const parts = [`Скорость: ${effectiveSpeed} фт.`];
  if (level >= 1) parts.push('помеха к проверкам характеристик');
  if (level >= 2 && level < 5) parts.push('скорость вдвое меньше');
  if (level >= 3) parts.push('помеха к броскам атаки и спасброскам');
  if (level >= 4) parts.push('максимум хитов вдвое меньше');
  if (level >= 5) parts.push('скорость 0');
  if (level >= 6) parts.push('смерть');
  return parts.join(' · ');
}

function readSheetState(prefix) {
  const container = $(prefix + '-sheet');
  const abilities = createDefaultAbilities();
  const skills = createDefaultSkills();
  const savingThrows = createDefaultSavingThrows();
  let exhaustion = 0;
  if (!container) return { abilities, skills, savingThrows, exhaustion };

  exhaustion = parseInt(container.dataset.exhaustion, 10) || 0;
  container.querySelectorAll('[data-ability]').forEach(input => {
    abilities[input.dataset.ability] = parseScore(input.value);
  });
  container.querySelectorAll('[data-skill-toggle]').forEach(btn => {
    const state = parseInt(btn.dataset.state, 10);
    skills[btn.dataset.skillToggle] = (state === 1 || state === 2) ? state : 0;
  });
  container.querySelectorAll('[data-save-toggle]').forEach(btn => {
    savingThrows[btn.dataset.saveToggle] = btn.dataset.state === '1';
  });
  return { abilities, skills, savingThrows, exhaustion };
}

export function updateCharacterSheet(prefix) {
  const container = $(prefix + '-sheet');
  if (!container) return;
  const levelSel = $(prefix + '-level');
  const level = parseInt(levelSel ? levelSel.value : 1, 10) || 1;
  const pb = getProficiencyBonus(level);
  const { abilities, skills, savingThrows, exhaustion } = readSheetState(prefix);

  const pbEl = container.querySelector('[data-pb]');
  if (pbEl) pbEl.textContent = `Бонус мастерства: +${pb}`;

  // Истощение
  const cells = container.querySelectorAll('[data-exhaustion-cell]');
  cells.forEach((cell, i) => {
    const filled = i < exhaustion;
    cell.classList.toggle('filled', filled);
    cell.setAttribute('aria-pressed', filled ? 'true' : 'false');
  });
  const effectsEl = container.querySelector('[data-exhaustion-effects]');
  if (effectsEl) {
    const speedInput = $(prefix + '-speed');
    const baseSpeed = speedInput ? (parseInt(speedInput.value, 10) || 0) : 0;
    effectsEl.textContent = buildExhaustionEffects(exhaustion, getEffectiveSpeed(baseSpeed, exhaustion));
  }

  const checkDisadv = exhaustion >= 1;
  const saveDisadv = exhaustion >= 3;

  container.querySelectorAll('[data-ability-mod]').forEach(el => {
    const key = el.dataset.abilityMod;
    el.textContent = formatSigned(getAbilityModifier(abilities[key]));
    el.classList.toggle('has-disadv', checkDisadv);
    el.title = checkDisadv ? 'Помеха к проверкам характеристики (истощение)' : '';
  });

  container.querySelectorAll('[data-save-toggle]').forEach(btn => {
    const key = btn.dataset.saveToggle;
    const proficient = !!savingThrows[key];
    btn.dataset.state = proficient ? '1' : '0';
    btn.classList.toggle('state-0', !proficient);
    btn.classList.toggle('state-1', proficient);
    const box = btn.querySelector('.char-save-box');
    if (box) box.textContent = proficient ? '✓' : '☐';
    btn.title = proficient ? 'Владение спасброском (клик — снять)' : 'Нет владения спасброском (клик — включить)';
  });

  container.querySelectorAll('[data-save-mod]').forEach(el => {
    const key = el.dataset.saveMod;
    el.textContent = formatSigned(getSavingThrowModifier(abilities, savingThrows, key, level));
    el.classList.toggle('has-disadv', saveDisadv);
    el.title = saveDisadv ? 'Помеха к спасброскам (истощение)' : '';
  });

  container.querySelectorAll('[data-skill-toggle]').forEach(btn => {
    const key = btn.dataset.skillToggle;
    const state = skills[key] || 0;
    btn.dataset.state = String(state);
    btn.classList.remove('state-0', 'state-1', 'state-2');
    btn.classList.add('state-' + state);
    const box = btn.querySelector('.char-skill-box');
    if (box) box.textContent = state === 0 ? '☐' : state === 1 ? '✓' : '✓✓';
    btn.title = state === 0
      ? 'Нет владения (клик — владение)'
      : state === 1
        ? 'Владение: +бонус мастерства (клик — экспертность)'
        : 'Экспертность: двойной бонус мастерства (клик — снять)';
  });

  container.querySelectorAll('[data-skill-mod]').forEach(el => {
    const key = el.dataset.skillMod;
    el.textContent = formatSigned(getSkillModifier(abilities, skills, key, level));
    el.classList.toggle('has-disadv', checkDisadv);
    el.title = checkDisadv ? 'Помеха к проверкам навыка (истощение)' : '';
  });
}

export function renderCharacterSheetEditor(prefix, member = null) {
  const container = $(prefix + '-sheet');
  if (!container) return;

  const abilities = (member && member.abilities) ? member.abilities : createDefaultAbilities();
  const skills = (member && member.skills) ? member.skills : createDefaultSkills();
  const savingThrows = (member && member.savingThrows) ? member.savingThrows : createDefaultSavingThrows();
  const exhaustion = member && typeof member.exhaustion === 'number'
    ? Math.max(0, Math.min(6, Math.round(member.exhaustion)))
    : 0;
  container.dataset.exhaustion = String(exhaustion);

  container.innerHTML = `
    <div class="char-sheet-top">
      <div class="char-exhaustion-panel">
        <span class="char-exhaustion-label">Истощение</span>
        <div class="char-exhaustion-cells" data-exhaustion-cells>
          ${[0, 1, 2, 3, 4, 5].map(i => `<button type="button" class="char-exhaustion-cell${i < exhaustion ? ' filled' : ''}" data-exhaustion-cell="${i}" title="Уровень истощения ${i + 1}" aria-label="Уровень истощения ${i + 1}" aria-pressed="${i < exhaustion ? 'true' : 'false'}"></button>`).join('')}
        </div>
        <span class="char-exhaustion-effects" data-exhaustion-effects></span>
      </div>
      <span class="char-sheet-pb" data-pb>Бонус мастерства: +2</span>
    </div>
    <div class="char-ability-grid">
      ${ABILITIES.map(ab => {
        const score = abilities[ab.key] !== undefined ? abilities[ab.key] : 10;
        const saveState = savingThrows[ab.key] ? 1 : 0;
        const abilitySkills = SKILLS.filter(skill => skill.ability === ab.key);
        return `
          <div class="char-ability-block">
            <div class="char-ability-head">
              <label class="char-ability-name" for="${prefix}-ability-${ab.key}">${ab.label}</label>
              <input type="number" class="char-ability-input" id="${prefix}-ability-${ab.key}" data-ability="${ab.key}" min="1" max="30" step="1" value="${score}">
              <span class="char-ability-mod" data-ability-mod="${ab.key}">+0</span>
            </div>
            <div class="char-save-row">
              <button type="button" class="char-save-toggle state-${saveState}" data-save-toggle="${ab.key}" data-state="${saveState}">
                <span class="char-save-box">${saveState ? '✓' : '☐'}</span>
              </button>
              <span class="char-save-label">Спасбросок</span>
              <span class="char-save-mod" data-save-mod="${ab.key}">+0</span>
            </div>
            <div class="char-skill-list">
              ${abilitySkills.length ? abilitySkills.map(skill => {
                const state = (skills[skill.key] === 1 || skills[skill.key] === 2) ? skills[skill.key] : 0;
                return `
                  <div class="char-skill-row">
                    <button type="button" class="char-skill-toggle state-${state}" data-skill-toggle="${skill.key}" data-state="${state}">
                      <span class="char-skill-box">${state === 0 ? '☐' : state === 1 ? '✓' : '✓✓'}</span>
                    </button>
                    <span class="char-skill-name">${skill.label}</span>
                    <span class="char-skill-mod" data-skill-mod="${skill.key}">+0</span>
                  </div>`;
              }).join('') : '<div class="char-no-skills">Нет навыков</div>'}
            </div>
          </div>`;
      }).join('')}
    </div>
  `;

  container.querySelectorAll('[data-ability]').forEach(input => {
    input.addEventListener('input', () => updateCharacterSheet(prefix));
    input.addEventListener('change', () => updateCharacterSheet(prefix));
  });

  container.querySelectorAll('[data-skill-toggle]').forEach(btn => {
    btn.addEventListener('click', () => {
      const current = parseInt(btn.dataset.state, 10) || 0;
      btn.dataset.state = String((current + 1) % 3);
      updateCharacterSheet(prefix);
    });
  });

  container.querySelectorAll('[data-save-toggle]').forEach(btn => {
    btn.addEventListener('click', () => {
      const current = btn.dataset.state === '1' ? 1 : 0;
      btn.dataset.state = current ? '0' : '1';
      updateCharacterSheet(prefix);
    });
  });

  container.querySelectorAll('[data-exhaustion-cell]').forEach(cell => {
    cell.addEventListener('click', () => {
      const current = parseInt(container.dataset.exhaustion, 10) || 0;
      const index = parseInt(cell.dataset.exhaustionCell, 10) || 0;
      let next;
      if (index === 0 && current > 0) next = current - 1;
      else next = Math.min(6, current + 1);
      container.dataset.exhaustion = String(next);
      updateCharacterSheet(prefix);
    });
  });

  const levelSel = $(prefix + '-level');
  if (levelSel) levelSel.onchange = () => updateCharacterSheet(prefix);

  const speedInput = $(prefix + '-speed');
  if (speedInput) {
    speedInput.oninput = () => updateCharacterSheet(prefix);
    speedInput.onchange = () => updateCharacterSheet(prefix);
  }

  updateCharacterSheet(prefix);
}

export function readCharacterSheet(prefix) {
  const levelSel = $(prefix + '-level');
  const level = parseInt(levelSel ? levelSel.value : 1, 10) || 1;
  const { abilities, skills, savingThrows, exhaustion } = readSheetState(prefix);
  return {
    abilities,
    skills,
    savingThrows,
    exhaustion,
    level,
    passivePerception: getPassivePerception(abilities, skills, level)
  };
}
