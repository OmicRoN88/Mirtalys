/* ============================================================
   REFERENCE.JS — Справочники (Мирталис)
   Кнопка «Справочники» добавляется в главное меню автоматически.
   Стили окна — в style.css (классы .ref-*), здесь только логика.
   ============================================================ */

import { escapeHtml, escapeAttr, ABILITIES } from './core.js';
import { DISEASES_INTRO, DISEASES } from './diseases-data.js';
import {
  CRIT_FAIL_TABLES, CONDITIONS, WILD_MAGIC_TABLES, CHASE_INFO_HTML
} from './reference-data.js';
import { FEATS, FEAT_CATEGORIES, FEAT_PROFICIENCIES, FEAT_REQUIREMENTS } from './feats-data.js';
import { BACKGROUNDS, BACKGROUND_SKILLS, BACKGROUND_TOOLS, BACKGROUND_FEATS } from './backgrounds-data.js';
import { CLASSES } from './classes-data.js';
import { SPECIES } from './species-data.js';
import {
  EQUIPMENT, EQUIPMENT_GROUPS, EQUIPMENT_WEAPON_PROPERTIES,
  EQUIPMENT_WEAPON_MASTERIES, EQUIPMENT_ARMOR_CATEGORIES, EQUIPMENT_CRAFTING_TOOLS
} from './equipment-data.js';
import { SPELLCIRCLES_HTML } from './spellcircles-data.js';
import {
  SPELLS, SPELL_SCHOOLS, SPELL_CLASSES, SPELL_LEVEL_LABELS,
  SPELL_CAST_TIMES, SPELL_SAVE_THROWS, SPELL_AREAS
} from './spells-data.js';
import {
  ITEMS, ITEM_TYPES, ITEM_RARITIES, ITEM_CLASSES, ITEM_ATTUNEMENTS,
  ITEM_WEAPONS, ITEM_ARMORS, ITEM_TOOLS
} from './items-data.js';
import { TRINKETS } from './trinkets-data.js';
import { SRD_ATTRIBUTION } from './dnd-sources.js';

const TABS = [
  { id: 'spells',      name: 'Заклинания' },
  { id: 'items',       name: 'Магические предметы' },
  { id: 'equipment',   name: 'Снаряжение' },
  { id: 'trinkets',    name: 'Безделушки' },
  { id: 'bestiary',    name: 'Бестиарий' },
  { id: 'classes',     name: 'Классы' },
  { id: 'species',     name: 'Виды' },
  { id: 'feats',       name: 'Черты' },
  { id: 'backgrounds', name: 'Предыстории' },
  { id: 'conditions',  name: 'Состояния' },
  { id: 'diseases',    name: 'Болезни' },
  { id: 'mechanics',   name: 'Игровые механики', soon: true },
  { id: 'spellcircles', name: 'Круг. закл.' },
  { id: 'chase',       name: 'Погоня' },
  { id: 'wild',        name: 'Дикая магия' },
  { id: 'crits',       name: 'Крит. провалы' }
];

const CHASE_STORAGE_KEY = 'mirtalis_chase_progress_v1';

let refWindow = null;
let refTabsEl = null;
let refContent = null;
let currentTab = 'spells';
let subView = null; // { type: 'crit'|'wild', key }

// Бестиарий: большой модуль данных подключается лениво при первом открытии вкладки
let bestiaryModule = null;
let bestiaryById = new Map();
let bestiaryLoading = null;
let bestiarySearchTimer = null;
let bestiary2014Loaded = false;
let bestiary2014Loading = null;
const BESTIARY_BATCH_SIZE = 120;
let bestiaryFiltered = [];
let bestiaryRenderedCount = 0;
let bestiaryMoreObserver = null;

// Безделушки: последний выпавший результат (в рамках сессии)
let lastTrinketIndex = null;

// Выбранные плитки в разделах (null — показывается список)
const activeTile = {
  classes: null,
  species: null,
  backgrounds: null,
  feats: null,
  conditions: null,
  diseases: null,
  equipment: null
};
// Выбранный подкласс для каждого класса: { [classId]: index | undefined }
let classSubclass = {};

const SOURCE_ORDER = [
  "Player's Handbook 2024",
  'Arcana Unleashed',
  'Eberron: Forge of the Artificer',
  'Forgotten Realms: Heroes of Faerun',
  'Ravenloft: The Horrors Within',
  "Astarion's Book of Hungers",
  'Lorwyn: First Light'
];

const BACKGROUND_RULES_HTML = `
  <p>Предыстория описывает, кем персонаж был до того, как стать искателем приключений, и задаёт его прошлое, навыки и стартовое снаряжение. При выборе предыстории вы получаете:</p>
  <ul class="ref-effect-list">
    <li><strong>Характеристики.</strong> Указанные в предыстории три характеристики увеличиваются: одну можно повысить на 2, а другую — на 1, либо все три — на 1 (значение характеристики не может превышать 20).</li>
    <li><strong>Черту происхождения.</strong> Персонаж получает указанную в предыстории черту происхождения.</li>
    <li><strong>Владение навыками.</strong> Два указанных в предыстории навыка.</li>
    <li><strong>Владение инструментом.</strong> Один указанный в предыстории инструмент.</li>
    <li><strong>Снаряжение.</strong> Указанный в предыстории стартовый набор снаряжения либо деньги вместо него.</li>
  </ul>`;

// Сортировка списков (по разделам)
const listSort = {
  spells: { field: 'name', dir: 'asc' },
  items: { field: 'name', dir: 'asc' },
  bestiary: { field: 'name', dir: 'asc' },
  feats: { field: 'name', dir: 'asc' }
};

const SORT_OPTIONS = {
  spells: [
    { id: 'name', label: 'Название' },
    { id: 'level', label: 'Уровень' },
    { id: 'school', label: 'Школа' }
  ],
  items: [
    { id: 'name', label: 'Название' },
    { id: 'type', label: 'Тип' },
    { id: 'rarity', label: 'Редкость' }
  ],
  bestiary: [
    { id: 'name', label: 'Название' },
    { id: 'cr', label: 'Опасность' },
    { id: 'type', label: 'Тип' },
    { id: 'size', label: 'Размер' }
  ],
  feats: [
    { id: 'name', label: 'Название' },
    { id: 'category', label: 'Категория' },
    { id: 'ability', label: 'Характеристика' }
  ]
};

const listFilters = {
  feats: { query: '', category: 'all', abilities: [], proficiencies: [], requirements: [] },
  backgrounds: { query: '', ability: 'all', skills: [], feat: [], tool: [] },
  spells: {
    query: '', level: [], school: [], class: [], concentration: [], ritual: [],
    castingTime: [], save: [], area: []
  },
  items: {
    query: '', type: [], rarity: [], class: [], attunement: [], weapon: [], armor: [], tool: []
  },
  bestiary: {
    query: '', edition: [], size: [], type: [], cr: [], habitat: [], treasure: [],
    unique: [], languages: [], speed: []
  },
  classes: { query: '' },
  species: { query: '' },
  equipment: {
    query: '', group: [], property: [], mastery: [], armor: [], craftTool: []
  }
};

function resetTabSelection(tabId) {
  if (Object.prototype.hasOwnProperty.call(activeTile, tabId)) activeTile[tabId] = null;
  if (tabId === 'classes') classSubclass = {};
}

function createEmptyChaseSide(conMod = 0) {
  return { successes: [false, false, false], conMod, dashes: 0 };
}

function normalizeChaseSide(side) {
  if (Array.isArray(side)) {
    // Старый формат: просто массив из трёх успехов
    return {
      successes: [0, 1, 2].map(i => !!side[i]),
      conMod: 0,
      dashes: 0
    };
  }
  if (side && typeof side === 'object') {
    const successes = Array.isArray(side.successes)
      ? [0, 1, 2].map(i => !!side.successes[i])
      : [false, false, false];
    const rawMod = Number(side.conMod);
    const conMod = Number.isFinite(rawMod) ? Math.max(-10, Math.min(20, Math.round(rawMod))) : 0;
    const rawDashes = Number(side.dashes);
    const dashes = Number.isFinite(rawDashes) ? Math.max(0, Math.round(rawDashes)) : 0;
    return { successes, conMod, dashes };
  }
  return createEmptyChaseSide();
}

function loadChaseProgress() {
  try {
    const raw = JSON.parse(localStorage.getItem(CHASE_STORAGE_KEY));
    if (raw && raw.chaser && raw.evader) {
      return { chaser: normalizeChaseSide(raw.chaser), evader: normalizeChaseSide(raw.evader) };
    }
  } catch (e) { /* игнорируем повреждённое сохранение */ }
  return { chaser: createEmptyChaseSide(), evader: createEmptyChaseSide() };
}

let chaseProgress = loadChaseProgress();

function saveChaseProgress() {
  try {
    localStorage.setItem(CHASE_STORAGE_KEY, JSON.stringify(chaseProgress));
  } catch (e) { /* localStorage недоступен */ }
}

/* ---------- Окно (создаётся лениво при первом открытии) ---------- */

function ensureWindow() {
  if (refWindow) return;

  refWindow = document.createElement('div');
  refWindow.className = 'modal-overlay';
  refWindow.id = 'modal-reference';
  refWindow.style.display = 'none';

  const box = document.createElement('div');
  box.className = 'modal';

  const closeBtn = document.createElement('button');
  closeBtn.className = 'modal-close';
  closeBtn.textContent = '×';
  closeBtn.setAttribute('data-close', '');
  closeBtn.addEventListener('click', () => {
    setTabsMenuOpen(false);
    refWindow.style.display = 'none';
  });

  const title = document.createElement('h2');
  title.textContent = 'Справочники';

  refTabsEl = document.createElement('div');
  refTabsEl.className = 'ref-tabs';

  const tabsToggle = document.createElement('button');
  tabsToggle.type = 'button';
  tabsToggle.className = 'ref-tabs-toggle';
  tabsToggle.setAttribute('aria-expanded', 'false');
  tabsToggle.setAttribute('aria-controls', 'ref-tabs-menu');
  tabsToggle.innerHTML = '<span class="ref-tabs-bars" aria-hidden="true"><span></span><span></span><span></span></span><span class="ref-tabs-current"></span>';
  tabsToggle.addEventListener('click', e => {
    e.stopPropagation();
    setTabsMenuOpen(!refTabsEl.classList.contains('open'));
  });
  refTabsEl.appendChild(tabsToggle);

  const tabsMenu = document.createElement('div');
  tabsMenu.className = 'ref-tabs-menu';
  tabsMenu.id = 'ref-tabs-menu';
  TABS.forEach(t => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'ref-tab';
    b.dataset.tab = t.id;
    b.textContent = t.name;
    b.addEventListener('click', () => {
      subView = null;
      resetTabSelection(t.id);
      setTabsMenuOpen(false);
      renderTab(t.id);
    });
    tabsMenu.appendChild(b);
  });
  refTabsEl.appendChild(tabsMenu);

  refContent = document.createElement('div');
  refContent.className = 'ref-content';
  // Делегирование: раскрытие строк, переходы внутри справочников, погоня
  refContent.addEventListener('click', e => {
    const msAction = e.target.closest('[data-ref-ms-action]');
    if (msAction) {
      const details = msAction.closest('.ref-ms');
      if (!details) return;
      const checkboxes = [...details.querySelectorAll('input[type="checkbox"]')];
      const field = checkboxes.length ? checkboxes[0].dataset.refFilter : null;
      const filters = listFilters[currentTab];
      if (!field || !filters || !Array.isArray(filters[field])) return;
      if (msAction.dataset.refMsAction === 'all') {
        checkboxes.forEach(cb => { cb.checked = true; });
        filters[field] = checkboxes.map(cb => cb.value);
      } else {
        checkboxes.forEach(cb => { cb.checked = false; });
        filters[field] = [];
      }
      const summary = details.querySelector('summary');
      if (summary) summary.textContent = getMultiSelectSummaryText(details);
      details.open = false;
      updateRefItemsList();
      return;
    }

    const sortDirBtn = e.target.closest('[data-ref-sort-dir]');
    if (sortDirBtn) {
      const state = listSort[currentTab];
      if (!state) return;
      state.dir = state.dir === 'asc' ? 'desc' : 'asc';
      const asc = state.dir === 'asc';
      sortDirBtn.textContent = asc ? '↑' : '↓';
      sortDirBtn.title = asc ? 'По возрастанию' : 'По убыванию';
      sortDirBtn.setAttribute('aria-label', asc ? 'По возрастанию' : 'По убыванию');
      updateRefItemsList();
      return;
    }

    const trinketBtn = e.target.closest('[data-trinket-roll]');
    if (trinketBtn) {
      if (!TRINKETS.length) return;
      lastTrinketIndex = Math.floor(Math.random() * TRINKETS.length);
      const item = TRINKETS[lastTrinketIndex];
      const resultEl = refContent.querySelector('[data-trinket-result]');
      if (resultEl) {
        resultEl.classList.remove('trinket-result-empty');
        resultEl.innerHTML = `<b>Выпало: ${escapeHtml(item.roll)}</b> — ${escapeHtml(item.text)}`;
      }
      refContent.querySelectorAll('.trinkets-table tbody tr').forEach(tr => {
        tr.classList.toggle('trinket-row-active', tr.dataset.trinketIndex === String(lastTrinketIndex));
      });
      return;
    }

    const backToList = e.target.closest('[data-ref-back-to-list]');
    if (backToList) {
      resetTabSelection(currentTab);
      renderTab(currentTab);
      return;
    }

    const bestiaryMore = e.target.closest('[data-bestiary-more]');
    if (bestiaryMore) {
      loadMoreBestiaryItems();
      return;
    }

    const tileBtn = e.target.closest('[data-ref-tile]');
    if (tileBtn) {
      const kind = tileBtn.dataset.refTile;
      const id = tileBtn.dataset.refId;
      if (!Object.prototype.hasOwnProperty.call(activeTile, kind)) return;
      activeTile[kind] = id;
      if (kind === 'classes') classSubclass[id] = null;
      renderTab(kind);
      return;
    }

    const subclassBtn = e.target.closest('[data-ref-class-subclass]');
    if (subclassBtn) {
      const cls = getActiveClass();
      if (!cls) return;
      const idx = Number(subclassBtn.dataset.refClassSubclass);
      if (!Number.isInteger(idx) || !cls.subclasses || !cls.subclasses[idx]) return;
      const cur = classSubclass[cls.id];
      classSubclass[cls.id] = cur === idx ? null : idx;
      renderTab('classes');
      return;
    }

    const msSummary = e.target.closest('.ref-ms > summary');
    if (msSummary) {
      const current = msSummary.parentElement;
      refContent.querySelectorAll('.ref-ms[open]').forEach(d => {
        if (d !== current) d.open = false;
      });
      return;
    }
    if (!e.target.closest('.ref-ms')) {
      refContent.querySelectorAll('.ref-ms[open]').forEach(d => { d.open = false; });
    }

    const head = e.target.closest('.ref-item-head');
    if (head) {
      const body = head.parentElement.querySelector('.ref-item-body');
      if (body && body.dataset.bestiaryBody && !body.dataset.bestiaryLoaded) {
        const monster = bestiaryById.get(body.dataset.bestiaryBody);
        if (monster) {
          body.innerHTML = renderBestiaryBody(monster);
          body.dataset.bestiaryLoaded = '1';
        }
      }
      if (body) body.hidden = !body.hidden;
      return;
    }

    const critBtn = e.target.closest('[data-ref-crit]');
    if (critBtn) {
      subView = { type: 'crit', key: critBtn.dataset.refCrit };
      renderTab(currentTab);
      return;
    }

    const wildBtn = e.target.closest('[data-ref-wild]');
    if (wildBtn) {
      subView = { type: 'wild', key: wildBtn.dataset.refWild };
      renderTab(currentTab);
      return;
    }

    const backBtn = e.target.closest('[data-ref-back]');
    if (backBtn) {
      subView = null;
      renderTab(currentTab);
      return;
    }

    const chaseCell = e.target.closest('[data-chase-side]');
    if (chaseCell) {
      const side = chaseCell.dataset.chaseSide;
      const index = parseInt(chaseCell.dataset.chaseIndex, 10);
      if ((side === 'chaser' || side === 'evader') && index >= 0 && index < 3) {
        chaseProgress[side].successes[index] = !chaseProgress[side].successes[index];
        saveChaseProgress();
        renderTab('chase');
      }
      return;
    }

    const dashCell = e.target.closest('[data-chase-dash-side]');
    if (dashCell) {
      const side = dashCell.dataset.chaseDashSide;
      const index = parseInt(dashCell.dataset.chaseDashIndex, 10);
      if ((side === 'chaser' || side === 'evader') && index >= 0) {
        const data = chaseProgress[side];
        data.dashes = index < data.dashes ? index : index + 1;
        saveChaseProgress();
        renderTab('chase');
      }
      return;
    }

    const extraDash = e.target.closest('[data-chase-extra-dash]');
    if (extraDash) {
      const side = extraDash.dataset.chaseExtraDash;
      if (side === 'chaser' || side === 'evader') {
        chaseProgress[side].dashes += 1;
        saveChaseProgress();
        renderTab('chase');
      }
      return;
    }

    const chaseReset = e.target.closest('[data-chase-reset]');
    if (chaseReset) {
      chaseProgress = {
        chaser: createEmptyChaseSide(chaseProgress.chaser.conMod),
        evader: createEmptyChaseSide(chaseProgress.evader.conMod)
      };
      saveChaseProgress();
      renderTab('chase');
    }
  });

  refContent.addEventListener('input', e => {
    const search = e.target.closest('[data-ref-search]');
    if (!search) return;
    const filters = listFilters[currentTab];
    if (!filters) return;
    filters.query = search.value;
    if (currentTab === 'bestiary') {
      if (bestiarySearchTimer) clearTimeout(bestiarySearchTimer);
      bestiarySearchTimer = setTimeout(() => {
        bestiarySearchTimer = null;
        if (currentTab === 'bestiary') updateRefItemsList();
      }, 180);
      return;
    }
    updateRefItemsList();
  });

  refContent.addEventListener('change', e => {
    const sortSelect = e.target.closest('[data-ref-sort]');
    if (sortSelect) {
      const state = listSort[sortSelect.dataset.refSort];
      if (!state) return;
      state.field = sortSelect.value;
      updateRefItemsList();
      return;
    }

    const filterControl = e.target.closest('[data-ref-filter]');
    if (filterControl) {
      const filters = listFilters[currentTab];
      if (!filters) return;
      const field = filterControl.dataset.refFilter;
      if (Array.isArray(filters[field])) {
        const value = filterControl.value;
        if (filterControl.checked) {
          if (!filters[field].includes(value)) filters[field].push(value);
        } else {
          filters[field] = filters[field].filter(v => v !== value);
        }
        const details = filterControl.closest('.ref-ms');
        if (details) {
          const summary = details.querySelector('summary');
          if (summary) summary.textContent = getMultiSelectSummaryText(details);
        }
      } else {
        filters[field] = filterControl.value;
      }
      updateRefItemsList();
      return;
    }

    const conInput = e.target.closest('[data-chase-con]');
    if (!conInput) return;
    const side = conInput.dataset.chaseCon;
    if (side !== 'chaser' && side !== 'evader') return;
    let value = parseInt(conInput.value, 10);
    if (!Number.isFinite(value)) value = 0;
    value = Math.max(-10, Math.min(20, value));
    chaseProgress[side].conMod = value;
    saveChaseProgress();
    renderTab('chase');
  });

  // Клик по затемнению закрывает окно; клик вне меню разделов — закрывает меню
  refWindow.addEventListener('click', e => {
    if (!e.target.closest('.ref-tabs')) setTabsMenuOpen(false);
    if (e.target === refWindow) refWindow.style.display = 'none';
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && refTabsEl && refTabsEl.classList.contains('open')) {
      setTabsMenuOpen(false);
    }
  });

  box.appendChild(closeBtn);
  box.appendChild(title);
  box.appendChild(refTabsEl);
  box.appendChild(refContent);
  refWindow.appendChild(box);
  document.body.appendChild(refWindow);
}

/* ---------- Рендер вкладок ---------- */

function setTabsMenuOpen(open) {
  if (!refTabsEl) return;
  refTabsEl.classList.toggle('open', !!open);
  const toggle = refTabsEl.querySelector('.ref-tabs-toggle');
  if (toggle) toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
}

function renderTab(id) {
  currentTab = id;
  refTabsEl.querySelectorAll('.ref-tab').forEach(b => {
    b.classList.toggle('active', b.dataset.tab === id);
  });

  const tab = TABS.find(t => t.id === id);
  if (!tab) return;
  const currentLabel = refTabsEl.querySelector('.ref-tabs-current');
  if (currentLabel) currentLabel.textContent = tab.name;

  if (tab.soon) {
    refContent.innerHTML =
      `<div class="ref-soon">Раздел «${tab.name}» в подготовке.</div>`;
    return;
  }
  if (id === 'diseases') refContent.innerHTML = renderDiseases();
  else if (id === 'crits') refContent.innerHTML = renderCrits();
  else if (id === 'conditions') refContent.innerHTML = renderConditions();
  else if (id === 'wild') refContent.innerHTML = renderWild();
  else if (id === 'chase') refContent.innerHTML = renderChase();
  else if (id === 'feats') {
    if (activeTile.feats) {
      refContent.innerHTML = renderFeatDetail(activeTile.feats);
    } else {
      refContent.innerHTML = renderFeatsScreen();
      updateRefItemsList();
    }
  } else if (id === 'backgrounds') {
    if (activeTile.backgrounds) {
      refContent.innerHTML = renderBackgroundDetail(activeTile.backgrounds);
    } else {
      refContent.innerHTML = renderBackgroundsScreen();
      updateRefItemsList();
    }
  } else if (id === 'spells') {
    refContent.innerHTML = renderSpellsScreen();
    updateRefItemsList();
  } else if (id === 'items') {
    refContent.innerHTML = renderItemsScreen();
    updateRefItemsList();
  } else if (id === 'trinkets') {
    refContent.innerHTML = renderTrinkets();
  } else if (id === 'equipment') {
    if (activeTile.equipment) {
      refContent.innerHTML = renderEquipmentDetail(activeTile.equipment);
    } else {
      refContent.innerHTML = renderEquipmentScreen();
      updateRefItemsList();
    }
  } else if (id === 'classes') {
    refContent.innerHTML = renderClassesScreen();
  } else if (id === 'species') {
    if (activeTile.species) {
      refContent.innerHTML = renderSpeciesDetail(activeTile.species);
    } else {
      refContent.innerHTML = renderSpeciesScreen();
      updateRefItemsList();
    }
  } else if (id === 'spellcircles') {
    refContent.innerHTML = renderSpellcircles();
  } else if (id === 'bestiary') {
    if (!bestiaryModule) {
      refContent.innerHTML = '<div class="ref-soon">Загрузка бестиария…</div>';
      loadBestiaryModule().then(ok => {
        if (currentTab !== 'bestiary') return;
        if (!ok) {
          refContent.innerHTML = '<div class="ref-soon">Не удалось загрузить данные бестиария.</div>';
          return;
        }
        renderTab('bestiary');
      });
      return;
    }
    refContent.innerHTML = renderBestiaryScreen();
    updateRefItemsList();
    ensureBestiary2014Loaded();
  }
}

function loadBestiaryModule() {
  if (bestiaryModule) return Promise.resolve(true);
  if (!bestiaryLoading) {
    bestiaryLoading = import('./bestiary-data.js')
      .then(mod => {
        bestiaryModule = mod;
        bestiaryById = new Map(mod.BESTIARY.map(m => [m.id, m]));
        return true;
      })
      .catch(err => {
        console.error('Не удалось загрузить бестиарий:', err);
        bestiaryLoading = null;
        return false;
      });
  }
  return bestiaryLoading;
}

function ensureBestiary2014Loaded() {
  if (!bestiaryModule || bestiary2014Loaded || bestiary2014Loading) return;
  if (typeof bestiaryModule.loadBestiary2014 !== 'function') return;
  bestiary2014Loading = bestiaryModule.loadBestiary2014()
    .then(list => {
      if (!bestiaryModule || !Array.isArray(list)) return;
      bestiary2014Loaded = true;
      const existing = new Set(bestiaryModule.BESTIARY.map(m => m.id));
      const fresh = list.filter(m => m && !existing.has(m.id));
      bestiaryModule.BESTIARY.push(...fresh);
      bestiaryModule.BESTIARY.sort(bestiaryModule.sortBestiaryEntries);
      bestiaryById = new Map(bestiaryModule.BESTIARY.map(m => [m.id, m]));
      if (currentTab === 'bestiary' && refWindow && refWindow.style.display !== 'none') {
        updateRefItemsList();
      }
    })
    .catch(err => {
      console.error('Не удалось загрузить бестиарий 2014:', err);
      bestiary2014Loading = null;
    });
}

function renderTileButton(kind, id, name, nameEn = '') {
  return `<button type="button" class="ref-tile" data-ref-tile="${escapeAttr(kind)}" data-ref-id="${escapeAttr(id)}">
    <span class="ref-tile-title">${escapeHtml(name)}</span>
    ${nameEn ? `<span class="ref-tile-en">${escapeHtml(nameEn)}</span>` : ''}
  </button>`;
}

function renderBackButton() {
  return '<button type="button" class="secondary small ref-back-btn" data-ref-back-to-list>← Назад</button>';
}

function renderDiseases() {
  const activeName = activeTile.diseases;
  if (activeName) {
    const disease = DISEASES.find(d => d.name === activeName);
    if (disease) {
      return `${renderBackButton()}
        <div class="ref-detail-card ref-item-body ref-disease-body">
          <h3 class="ref-detail-title">${escapeHtml(disease.name)}</h3>
          ${disease.html || ''}
        </div>`;
    }
  }
  const tiles = DISEASES.map(d => renderTileButton('diseases', d.name, d.name)).join('');
  return `
    <div class="ref-intro">${DISEASES_INTRO}</div>
    <div class="ref-tile-grid ref-tile-grid-4">${tiles}</div>`;
}

function renderCrits() {
  if (subView && subView.type === 'crit' && CRIT_FAIL_TABLES[subView.key]) {
    const table = CRIT_FAIL_TABLES[subView.key];
    const rows = table.rows.map(row =>
      `<tr><td class="ref-roll-cell">${row.roll}</td><td>${escapeHtml(row.text)}</td></tr>`
    ).join('');
    return `
      <div class="ref-subhead">
        <button type="button" class="secondary small" data-ref-back>← Назад</button>
        <span class="ref-subtitle">${escapeHtml(table.title)}</span>
      </div>
      <table class="ref-table">
        <thead><tr><th>к20</th><th>Эффект</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>`;
  }

  const buttons = Object.entries(CRIT_FAIL_TABLES).map(([key, table]) =>
    `<button type="button" class="ref-choice-btn" data-ref-crit="${key}">${escapeHtml(table.title)}</button>`
  ).join('');
  return `<div class="ref-choice-grid">${buttons}</div>`;
}

function renderConditions() {
  const activeName = activeTile.conditions;
  if (activeName) {
    const condition = CONDITIONS.find(c => c.name === activeName);
    if (condition) {
      return `${renderBackButton()}
        <div class="ref-detail-card ref-item-body condition-detail">
          <h3 class="ref-detail-title">${escapeHtml(condition.name)}</h3>
          ${condition.html || ''}
        </div>`;
    }
  }
  const tiles = CONDITIONS.map(c => renderTileButton('conditions', c.name, c.name)).join('');
  return `<div class="ref-tile-grid ref-tile-grid-4">${tiles}</div>`;
}

function renderWild() {
  if (subView && subView.type === 'wild' && WILD_MAGIC_TABLES[subView.key]) {
    const table = WILD_MAGIC_TABLES[subView.key];
    const rows = table.rows.map(row =>
      `<tr><td class="ref-roll-cell">${escapeHtml(row.roll)}</td><td>${escapeHtml(row.text).replace(/\n/g, '<br>')}</td></tr>`
    ).join('');
    return `
      <div class="ref-subhead">
        <button type="button" class="secondary small" data-ref-back>← Назад</button>
        <span class="ref-subtitle">${escapeHtml(table.title)}</span>
      </div>
      <table class="ref-table">
        <thead><tr><th>к100</th><th>Эффект</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>`;
  }

  const buttons = Object.entries(WILD_MAGIC_TABLES).map(([key, table]) =>
    `<button type="button" class="ref-choice-btn" data-ref-wild="${key}">${escapeHtml(table.title)}</button>`
  ).join('');
  return `<div class="ref-choice-grid">${buttons}</div>`;
}

function renderChaseSide(side, title) {
  const data = chaseProgress[side];
  const values = data.successes;
  const count = values.filter(Boolean).length;
  const cells = [0, 1, 2].map(i =>
    `<button type="button" class="chase-cell${values[i] ? ' filled' : ''}" data-chase-side="${side}" data-chase-index="${i}" title="Успех ${i + 1}" aria-label="${title}: успех ${i + 1}" aria-pressed="${values[i] ? 'true' : 'false'}"></button>`
  ).join('');
  let resultHtml = '';
  if (count >= 3) {
    resultHtml = side === 'chaser'
      ? '<div class="chase-result chase-result-caught">Цель не смогла убежать — её догоняют!</div>'
      : '<div class="chase-result chase-result-escaped">Существо благополучно избавилось от погони!</div>';
  }

  const safeCount = Math.max(0, 3 + data.conMod);
  const totalDashCells = Math.max(safeCount, data.dashes);
  let dashCells = '';
  for (let i = 0; i < totalDashCells; i++) {
    const filled = i < data.dashes;
    const risky = i >= safeCount;
    dashCells += `<button type="button" class="chase-dash-cell${filled ? ' filled' : ''}${risky ? ' risky' : ''}" data-chase-dash-side="${side}" data-chase-dash-index="${i}" title="${risky ? 'Рывок сверх нормы' : 'Рывок без риска'}" aria-label="${title}: рывок ${i + 1}" aria-pressed="${filled ? 'true' : 'false'}"></button>`;
  }
  const extraCount = Math.max(0, data.dashes - safeCount);
  const extraHtml = extraCount > 0
    ? `<div class="chase-extra-warning">Рывков сверх нормы: ${extraCount}. За каждый такой рывок в конце хода нужна проверка Телосложения Сл 10, иначе 1 степень истощения.</div>`
    : '';

  return `
    <div class="chase-side">
      <div class="chase-side-title">${title} <span>${count} / 3</span></div>
      <div class="chase-cells">${cells}</div>
      ${resultHtml}
      <div class="chase-dash-block">
        <label class="chase-con-label" for="chase-con-${side}">Модификатор Телосложения</label>
        <input type="number" id="chase-con-${side}" class="chase-con-input" data-chase-con="${side}" value="${data.conMod}" min="-10" max="20" step="1">
        <div class="chase-dash-head">Рывки без риска: <b>${safeCount}</b> <span>(3 ${data.conMod >= 0 ? '+' : '−'} ${Math.abs(data.conMod)})</span></div>
        <div class="chase-dash-cells">${dashCells || '<span class="chase-no-dash">Нет рывков без риска</span>'}</div>
        <button type="button" class="small secondary chase-dash-add" data-chase-extra-dash="${side}">+ Рывок</button>
        ${extraHtml}
      </div>
    </div>`;
}

function renderChase() {
  return `
    <div class="ref-intro">${CHASE_INFO_HTML}</div>
    <div class="chase-board">
      ${renderChaseSide('chaser', 'Догоняющий')}
      ${renderChaseSide('evader', 'Убегающий')}
    </div>
    <div class="actions" style="margin-top: 12px;">
      <button type="button" class="secondary small" data-chase-reset>Сбросить погоню</button>
    </div>`;
}

/* ---------- Черты и предыстории: поиск и фильтры ---------- */

const ABILITY_LABELS = {};
ABILITIES.forEach(ab => { ABILITY_LABELS[ab.key] = ab.label; });

function getMultiSelectSummaryText(details) {
  const allLabel = details.dataset.allLabel || 'Все';
  const all = details.querySelectorAll('input[type="checkbox"]');
  const checked = details.querySelectorAll('input[type="checkbox"]:checked');
  if (!checked.length) return allLabel;
  if (all.length > 0 && checked.length === all.length) return 'Выбрано всё';
  const labels = [...checked].map(input => input.dataset.label || input.value);
  return labels.length <= 2 ? labels.join(', ') : `${labels.length} выбрано`;
}

function renderMultiSelect({ label, field, allLabel, options, selected }) {
  const selectedValues = Array.isArray(selected) ? selected.map(String) : [];
  const selectedLabels = options
    .filter(opt => selectedValues.includes(String(opt.id)))
    .map(opt => opt.label);
  let summary;
  if (selectedValues.length === 0) summary = allLabel;
  else if (options.length > 0 && selectedValues.length === options.length) summary = 'Выбрано всё';
  else summary = selectedLabels.length <= 2 ? selectedLabels.join(', ') : `${selectedLabels.length} выбрано`;
  return `
    <div class="field">
      <span class="ref-filter-label">${escapeHtml(label)}</span>
      <details class="ref-ms" data-all-label="${escapeAttr(allLabel)}">
        <summary>${escapeHtml(summary)}</summary>
        <div class="ref-ms-menu">
          <div class="ref-ms-actions">
            <button type="button" class="ref-ms-action" data-ref-ms-action="all">Выбрать всё</button>
            <button type="button" class="ref-ms-action" data-ref-ms-action="clear">Очистить</button>
          </div>
          ${options.map(opt => {
            const value = String(opt.id);
            return `<label class="ref-ms-option"><input type="checkbox" data-ref-filter="${escapeAttr(field)}" data-label="${escapeAttr(opt.label)}" value="${escapeAttr(value)}" ${selectedValues.includes(value) ? 'checked' : ''}><span>${escapeHtml(opt.label)}</span></label>`;
          }).join('')}
        </div>
      </details>
    </div>`;
}

function renderSortControls(tabId) {
  const state = listSort[tabId];
  const options = SORT_OPTIONS[tabId];
  if (!state || !options) return '';
  const asc = state.dir === 'asc';
  return `
    <div class="field ref-sort-field">
      <label for="ref-sort-${escapeAttr(tabId)}">Сортировка</label>
      <div class="ref-sort-row">
        <select id="ref-sort-${escapeAttr(tabId)}" data-ref-sort="${escapeAttr(tabId)}">
          ${options.map(opt => `<option value="${escapeAttr(opt.id)}" ${state.field === opt.id ? 'selected' : ''}>${escapeHtml(opt.label)}</option>`).join('')}
        </select>
        <button type="button" class="secondary small ref-sort-dir" data-ref-sort-dir title="${asc ? 'По возрастанию' : 'По убыванию'}" aria-label="${asc ? 'По возрастанию' : 'По убыванию'}">${asc ? '↑' : '↓'}</button>
      </div>
    </div>`;
}

function hasAnySelected(selected, values) {
  if (!Array.isArray(selected) || selected.length === 0) return true;
  const list = (Array.isArray(values) ? values : [values]).map(String);
  return selected.some(value => list.includes(String(value)));
}

function renderFeatsScreen() {
  const filters = listFilters.feats;
  const abilityOptions = ABILITIES.map(ab => ({ id: ab.key, label: ab.label }));
  return `
    <div class="ref-filters ref-filters-feats">
      <div class="field ref-search-field">
        <label for="ref-feats-search">Поиск по названию</label>
        <input type="text" id="ref-feats-search" data-ref-search value="${escapeAttr(filters.query)}" placeholder="Поиск по разделу">
      </div>
      <div class="field">
        <label for="ref-feats-category">Категория</label>
        <select id="ref-feats-category" data-ref-filter="category">
          <option value="all">Все категории</option>
          ${FEAT_CATEGORIES.map(cat => `<option value="${cat.id}" ${filters.category === cat.id ? 'selected' : ''}>${escapeHtml(cat.label)}</option>`).join('')}
        </select>
      </div>
      ${renderMultiSelect({ label: 'Характеристика', field: 'abilities', allLabel: 'Любая характеристика', options: abilityOptions, selected: filters.abilities })}
      ${renderMultiSelect({ label: 'Владения', field: 'proficiencies', allLabel: 'Любые владения', options: FEAT_PROFICIENCIES, selected: filters.proficiencies })}
      ${renderMultiSelect({ label: 'Требования', field: 'requirements', allLabel: 'Любые требования', options: FEAT_REQUIREMENTS, selected: filters.requirements })}
      ${renderSortControls('feats')}
    </div>
    <div class="ref-count" data-ref-count></div>
    <div data-ref-items-list></div>
    <div class="ref-attribution">${escapeHtml(SRD_ATTRIBUTION)}</div>`;
}

function renderBackgroundsScreen() {
  const filters = listFilters.backgrounds;
  return `
    <details class="ref-rules-toggle">
      <summary>Основные правила предысторий</summary>
      <div class="ref-rules-body">${BACKGROUND_RULES_HTML}</div>
    </details>
    <div class="ref-filters ref-filters-backgrounds">
      <div class="field ref-search-field">
        <label for="ref-backgrounds-search">Поиск по названию</label>
        <input type="text" id="ref-backgrounds-search" data-ref-search value="${escapeAttr(filters.query)}" placeholder="Поиск по разделу">
      </div>
      <div class="field">
        <label for="ref-backgrounds-ability">Характеристика</label>
        <select id="ref-backgrounds-ability" data-ref-filter="ability">
          <option value="all">Любая характеристика</option>
          ${ABILITIES.map(ab => `<option value="${ab.key}" ${filters.ability === ab.key ? 'selected' : ''}>${escapeHtml(ab.label)}</option>`).join('')}
        </select>
      </div>
      ${renderMultiSelect({ label: 'Навыки', field: 'skills', allLabel: 'Любые навыки', options: BACKGROUND_SKILLS, selected: filters.skills })}
      ${renderMultiSelect({ label: 'Черта', field: 'feat', allLabel: 'Любая черта', options: BACKGROUND_FEATS, selected: filters.feat })}
      ${renderMultiSelect({ label: 'Инструмент', field: 'tool', allLabel: 'Любой инструмент', options: BACKGROUND_TOOLS, selected: filters.tool })}
    </div>
    <div class="ref-count" data-ref-count></div>
    <div data-ref-items-list></div>
    <div class="ref-attribution">${escapeHtml(SRD_ATTRIBUTION)}</div>`;
}

function filterFeats() {
  const filters = listFilters.feats;
  const query = filters.query.trim().toLowerCase();
  return FEATS.filter(feat => {
    const haystack = `${feat.name || ''} ${feat.nameEn || ''}`.toLowerCase();
    if (query && !haystack.includes(query)) return false;
    if (filters.category !== 'all' && feat.category !== filters.category) return false;
    if (!hasAnySelected(filters.abilities, feat.abilities || [])) return false;
    if (!hasAnySelected(filters.proficiencies, feat.proficiencies || [])) return false;
    if (!hasAnySelected(filters.requirements, feat.requirements || [])) return false;
    return true;
  });
}

function filterBackgrounds() {
  const filters = listFilters.backgrounds;
  const query = filters.query.trim().toLowerCase();
  return BACKGROUNDS.filter(bg => {
    const haystack = `${bg.name || ''} ${bg.nameEn || ''}`.toLowerCase();
    if (query && !haystack.includes(query)) return false;
    if (filters.ability !== 'all' && !(Array.isArray(bg.abilities) && bg.abilities.includes(filters.ability))) return false;
    if (!hasAnySelected(filters.skills, bg.skillsList || [])) return false;
    if (!hasAnySelected(filters.feat, bg.featList || [])) return false;
    if (!hasAnySelected(filters.tool, bg.toolsList || [])) return false;
    return true;
  });
}

function renderFeatDetail(id) {
  const feat = FEATS.find(f => f.id === id);
  if (!feat) return renderFeatsScreen();
  const cat = FEAT_CATEGORIES.find(item => item.id === feat.category);
  const categoryLabel = cat ? cat.label : feat.category;
  const abilities = (feat.abilities || []).map(key => ABILITY_LABELS[key] || key).join(', ');
  return `${renderBackButton()}
    <div class="ref-detail-card ref-item-body">
      <h3 class="ref-detail-title">${escapeHtml(feat.name)}${feat.nameEn ? ` <span class="ref-item-en">${escapeHtml(feat.nameEn)}</span>` : ''}</h3>
      <div class="ref-meta">
        <span><b>Источник:</b> ${escapeHtml(feat.source || '—')}</span>
        ${categoryLabel ? `<span><b>Категория:</b> ${escapeHtml(categoryLabel)}</span>` : ''}
        ${feat.prerequisite ? `<span><b>Требование:</b> ${escapeHtml(feat.prerequisite)}</span>` : ''}
        ${abilities ? `<span><b>Характеристики:</b> ${escapeHtml(abilities)}</span>` : ''}
        <span><b>Повторяемая:</b> ${feat.repeatable ? 'да' : 'нет'}</span>
      </div>
      ${feat.html || ''}
    </div>`;
}

function renderBackgroundDetail(id) {
  const bg = BACKGROUNDS.find(b => b.id === id);
  if (!bg) return renderBackgroundsScreen();
  const abilities = Array.isArray(bg.abilities)
    ? bg.abilities.map(key => ABILITY_LABELS[key] || key).join(', ')
    : '';
  return `${renderBackButton()}
    <div class="ref-detail-card ref-item-body">
      <h3 class="ref-detail-title">${escapeHtml(bg.name)}${bg.nameEn ? ` <span class="ref-item-en">${escapeHtml(bg.nameEn)}</span>` : ''}</h3>
      <div class="ref-meta">
        <span><b>Источник:</b> ${escapeHtml(bg.source || '—')}</span>
      </div>
      <ul class="ref-bg-props">
        ${abilities ? `<li><b>Характеристики:</b> ${escapeHtml(abilities)}</li>` : ''}
        ${bg.feat ? `<li><b>Черта:</b> ${escapeHtml(bg.feat)}</li>` : ''}
        ${bg.skills ? `<li><b>Навыки:</b> ${escapeHtml(bg.skills)}</li>` : ''}
        ${bg.tool ? `<li><b>Инструмент:</b> ${escapeHtml(bg.tool)}</li>` : ''}
        ${bg.equipment ? `<li><b>Снаряжение:</b> ${escapeHtml(bg.equipment)}</li>` : ''}
      </ul>
      ${bg.html || ''}
    </div>`;
}

/* ---------- Классы ---------- */

function getActiveClass() {
  return CLASSES.find(cls => cls.id === activeTile.classes) || null;
}

function getClassSubclassIndex(cls) {
  const idx = classSubclass[cls.id];
  return Number.isInteger(idx) && cls.subclasses && cls.subclasses[idx] ? idx : null;
}

function renderClassesScreen() {
  const cls = getActiveClass();
  if (cls) return renderClassDetail(cls);
  const tiles = CLASSES.map(c => renderTileButton('classes', c.id, c.name, c.nameEn)).join('');
  return `<div class="ref-tile-grid ref-tile-grid-4">${tiles}</div>
    <div class="ref-attribution">${escapeHtml(SRD_ATTRIBUTION)}</div>`;
}

function renderClassFeatureBlock(feature, headingTag = 'h5', subclassName = '') {
  const levelPart = feature.level > 0 ? `<span class="class-feature-level">Уровень ${feature.level}:</span> ` : '';
  const name = feature.name ? `<span class="class-feature-name">${escapeHtml(feature.name)}</span>` : '<span class="class-feature-name">Умение</span>';
  const en = feature.nameEn ? ` <span class="ref-item-en">${escapeHtml(feature.nameEn)}</span>` : '';
  const mark = subclassName ? ` <span class="class-subclass-mark">${escapeHtml(subclassName)}</span>` : '';
  return `<div class="class-feature-block"><${headingTag}>${levelPart}${name}${en}${mark}</${headingTag}>${feature.html || ''}</div>`;
}

function getClassDisplayFeatures(cls, subclass) {
  const base = (cls.features || []).filter(feature => {
    if (!subclass) return true;
    const n = String(feature.name || '').trim().toLowerCase();
    return !(n.startsWith('подкласс') || n.startsWith('умение подкласса'));
  });
  if (!subclass) return base;
  const extra = (subclass.features || []).map(feature => Object.assign({}, feature, { subclassName: subclass.name }));
  return [...base, ...extra].sort((a, b) => (Number(a.level) || 0) - (Number(b.level) || 0));
}

function renderClassDetail(cls) {
  const idx = getClassSubclassIndex(cls);
  const subclass = idx != null ? cls.subclasses[idx] : null;
  const parts = [renderBackButton()];
  parts.push(`<div class="ref-class-header">
    <h3 class="ref-detail-title">${escapeHtml(cls.name)}${cls.nameEn ? ` <span class="ref-item-en">${escapeHtml(cls.nameEn)}</span>` : ''}</h3>
    <div class="ref-meta"><span><b>Источник:</b> ${escapeHtml(cls.source || '—')}</span></div>
  </div>`);
  if ((cls.subclasses || []).length) {
    const buttons = cls.subclasses.map((sub, i) =>
      `<button type="button" class="class-subclass-btn${i === idx ? ' active' : ''}" data-ref-class-subclass="${i}">${escapeHtml(sub.name || '')}</button>`
    ).join('');
    parts.push(`<div class="class-subclass-picker">${buttons}</div>`);
  }
  if (subclass && subclass.descriptionHtml) {
    parts.push(`<details class="ref-details" open><summary>Подкласс: ${escapeHtml(subclass.name || '')}</summary><div class="ref-details-body">${subclass.descriptionHtml}</div></details>`);
  }
  if (cls.descriptionHtml) {
    parts.push(`<details class="ref-details" open><summary>Описание</summary><div class="ref-details-body">${cls.descriptionHtml}</div></details>`);
  }
  const traits = cls.coreTraits || [];
  if (traits.length) {
    parts.push(`<details class="ref-details" open><summary>${escapeHtml(cls.coreTraitsTitle || 'Ключевые атрибуты')}</summary>
      <div class="ref-details-body"><ul class="ref-bg-props class-traits-list">${traits.map(tr => `<li><b>${escapeHtml(tr.label)}:</b> ${escapeHtml(tr.value)}</li>`).join('')}</ul></div></details>`);
  }
  if (cls.becoming && (cls.becoming.title || (cls.becoming.sections || []).length)) {
    const sections = (cls.becoming.sections || []).map(sec =>
      `<p class="class-becoming-subtitle"><strong>${escapeHtml(sec.title)}</strong></p>${sec.html || ''}`
    ).join('');
    parts.push(`<details class="ref-details"><summary>${escapeHtml(cls.becoming.title || 'Получение класса')}</summary><div class="ref-details-body">${sections}</div></details>`);
  }
  if (cls.tableHtml) {
    parts.push(`<details class="ref-details" open><summary>Таблица умений</summary>
      <div class="ref-details-body"><div class="class-table-wrap">${cls.tableHtml}</div></div></details>`);
  }
  (cls.extras || []).forEach(extra => {
    parts.push(`<details class="ref-details ref-extra-section"><summary>${escapeHtml(extra.title || '')}</summary>
      <div class="ref-details-body">${extra.html || ''}</div></details>`);
  });
  const features = getClassDisplayFeatures(cls, subclass);
  if (features.length) {
    parts.push(`<details class="ref-details" open><summary>Классовые умения</summary>
      <div class="ref-details-body class-features-list">${features.map(f => renderClassFeatureBlock(f, 'h5', f.subclassName || '')).join('')}</div></details>`);
  }
  if ((cls.subclasses || []).length) {
    parts.push(`<h4 class="ref-section-title">Подклассы</h4>`);
    parts.push(cls.subclasses.map(sub => `<details class="ref-details class-subclass-pool">
      <summary>${escapeHtml(sub.name || '')}</summary>
      <div class="ref-details-body">
        ${sub.descriptionHtml || ''}
        ${(sub.features || []).map(f => renderClassFeatureBlock(f, 'h5')).join('')}
      </div>
    </details>`).join(''));
  }
  parts.push(`<div class="ref-attribution">${escapeHtml(SRD_ATTRIBUTION)}</div>`);
  return parts.join('');
}

/* ---------- Виды ---------- */

function renderSpeciesScreen() {
  const filters = listFilters.species;
  return `
    <div class="ref-filters ref-filters-single">
      <div class="field ref-search-field">
        <label for="ref-species-search">Поиск по названию</label>
        <input type="text" id="ref-species-search" data-ref-search value="${escapeAttr(filters.query)}" placeholder="Поиск по разделу">
      </div>
    </div>
    <div class="ref-count" data-ref-count></div>
    <div data-ref-items-list></div>
    <div class="ref-attribution">${escapeHtml(SRD_ATTRIBUTION)}</div>`;
}

function filterSpecies() {
  const query = listFilters.species.query.trim().toLowerCase();
  if (!query) return SPECIES;
  return SPECIES.filter(sp => {
    const haystack = `${sp.name || ''} ${sp.nameEn || ''}`.toLowerCase();
    return haystack.includes(query);
  });
}

function renderSpeciesDetail(id) {
  const sp = SPECIES.find(s => s.id === id);
  if (!sp) return renderSpeciesScreen();
  const params = sp.params || [];
  const features = sp.features || [];
  const variants = sp.variants || [];
  return `${renderBackButton()}
    <div class="ref-detail-card ref-item-body">
      <h3 class="ref-detail-title">${escapeHtml(sp.name)}${sp.nameEn ? ` <span class="ref-item-en">${escapeHtml(sp.nameEn)}</span>` : ''}</h3>
      <div class="ref-meta">
        <span><b>Источник:</b> ${escapeHtml(sp.source || '—')}</span>
      </div>
      ${params.length ? `<ul class="ref-bg-props species-params">${params.map(p => `<li><b>${escapeHtml(p.label)}:</b> ${escapeHtml(p.value)}</li>`).join('')}</ul>` : ''}
      ${features.length ? `<div class="species-features">${features.map(f => f.html || '').join('')}</div>` : ''}
      ${variants.length ? variants.map(v => `<div class="species-variant">
        <h4>${escapeHtml(v.name || '')}</h4>
        ${v.html || ''}
        ${(v.features || []).map(f => f.html || '').join('')}
      </div>`).join('') : ''}
      ${sp.descriptionHtml ? `<div class="species-description">${sp.descriptionHtml}</div>` : ''}
    </div>`;
}

/* ---------- Снаряжение ---------- */

function renderEquipmentScreen() {
  const filters = listFilters.equipment;
  return `
    <div class="ref-filters ref-filters-equipment">
      <div class="field ref-search-field">
        <label for="ref-equipment-search">Поиск по названию</label>
        <input type="text" id="ref-equipment-search" data-ref-search value="${escapeAttr(filters.query)}" placeholder="Поиск по разделу">
      </div>
      ${renderMultiSelect({ label: 'Категория', field: 'group', allLabel: 'Все категории', options: EQUIPMENT_GROUPS, selected: filters.group })}
      ${renderMultiSelect({ label: 'Свойство оружия', field: 'property', allLabel: 'Любое свойство', options: EQUIPMENT_WEAPON_PROPERTIES, selected: filters.property })}
      ${renderMultiSelect({ label: 'Свойство мастерства', field: 'mastery', allLabel: 'Любое мастерство', options: EQUIPMENT_WEAPON_MASTERIES, selected: filters.mastery })}
      ${renderMultiSelect({ label: 'Категория доспеха', field: 'armor', allLabel: 'Любая категория', options: EQUIPMENT_ARMOR_CATEGORIES, selected: filters.armor })}
      ${renderMultiSelect({ label: 'Инструменты', field: 'craftTool', allLabel: 'Любой инструмент', options: EQUIPMENT_CRAFTING_TOOLS, selected: filters.craftTool })}
    </div>
    <div class="ref-count" data-ref-count></div>
    <div data-ref-items-list></div>
    <div class="ref-attribution">${escapeHtml(SRD_ATTRIBUTION)}</div>`;
}

function filterEquipment() {
  const filters = listFilters.equipment;
  const query = filters.query.trim().toLowerCase();
  return EQUIPMENT.filter(item => {
    if (query) {
      const haystack = `${item.name || ''} ${item.nameEn || ''}`.toLowerCase();
      if (!haystack.includes(query)) return false;
    }
    if (!hasAnySelected(filters.group, item.group)) return false;
    if (!hasAnySelected(filters.property, item.weaponProperties || [])) return false;
    if (!hasAnySelected(filters.mastery, item.weaponMastery || [])) return false;
    if (!hasAnySelected(filters.armor, item.armorCategory || [])) return false;
    if (!hasAnySelected(filters.craftTool, item.craftingTools || [])) return false;
    return true;
  });
}

function equipmentStat(item, label) {
  const found = (item.stats || []).find(s => String(s.label).toLowerCase() === label.toLowerCase());
  return found ? found.value : '';
}

function renderEquipmentDetail(id) {
  const item = EQUIPMENT.find(eq => eq.id === id);
  if (!item) return renderEquipmentScreen();
  const stats = item.stats || [];
  return `${renderBackButton()}
    <div class="ref-detail-card ref-item-body">
      <h3 class="ref-detail-title">${escapeHtml(item.name)}${item.nameEn ? ` <span class="ref-item-en">${escapeHtml(item.nameEn)}</span>` : ''}</h3>
      <div class="ref-meta">
        <span><b>Источник:</b> ${escapeHtml(item.source || '—')}</span>
      </div>
      ${item.typeLine ? `<div class="ref-item-type-line">${escapeHtml(item.typeLine)}</div>` : ''}
      ${stats.length ? `<ul class="ref-bg-props equipment-stats">${stats.map(s => `<li><b>${escapeHtml(s.label)}:</b> ${escapeHtml(s.value || '—')}</li>`).join('')}</ul>` : ''}
      ${(item.features || []).map(f => f.html || '').join('')}
      ${item.descriptionHtml || ''}
    </div>`;
}

function renderEquipmentGrouped(items) {
  const byGroup = new Map();
  items.forEach(item => {
    if (!byGroup.has(item.group)) byGroup.set(item.group, []);
    byGroup.get(item.group).push(item);
  });
  const parts = [];
  EQUIPMENT_GROUPS.forEach(group => {
    const list = byGroup.get(group.id);
    if (!list || !list.length) return;
    parts.push(`<section class="ref-tile-section">
      <h4 class="ref-group-title">${escapeHtml(group.label)}</h4>
      <div class="ref-tile-grid ref-tile-grid-4">${list.map(item => renderTileButton('equipment', item.id, item.name)).join('')}</div>
    </section>`);
  });
  return parts.join('');
}

/* ---------- Круг. закл. ---------- */

function renderSpellcircles() {
  return `<div class="ref-article">${SPELLCIRCLES_HTML}</div>`;
}

const SPELL_SCHOOL_LABELS = {};
SPELL_SCHOOLS.forEach(school => { SPELL_SCHOOL_LABELS[school.id] = school.label; });
const SPELL_CLASS_LABELS = {};
SPELL_CLASSES.forEach(cls => { SPELL_CLASS_LABELS[cls.id] = cls.label; });

function renderEditionBadge(entry) {
  return entry && entry.edition === '5e'
    ? ' <span class="ref-edition-badge" title="Редакция 2014 года (5e)">5e</span>'
    : '';
}

function renderSpellsScreen() {
  const filters = listFilters.spells;
  const levelOptions = SPELL_LEVEL_LABELS.map((label, index) => ({ id: String(index), label }));
  const yesNoOptions = [
    { id: 'yes', label: 'Да' },
    { id: 'no', label: 'Нет' }
  ];
  const ritualOptions = [
    { id: 'yes', label: 'Ритуал' },
    { id: 'no', label: 'Не ритуал' }
  ];
  return `
    <div class="ref-filters ref-filters-spells">
      <div class="field ref-search-field">
        <label for="ref-spells-search">Поиск по названию</label>
        <input type="text" id="ref-spells-search" data-ref-search value="${escapeAttr(filters.query)}" placeholder="Поиск по разделу">
      </div>
      ${renderMultiSelect({ label: 'Круг', field: 'level', allLabel: 'Все круги', options: levelOptions, selected: filters.level })}
      ${renderMultiSelect({ label: 'Школа', field: 'school', allLabel: 'Все школы', options: SPELL_SCHOOLS, selected: filters.school })}
      ${renderMultiSelect({ label: 'Класс', field: 'class', allLabel: 'Все классы', options: SPELL_CLASSES, selected: filters.class })}
      ${renderMultiSelect({ label: 'Концентрация', field: 'concentration', allLabel: 'Любая', options: yesNoOptions, selected: filters.concentration })}
      ${renderMultiSelect({ label: 'Ритуал', field: 'ritual', allLabel: 'Любой', options: ritualOptions, selected: filters.ritual })}
      ${renderMultiSelect({ label: 'Время сотворения', field: 'castingTime', allLabel: 'Любое', options: SPELL_CAST_TIMES, selected: filters.castingTime })}
      ${renderMultiSelect({ label: 'Спасбросок', field: 'save', allLabel: 'Любой', options: SPELL_SAVE_THROWS, selected: filters.save })}
      ${renderMultiSelect({ label: 'Область', field: 'area', allLabel: 'Любая', options: SPELL_AREAS, selected: filters.area })}
      ${renderSortControls('spells')}
    </div>
    <div class="ref-count" data-ref-count></div>
    <div data-ref-items-list></div>
    <div class="ref-attribution">${escapeHtml(SRD_ATTRIBUTION)}</div>`;
}

function filterSpells() {
  const filters = listFilters.spells;
  const query = filters.query.trim().toLowerCase();
  return SPELLS.filter(spell => {
    const searchText = `${spell.name || ''} ${spell.nameEn || ''}`.toLowerCase();
    if (query && !searchText.includes(query)) return false;
    if (!hasAnySelected(filters.level, String(spell.level))) return false;
    if (!hasAnySelected(filters.school, spell.school)) return false;
    if (!hasAnySelected(filters.class, spell.classes)) return false;
    if (!hasAnySelected(filters.concentration, spell.concentration ? 'yes' : 'no')) return false;
    if (!hasAnySelected(filters.ritual, spell.ritual ? 'yes' : 'no')) return false;
    if (!hasAnySelected(filters.castingTime, spell.castTimeTypes || [])) return false;
    if (!hasAnySelected(filters.save, spell.saveThrows || [])) return false;
    if (!hasAnySelected(filters.area, spell.areas || [])) return false;
    return true;
  });
}

function renderSpellItem(spell) {
  const levelLabel = SPELL_LEVEL_LABELS[spell.level] || `${spell.level} круг`;
  const schoolLabel = SPELL_SCHOOL_LABELS[spell.school] || spell.school;
  const classLabels = (spell.classes || []).map(id => SPELL_CLASS_LABELS[id] || id).join(', ');
  const meta = [];
  meta.push(`<li><b>Время сотворения:</b> ${escapeHtml(spell.castingTime || '—')}</li>`);
  meta.push(`<li><b>Дистанция:</b> ${escapeHtml(spell.range || '—')}</li>`);
  meta.push(`<li><b>Компоненты:</b> ${escapeHtml(spell.components || '—')}</li>`);
  meta.push(`<li><b>Длительность:</b> ${escapeHtml(spell.duration || '—')}</li>`);
  return `
    <div class="ref-item">
      <button type="button" class="ref-item-head ref-list-head">
        <span class="ref-item-title">${escapeHtml(spell.name)}${spell.nameEn ? ` <span class="ref-item-en">${escapeHtml(spell.nameEn)}</span>` : ''}${renderEditionBadge(spell)}</span>
        <span class="ref-item-sub">${escapeHtml(levelLabel)} · ${escapeHtml(schoolLabel)}</span>
        <span class="ref-item-badge">${escapeHtml(levelLabel)}</span>
      </button>
      <div class="ref-item-body" hidden>
        <div class="ref-meta">
          <span><b>Источник:</b> ${escapeHtml(spell.source)}${spell.sourceDetail ? ` (${escapeHtml(spell.sourceDetail)})` : ''}</span>
          <span><b>Школа:</b> ${escapeHtml(schoolLabel)}</span>
          <span><b>Классы:</b> ${escapeHtml(classLabels || '—')}</span>
          ${spell.concentration ? '<span><b>Концентрация:</b> да</span>' : ''}
          ${spell.ritual ? '<span><b>Ритуал:</b> да</span>' : ''}
        </div>
        <ul class="ref-bg-props">${meta.join('')}</ul>
        ${spell.html || ''}
      </div>
    </div>`;
}

const ITEM_TYPE_LABELS = {};
ITEM_TYPES.forEach(type => { ITEM_TYPE_LABELS[type.id] = type.label; });
const ITEM_RARITY_LABELS = {};
ITEM_RARITIES.forEach(rarity => { ITEM_RARITY_LABELS[rarity.id] = rarity.label; });
const ITEM_CLASS_LABELS = {};
ITEM_CLASSES.forEach(cls => { ITEM_CLASS_LABELS[cls.id] = cls.label; });
const ITEM_ATTUNEMENT_LABELS = {};
ITEM_ATTUNEMENTS.forEach(att => { ITEM_ATTUNEMENT_LABELS[att.id] = att.label; });

function renderItemsScreen() {
  const filters = listFilters.items;
  return `
    <div class="ref-filters ref-filters-items">
      <div class="field ref-search-field">
        <label for="ref-items-search">Поиск по названию</label>
        <input type="text" id="ref-items-search" data-ref-search value="${escapeAttr(filters.query)}" placeholder="Поиск по разделу">
      </div>
      ${renderMultiSelect({ label: 'Тип', field: 'type', allLabel: 'Все типы', options: ITEM_TYPES, selected: filters.type })}
      ${renderMultiSelect({ label: 'Редкость', field: 'rarity', allLabel: 'Все редкости', options: ITEM_RARITIES, selected: filters.rarity })}
      ${renderMultiSelect({ label: 'Классы', field: 'class', allLabel: 'Все классы', options: ITEM_CLASSES, selected: filters.class })}
      ${renderMultiSelect({ label: 'Настройка', field: 'attunement', allLabel: 'Любая настройка', options: ITEM_ATTUNEMENTS, selected: filters.attunement })}
      ${renderMultiSelect({ label: 'Оружие', field: 'weapon', allLabel: 'Любое оружие', options: ITEM_WEAPONS, selected: filters.weapon })}
      ${renderMultiSelect({ label: 'Доспех', field: 'armor', allLabel: 'Любой доспех', options: ITEM_ARMORS, selected: filters.armor })}
      ${renderMultiSelect({ label: 'Инструмент', field: 'tool', allLabel: 'Любой инструмент', options: ITEM_TOOLS, selected: filters.tool })}
      ${renderSortControls('items')}
    </div>
    <div class="ref-count" data-ref-count></div>
    <div data-ref-items-list></div>
    <div class="ref-attribution">${escapeHtml(SRD_ATTRIBUTION)}</div>`;
}

function filterItems() {
  const filters = listFilters.items;
  const query = filters.query.trim().toLowerCase();
  return ITEMS.filter(item => {
    const searchText = `${item.name || ''} ${item.nameEn || ''}`.toLowerCase();
    if (query && !searchText.includes(query)) return false;
    if (!hasAnySelected(filters.type, item.type)) return false;
    if (!hasAnySelected(filters.rarity, item.rarity)) return false;
    if (!hasAnySelected(filters.class, item.classes || [])) return false;
    if (!hasAnySelected(filters.attunement, item.attunement)) return false;
    if (!hasAnySelected(filters.weapon, item.weapons || [])) return false;
    if (!hasAnySelected(filters.armor, item.armors || [])) return false;
    if (!hasAnySelected(filters.tool, item.tools || [])) return false;
    return true;
  });
}

function renderItemCard(item) {
  const typeLabel = ITEM_TYPE_LABELS[item.type] || item.type || '—';
  const rarityLabel = ITEM_RARITY_LABELS[item.rarity] || item.rarity || '—';
  const attunementLabel = ITEM_ATTUNEMENT_LABELS[item.attunement] || item.attunement || '—';
  const itemClasses = item.classes || [];
  const hasAllClasses = ITEM_CLASSES.length > 0 &&
    itemClasses.length === ITEM_CLASSES.length &&
    ITEM_CLASSES.every(cls => itemClasses.includes(cls.id));
  const classLabels = hasAllClasses
    ? 'все'
    : itemClasses.map(id => ITEM_CLASS_LABELS[id] || id).join(', ');
  const meta = [];
  meta.push(`<span><b>Тип:</b> ${escapeHtml(typeLabel)}</span>`);
  meta.push(`<span><b>Редкость:</b> ${escapeHtml(rarityLabel)}</span>`);
  meta.push(`<span><b>Настройка:</b> ${escapeHtml(attunementLabel)}</span>`);
  if (classLabels) meta.push(`<span><b>Классы:</b> ${escapeHtml(classLabels)}</span>`);
  meta.push(`<span><b>Источник:</b> ${escapeHtml(item.source)}${item.sourceDetail ? ` (${escapeHtml(item.sourceDetail)})` : ''}</span>`);
  const props = [];
  if (item.price) props.push(`<li><b>Рекомендованная стоимость:</b> ${escapeHtml(item.price)}</li>`);
  return `
    <div class="ref-item">
      <button type="button" class="ref-item-head ref-list-head">
        <span class="ref-item-title">${escapeHtml(item.name)}${item.nameEn ? ` <span class="ref-item-en">${escapeHtml(item.nameEn)}</span>` : ''}${renderEditionBadge(item)}</span>
        <span class="ref-item-sub">${escapeHtml(typeLabel)} · ${escapeHtml(rarityLabel)}</span>
        <span class="ref-item-badge">${escapeHtml(rarityLabel)}</span>
      </button>
      <div class="ref-item-body" hidden>
        <div class="ref-meta">${meta.join('')}</div>
        ${item.typeLine ? `<div class="ref-item-type-line">${escapeHtml(item.typeLine)}</div>` : ''}
        ${props.length ? `<ul class="ref-bg-props">${props.join('')}</ul>` : ''}
        ${item.html || ''}
      </div>
    </div>`;
}

/* ---------- Сортировка списков ---------- */

function sourceGroupLabel(source) {
  return String(source || '').split(',')[0].trim();
}

function renderTileGroups(items, getGroup, orderList, gridClass, kind) {
  const map = new Map();
  items.forEach(item => {
    const label = getGroup(item) || 'Прочее';
    if (!map.has(label)) map.set(label, []);
    map.get(label).push(item);
  });
  const orderIdx = label => {
    const i = orderList.indexOf(label);
    return i === -1 ? 9999 : i;
  };
  const keys = [...map.keys()].sort((a, b) => orderIdx(a) - orderIdx(b) || compareLocale(a, b));
  return keys.map(label => `<section class="ref-tile-section">
    <h4 class="ref-group-title">${escapeHtml(label)}</h4>
    <div class="ref-tile-grid ${gridClass}">${map.get(label).map(it => renderTileButton(kind, it.id, it.name, it.nameEn)).join('')}</div>
  </section>`).join('');
}

function sortFeatsList(items) {
  const state = listSort.feats;
  const dir = state.dir === 'desc' ? -1 : 1;
  const catOrder = new Map(FEAT_CATEGORIES.map((c, i) => [String(c.id), i]));
  const abilityOrder = new Map(['str', 'dex', 'con', 'int', 'wis', 'cha'].map((k, i) => [k, i]));
  const abilityIdx = feat => {
    let best = null;
    (feat.abilities || []).forEach(k => {
      if (abilityOrder.has(String(k))) {
        const idx = abilityOrder.get(String(k));
        if (best === null || idx < best) best = idx;
      }
    });
    return best === null ? 9999 : best;
  };
  return [...items].sort((a, b) => {
    let cmp = 0;
    if (state.field === 'category') {
      const ia = catOrder.has(String(a.category)) ? catOrder.get(String(a.category)) : 9999;
      const ib = catOrder.has(String(b.category)) ? catOrder.get(String(b.category)) : 9999;
      cmp = ia - ib;
    } else if (state.field === 'ability') {
      cmp = abilityIdx(a) - abilityIdx(b);
    } else {
      cmp = compareLocale(a.name, b.name);
    }
    if (cmp !== 0) return cmp * dir;
    const nameCmp = compareLocale(a.name, b.name);
    if (nameCmp !== 0) return nameCmp;
    return String(a.id || '').localeCompare(String(b.id || ''));
  });
}

const SPELL_SCHOOL_ORDER = new Map(SPELL_SCHOOLS.map((opt, i) => [String(opt.id), i]));
const ITEM_TYPE_ORDER = new Map(ITEM_TYPES.map((opt, i) => [String(opt.id), i]));
const ITEM_RARITY_ORDER = new Map(ITEM_RARITIES.map((opt, i) => [String(opt.id), i]));

function compareLocale(a, b) {
  return String(a || '').localeCompare(String(b || ''), 'ru', { sensitivity: 'base' });
}

function sortSpellsList(items) {
  const state = listSort.spells;
  const dir = state.dir === 'desc' ? -1 : 1;
  return [...items].sort((a, b) => {
    let cmp = 0;
    if (state.field === 'level') {
      cmp = (Number(a.level) || 0) - (Number(b.level) || 0);
    } else if (state.field === 'school') {
      const ia = SPELL_SCHOOL_ORDER.has(String(a.school)) ? SPELL_SCHOOL_ORDER.get(String(a.school)) : 9999;
      const ib = SPELL_SCHOOL_ORDER.has(String(b.school)) ? SPELL_SCHOOL_ORDER.get(String(b.school)) : 9999;
      cmp = ia - ib;
    } else {
      cmp = compareLocale(a.name, b.name);
    }
    if (cmp !== 0) return cmp * dir;
    const nameCmp = compareLocale(a.name, b.name);
    if (nameCmp !== 0) return nameCmp;
    return String(a.id || '').localeCompare(String(b.id || ''));
  });
}

function sortItemsList(items) {
  const state = listSort.items;
  const dir = state.dir === 'desc' ? -1 : 1;
  return [...items].sort((a, b) => {
    let cmp = 0;
    if (state.field === 'type') {
      const ia = ITEM_TYPE_ORDER.has(String(a.type)) ? ITEM_TYPE_ORDER.get(String(a.type)) : 9999;
      const ib = ITEM_TYPE_ORDER.has(String(b.type)) ? ITEM_TYPE_ORDER.get(String(b.type)) : 9999;
      cmp = ia - ib;
    } else if (state.field === 'rarity') {
      const ia = ITEM_RARITY_ORDER.has(String(a.rarity)) ? ITEM_RARITY_ORDER.get(String(a.rarity)) : 9999;
      const ib = ITEM_RARITY_ORDER.has(String(b.rarity)) ? ITEM_RARITY_ORDER.get(String(b.rarity)) : 9999;
      cmp = ia - ib;
    } else {
      cmp = compareLocale(a.name, b.name);
    }
    if (cmp !== 0) return cmp * dir;
    const nameCmp = compareLocale(a.name, b.name);
    if (nameCmp !== 0) return nameCmp;
    return String(a.id || '').localeCompare(String(b.id || ''));
  });
}

function sortBestiaryList(items) {
  if (!bestiaryModule) return items;
  const state = listSort.bestiary;
  const dir = state.dir === 'desc' ? -1 : 1;
  const m = bestiaryModule;
  const crOrder = new Map(m.BESTIARY_CHALLENGES.map((opt, i) => [String(opt.id), i]));
  const typeOrder = new Map(m.BESTIARY_TYPES.map((opt, i) => [String(opt.id), i]));
  const sizeOrder = new Map(m.BESTIARY_SIZES.map((opt, i) => [String(opt.id), i]));
  const firstIndex = (value, order) => {
    const list = Array.isArray(value) ? value : [value];
    let best = null;
    list.forEach(v => {
      if (order.has(String(v))) {
        const idx = order.get(String(v));
        if (best === null || idx < best) best = idx;
      }
    });
    return best;
  };
  const primaryKey = monster => {
    if (state.field === 'cr') {
      if (!monster.cr) return null;
      const idx = crOrder.get(String(monster.cr));
      return idx === undefined ? 9999 : idx;
    }
    if (state.field === 'type') {
      const idx = firstIndex(monster.type, typeOrder);
      return idx === null ? 9999 : idx;
    }
    if (state.field === 'size') {
      const idx = firstIndex(monster.size, sizeOrder);
      return idx === null ? 9999 : idx;
    }
    return null;
  };
  return [...items].sort((a, b) => {
    let cmp = 0;
    if (state.field === 'name') {
      cmp = compareLocale(a.name, b.name);
    } else {
      const ka = primaryKey(a);
      const kb = primaryKey(b);
      if (ka === null && kb === null) cmp = 0;
      else if (ka === null) return 1;
      else if (kb === null) return -1;
      else cmp = ka - kb;
    }
    if (cmp !== 0) return cmp * dir;
    const nameCmp = compareLocale(a.name, b.name);
    if (nameCmp !== 0) return nameCmp;
    const edCmp = String(a.edition || '').localeCompare(String(b.edition || ''));
    if (edCmp !== 0) return edCmp;
    return String(a.id || '').localeCompare(String(b.id || ''));
  });
}

/* ---------- Безделушки ---------- */

function renderTrinkets() {
  const active = lastTrinketIndex;
  const selected = active != null ? TRINKETS[active] : null;
  const rows = TRINKETS.map((item, index) =>
    `<tr class="${index === active ? 'trinket-row-active' : ''}" data-trinket-index="${index}"><td class="ref-roll-cell">${escapeHtml(item.roll)}</td><td>${escapeHtml(item.text)}</td></tr>`
  ).join('');
  return `
    <div class="trinket-toolbar">
      <button type="button" class="trinket-roll-btn" data-trinket-roll>Получить</button>
      <div class="trinket-result${selected ? '' : ' trinket-result-empty'}" data-trinket-result>${selected
        ? `<b>Выпало: ${escapeHtml(selected.roll)}</b> — ${escapeHtml(selected.text)}`
        : 'Нажмите «Получить», чтобы случайно выбрать безделушку из таблицы к100.'}</div>
    </div>
    <table class="ref-table trinkets-table">
      <thead><tr><th>к100</th><th>Безделушка</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>`;
}

/* ---------- Бестиарий ---------- */

function bestiaryLabel(list, id) {
  const item = list.find(opt => String(opt.id) === String(id));
  return item ? item.label : String(id);
}

function bestiaryLabels(list, ids) {
  if (!Array.isArray(ids)) return ids ? bestiaryLabel(list, ids) : '';
  return ids.map(id => bestiaryLabel(list, id)).join(', ');
}

function bestiarySizeLabel(size) {
  return Array.isArray(size)
    ? size.map(id => bestiaryLabel(bestiaryModule.BESTIARY_SIZES, id)).join(' / ')
    : bestiaryLabel(bestiaryModule.BESTIARY_SIZES, size);
}

function bestiaryTypeLabel(type) {
  return Array.isArray(type)
    ? type.map(id => bestiaryLabel(bestiaryModule.BESTIARY_TYPES, id)).join(' / ')
    : bestiaryLabel(bestiaryModule.BESTIARY_TYPES, type);
}

function formatAbilityMod(score) {
  const mod = Math.floor((Number(score) - 10) / 2);
  return `${mod >= 0 ? '+' : ''}${mod}`;
}

function renderBestiaryScreen() {
  const filters = listFilters.bestiary;
  const m = bestiaryModule;
  return `
    <div class="ref-filters ref-filters-bestiary">
      <div class="field ref-search-field">
        <label for="ref-bestiary-search">Поиск по названию</label>
        <input type="text" id="ref-bestiary-search" data-ref-search value="${escapeAttr(filters.query)}" placeholder="Поиск по разделу">
      </div>
      ${renderMultiSelect({ label: 'Редакция', field: 'edition', allLabel: 'Все редакции', options: m.BESTIARY_EDITIONS, selected: filters.edition })}
      ${renderMultiSelect({ label: 'Размер', field: 'size', allLabel: 'Все размеры', options: m.BESTIARY_SIZES, selected: filters.size })}
      ${renderMultiSelect({ label: 'Тип', field: 'type', allLabel: 'Все типы', options: m.BESTIARY_TYPES, selected: filters.type })}
      ${renderMultiSelect({ label: 'Опасность', field: 'cr', allLabel: 'Любая опасность', options: m.BESTIARY_CHALLENGES, selected: filters.cr })}
      ${renderMultiSelect({ label: 'Среда обитания', field: 'habitat', allLabel: 'Любая среда', options: m.BESTIARY_HABITATS, selected: filters.habitat })}
      ${renderMultiSelect({ label: 'Сокровища', field: 'treasure', allLabel: 'Любые сокровища', options: m.BESTIARY_TREASURES, selected: filters.treasure })}
      ${renderMultiSelect({ label: 'Именной НИП', field: 'unique', allLabel: 'Любой', options: m.BESTIARY_UNIQUE, selected: filters.unique })}
      ${renderMultiSelect({ label: 'Языки', field: 'languages', allLabel: 'Любые языки', options: m.BESTIARY_LANGUAGES, selected: filters.languages })}
      ${renderMultiSelect({ label: 'Скорость', field: 'speed', allLabel: 'Любая скорость', options: m.BESTIARY_SPEEDS, selected: filters.speed })}
      ${renderSortControls('bestiary')}
    </div>
    <div class="ref-count" data-ref-count></div>
    <div data-ref-items-list></div>
    <div class="ref-attribution">${escapeHtml(SRD_ATTRIBUTION)}</div>`;
}

function filterBestiary() {
  const filters = listFilters.bestiary;
  const query = filters.query.trim().toLowerCase();
  const all = bestiaryModule ? bestiaryModule.BESTIARY : [];
  return all.filter(monster => {
    if (query) {
      const haystack = `${monster.name || ''} ${monster.nameEn || ''}`.toLowerCase();
      if (!haystack.includes(query)) return false;
    }
    if (!hasAnySelected(filters.edition, monster.edition)) return false;
    if (filters.size.length) {
      const sizes = Array.isArray(monster.size) ? monster.size : [monster.size];
      let ok = filters.size.some(id => sizes.includes(id));
      if (!ok && sizes.includes('small_or_medium') && filters.size.some(id => id === 'small' || id === 'medium')) ok = true;
      if (!ok) return false;
    }
    if (!hasAnySelected(filters.type, monster.type)) return false;
    if (!hasAnySelected(filters.cr, monster.cr)) return false;
    if (filters.habitat.length) {
      const habitats = monster.habitats || [];
      const ok = filters.habitat.some(id => habitats.includes(id))
        || (habitats.includes('any') && filters.habitat.some(id => id !== 'any'));
      if (!ok) return false;
    }
    if (filters.treasure.length) {
      const treasures = monster.treasures || [];
      const ok = filters.treasure.some(id => treasures.includes(id))
        || (treasures.includes('any') && filters.treasure.some(id => id !== 'any'));
      if (!ok) return false;
    }
    if (filters.unique.length) {
      const uniqueId = monster.unique ? 'yes' : 'no';
      if (!filters.unique.includes(uniqueId)) return false;
    }
    if (filters.languages.length) {
      const langs = (monster.languages || []).map(String);
      if (!filters.languages.some(id => langs.includes(String(id)))) return false;
    }
    if (filters.speed.length) {
      const speeds = monster.speeds || [];
      const noSpeeds = monster.noSpeeds || [];
      const ok = filters.speed.some(id => {
        if (id.startsWith('no_')) {
          const mode = id.slice(3);
          return noSpeeds.length ? noSpeeds.includes(mode) : !speeds.includes(mode);
        }
        return speeds.includes(id);
      });
      if (!ok) return false;
    }
    return true;
  });
}

function renderBestiaryItem(monster) {
  const sizeLabel = bestiarySizeLabel(monster.size);
  const typeLabel = bestiaryTypeLabel(monster.type);
  const crDisplay = monster.cr || '—';
  const subParts = [typeLabel, sizeLabel, `ОП ${crDisplay}`];
  if (monster.unique) subParts.push('именной НИП');
  return `
    <div class="ref-item ref-item-bestiary">
      <button type="button" class="ref-item-head ref-list-head">
        <span class="ref-item-title">${escapeHtml(monster.name)}${monster.nameEn ? ` <span class="ref-item-en">${escapeHtml(monster.nameEn)}</span>` : ''} <span class="ref-edition-badge" title="Редакция ${escapeAttr(monster.edition)}">${escapeHtml(monster.edition)}</span></span>
        <span class="ref-item-sub">${escapeHtml(subParts.join(' · '))}</span>
        <span class="ref-item-badge">ОП ${escapeHtml(crDisplay)}</span>
      </button>
      <div class="ref-item-body" hidden data-bestiary-body="${escapeAttr(monster.id)}"></div>
    </div>`;
}

function renderBestiaryMoreButton(remaining) {
  if (remaining <= 0) return '';
  const batch = Math.min(BESTIARY_BATCH_SIZE, remaining);
  return `<div class="ref-more-wrap" data-bestiary-more-wrap>
    <button type="button" class="secondary ref-more-btn" data-bestiary-more>Показать ещё ${batch} (осталось ${remaining})</button>
  </div>`;
}

function disconnectBestiaryMoreObserver() {
  if (bestiaryMoreObserver) {
    bestiaryMoreObserver.disconnect();
    bestiaryMoreObserver = null;
  }
}

function setupBestiaryMoreObserver(listEl) {
  disconnectBestiaryMoreObserver();
  const moreBtn = listEl ? listEl.querySelector('[data-bestiary-more]') : null;
  if (!moreBtn || typeof IntersectionObserver === 'undefined') return;
  bestiaryMoreObserver = new IntersectionObserver(entries => {
    if (entries.some(entry => entry.isIntersecting)) {
      loadMoreBestiaryItems();
    }
  }, { rootMargin: '500px 0px' });
  bestiaryMoreObserver.observe(moreBtn);
}

function loadMoreBestiaryItems() {
  if (currentTab !== 'bestiary' || !refContent) return;
  const listEl = refContent.querySelector('[data-ref-items-list]');
  if (!listEl) return;
  if (bestiaryRenderedCount >= bestiaryFiltered.length) return;
  disconnectBestiaryMoreObserver();
  const oldMore = listEl.querySelector('[data-bestiary-more-wrap]');
  if (oldMore) oldMore.remove();
  const next = bestiaryFiltered.slice(bestiaryRenderedCount, bestiaryRenderedCount + BESTIARY_BATCH_SIZE);
  bestiaryRenderedCount += next.length;
  const remaining = bestiaryFiltered.length - bestiaryRenderedCount;
  listEl.insertAdjacentHTML('beforeend', next.map(renderBestiaryItem).join('') + renderBestiaryMoreButton(remaining));
  setupBestiaryMoreObserver(listEl);
}

function renderBestiaryList(listEl, countEl, monsters) {
  disconnectBestiaryMoreObserver();
  bestiaryFiltered = monsters;
  bestiaryRenderedCount = Math.min(BESTIARY_BATCH_SIZE, monsters.length);
  if (countEl) {
    const loadingNote = bestiary2014Loaded ? '' : ' · загрузка редакции 2014…';
    countEl.textContent = `Найдено существ: ${monsters.length}${loadingNote}`;
  }
  if (!monsters.length) {
    listEl.innerHTML = `<div class="empty">Существа не найдены${bestiary2014Loaded ? '' : ' (редакция 2014 ещё загружается)'}</div>`;
    return;
  }
  const initial = monsters.slice(0, bestiaryRenderedCount);
  listEl.innerHTML = initial.map(renderBestiaryItem).join('') + renderBestiaryMoreButton(monsters.length - bestiaryRenderedCount);
  setupBestiaryMoreObserver(listEl);
}

function renderBestiaryBody(monster) {
  const m = bestiaryModule;
  const st = monster.stats || {};
  const meta = [];
  if (monster.source) meta.push(`<span><b>Источник:</b> ${escapeHtml(monster.source)}</span>`);
  meta.push(`<span><b>Редакция:</b> ${escapeHtml(monster.edition)}</span>`);
  const habitatText = st.habitatText || bestiaryLabels(m.BESTIARY_HABITATS, monster.habitats);
  if (habitatText) meta.push(`<span><b>Среда обитания:</b> ${escapeHtml(habitatText)}</span>`);
  const treasureText = st.treasureText || bestiaryLabels(m.BESTIARY_TREASURES, monster.treasures);
  if (treasureText) meta.push(`<span><b>Сокровища:</b> ${escapeHtml(treasureText)}</span>`);
  if (monster.unique) meta.push('<span><b>Именной НИП:</b> да</span>');
  const languagesText = st.languagesText || bestiaryLabels(m.BESTIARY_LANGUAGES, monster.languages);
  if (languagesText) meta.push(`<span><b>Языки:</b> ${escapeHtml(languagesText)}</span>`);

  const props = [];
  if (st.acText || st.ac != null) {
    props.push(`<li><b>Класс Защиты:</b> ${escapeHtml(String(st.acText != null ? st.acText : st.ac))}</li>`);
  }
  if (st.hp != null) {
    const hpFormula = st.hpFormula ? ` (${st.hpFormula})` : '';
    const ini = st.initiative ? ` · Инициатива ${st.initiative}${st.initiativePassive != null ? ` (${st.initiativePassive})` : ''}` : '';
    props.push(`<li><b>Хиты:</b> ${escapeHtml(String(st.hp) + hpFormula + ini)}</li>`);
  } else if (st.hpText) {
    props.push(`<li><b>Хиты:</b> ${escapeHtml(st.hpText)}</li>`);
  } else if (st.initiative) {
    props.push(`<li><b>Инициатива:</b> ${escapeHtml(st.initiative)}${st.initiativePassive != null ? ` (${escapeHtml(String(st.initiativePassive))})` : ''}</li>`);
  }
  if (st.speedText) props.push(`<li><b>Скорость:</b> ${escapeHtml(st.speedText)}</li>`);
  if (st.skills && st.skills.length) {
    props.push(`<li><b>Навыки:</b> ${escapeHtml(st.skills.map(sk => `${sk.name} ${sk.bonus}`).join(', '))}</li>`);
  }
  if (st.damageVulnerabilities) props.push(`<li><b>Уязвимость к урону:</b> ${escapeHtml(st.damageVulnerabilities)}</li>`);
  if (st.damageResistances) props.push(`<li><b>Сопротивление урону:</b> ${escapeHtml(st.damageResistances)}</li>`);
  if (st.damageImmunities) props.push(`<li><b>Иммунитет к урону:</b> ${escapeHtml(st.damageImmunities)}</li>`);
  if (st.conditionImmunities) props.push(`<li><b>Иммунитет к состояниям:</b> ${escapeHtml(st.conditionImmunities)}</li>`);
  if (st.senses) {
    const passive = st.passivePerception != null && !/пассивное\s+Восприятие/i.test(st.senses)
      ? `, пассивное Восприятие ${st.passivePerception}` : '';
    props.push(`<li><b>Чувства:</b> ${escapeHtml(st.senses + passive)}</li>`);
  }
  if (st.crText) props.push(`<li><b>Опасность:</b> ${escapeHtml(st.crText)}</li>`);
  else if (monster.cr) props.push(`<li><b>Опасность:</b> ${escapeHtml(monster.cr)}</li>`);
  if (st.pb) props.push(`<li><b>Бонус мастерства:</b> ${escapeHtml(st.pb)}</li>`);
  if (st.equipmentText) props.push(`<li><b>Снаряжение:</b> ${escapeHtml(st.equipmentText)}</li>`);

  const abilDefs = [
    ['str', 'СИЛ'], ['dex', 'ЛОВ'], ['con', 'ТЕЛ'], ['int', 'ИНТ'], ['wis', 'МДР'], ['cha', 'ХАР']
  ];
  const abilities = st.abilities || {};
  const saves = st.saves || {};
  const abilityTable = `
    <table class="beast-abilities">
      <thead><tr><th></th>${abilDefs.map(([, label]) => `<th>${label}</th>`).join('')}</tr></thead>
      <tbody>
        <tr><th>Значение</th>${abilDefs.map(([key]) => `<td>${escapeHtml(String(abilities[key] != null ? abilities[key] : 10))}</td>`).join('')}</tr>
        <tr><th>Модификатор</th>${abilDefs.map(([key]) => `<td>${escapeHtml(formatAbilityMod(abilities[key] != null ? abilities[key] : 10))}</td>`).join('')}</tr>
        <tr><th>Спасбросок</th>${abilDefs.map(([key]) => `<td>${escapeHtml(saves[key] || formatAbilityMod(abilities[key] != null ? abilities[key] : 10))}</td>`).join('')}</tr>
      </tbody>
    </table>`;

  const sectionsHtml = (monster.sections || []).map(sec => `
    <div class="beast-section">
      <h4>${escapeHtml(sec.title || '')}</h4>
      ${(sec.items || []).map(it => it.html || '').join('')}
    </div>`).join('');

  return `
    <div class="ref-meta">${meta.join('')}</div>
    <div class="beast-statblock">
      ${st.typeLine ? `<div class="ref-item-type-line">${escapeHtml(st.typeLine)}</div>` : ''}
      <ul class="beast-props">${props.join('')}</ul>
      ${abilityTable}
      ${sectionsHtml}
    </div>`;
}

function updateRefItemsList() {
  if (!refContent) return;
  const listEl = refContent.querySelector('[data-ref-items-list]');
  const countEl = refContent.querySelector('[data-ref-count]');
  if (!listEl) return;

  if (currentTab === 'feats') {
    const items = sortFeatsList(filterFeats());
    if (countEl) countEl.textContent = `Найдено черт: ${items.length}`;
    const byCat = new Map();
    items.forEach(f => {
      if (!byCat.has(f.category)) byCat.set(f.category, []);
      byCat.get(f.category).push(f);
    });
    const html = FEAT_CATEGORIES.map(cat => {
      const list = byCat.get(cat.id);
      if (!list || !list.length) return '';
      return `<section class="ref-tile-section">
        <h4 class="ref-group-title">${escapeHtml(cat.label)}</h4>
        <div class="ref-tile-grid ref-tile-grid-3">${list.map(f => renderTileButton('feats', f.id, f.name, f.nameEn)).join('')}</div>
      </section>`;
    }).join('');
    listEl.innerHTML = items.length ? html : '<div class="empty">Черты не найдены</div>';
  } else if (currentTab === 'backgrounds') {
    const items = filterBackgrounds();
    if (countEl) countEl.textContent = `Найдено предысторий: ${items.length}`;
    listEl.innerHTML = items.length
      ? renderTileGroups(items, bg => sourceGroupLabel(bg.source), SOURCE_ORDER, 'ref-tile-grid-3', 'backgrounds')
      : '<div class="empty">Предыстории не найдены</div>';
  } else if (currentTab === 'species') {
    const items = filterSpecies();
    if (countEl) countEl.textContent = `Найдено видов: ${items.length}`;
    listEl.innerHTML = items.length
      ? renderTileGroups(items, sp => sourceGroupLabel(sp.source), SOURCE_ORDER, 'ref-tile-grid-4', 'species')
      : '<div class="empty">Виды не найдены</div>';
  } else if (currentTab === 'equipment') {
    const items = filterEquipment();
    if (countEl) countEl.textContent = `Найдено предметов снаряжения: ${items.length}`;
    listEl.innerHTML = items.length
      ? renderEquipmentGrouped(items)
      : '<div class="empty">Снаряжение не найдено</div>';
  } else if (currentTab === 'spells') {
    const items = sortSpellsList(filterSpells());
    if (countEl) countEl.textContent = `Найдено заклинаний: ${items.length}`;
    listEl.innerHTML = items.length
      ? items.map(renderSpellItem).join('')
      : '<div class="empty">Заклинания не найдены</div>';
  } else if (currentTab === 'items') {
    const items = sortItemsList(filterItems());
    if (countEl) countEl.textContent = `Найдено предметов: ${items.length}`;
    listEl.innerHTML = items.length
      ? items.map(renderItemCard).join('')
      : '<div class="empty">Предметы не найдены</div>';
  } else if (currentTab === 'bestiary') {
    if (!bestiaryModule) return;
    const monsters = sortBestiaryList(filterBestiary());
    renderBestiaryList(listEl, countEl, monsters);
  }
}

/* ---------- Кнопка «Справочники» в меню ---------- */

function addMenuButton() {
  if (document.getElementById('btn-reference')) return;
  const btn = document.createElement('button');
  btn.id = 'btn-reference';
  btn.textContent = 'Справочники';
  btn.addEventListener('click', () => {
    ensureWindow();
    setTabsMenuOpen(false);
    refWindow.style.display = 'flex';
    renderTab(currentTab); // всегда перерисовываем активную вкладку
  });

  const menu = document.querySelector('#main-menu-aux') || document.querySelector('.main-menu');
  if (menu) {
    if (menu.id === 'main-menu-aux') {
      menu.insertBefore(btn, menu.firstChild);
    } else {
      menu.appendChild(btn);
    }
  } else {
    // Резерв: если меню не найдено — плавающая кнопка в углу
    btn.style.cssText =
      'position:fixed;right:16px;bottom:16px;z-index:150;padding:12px 18px;';
    document.body.appendChild(btn);
  }
}

export function initReferenceHandlers() {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', addMenuButton);
  } else {
    addMenuButton();
  }
}
