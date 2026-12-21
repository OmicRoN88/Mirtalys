/* ============================================================
   CHARACTER-SHEET.JS — Характеристики и навыки в карточке персонажа
   ============================================================ */

import {
  $, ABILITIES, SKILLS,
  createDefaultAbilities, createDefaultSkills,
  getProficiencyBonus, getAbilityModifier, getSkillModifier, getPassivePerception
} from './core.js';

function formatSigned(n) {
  return (n >= 0 ? '+' : '') + n;
}

function parseScore(value) {
  const n = parseInt(value, 10);
  return Number.isFinite(n) ? n : 10;
}

function readSheetState(prefix) {
  const container = $(prefix + '-sheet');
  const abilities = createDefaultAbilities();
  const skills = createDefaultSkills();
  if (!container) return { abilities, skills };

  container.querySelectorAll('[data-ability]').forEach(input => {
    abilities[input.dataset.ability] = parseScore(input.value);
  });
  container.querySelectorAll('[data-skill-toggle]').forEach(btn => {
    const state = parseInt(btn.dataset.state, 10);
    skills[btn.dataset.skillToggle] = (state === 1 || state === 2) ? state : 0;
  });
  return { abilities, skills };
}

export function updateCharacterSheet(prefix) {
  const container = $(prefix + '-sheet');
  if (!container) return;
  const levelSel = $(prefix + '-level');
  const level = parseInt(levelSel ? levelSel.value : 1, 10) || 1;
  const pb = getProficiencyBonus(level);
  const { abilities, skills } = readSheetState(prefix);

  const pbEl = container.querySelector('[data-pb]');
  if (pbEl) pbEl.textContent = `Бонус мастерства: +${pb}`;

  container.querySelectorAll('[data-ability-mod]').forEach(el => {
    const key = el.dataset.abilityMod;
    el.textContent = formatSigned(getAbilityModifier(abilities[key]));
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
  });
}

export function renderCharacterSheetEditor(prefix, member = null) {
  const container = $(prefix + '-sheet');
  if (!container) return;

  const abilities = (member && member.abilities) ? member.abilities : createDefaultAbilities();
  const skills = (member && member.skills) ? member.skills : createDefaultSkills();

  container.innerHTML = `
    <div class="char-sheet-pb" data-pb>Бонус мастерства: +2</div>
    <div class="char-ability-grid">
      ${ABILITIES.map(ab => {
        const score = abilities[ab.key] !== undefined ? abilities[ab.key] : 10;
        const abilitySkills = SKILLS.filter(skill => skill.ability === ab.key);
        return `
          <div class="char-ability-block">
            <div class="char-ability-head">
              <label class="char-ability-name" for="${prefix}-ability-${ab.key}">${ab.label}</label>
              <input type="number" class="char-ability-input" id="${prefix}-ability-${ab.key}" data-ability="${ab.key}" min="1" max="30" step="1" value="${score}">
              <span class="char-ability-mod" data-ability-mod="${ab.key}">+0</span>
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

  const levelSel = $(prefix + '-level');
  if (levelSel) levelSel.onchange = () => updateCharacterSheet(prefix);

  updateCharacterSheet(prefix);
}

export function readCharacterSheet(prefix) {
  const levelSel = $(prefix + '-level');
  const level = parseInt(levelSel ? levelSel.value : 1, 10) || 1;
  const { abilities, skills } = readSheetState(prefix);
  return {
    abilities,
    skills,
    level,
    passivePerception: getPassivePerception(abilities, skills, level)
  };
}
