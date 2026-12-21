/* ============================================================
   PROGRESSION.JS — Механика прокачки персонажа
   ============================================================ */

import {
  $, state, persist, escapeHtml, escapeAttr,
  ABILITIES, SKILLS,
  getAbilityModifier, getAbilityCheckModifier, getPassivePerception, getProficiencyBonus
} from './core.js';

import { showConfirm } from './dialogi.js';

import { LANGUAGES, TOOL_OPTIONS, WEAPON_OPTIONS } from './character-options.js';

import { renderCharacterSheetEditor } from './character-sheet.js';

const CATEGORIES = [
  { id: 'ability', label: 'Характеристика' },
  { id: 'skill', label: 'Навык' },
  { id: 'tool', label: 'Инструмент' },
  { id: 'language', label: 'Язык' },
  { id: 'armor', label: 'Доспех' },
  { id: 'weapon', label: 'Оружие' }
];

const ARMOR_TRAINING = {
  light: { label: 'Лёгкие', dc: 15, required: 15 },
  medium: { label: 'Средние', dc: 17, required: 30 },
  heavy: { label: 'Тяжёлые', dc: 20, required: 60, requires: 'medium' },
  shield: { label: 'Щит', dc: 17, required: 30 }
};
const ARMOR_ORDER = ['light', 'medium', 'heavy', 'shield'];

let currentMemberId = null;
let view = 'categories';
let currentCategory = null;
let currentCardId = null;
let flashMessage = '';
let handlersInitialized = false;

/* ============================================================
   ВСПОМОГАТЕЛЬНЫЕ
   ============================================================ */

function getMember() {
  return state.members.find(m => m.id === currentMemberId) || null;
}

function generateId() {
  return Date.now() + '_' + Math.random().toString(36).slice(2, 7);
}

function sameKey(a, b) {
  return String(a).toLowerCase() === String(b).toLowerCase();
}

function formatSigned(n) {
  return (n >= 0 ? '+' : '') + n;
}

function ensureMemberData(member) {
  if (!Array.isArray(member.progress)) member.progress = [];
  if (!Array.isArray(member.languages)) member.languages = [];
  if (!Array.isArray(member.tools)) member.tools = [];
  if (!Array.isArray(member.learnedWeapons)) member.learnedWeapons = [];
  if (typeof member.restActivityCount !== 'number' || !Number.isFinite(member.restActivityCount)) {
    member.restActivityCount = 0;
  }
  if (!member.armorProficiencies || typeof member.armorProficiencies !== 'object') {
    member.armorProficiencies = { light: false, medium: false, heavy: false, shield: false };
  }
  if (!member.abilities || typeof member.abilities !== 'object') member.abilities = {};
  if (!member.skills || typeof member.skills !== 'object') member.skills = {};
}

function getWeapons() {
  return WEAPON_OPTIONS;
}

function countLearnedSkills(member) {
  return SKILLS.reduce((sum, skill) => {
    const value = member.skills ? member.skills[skill.key] : 0;
    return sum + (value === 1 || value === 2 ? value : 0);
  }, 0);
}

function getLanguageStats(member) {
  const known = Array.isArray(member.languages) ? member.languages.length : 0;
  const dc = Math.max(1, 20 - known);
  const intMod = getAbilityModifier(member.abilities ? member.abilities.int : 10);
  const multiplier = Math.max(1, 10 - intMod);
  return { known, dc, intMod, multiplier, timeDays: dc * multiplier };
}

function getActiveCard(member, type, targetKey, mode = null) {
  return (member.progress || []).find(card => card &&
    card.type === type &&
    card.targetKey === targetKey &&
    (mode === null || card.mode === mode));
}

function hasActiveNameCard(member, type, name) {
  return (member.progress || []).some(card => card && card.type === type && sameKey(card.targetKey, name));
}

function getCheckText(member, card) {
  const abilities = member.abilities || {};
  const exhaustion = member.exhaustion || 0;
  if (card.type === 'ability') {
    const ab = ABILITIES.find(item => item.key === card.targetKey);
    return `${ab ? ab.label : card.targetKey}: d20 ${formatSigned(getAbilityCheckModifier(abilities, card.targetKey, exhaustion))}`;
  }
  if (card.type === 'armor') {
    return `Сила: d20 ${formatSigned(getAbilityCheckModifier(abilities, 'str', exhaustion))}`;
  }
  if (card.type === 'weapon') {
    const key = card.weaponAbility === 'dex' ? 'dex' : 'str';
    return `${key === 'dex' ? 'Ловкость' : 'Сила'}: d20 ${formatSigned(getAbilityCheckModifier(abilities, key, exhaustion))}`;
  }
  return `Интеллект: d20 ${formatSigned(getAbilityCheckModifier(abilities, 'int', exhaustion))}`;
}

function refreshMemberStats(member) {
  member.passivePerception = getPassivePerception(member.abilities, member.skills, member.level, member.exhaustion);
  if (state.encounter && Array.isArray(state.encounter.combatants)) {
    state.encounter.combatants.forEach(c => {
      if (c && c.refId === member.id) c.passivePerception = member.passivePerception;
    });
  }
}

/* ============================================================
   СОЗДАНИЕ КАРТОЧЕК ОБУЧЕНИЯ
   ============================================================ */

function buildAbilityCard(member, key) {
  const ab = ABILITIES.find(item => item.key === key);
  if (!ab) return { error: 'Выберите характеристику' };
  const current = Number(member.abilities[key]) || 10;
  const target = current + 1;
  if (target > 30) return { error: 'Характеристика уже максимальна' };
  if (getActiveCard(member, 'ability', key)) return { error: 'Эта характеристика уже в обучении' };
  return {
    card: {
      id: generateId(), type: 'ability', targetKey: key,
      title: `Характеристика: ${ab.label} (${current} → ${target})`,
      targetValue: target, dc: target, required: target,
      successes: 0, mentor: false
    }
  };
}

function buildSkillCard(member, skillKey, mode) {
  const skill = SKILLS.find(item => item.key === skillKey);
  if (!skill) return { error: 'Выберите навык' };
  const current = member.skills[skillKey] || 0;
  if (mode === 'proficiency' && current !== 0) return { error: 'Этот навык уже изучен' };
  if (mode === 'expertise' && current !== 1) return { error: 'Экспертность доступна только для изученного навыка' };
  if (mode !== 'proficiency' && mode !== 'expertise') return { error: 'Выберите навык' };
  if (getActiveCard(member, 'skill', skillKey, mode)) return { error: 'Это обучение уже идёт' };
  const learnedCount = countLearnedSkills(member);
  const dc = 8 + learnedCount;
  const title = mode === 'expertise'
    ? `Навык: ${skill.label} (экспертность)`
    : `Навык: ${skill.label} (владение)`;
  return {
    card: {
      id: generateId(), type: 'skill', targetKey: skillKey, mode,
      title, dc, required: dc, successes: 0, mentor: false
    }
  };
}

function buildToolCard(member, rawName) {
  const name = String(rawName || '').trim();
  if (!name) return { error: 'Введите название инструмента' };
  if (member.tools.some(tool => sameKey(tool, name))) return { error: 'Этот инструмент уже изучен' };
  if (hasActiveNameCard(member, 'tool', name)) return { error: 'Этот инструмент уже в обучении' };
  const count = member.tools.length;
  const dc = 8 + count;
  return {
    card: {
      id: generateId(), type: 'tool', targetKey: name,
      title: `Инструмент: ${name}`,
      dc, required: dc, successes: 0, mentor: false
    }
  };
}

function buildLanguageCard(member, rawName) {
  const name = String(rawName || '').trim();
  if (!name) return { error: 'Введите название языка' };
  if (member.languages.some(lang => sameKey(lang, name))) return { error: 'Этот язык уже изучен' };
  if (hasActiveNameCard(member, 'language', name)) return { error: 'Этот язык уже в обучении' };
  const stats = getLanguageStats(member);
  return {
    card: {
      id: generateId(), type: 'language', targetKey: name,
      title: `Язык: ${name}`,
      dc: stats.dc, required: stats.timeDays, timeDays: stats.timeDays,
      intMod: stats.intMod, successes: 0, mentor: false
    }
  };
}

function buildArmorCard(member, key) {
  const cfg = ARMOR_TRAINING[key];
  if (!cfg) return { error: 'Выберите тип доспеха' };
  if (member.armorProficiencies[key]) return { error: 'Этот тип доспеха уже изучен' };
  if (cfg.requires && !member.armorProficiencies[cfg.requires]) {
    return { error: `Сначала нужно изучить: ${ARMOR_TRAINING[cfg.requires].label.toLowerCase()} доспехи` };
  }
  if (getActiveCard(member, 'armor', key)) return { error: 'Этот тип доспеха уже в обучении' };
  return {
    card: {
      id: generateId(), type: 'armor', targetKey: key,
      title: `Доспех: ${cfg.label}`,
      dc: cfg.dc, required: cfg.required, successes: 0, mentor: false
    }
  };
}

function buildWeaponCard(member, name, ability) {
  const weapon = getWeapons().find(item => item.name === name);
  if (!weapon) return { error: 'Выберите оружие' };
  if (member.learnedWeapons.some(item => sameKey(item, name))) return { error: 'Это оружие уже изучено' };
  if ((member.progress || []).some(card => card && card.type === 'weapon')) {
    return { error: 'За раз можно изучать только один вид оружия' };
  }
  const abilityKey = ability === 'dex' ? 'dex' : 'str';
  return {
    card: {
      id: generateId(), type: 'weapon', targetKey: name, weaponAbility: abilityKey,
      title: `Оружие: ${name} (${abilityKey === 'dex' ? 'Ловкость' : 'Сила'})`,
      dc: 17, required: 30, successes: 0, mentor: false
    }
  };
}

/* ============================================================
   ПРИМЕНЕНИЕ / УДАЛЕНИЕ
   ============================================================ */

function applyCard(member, card) {
  if (card.type === 'ability') {
    const current = Number(member.abilities[card.targetKey]) || 10;
    member.abilities[card.targetKey] = Math.max(current, card.targetValue);
  } else if (card.type === 'skill') {
    const current = member.skills[card.targetKey] || 0;
    member.skills[card.targetKey] = Math.max(current, card.mode === 'expertise' ? 2 : 1);
  } else if (card.type === 'tool') {
    if (!member.tools.some(tool => sameKey(tool, card.targetKey))) member.tools.push(card.targetKey);
  } else if (card.type === 'language') {
    if (!member.languages.some(lang => sameKey(lang, card.targetKey))) member.languages.push(card.targetKey);
  } else if (card.type === 'armor') {
    member.armorProficiencies[card.targetKey] = true;
  } else if (card.type === 'weapon') {
    if (!member.learnedWeapons.some(item => sameKey(item, card.targetKey))) {
      member.learnedWeapons.push(card.targetKey);
    }
  }
  member.progress = member.progress.filter(item => item.id !== card.id);
  refreshMemberStats(member);
  persist();

  const ccId = $('cc-id');
  if (ccId && ccId.value === member.id) {
    renderCharacterSheetEditor('cc', member);
  }
}

async function deleteCard(cardId) {
  const member = getMember();
  if (!member) return;
  const card = member.progress.find(item => item.id === cardId);
  if (!card) return;
  const ok = await showConfirm(`Удалить карточку обучения «${card.title}»?`, 'Удалить', 'Отмена');
  if (!ok) return;
  member.progress = member.progress.filter(item => item.id !== cardId);
  persist();
  if (currentCardId === cardId) {
    currentCardId = null;
    view = 'categories';
    currentCategory = null;
  }
  renderProgress();
}

/* ============================================================
   ОТРИСОВКА
   ============================================================ */

function renderCategories(member) {
  const cards = member.progress || [];
  const pb = getProficiencyBonus(member.level || 1);
  const used = Math.max(0, Math.min(pb, Number(member.restActivityCount) || 0));
  const restFull = used >= pb;
  return `
    <div class="progress-character">Персонаж: <b>${escapeHtml(member.name)}</b>${cards.length ? ` · активных обучений: ${cards.length}` : ''}</div>
    ${flashMessage ? `<div class="progress-flash">${escapeHtml(flashMessage)}</div>` : ''}
    <div class="progress-rest${restFull ? ' complete' : ''}">
      <div class="progress-rest-head">
        <span>Деятельность за отдых: <b>${used} / ${pb}</b></span>
        ${used > 0 ? '<button type="button" class="small secondary" data-progress-reset-rest>Новый отдых</button>' : ''}
      </div>
      ${restFull ? `<div class="progress-rest-done">Персонаж ${escapeHtml(member.name)} закончил обучение в этот отдых</div>` : ''}
    </div>
    <div class="progress-grid">
      ${CATEGORIES.map(cat => {
        const count = cards.filter(card => card && card.type === cat.id).length;
        return `
          <button type="button" class="progress-option progress-option-btn" data-progress-category="${cat.id}">
            <b>${cat.label}</b>
            <span>${count ? `Обучений: ${count}` : 'Нет активных обучений'}</span>
          </button>`;
      }).join('')}
    </div>
    <div class="section-title">Обучения</div>
    <div class="progress-cards-list">
      ${cards.length ? cards.map(card => renderCardRow(card, member)).join('') : '<div class="empty">Нет активных обучений</div>'}
    </div>
  `;
}

function renderCreateForm(type, member) {
  if (type === 'ability') {
    const activeKeys = new Set((member.progress || []).filter(c => c.type === 'ability').map(c => c.targetKey));
    const options = ABILITIES.map(ab => {
      const current = Number(member.abilities[ab.key]) || 10;
      const target = current + 1;
      if (target > 30 || activeKeys.has(ab.key)) return '';
      return `<option value="${ab.key}">${ab.label}: ${current} → ${target} (Сл ${target}, успехов ${target})</option>`;
    }).join('');
    if (!options) return '<div class="progress-create"><div class="empty">Нет доступных характеристик для обучения</div></div>';
    return `
      <div class="progress-create">
        <div class="progress-formula">Цель: следующее значение характеристики. Сл = новая характеристика, нужно успехов = Сл. Перескакивать через значение нельзя.</div>
        <div class="field"><label>Характеристика</label><select data-progress-new="abilityKey">${options}</select></div>
        <button type="button" class="small" data-progress-create="ability">Начать обучение</button>
        <div class="error" data-progress-create-error></div>
      </div>`;
  }

  if (type === 'skill') {
    const learnedCount = countLearnedSkills(member);
    const dc = 8 + learnedCount;
    const options = [];
    SKILLS.forEach(skill => {
      const value = member.skills[skill.key] || 0;
      if (value === 0 && !getActiveCard(member, 'skill', skill.key, 'proficiency')) {
        options.push(`<option value="${skill.key}:proficiency">${skill.label} — владение</option>`);
      }
      if (value === 1 && !getActiveCard(member, 'skill', skill.key, 'expertise')) {
        options.push(`<option value="${skill.key}:expertise">${skill.label} — экспертность</option>`);
      }
    });
    if (!options.length) return '<div class="progress-create"><div class="empty">Нет доступных навыков для обучения</div></div>';
    return `
      <div class="progress-create">
        <div class="progress-formula">Изучено навыков (экспертность = 2): <b>${learnedCount}</b>. Сл = 8 + ${learnedCount} = <b>${dc}</b>, нужно успехов: <b>${dc}</b>.</div>
        <div class="field"><label>Навык</label><select data-progress-new="skillTarget">${options.join('')}</select></div>
        <button type="button" class="small" data-progress-create="skill">Начать обучение</button>
        <div class="error" data-progress-create-error></div>
      </div>`;
  }

  if (type === 'tool') {
    const count = member.tools.length;
    const dc = 8 + count;
    const activeNames = new Set((member.progress || []).filter(card => card.type === 'tool').map(card => String(card.targetKey).toLowerCase()));
    const available = TOOL_OPTIONS.filter(tool =>
      !member.tools.some(known => sameKey(known, tool)) && !activeNames.has(tool.toLowerCase()));
    if (!available.length) return '<div class="progress-create"><div class="empty">Все инструменты из списка уже изучены или в обучении</div></div>';
    return `
      <div class="progress-create">
        <div class="progress-formula">Изучено инструментов: <b>${count}</b>. Сл = 8 + ${count} = <b>${dc}</b>, нужно успехов: <b>${dc}</b>.</div>
        <div class="field">
          <label>Инструмент</label>
          <select data-progress-new="toolName">
            ${available.map(tool => `<option value="${escapeAttr(tool)}">${escapeHtml(tool)}</option>`).join('')}
          </select>
        </div>
        <button type="button" class="small" data-progress-create="tool">Начать обучение</button>
        <div class="error" data-progress-create-error></div>
      </div>`;
  }

  if (type === 'language') {
    const stats = getLanguageStats(member);
    const activeNames = new Set((member.progress || []).filter(card => card.type === 'language').map(card => String(card.targetKey).toLowerCase()));
    const available = LANGUAGES.filter(lang =>
      !member.languages.some(known => sameKey(known, lang)) && !activeNames.has(lang.toLowerCase()));
    if (!available.length) return '<div class="progress-create"><div class="empty">Все языки из списка уже изучены или в обучении</div></div>';
    return `
      <div class="progress-create">
        <div class="progress-formula">Изучено языков: <b>${stats.known}</b>. Сл = 20 − ${stats.known} = <b>${stats.dc}</b>. Время (дней) = ${stats.dc} × (10 − (${stats.intMod})) = <b>${stats.timeDays} дн.</b>, нужно успехов: <b>${stats.timeDays}</b>.</div>
        <div class="field">
          <label>Новый язык</label>
          <select data-progress-new="languageName">
            ${available.map(lang => `<option value="${escapeAttr(lang)}">${escapeHtml(lang)}</option>`).join('')}
          </select>
        </div>
        <button type="button" class="small" data-progress-create="language">Начать обучение</button>
        <div class="error" data-progress-create-error></div>
      </div>`;
  }

  if (type === 'armor') {
    const prof = member.armorProficiencies || {};
    const options = [];
    const locked = [];
    ARMOR_ORDER.forEach(key => {
      const cfg = ARMOR_TRAINING[key];
      if (prof[key]) return;
      if (getActiveCard(member, 'armor', key)) return;
      if (cfg.requires && !prof[cfg.requires]) {
        locked.push(`<div class="hint">${cfg.label} — недоступны: сначала нужно владение «${ARMOR_TRAINING[cfg.requires].label}».</div>`);
        return;
      }
      options.push(`<option value="${key}">${cfg.label} (Сл ${cfg.dc}, успехов ${cfg.required})</option>`);
    });
    if (!options.length && !locked.length) return '<div class="progress-create"><div class="empty">Все виды доспехов уже изучены или в обучении</div></div>';
    return `
      <div class="progress-create">
        <div class="progress-formula">Проверка Силы. Лёгкие — Сл 15 / 15 успехов; Средние и Щит — Сл 17 / 30; Тяжёлые — Сл 20 / 60 (только после Средних).</div>
        ${options.length ? `<div class="field"><label>Доспех</label><select data-progress-new="armorKey">${options.join('')}</select></div>` : '<div class="hint">Нет доступных типов доспехов для обучения.</div>'}
        ${locked.join('')}
        <button type="button" class="small" data-progress-create="armor" ${options.length ? '' : 'disabled'}>Начать обучение</button>
        <div class="error" data-progress-create-error></div>
      </div>`;
  }

  if (type === 'weapon') {
    if ((member.progress || []).some(card => card && card.type === 'weapon')) {
      return '<div class="progress-create"><div class="empty">За раз можно изучать только один вид оружия. Завершите или удалите текущее обучение.</div></div>';
    }
    const learned = member.learnedWeapons || [];
    const weapons = getWeapons().filter(weapon =>
      !learned.some(item => sameKey(item, weapon.name)) &&
      !hasActiveNameCard(member, 'weapon', weapon.name));
    if (!weapons.length) return '<div class="progress-create"><div class="empty">Все виды оружия уже изучены или в обучении</div></div>';
    const firstAbility = weapons[0].ability;
    return `
      <div class="progress-create">
        <div class="progress-formula">Проверка Силы или Ловкости (зависит от оружия). Сл <b>17</b>, нужно успехов: <b>30</b>. За раз можно изучать только один вид оружия.</div>
        <div class="row">
          <div class="field">
            <label>Оружие</label>
            <select data-progress-new="weaponName">
              ${weapons.map(weapon => `<option value="${escapeAttr(weapon.name)}" data-ability="${weapon.ability}">${escapeHtml(weapon.name)}</option>`).join('')}
            </select>
          </div>
          <div class="field">
            <label>Проверка</label>
            <select data-progress-new="weaponAbility">
              <option value="str" ${firstAbility === 'str' ? 'selected' : ''}>Сила</option>
              <option value="dex" ${firstAbility === 'dex' ? 'selected' : ''}>Ловкость</option>
            </select>
          </div>
        </div>
        <button type="button" class="small" data-progress-create="weapon">Начать обучение</button>
        <div class="error" data-progress-create-error></div>
      </div>`;
  }

  return '';
}

function renderCardRow(card, member) {
  const percent = card.required > 0 ? Math.min(100, Math.round(card.successes / card.required * 100)) : 0;
  const complete = card.successes >= card.required;
  const cat = CATEGORIES.find(item => item.id === card.type);
  const pb = getProficiencyBonus(member.level || 1);
  const used = Number(member.restActivityCount) || 0;
  const restFull = used >= pb;
  const finishDisabled = card.restDone || restFull;
  return `
    <div class="progress-card${complete ? ' complete' : ''}${card.restDone ? ' rest-done' : ''}">
      <button type="button" class="progress-card-main" data-progress-open="${card.id}">
        <div class="progress-card-title">${escapeHtml(card.title)}${card.mentor ? ' <span class="progress-mentor-badge">наставник</span>' : ''}${card.restDone ? ' <span class="progress-rest-badge">зачтено</span>' : ''}</div>
        <div class="progress-card-meta">${cat ? cat.label : ''} · Сл ${card.dc} · Успехов: ${card.successes}/${card.required}${card.type === 'language' ? ` · ${card.timeDays} дн.` : ''}</div>
        <div class="progress-bar"><div class="progress-bar-fill" style="width:${percent}%"></div></div>
      </button>
      <button type="button" class="small ${card.restDone ? 'secondary' : 'success-btn'} progress-finish-btn" data-progress-finish="${card.id}" ${finishDisabled ? 'disabled' : ''} title="${restFull && !card.restDone ? 'Лимит деятельности за отдых исчерпан' : 'Засчитать деятельность за отдых'}">${card.restDone ? 'Завершено' : 'Завершить'}</button>
      <button type="button" class="small secondary progress-delete-btn" data-progress-delete="${card.id}" title="Удалить обучение" aria-label="Удалить обучение">🗑</button>
    </div>`;
}

function renderCategory(member, categoryId) {
  const cat = CATEGORIES.find(item => item.id === categoryId);
  if (!cat) return '';
  return `
    <div class="progress-head">
      <button type="button" class="secondary small" data-progress-back="categories">← Назад</button>
      <span class="progress-title">${cat.label}</span>
    </div>
    ${renderCreateForm(categoryId, member)}`;
}

function renderDetail(member, card) {
  const cells = [];
  for (let i = 0; i < card.required; i++) {
    cells.push(`<button type="button" class="progress-cell${i < card.successes ? ' filled' : ''}" data-progress-cell="${i}" title="Отметить +1 успех" aria-label="Успех ${i + 1}"></button>`);
  }
  const pb = getProficiencyBonus(member.level || 1);
  const used = Number(member.restActivityCount) || 0;
  const restFull = used >= pb;
  const finishDisabled = card.restDone || restFull;
  return `
    <div class="progress-head">
      <button type="button" class="secondary small" data-progress-back="categories">← Назад</button>
      <span class="progress-title">${escapeHtml(card.title)}</span>
      <button type="button" class="small secondary progress-delete-btn" data-progress-delete="${card.id}" title="Удалить обучение" aria-label="Удалить обучение">🗑</button>
    </div>
    <div class="progress-detail-grid">
      <div class="progress-detail-item"><span>Сложность</span><b>${card.dc}</b></div>
      <div class="progress-detail-item"><span>Нужно успехов</span><b>${card.required}</b></div>
      ${card.type === 'language' ? `<div class="progress-detail-item"><span>Время</span><b>${card.timeDays} дн.</b></div>` : ''}
      <div class="progress-detail-item progress-detail-check"><span>Проверка</span><b>${getCheckText(member, card)}</b></div>
    </div>
    <label class="progress-mentor-toggle">
      <input type="checkbox" data-progress-mentor="${card.id}" ${card.mentor ? 'checked' : ''}>
      <span>Наставник (преимущество)</span>
    </label>
    <div class="progress-success-row">
      <label for="progress-success-input">Успехов вручную:</label>
      <input type="number" id="progress-success-input" data-progress-successes="${card.id}" min="0" max="${card.required}" step="1" value="${card.successes}">
      <span class="progress-success-total">/ ${card.required}</span>
    </div>
    <div class="progress-cells">${cells.join('')}</div>
    <div class="actions progress-detail-actions">
      <button type="button" class="small ${card.restDone ? 'secondary' : 'success-btn'}" data-progress-finish="${card.id}" ${finishDisabled ? 'disabled' : ''} title="${restFull && !card.restDone ? 'Лимит деятельности за отдых исчерпан' : 'Засчитать деятельность за отдых'}">${card.restDone ? 'Завершено' : 'Завершить'}</button>
      <button type="button" class="success-btn" data-progress-apply="${card.id}" ${card.successes >= card.required ? '' : 'disabled'}>Применить</button>
    </div>
    <div class="error" data-progress-detail-error></div>`;
}

function renderProgress() {
  const root = $('progress-root');
  if (!root) return;
  const member = getMember();
  if (!member) {
    root.innerHTML = '<div class="empty">Персонаж не найден</div>';
    return;
  }

  if (view === 'category' && currentCategory) {
    root.innerHTML = renderCategory(member, currentCategory);
    return;
  }
  if (view === 'detail' && currentCardId) {
    const card = member.progress.find(item => item.id === currentCardId);
    if (card) {
      root.innerHTML = renderDetail(member, card);
      return;
    }
    view = currentCategory ? 'category' : 'categories';
    currentCardId = null;
  }
  root.innerHTML = renderCategories(member);
}

/* ============================================================
   ОБРАБОТЧИКИ
   ============================================================ */

function handleCreate(type) {
  const member = getMember();
  const root = $('progress-root');
  if (!member || !root) return;
  const errEl = root.querySelector('[data-progress-create-error]');
  const setErr = msg => { if (errEl) errEl.textContent = msg || ''; };
  setErr('');
  ensureMemberData(member);

  let result = null;
  if (type === 'ability') {
    const sel = root.querySelector('[data-progress-new="abilityKey"]');
    result = buildAbilityCard(member, sel ? sel.value : '');
  } else if (type === 'skill') {
    const sel = root.querySelector('[data-progress-new="skillTarget"]');
    const value = sel ? sel.value : '';
    const [skillKey, mode] = value.split(':');
    result = buildSkillCard(member, skillKey, mode);
  } else if (type === 'tool') {
    const input = root.querySelector('[data-progress-new="toolName"]');
    result = buildToolCard(member, input ? input.value : '');
  } else if (type === 'language') {
    const input = root.querySelector('[data-progress-new="languageName"]');
    result = buildLanguageCard(member, input ? input.value : '');
  } else if (type === 'armor') {
    const sel = root.querySelector('[data-progress-new="armorKey"]');
    result = buildArmorCard(member, sel ? sel.value : '');
  } else if (type === 'weapon') {
    const weaponSel = root.querySelector('[data-progress-new="weaponName"]');
    const abilitySel = root.querySelector('[data-progress-new="weaponAbility"]');
    result = buildWeaponCard(member, weaponSel ? weaponSel.value : '', abilitySel ? abilitySel.value : 'str');
  }

  if (!result || result.error) {
    setErr(result ? result.error : 'Не удалось создать обучение');
    return;
  }
  member.progress.push(result.card);
  persist();
  currentCardId = null;
  currentCategory = null;
  view = 'categories';
  flashMessage = `Создано обучение: ${result.card.title}`;
  renderProgress();
}

function handleApply() {
  const member = getMember();
  if (!member || !currentCardId) return;
  const card = member.progress.find(item => item.id === currentCardId);
  if (!card) return;
  if (card.successes < card.required) return;
  const title = card.title;
  applyCard(member, card);
  currentCardId = null;
  currentCategory = null;
  view = 'categories';
  flashMessage = `Применено: ${title}`;
  renderProgress();
}

function handleFinishCard(cardId) {
  const member = getMember();
  if (!member) return;
  const card = member.progress.find(item => item.id === cardId);
  if (!card || card.restDone) return;
  const pb = getProficiencyBonus(member.level || 1);
  const used = Number(member.restActivityCount) || 0;
  if (used >= pb) return;
  card.restDone = true;
  member.restActivityCount = used + 1;
  persist();
  renderProgress();
}

function handleResetRest() {
  const member = getMember();
  if (!member) return;
  member.restActivityCount = 0;
  (member.progress || []).forEach(card => {
    if (card) card.restDone = false;
  });
  persist();
  renderProgress();
}

function handleClick(e) {
  const target = e.target;
  if (!target || !target.closest) return;
  const root = $('progress-root');
  if (!root) return;

  const categoryBtn = target.closest('[data-progress-category]');
  if (categoryBtn) {
    currentCategory = categoryBtn.dataset.progressCategory;
    view = 'category';
    currentCardId = null;
    flashMessage = '';
    renderProgress();
    return;
  }

  const backBtn = target.closest('[data-progress-back]');
  if (backBtn) {
    view = 'categories';
    currentCategory = null;
    currentCardId = null;
    flashMessage = '';
    renderProgress();
    return;
  }

  const openBtn = target.closest('[data-progress-open]');
  if (openBtn) {
    currentCardId = openBtn.dataset.progressOpen;
    view = 'detail';
    flashMessage = '';
    renderProgress();
    return;
  }

  const deleteBtn = target.closest('[data-progress-delete]');
  if (deleteBtn) {
    deleteCard(deleteBtn.dataset.progressDelete);
    return;
  }

  const finishBtn = target.closest('[data-progress-finish]');
  if (finishBtn) {
    handleFinishCard(finishBtn.dataset.progressFinish);
    return;
  }

  const resetRestBtn = target.closest('[data-progress-reset-rest]');
  if (resetRestBtn) {
    handleResetRest();
    return;
  }

  const createBtn = target.closest('[data-progress-create]');
  if (createBtn) {
    handleCreate(createBtn.dataset.progressCreate);
    return;
  }

  const cellBtn = target.closest('[data-progress-cell]');
  if (cellBtn) {
    const member = getMember();
    if (!member || !currentCardId) return;
    const card = member.progress.find(item => item.id === currentCardId);
    if (!card || card.successes >= card.required) return;
    card.successes += 1;
    persist();
    renderProgress();
    return;
  }

  const applyBtn = target.closest('[data-progress-apply]');
  if (applyBtn) {
    handleApply();
  }
}

function handleChange(e) {
  const target = e.target;
  if (!target || !target.closest) return;
  const root = $('progress-root');
  const member = getMember();
  if (!root || !member) return;

  const successInput = target.closest('[data-progress-successes]');
  if (successInput) {
    const card = member.progress.find(item => item.id === successInput.dataset.progressSuccesses);
    if (!card) return;
    let value = parseInt(successInput.value, 10);
    if (isNaN(value)) value = 0;
    card.successes = Math.max(0, Math.min(card.required, value));
    persist();
    renderProgress();
    return;
  }

  const mentorCb = target.closest('[data-progress-mentor]');
  if (mentorCb) {
    const card = member.progress.find(item => item.id === mentorCb.dataset.progressMentor);
    if (!card) return;
    card.mentor = mentorCb.checked;
    persist();
    return;
  }

  const weaponSel = target.closest('[data-progress-new="weaponName"]');
  if (weaponSel) {
    const option = weaponSel.options[weaponSel.selectedIndex];
    const abilitySel = root.querySelector('[data-progress-new="weaponAbility"]');
    if (option && abilitySel && option.dataset.ability) abilitySel.value = option.dataset.ability;
  }
}

export function initProgressionHandlers() {
  if (handlersInitialized) return;
  handlersInitialized = true;
  const root = $('progress-root');
  if (!root) return;
  root.addEventListener('click', handleClick);
  root.addEventListener('change', handleChange);
}

export function openProgressionForMember(memberId) {
  const member = state.members.find(m => m.id === memberId);
  if (!member) return;
  ensureMemberData(member);
  currentMemberId = memberId;
  view = 'categories';
  currentCategory = null;
  currentCardId = null;
  flashMessage = '';
  const modal = $('modal-character-progress');
  if (modal) modal.style.display = 'flex';
  renderProgress();
}
