/* ============================================================
   SOSTAV.JS — Логика раздела «Состав»
   ============================================================ */

import {
  $, state, persist,
  escapeHtml, escapeAttr, cssEscape,
  ensureAccount, formatMoney,
  DND_CLASSES, HOMEBREW_CLASSES, CLASS_SEPARATOR, DND_LEVELS,
  getMaxPlayerLevel,
  createDefaultAbilities, createDefaultSkills, createDefaultSavingThrows,
  createDefaultArmorProficiencies, createDefaultWeaponProficiencies,
  createDefaultAppearance, getPassivePerception
} from './core.js';

import { showConfirm, showSaveChangesDialog } from './dialogi.js';

import {
  renderCharacterSheetEditor, readCharacterSheet
} from './character-sheet.js';

import { openProgressionForMember } from './progression.js';

import { openInventoryForMember, initInventoryHandlers } from './inventory.js';
import { openAppearanceForMember, initAppearanceHandlers } from './appearance.js';

import { LANGUAGES } from './character-options.js';
import { SPECIES } from './species-data.js';

/* ============================================================
   ВСПОМОГАТЕЛЬНЫЕ
   ============================================================ */

export function getPlayers() {
  return state.members.filter(m => m.type === 'Игрок' && !m.fired);
}

function getEffectiveLevel(m) {
  if (m.type === 'НИП') return getMaxPlayerLevel();
  return m.level || 1;
}

function getSecondClassLevel(mainLevel) {
  const lvl = Math.max(1, Math.min(20, parseInt(mainLevel, 10) || 1));
  return Math.floor((lvl - 1) / 3) + 1;
}

function buildMemberSubtitle(m) {
  const parts = [];
  const isNPC = m.type === 'НИП';
  if (isNPC && m.rank) parts.push(`Звание: ${m.rank}`);
  if (m.species) parts.push(m.species);
  const lvl = getEffectiveLevel(m);
  if (!isNPC && m.classes && m.classes.length) {
    const cls = m.classes.filter(c => c && c.trim());
    if (cls.length === 1) parts.push(cls[0]);
    else if (cls.length > 1) parts.push(`${cls[0]} ${lvl} / ${cls[1]} ${getSecondClassLevel(lvl)}`);
  }
  if (lvl) parts.push(`${lvl} уровень`);
  return parts.join('. ');
}

/* ============================================================
   ОТРИСОВКА СПИСКА
   ============================================================ */

export function renderMembers() {
  const list = $('members-list');
  if (!list) return;

  if (!state.members.length) {
    list.innerHTML = '<div class="empty">Пока никого нет</div>';
    return;
  }

  const sorted = [...state.members].sort((a, b) => {
    const groupA = (a.fired ? 2 : 0) + (a.type === 'Игрок' ? 0 : 1);
    const groupB = (b.fired ? 2 : 0) + (b.type === 'Игрок' ? 0 : 1);
    if (groupA !== groupB) return groupA - groupB;
    return a.name.localeCompare(b.name);
  });

  list.innerHTML = '';
  sorted.forEach(m => {
    const card = document.createElement('div');
    card.className = 'member-card' + (m.fired ? ' fired' : '');

    const roleLabel = m.fired ? 'Уволен' : m.type;
    const subtitle = buildMemberSubtitle(m);

    card.innerHTML = `
      <div class="member-row">
        <div class="member-info">
          <span class="mc-name">${escapeHtml(m.name)}</span>
          <span class="mc-role ${m.type === 'Игрок' ? 'player' : 'npc'}">${roleLabel}</span>
          ${subtitle ? `<div class="mc-titles"><span>${escapeHtml(subtitle)}</span></div>` : ''}
        </div>
        <div class="member-row-actions">
          ${m.type === 'Игрок' ? `<button class="small secondary" data-open-inventory="${m.id}">Инвентарь</button>` : ''}
          <button class="small success-btn" data-open-card="${m.id}">Карточка</button>
          <button class="danger small" data-fire="${m.id}">Уволить</button>
        </div>
      </div>
    `;
    list.appendChild(card);
  });

  list.querySelectorAll('[data-open-card]').forEach(el => {
    el.addEventListener('click', () => openCharacterCard(el.dataset.openCard));
  });

  list.querySelectorAll('[data-open-inventory]').forEach(el => {
    el.addEventListener('click', () => openInventoryForMember(el.dataset.openInventory));
  });

  list.querySelectorAll('[data-fire]').forEach(el => {
    el.addEventListener('click', () => fireMember(el.dataset.fire));
  });
}

/* ============================================================
   КАРТОЧКА ПЕРСОНАЖА
   ============================================================ */

function populateClassSelect(select) {
  if (!select || select.options.length > 0) return;
  DND_CLASSES.forEach(c => {
    const opt = document.createElement('option');
    opt.value = c;
    opt.textContent = c;
    select.appendChild(opt);
  });
  const separator = document.createElement('option');
  separator.disabled = true;
  separator.value = '';
  separator.textContent = CLASS_SEPARATOR;
  select.appendChild(separator);
  HOMEBREW_CLASSES.forEach(c => {
    const opt = document.createElement('option');
    opt.value = c;
    opt.textContent = c;
    select.appendChild(opt);
  });
}

function fillClassSelects(prefix) {
  const classSel = $(prefix + '-class');
  const class2Sel = $(prefix + '-class2');
  populateClassSelect(classSel);
  populateClassSelect(class2Sel);
  const levelSel = $(prefix + '-level');
  if (levelSel && levelSel.options.length === 0) {
    DND_LEVELS.forEach(l => {
      const opt = document.createElement('option');
      opt.value = l;
      opt.textContent = l;
      levelSel.appendChild(opt);
    });
  }
}

function fillSpeciesSelect(currentValue) {
  const select = $('cc-species');
  if (!select) return;
  const current = currentValue != null ? currentValue : select.value;
  const names = SPECIES.map(s => s.name).filter(Boolean).sort((a, b) => a.localeCompare(b, 'ru'));
  select.innerHTML = '<option value="">— выберите вид —</option>' + names.map(name =>
    `<option value="${escapeAttr(name)}">${escapeHtml(name)}</option>`
  ).join('');
  if (current && !names.includes(current)) {
    const opt = document.createElement('option');
    opt.value = current;
    opt.textContent = current;
    select.appendChild(opt);
  }
  select.value = current || '';
}

function updateClassLevelLabels() {
  const mainLvl = parseInt($('cc-level') ? $('cc-level').value : '1', 10) || 1;
  const secondLvl = getSecondClassLevel(mainLvl);
  const l1 = $('cc-class1-level');
  const l2 = $('cc-class2-level');
  if (l1) l1.textContent = `ур. ${mainLvl}`;
  if (l2) l2.textContent = `ур. ${secondLvl}`;
}

let cardInitialSnapshot = '';

function getCardSnapshot() {
  const modal = $('modal-character-card');
  if (!modal) return '';
  const fields = Array.from(modal.querySelectorAll('input, select, textarea'))
    .filter(el => !el.matches('[data-language-select], [data-tool-select]'))
    .map(el => {
      const key = el.id || [el.dataset.ability, el.dataset.armorProf, el.dataset.weaponProf].filter(Boolean).join('_');
      if (el.type === 'checkbox') return `${key}:${el.checked ? '1' : '0'}`;
      return `${key}:${el.value}`;
    });
  const skillStates = Array.from(modal.querySelectorAll('[data-skill-toggle]')).map(el => `${el.dataset.skillToggle}:${el.dataset.state}`);
  const saveStates = Array.from(modal.querySelectorAll('[data-save-toggle]')).map(el => `${el.dataset.saveToggle}:${el.dataset.state}`);
  const sheet = $('cc-sheet');
  const exhaustion = sheet ? (sheet.dataset.exhaustion || '0') : '0';
  const tags = Array.from(modal.querySelectorAll('[data-tag-item]')).map(el => `${el.dataset.tagItem}:${el.dataset.value}`);
  const class2Visible = $('cc-class2-wrapper') ? $('cc-class2-wrapper').style.display : '';
  return JSON.stringify({ fields, skillStates, saveStates, exhaustion, tags, class2Visible });
}

export async function requestCloseCharacterCard() {
  const modal = $('modal-character-card');
  if (!modal || modal.style.display === 'none') return;
  if (getCardSnapshot() === cardInitialSnapshot) {
    modal.style.display = 'none';
    return;
  }
  const choice = await showSaveChangesDialog();
  if (choice === 'save') {
    saveCharacterCard();
  } else if (choice === 'discard') {
    modal.style.display = 'none';
  }
}

function openCharacterCard(id) {
  const m = state.members.find(x => x.id === id);
  if (!m) return;

  const modal = $('modal-character-card');
  if (!modal) return;
  modal.classList.toggle('npc-card', m.type === 'НИП');

  fillClassSelects('cc');
  fillSpeciesSelect(m.species || '');

  $('cc-id').value = m.id;
  $('cc-name').value = m.name;
  $('cc-level').value = m.level || 1;
  $('cc-class').value = (m.classes && m.classes[0]) ? m.classes[0] : DND_CLASSES[0];
  const c2 = (m.classes && m.classes[1]) ? m.classes[1] : '';
  if (c2) {
    $('cc-class2').value = c2;
    $('cc-class2-wrapper').style.display = 'flex';
    $('cc-add-class').style.display = 'none';
  } else {
    $('cc-class2-wrapper').style.display = 'none';
    $('cc-add-class').style.display = 'inline-flex';
  }
  updateClassLevelLabels();
  $('cc-maxhp').value = m.maxHp || 10;
  $('cc-ac').value = m.ac || 10;
  $('cc-speed').value = m.speed !== undefined ? m.speed : 30;
  $('cc-info').value = m.info || '';
  renderCharacterSheetEditor('cc', m);
  const errEl = $('cc-error');
  if (errEl) errEl.textContent = '';

  cardInitialSnapshot = getCardSnapshot();
  modal.style.display = 'flex';
}

function saveCharacterCard() {
  const errEl = $('cc-error');
  if (errEl) errEl.textContent = '';

  const id = $('cc-id').value;
  const m = state.members.find(x => x.id === id);
  if (!m) return;

  const newName = $('cc-name').value.trim();
  if (!newName) { if (errEl) errEl.textContent = 'Введите имя'; return; }

  if (newName !== m.name) {
    const dup = state.members.find(x => x.id !== id && x.name.toLowerCase() === newName.toLowerCase());
    if (dup) { if (errEl) errEl.textContent = 'Персонаж с таким именем уже есть'; return; }
    if (m.type === 'Игрок') {
      if (state.accounts[m.name]) {
        state.accounts[newName] = state.accounts[m.name];
        delete state.accounts[m.name];
      } else {
        ensureAccount(newName);
      }
    }
    m.name = newName;
  }

  if (m.type === 'НИП') {
    m.species = $('cc-species').value.trim();
    m.info = $('cc-info').value;
    m.level = getMaxPlayerLevel();
    persist();
    cardInitialSnapshot = getCardSnapshot();
    renderMembers();
    if (typeof window.__renderHeader === 'function') window.__renderHeader();
    return;
  }

  m.species = $('cc-species').value.trim();
  m.level = parseInt($('cc-level').value, 10) || 1;
  const cls1 = $('cc-class').value;
  const cls2Visible = $('cc-class2-wrapper').style.display !== 'none';
  const cls2 = cls2Visible ? $('cc-class2').value : '';
  m.classes = [];
  if (cls1) m.classes.push(cls1);
  if (cls2 && cls2 !== cls1) m.classes.push(cls2);
  m.maxHp = parseInt($('cc-maxhp').value, 10) || 10;
  m.hp = m.maxHp;
  m.ac = parseInt($('cc-ac').value, 10) || 10;
  const sheet = readCharacterSheet('cc');
  m.abilities = sheet.abilities;
  m.skills = sheet.skills;
  m.savingThrows = sheet.savingThrows;
  m.armorProficiencies = sheet.armorProficiencies;
  m.weaponProficiencies = sheet.weaponProficiencies;
  m.languages = sheet.languages;
  m.tools = sheet.tools;
  m.exhaustion = sheet.exhaustion;
  m.passivePerception = sheet.passivePerception;
  m.speed = parseInt($('cc-speed').value, 10) || 0;
  m.info = $('cc-info').value;

  // Синхронизируем бойца в энкаунтере, если персонаж уже добавлен в бой
  if (state.encounter && Array.isArray(state.encounter.combatants)) {
    state.encounter.combatants.forEach(c => {
      if (c && c.refId === m.id) {
        c.hp = m.hp;
        c.maxHp = m.maxHp;
        c.ac = m.ac;
        c.passivePerception = m.passivePerception;
      }
    });
  }

  persist();
  cardInitialSnapshot = getCardSnapshot();
  renderMembers();
  if (typeof window.__renderBank === 'function') window.__renderBank();
  if (typeof window.__renderHeader === 'function') window.__renderHeader();
}

/* ============================================================
   ДОБАВЛЕНИЕ НИПА
   ============================================================ */

export function addNPC() {
  const id = Date.now() + '_' + Math.random().toString(36).slice(2, 7);
  const level = getMaxPlayerLevel();
  const abilities = createDefaultAbilities();
  const skills = createDefaultSkills();
  state.members.push({
    id, name: 'Новый НИП',
    type: 'НИП', fired: false,
    rank: '', position: '', info: '', expanded: false,
    species: '', classes: [],
    level,
    hp: 10, maxHp: 10, ac: 10,
    abilities, skills,
    savingThrows: createDefaultSavingThrows(),
    armorProficiencies: createDefaultArmorProficiencies(),
    weaponProficiencies: createDefaultWeaponProficiencies(),
    languages: [], tools: [], learnedWeapons: [], inventory: [], appearance: createDefaultAppearance(),
    progress: [], restActivityCount: 0,
    exhaustion: 0,
    passivePerception: getPassivePerception(abilities, skills, level),
    weight: 0, speed: 30
  });
  persist();
  renderMembers();
  if (typeof window.__renderHeader === 'function') window.__renderHeader();
}

/* ============================================================
   УВОЛЬНЕНИЕ = полное удаление
   ============================================================ */

async function fireMember(id) {
  const m = state.members.find(x => x.id === id);
  if (!m) return;

  let balance = 0;
  if (state.accounts[m.name]) {
    const a = state.accounts[m.name];
    balance = a.personalIn - a.personalOut + a.commonShare - a.commonExpenseShare;
  }

  const ok = await showConfirm(`Уволить и удалить «${m.name}»?`);
  if (!ok) return;

  if (m.type === 'Игрок' && balance !== 0) {
    const give = await showConfirm(`У сотрудника вклад в банке: ${formatMoney(balance)}. Выдать?`);
    if (give) ensureAccount(m.name).personalIn -= balance;
  }

  state.members = state.members.filter(x => x.id !== id);
  persist();
  renderMembers();
  if (typeof window.__renderBank === 'function') window.__renderBank();
  if (typeof window.__renderHeader === 'function') window.__renderHeader();
}

/* ============================================================
   ИНИЦИАЛИЗАЦИЯ
   ============================================================ */

function initMembersLanguageCheck() {
  const sel = $('members-language');
  const resultEl = $('members-language-result');
  const checkBtn = $('btn-check-members-language');
  if (!sel || !checkBtn || !resultEl) return;
  if (sel.options.length === 0) {
    LANGUAGES.forEach(lang => {
      const opt = document.createElement('option');
      opt.value = lang;
      opt.textContent = lang;
      sel.appendChild(opt);
    });
  }
  checkBtn.addEventListener('click', () => {
    const language = sel.value;
    const knowers = state.members.filter(m =>
      m && !m.fired &&
      Array.isArray(m.languages) &&
      m.languages.some(lang => String(lang).toLowerCase() === language.toLowerCase())
    );
    if (knowers.length) {
      resultEl.className = 'member-lang-result success';
      resultEl.textContent = `Язык «${language}» знают: ${knowers.map(m => m.name).join(', ')}`;
    } else {
      resultEl.className = 'member-lang-result empty-result';
      resultEl.textContent = `Никто из персонажей не обучен языку «${language}»`;
    }
  });
}

export function initSostavHandlers() {
  initMembersLanguageCheck();
  initInventoryHandlers();
  initAppearanceHandlers();
  const btn = $('btn-add-npc');
  if (btn) btn.addEventListener('click', addNPC);

  const btnSave = $('btn-save-character-card');
  if (btnSave) btnSave.addEventListener('click', saveCharacterCard);
  const btnProgress = $('btn-character-progress');
  if (btnProgress) btnProgress.addEventListener('click', () => {
    const memberId = $('cc-id') ? $('cc-id').value : '';
    if (memberId) openProgressionForMember(memberId);
  });
  const btnAppearance = $('btn-character-appearance');
  if (btnAppearance) btnAppearance.addEventListener('click', () => {
    const memberId = $('cc-id') ? $('cc-id').value : '';
    if (memberId) openAppearanceForMember(memberId);
  });
  const btnCancel = $('btn-cancel-character-card');
  if (btnCancel) btnCancel.addEventListener('click', requestCloseCharacterCard);

  // Мультикласс в карточке
  const ccAdd = $('cc-add-class');
  if (ccAdd) ccAdd.addEventListener('click', () => {
    $('cc-class2-wrapper').style.display = 'flex';
    $('cc-add-class').style.display = 'none';
    updateClassLevelLabels();
  });
  const ccRemove = $('cc-remove-class');
  if (ccRemove) ccRemove.addEventListener('click', () => {
    $('cc-class2-wrapper').style.display = 'none';
    $('cc-add-class').style.display = 'inline-flex';
    updateClassLevelLabels();
  });
  const ccLevel = $('cc-level');
  if (ccLevel) ccLevel.addEventListener('change', updateClassLevelLabels);
}

/* ============================================================
   СБРОС РАСКРЫТИЯ ПРИ ОТКРЫТИИ ВКЛАДКИ
   ============================================================ */

export function collapseAllMembers() {
  state.members.forEach(m => { m.expanded = false; });
  persist();
}
