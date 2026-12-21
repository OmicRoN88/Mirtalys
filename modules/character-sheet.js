/* ============================================================
   CHARACTER-SHEET.JS — Характеристики и навыки в карточке персонажа
   ============================================================ */

import {
  $, ABILITIES, SKILLS,
  createDefaultAbilities, createDefaultSkills, createDefaultSavingThrows,
  createDefaultArmorProficiencies, createDefaultWeaponProficiencies,
  getProficiencyBonus, getAbilityCheckModifier, getSkillModifier, getPassivePerception,
  getSavingThrowModifier, getEffectiveSpeed, getExhaustionPenalty, getExhaustionLevel
} from './core.js';

import { LANGUAGES, TOOL_GROUPS, getToolCategory } from './character-options.js';

function formatSigned(n) {
  return (n >= 0 ? '+' : '') + n;
}

function parseScore(value) {
  const n = parseInt(value, 10);
  return Number.isFinite(n) ? n : 10;
}

function buildExhaustionEffects(level, effectiveSpeed) {
  const parts = [`Скорость: ${effectiveSpeed} фт.`];
  if (level > 0) {
    const penalty = getExhaustionPenalty(level);
    parts.push(`−${penalty} ко всем броскам d20 (проверки, атаки, спасброски)`);
    parts.push(`−${5 * getExhaustionLevel(level)} фт. к скорости`);
  }
  if (level >= 6) parts.push('смерть');
  return parts.join(' · ');
}

function readSheetState(prefix) {
  const container = $(prefix + '-sheet');
  const abilities = createDefaultAbilities();
  const skills = createDefaultSkills();
  const savingThrows = createDefaultSavingThrows();
  const armorProficiencies = createDefaultArmorProficiencies();
  const weaponProficiencies = createDefaultWeaponProficiencies();
  const languages = [];
  const tools = [];
  let exhaustion = 0;
  if (!container) return { abilities, skills, savingThrows, armorProficiencies, weaponProficiencies, languages, tools, exhaustion };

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
  container.querySelectorAll('[data-armor-prof]').forEach(cb => {
    armorProficiencies[cb.dataset.armorProf] = cb.checked;
  });
  container.querySelectorAll('[data-weapon-prof]').forEach(cb => {
    weaponProficiencies[cb.dataset.weaponProf] = cb.checked;
  });
  container.querySelectorAll('[data-tag-item="language"]').forEach(el => {
    if (el.dataset.value) languages.push(el.dataset.value);
  });
  container.querySelectorAll('[data-tag-item="tool"]').forEach(el => {
    if (el.dataset.value) tools.push(el.dataset.value);
  });
  return { abilities, skills, savingThrows, armorProficiencies, weaponProficiencies, languages, tools, exhaustion };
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

  const hasPenalty = exhaustion > 0;
  const penaltyTitle = hasPenalty ? `Штраф от истощения: −${getExhaustionPenalty(exhaustion)} к броскам d20` : '';

  container.querySelectorAll('[data-ability-mod]').forEach(el => {
    const key = el.dataset.abilityMod;
    el.textContent = formatSigned(getAbilityCheckModifier(abilities, key, exhaustion));
    el.classList.toggle('has-exhaustion', hasPenalty);
    el.title = penaltyTitle;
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
    el.textContent = formatSigned(getSavingThrowModifier(abilities, savingThrows, key, level, exhaustion));
    el.classList.toggle('has-exhaustion', hasPenalty);
    el.title = penaltyTitle;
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
    el.textContent = formatSigned(getSkillModifier(abilities, skills, key, level, exhaustion));
    el.classList.toggle('has-exhaustion', hasPenalty);
    el.title = penaltyTitle;
  });
}

export function renderCharacterSheetEditor(prefix, member = null) {
  const container = $(prefix + '-sheet');
  if (!container) return;

  const abilities = (member && member.abilities) ? member.abilities : createDefaultAbilities();
  const skills = (member && member.skills) ? member.skills : createDefaultSkills();
  const savingThrows = (member && member.savingThrows) ? member.savingThrows : createDefaultSavingThrows();
  const armorProfs = (member && member.armorProficiencies) ? member.armorProficiencies : createDefaultArmorProficiencies();
  const weaponProfs = (member && member.weaponProficiencies) ? member.weaponProficiencies : createDefaultWeaponProficiencies();
  const languages = (member && Array.isArray(member.languages)) ? member.languages : [];
  const tools = (member && Array.isArray(member.tools)) ? member.tools : [];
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
    <div class="char-extra-grid">
      <div class="char-extra-block">
        <div class="char-extra-title">Владения снаряжением</div>
        <div class="char-prof-group">
          <div class="char-prof-label">Доспехи</div>
          <div class="char-prof-checks">
            ${[['light', 'Лёгкие'], ['medium', 'Средние'], ['heavy', 'Тяжёлые'], ['shield', 'Щит']].map(([key, label]) => `<label class="char-check"><input type="checkbox" data-armor-prof="${key}" ${armorProfs[key] ? 'checked' : ''}> ${label}</label>`).join('')}
          </div>
        </div>
        <div class="char-prof-group">
          <div class="char-prof-label">Оружие</div>
          <div class="char-prof-checks">
            ${[['simple', 'Простое'], ['martial', 'Воинское'], ['other', 'Другое']].map(([key, label]) => `<label class="char-check"><input type="checkbox" data-weapon-prof="${key}" ${weaponProfs[key] ? 'checked' : ''}> ${label}</label>`).join('')}
          </div>
        </div>
      </div>
      <div class="char-extra-block">
        <div class="char-extra-title">Языки (<span data-language-count>${languages.length}</span>)</div>
        <div class="char-tag-list" data-language-list></div>
        <div class="char-tag-add">
          <select data-language-select></select>
          <button type="button" class="small secondary" data-add-language>Добавить</button>
        </div>
      </div>
      <div class="char-extra-block">
        <div class="char-extra-title">Инструменты (<span data-tool-count>${tools.length}</span>)</div>
        <div class="char-tag-list" data-tool-list></div>
        <div class="char-tag-add">
          <select data-tool-select></select>
          <button type="button" class="small secondary" data-add-tool>Добавить</button>
        </div>
      </div>
    </div>
  `;

  const updateExtraCounts = () => {
    const langCount = container.querySelectorAll('[data-tag-item="language"]').length;
    const toolCount = container.querySelectorAll('[data-tag-item="tool"]').length;
    const langEl = container.querySelector('[data-language-count]');
    const toolEl = container.querySelector('[data-tool-count]');
    if (langEl) langEl.textContent = langCount;
    if (toolEl) toolEl.textContent = toolCount;
  };

  const setupTagList = (kind, initialValues, optionGroups, listSelector, selectSelector, addSelector) => {
    const list = container.querySelector(listSelector);
    const select = container.querySelector(selectSelector);
    const addBtn = container.querySelector(addSelector);
    if (!list || !select || !addBtn) return;

    const refreshSelect = () => {
      const known = new Set(Array.from(list.querySelectorAll('[data-tag-item]')).map(el => el.dataset.value.toLowerCase()));
      select.innerHTML = '';
      const placeholder = document.createElement('option');
      placeholder.value = '';
      select.appendChild(placeholder);
      let totalAvailable = 0;
      optionGroups.forEach(group => {
        const available = group.items.filter(opt => !known.has(String(opt).toLowerCase()));
        if (!available.length) return;
        totalAvailable += available.length;
        if (group.label) {
          const separator = document.createElement('option');
          separator.disabled = true;
          separator.value = '';
          separator.textContent = `──── ${group.label} ────`;
          select.appendChild(separator);
        }
        available.forEach(opt => {
          const option = document.createElement('option');
          option.value = opt;
          option.textContent = opt;
          select.appendChild(option);
        });
      });
      placeholder.textContent = totalAvailable ? 'Выберите из списка...' : 'Все уже добавлены';
      select.disabled = !totalAvailable;
      addBtn.disabled = !totalAvailable;
    };

    const appendTag = name => {
      const tag = document.createElement('span');
      tag.className = 'char-tag';
      tag.dataset.tagItem = kind;
      tag.dataset.value = name;
      if (kind === 'tool') {
        const category = getToolCategory(name);
        if (category) tag.classList.add('char-tag-tool-' + category);
      }
      const text = document.createElement('span');
      text.textContent = name;
      tag.appendChild(text);
      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'char-tag-remove';
      removeBtn.textContent = '×';
      removeBtn.title = 'Удалить';
      removeBtn.addEventListener('click', () => {
        tag.remove();
        updateExtraCounts();
        refreshSelect();
      });
      tag.appendChild(removeBtn);
      list.appendChild(tag);
    };
    initialValues.forEach(name => appendTag(String(name)));
    refreshSelect();
    const addCurrent = () => {
      const name = select.value;
      if (!name) return;
      const exists = Array.from(list.querySelectorAll('[data-tag-item]')).some(el => el.dataset.value.toLowerCase() === name.toLowerCase());
      if (!exists) appendTag(name);
      updateExtraCounts();
      refreshSelect();
    };
    addBtn.addEventListener('click', addCurrent);
  };

  setupTagList('language', languages, [{ label: null, items: LANGUAGES }], '[data-language-list]', '[data-language-select]', '[data-add-language]');
  setupTagList('tool', tools, TOOL_GROUPS.map(group => ({ label: group.label, items: group.tools })), '[data-tool-list]', '[data-tool-select]', '[data-add-tool]');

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
  const { abilities, skills, savingThrows, armorProficiencies, weaponProficiencies, languages, tools, exhaustion } = readSheetState(prefix);
  return {
    abilities,
    skills,
    savingThrows,
    armorProficiencies,
    weaponProficiencies,
    languages,
    tools,
    exhaustion,
    level,
    passivePerception: getPassivePerception(abilities, skills, level, exhaustion)
  };
}
