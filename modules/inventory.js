/* ============================================================
   INVENTORY.JS — Инвентарь персонажа (карточка персонажа)
   ============================================================ */

import {
  $, state, persist,
  escapeHtml, escapeAttr,
  roundTenths
} from './core.js';

import { showConfirm } from './dialogi.js';
import { EQUIPMENT, EQUIPMENT_GROUPS } from './equipment-data.js';
import { ITEMS, ITEM_TYPES } from './items-data.js';
import { SPECIES } from './species-data.js';

const CATEGORY_LABELS = {
  equipment: 'Снаряжение',
  weapon: 'Оружие',
  armor: 'Доспех / щит',
  magic: 'Магический предмет',
  packs: 'Наборы',
  focus: 'Фокусировки',
  ammunition: 'Боеприпасы',
  crafting: 'Ремесло',
  music: 'Музыка',
  tools: 'Инструменты',
  other: 'Прочее'
};

const CATEGORY_ORDER = [
  'equipment', 'weapon', 'armor', 'magic', 'packs',
  'focus', 'ammunition', 'crafting', 'music', 'tools', 'other'
];
const WEAPON_GROUP_ORDER = [
  'melee_simple_weapon', 'melee_martial_weapon',
  'ranged_simple_weapon', 'ranged_martial_weapon'
];
const ARMOR_GROUP_ORDER = ['light_armor', 'medium_armor', 'heavy_armor', 'shield'];

const COIN_RATE = { 'зм': 1, 'см': 0.1, 'мм': 0.01, 'эм': 0.5, 'пм': 10 };

let catalog = null;
let selectedCatalogKey = null;
let actionItemId = null;
let packModalKey = null;
let packSelection = new Set();
let activeInventoryTab = 'equipment';
let collapsedInvGroups = new Set();
let inventoryBound = false;

function round2(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

function parseNumber(value) {
  if (value === '' || value === null || value === undefined) return null;
  const n = Number(String(value).replace(',', '.').replace(/\s/g, ''));
  return Number.isFinite(n) ? n : null;
}

function parseWeight(value) {
  if (!value) return null;
  const m = String(value).replace(',', '.').match(/([0-9]+(?:\.[0-9]+)?)/);
  if (!m) return null;
  const n = parseFloat(m[1]);
  return Number.isFinite(n) ? n : null;
}

function parsePrice(value) {
  if (!value) return null;
  const s = String(value)
    .replace(/[\u2009\u00a0\s]/g, '')
    .replace(/,/g, '.')
    .toLowerCase();
  const m = s.match(/^([0-9]+(?:\.[0-9]+)?)(зм|см|мм|эм|пм)$/);
  if (!m) return null;
  const n = parseFloat(m[1]);
  if (!Number.isFinite(n)) return null;
  return n * (COIN_RATE[m[2]] || 1);
}

function formatWeight(n) {
  const v = round2(n);
  return v.toLocaleString('ru-RU', { maximumFractionDigits: 2 });
}

function formatPrice(n) {
  const v = round2(n);
  return `${v.toLocaleString('ru-RU', { maximumFractionDigits: 2 })} ЗМ`;
}

function categoryLabel(key) {
  return CATEGORY_LABELS[key] || CATEGORY_LABELS.other;
}

function normalizeCategory(key) {
  return Object.prototype.hasOwnProperty.call(CATEGORY_LABELS, key) ? key : 'other';
}

function normalizeSearch(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/й/g, 'и');
}

function parsePackContents(rawItem, eqByNormName) {
  const html = rawItem && rawItem.descriptionHtml ? rawItem.descriptionHtml : '';
  const contents = [];
  const regex = /<li[^>]*>([\s\S]*?)<\/li>/gi;
  let m;
  while ((m = regex.exec(html))) {
    const text = m[1]
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!text) continue;
    let qty = 1;
    let name = text;
    const mm = text.match(/^(\d+)\s*[xх]\s*(.+)$/i);
    if (mm) {
      qty = parseInt(mm[1], 10) || 1;
      name = mm[2].trim();
    } else {
      const rationMatch = text.match(/^Рационы на (\d+)\s+дн/i);
      if (rationMatch) {
        qty = parseInt(rationMatch[1], 10) || 1;
        name = 'Рационы';
      }
    }
    if (/^фляги\s+масла$/i.test(name)) name = 'Масло';
    else if (/^листы\s+бумаги$/i.test(name)) name = 'Бумага';
    else if (/^листы\s+пергамента$/i.test(name)) name = 'Пергамент';

    const eq = eqByNormName.get(normalizeSearch(name)) || null;
    contents.push({
      name: eq ? eq.name : name,
      qty,
      weight: eq && eq.weight != null ? eq.weight : null,
      price: eq && eq.price != null ? eq.price : null,
      category: eq ? eq.category : 'other'
    });
  }
  return contents;
}

function buildCatalog() {
  const list = [];
  const groupLabels = new Map((EQUIPMENT_GROUPS || []).map(g => [g.id, g.label]));
  const itemTypeLabels = new Map((ITEM_TYPES || []).map(t => [t.id, t.label]));
  const rawEquipById = new Map();

  (EQUIPMENT || []).forEach(item => {
    const stats = {};
    (item.stats || []).forEach(st => {
      if (st && st.label) stats[st.label] = st.value;
    });
    const weightText = stats['Вес'] || '';
    const priceText = stats['Стоимость'] || '';
    const groupId = item.group || '';
    const usage = stats['Использование'] || '';
    let category = 'other';
    if (item.kind === 'weapon') category = 'weapon';
    else if (item.kind === 'armor' || item.kind === 'shield') category = 'armor';
    else if (groupId === 'equipment') category = 'equipment';
    else if (groupId === 'item_pack') category = 'packs';
    else if (groupId === 'spellcasting_focus') category = 'focus';
    else if (groupId === 'ammunition') category = 'ammunition';
    else if (groupId === 'artisan_tool') category = 'crafting';
    else if (groupId === 'toolkit') category = /мелоди/i.test(usage) ? 'music' : 'tools';

    let group = groupLabels.get(groupId) || item.typeLine || categoryLabel(category);
    if (category === 'packs') group = 'Наборы';
    else if (category === 'focus') group = 'Фокусировки';
    else if (category === 'ammunition') group = 'Боеприпасы';
    else if (category === 'crafting') group = 'Ремесло';
    else if (category === 'music') group = 'Музыкальные инструменты';
    else if (category === 'tools') group = 'Инструменты';

    let ac = stats['Класс защиты'] || '';
    if (!ac && item.kind === 'shield') ac = '+2';

    const entry = {
      key: 'equipment:' + item.id,
      source: 'equipment',
      id: item.id,
      name: item.name,
      nameEn: item.nameEn || '',
      category,
      group,
      groupId,
      typeLabel: item.typeLine || '',
      weight: parseWeight(weightText),
      price: parsePrice(priceText),
      weightText,
      priceText,
      damage: stats['Урон'] || '',
      ac,
      contents: []
    };
    list.push(entry);
    rawEquipById.set(entry.key, item);
  });

  const eqByNormName = new Map();
  list.forEach(entry => {
    const key = normalizeSearch(entry.name);
    if (key && !eqByNormName.has(key)) eqByNormName.set(key, entry);
  });

  list.forEach(entry => {
    if (entry.category !== 'packs') return;
    const raw = rawEquipById.get(entry.key);
    entry.contents = parsePackContents(raw, eqByNormName);
  });

  (ITEMS || []).forEach(item => {
    list.push({
      key: 'item:' + item.id,
      source: 'magic',
      id: item.id,
      name: item.name,
      nameEn: item.nameEn || '',
      category: 'magic',
      group: itemTypeLabels.get(item.type) || item.typeLine || 'Магические предметы',
      groupId: item.type || '',
      typeLabel: item.typeLine || '',
      weight: null,
      price: parsePrice(item.price),
      weightText: '',
      priceText: item.price || '',
      damage: '',
      ac: '',
      contents: []
    });
  });

  list.sort((a, b) => a.name.localeCompare(b.name, 'ru') || String(a.id).localeCompare(String(b.id)));
  return list;
}

function getCatalog() {
  if (!catalog) catalog = buildCatalog();
  return catalog;
}

function getMember(id) {
  return state.members.find(m => m.id === id) || null;
}

function getActiveMember() {
  const id = $('inv-member-id') ? $('inv-member-id').value : '';
  return id ? getMember(id) : null;
}

function getInventory(m) {
  if (!m) return [];
  if (!Array.isArray(m.inventory)) m.inventory = [];
  return m.inventory;
}

function makeItemId() {
  return 'inv-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
}

function getStrengthScore(m) {
  const cardModal = $('modal-character-card');
  if (m && cardModal && cardModal.style.display !== 'none') {
    const ccId = $('cc-id');
    if (ccId && ccId.value === m.id) {
      const input = $('cc-ability-str');
      if (input) {
        const live = parseInt(input.value, 10);
        if (Number.isFinite(live) && live > 0) return Math.min(30, live);
      }
    }
  }
  const score = m && m.abilities ? Number(m.abilities.str) : 10;
  return Number.isFinite(score) && score > 0 ? Math.min(30, score) : 10;
}

function getSpeciesText(m) {
  const cardModal = $('modal-character-card');
  if (m && cardModal && cardModal.style.display !== 'none') {
    const ccId = $('cc-id');
    if (ccId && ccId.value === m.id) {
      const input = $('cc-species');
      if (input) return input.value || '';
    }
  }
  return (m && m.species) || '';
}

function hasDoubleCarryCapacity(m) {
  const speciesText = normalizeSearch(getSpeciesText(m));
  if (!speciesText) return false;
  if (speciesText.includes('голиаф') || speciesText.includes('goliath')) return true;
  const sp = (SPECIES || []).find(s =>
    speciesText.includes(normalizeSearch(s.name)) ||
    (s.nameEn && speciesText.includes(normalizeSearch(s.nameEn)))
  );
  if (!sp) return false;
  const features = [];
  (sp.features || []).forEach(f => features.push(f));
  (sp.variants || []).forEach(v => {
    (v.features || []).forEach(f => features.push(f));
  });
  const text = normalizeSearch(features.map(f => `${f.name || ''} ${f.html || ''}`).join(' '));
  return text.includes('грузоподъемност') && (
    text.includes('на один размер больше') ||
    text.includes('двойн') ||
    text.includes('вдвое') ||
    text.includes('два раза')
  );
}

function computeTotals(m) {
  const inv = getInventory(m);
  let equipWeight = 0;
  let totalCost = 0;
  inv.forEach(it => {
    const qty = Number(it.qty) || 1;
    const weight = Number(it.weight) || 0;
    const price = Number(it.price) || 0;
    equipWeight += weight * qty;
    totalCost += price * qty;
  });
  return { equipWeight, totalCost };
}

function updateCarry(m, weight) {
  const str = getStrengthScore(m);
  const doubled = hasDoubleCarryCapacity(m);
  const multiplier = doubled ? 2 : 1;
  const limit1 = str * 15 * multiplier;
  const limit2 = str * 30 * multiplier;

  const curEl = $('inv-carry-current');
  const lim1El = $('inv-carry-limit1');
  const lim2El = $('inv-carry-limit2');
  const remainingEl = $('inv-carry-remaining');
  if (curEl) curEl.textContent = formatWeight(weight);
  if (lim1El) lim1El.textContent = formatWeight(limit1);
  if (lim2El) lim2El.textContent = formatWeight(limit2);
  if (remainingEl) {
    const remaining = weight < limit1
      ? Math.max(0, limit1 - weight)
      : Math.max(0, limit2 - weight);
    remainingEl.textContent = formatWeight(remaining);
  }

  const greenFill = $('inv-carry-fill-green');
  const yellowFill = $('inv-carry-fill-yellow');
  if (greenFill) {
    const greenPct = limit2 > 0 ? Math.min(weight, limit1) / limit2 * 100 : 0;
    greenFill.style.width = `${Math.max(0, Math.min(100, greenPct))}%`;
  }
  if (yellowFill) {
    const yellowPct = limit2 > 0 ? Math.min(Math.max(weight - limit1, 0), limit2 - limit1) / limit2 * 100 : 0;
    yellowFill.style.width = `${Math.max(0, Math.min(100, yellowPct))}%`;
  }

  const carryEl = $('inv-carry');
  if (carryEl) {
    carryEl.classList.toggle('over-1', weight > limit1);
    carryEl.classList.toggle('over-2', weight > limit2);
  }

  const noteEl = $('inv-carry-note');
  if (noteEl) {
    const parts = [`Сила ${str}`];
    if (doubled) parts.push('грузоподъёмность ×2 (Мощное телосложение)');
    noteEl.textContent = parts.join(' · ');
  }

  const statusEl = $('inv-carry-status');
  if (statusEl) {
    let status = '';
    if (weight > limit1) {
      status += '<div class="inv-carry-warning">Превышен лимит переносимого веса: скорость снижается до 5 футов.</div>';
    }
    if (weight > limit2) {
      status += '<div class="inv-carry-danger">Превышен предел толкания/подъёма: такой груз невозможно сдвинуть с места.</div>';
    }
    statusEl.innerHTML = status;
  }
}

function updateTotals() {
  const m = getActiveMember();
  if (!m) return;
  const totals = computeTotals(m);
  const costEl = $('inv-total-cost');
  if (costEl) costEl.textContent = formatPrice(totals.totalCost);
  updateCarry(m, totals.equipWeight);
}

function setInventoryError(text) {
  const el = $('inv-error');
  if (el) el.textContent = text || '';
}

function setActionError(text) {
  const el = $('inv-action-error');
  if (el) el.textContent = text || '';
}

function formatEntryStats(entry) {
  const parts = [];
  if (entry.category !== 'magic' && entry.weight != null) {
    parts.push(`${formatWeight(entry.weight)} фунт`);
  }
  if (entry.price != null) parts.push(formatPrice(entry.price));
  else if (entry.priceText) parts.push(entry.priceText);
  return parts.join(', ');
}

function formatEntryExtra(entry) {
  if (entry.category === 'weapon' && entry.damage) return `Урон: ${entry.damage}`;
  if (entry.category === 'armor' && entry.ac) return `КД: ${entry.ac}`;
  return '';
}

function hideCatalogResults() {
  const resultsEl = $('inv-search-results');
  if (resultsEl) {
    resultsEl.hidden = true;
    resultsEl.innerHTML = '';
  }
}

function renderCatalogResults(options = {}) {
  const resultsEl = $('inv-search-results');
  if (!resultsEl) return;
  const search = $('inv-search');
  const filter = $('inv-category-filter');
  const rawQuery = search ? search.value.trim() : '';
  const category = filter ? filter.value : 'all';
  const allowEmpty = !!options.allowEmpty;
  const showAllInCategory = !rawQuery && allowEmpty && category !== 'all';

  if (!rawQuery && !showAllInCategory) {
    hideCatalogResults();
    return;
  }

  const all = getCatalog();
  let matches;
  if (showAllInCategory) {
    matches = all.filter(entry => entry.category === category);
  } else {
    const query = normalizeSearch(rawQuery);
    matches = all.filter(entry => {
      if (category !== 'all' && entry.category !== category) return false;
      const hay = `${normalizeSearch(entry.name)} ${normalizeSearch(entry.nameEn)}`;
      return hay.includes(query);
    });
  }

  const customOffer = rawQuery
    ? `<button type="button" class="inv-catalog-custom" data-inv-add-custom="${escapeAttr(rawQuery)}">Добавить «${escapeHtml(rawQuery)}» как свой предмет</button>`
    : '';

  if (!matches.length) {
    resultsEl.hidden = false;
    resultsEl.innerHTML = `<div class="inv-catalog-hint">Ничего не найдено</div>${customOffer}`;
    return;
  }

  const priceValue = entry => (entry.price == null ? Number.POSITIVE_INFINITY : entry.price);
  matches.sort((a, b) => {
    const pa = priceValue(a);
    const pb = priceValue(b);
    if (pa !== pb) return pa - pb;
    return a.name.localeCompare(b.name, 'ru');
  });

  const groups = new Map();
  matches.forEach(entry => {
    const groupKey = `${entry.category}::${entry.groupId || entry.group}`;
    if (!groups.has(groupKey)) {
      groups.set(groupKey, {
        category: entry.category,
        group: entry.group,
        groupId: entry.groupId || '',
        minPrice: priceValue(entry),
        items: []
      });
    }
    const g = groups.get(groupKey);
    g.items.push(entry);
    const p = priceValue(entry);
    if (p < g.minPrice) g.minPrice = p;
  });

  const groupRank = (group, order) => {
    const idx = order.indexOf(group.groupId);
    return idx === -1 ? 999 : idx;
  };
  const groupList = Array.from(groups.values()).sort((a, b) => {
    const ca = CATEGORY_ORDER.indexOf(a.category);
    const cb = CATEGORY_ORDER.indexOf(b.category);
    if (ca !== cb) return ca - cb;
    if (a.category === 'weapon') {
      const ra = groupRank(a, WEAPON_GROUP_ORDER);
      const rb = groupRank(b, WEAPON_GROUP_ORDER);
      if (ra !== rb) return ra - rb;
    }
    if (a.category === 'armor') {
      const ra = groupRank(a, ARMOR_GROUP_ORDER);
      const rb = groupRank(b, ARMOR_GROUP_ORDER);
      if (ra !== rb) return ra - rb;
    }
    if (a.minPrice !== b.minPrice) return a.minPrice - b.minPrice;
    return a.group.localeCompare(b.group, 'ru');
  });

  const groupsHtml = groupList.map(g => {
    const activeCategoryFilter = category !== 'all';
    const title = activeCategoryFilter
      ? g.group
      : `${categoryLabel(g.category)} — ${g.group}`;
    const rows = g.items.map(entry => {
      const active = selectedCatalogKey === entry.key ? ' active' : '';
      const stats = formatEntryStats(entry);
      const extra = formatEntryExtra(entry);
      const mainButton = `<button type="button" class="inv-catalog-item${active}" data-inv-catalog="${escapeAttr(entry.key)}">
        <span class="inv-catalog-name">${escapeHtml(entry.name)}</span>
        ${extra ? `<span class="inv-catalog-extra">${escapeHtml(extra)}</span>` : ''}
        <span class="inv-catalog-stats">${escapeHtml(stats)}</span>
      </button>`;
      if (entry.category === 'packs') {
        return `<div class="inv-catalog-item-wrap">
          ${mainButton}
          <button type="button" class="secondary small inv-catalog-options" data-inv-pack-options="${escapeAttr(entry.key)}" title="Состав набора" aria-label="Состав набора">☰</button>
        </div>`;
      }
      return mainButton;
    }).join('');
    return `<div class="inv-catalog-group">
      <div class="inv-catalog-group-title">${escapeHtml(title)}</div>
      <div class="inv-catalog-list">${rows}</div>
    </div>`;
  }).join('');

  resultsEl.hidden = false;
  resultsEl.innerHTML = `${groupsHtml}${customOffer}`;
}

function getSelectedCatalogEntry() {
  if (!selectedCatalogKey) return null;
  return getCatalog().find(e => e.key === selectedCatalogKey) || null;
}

function renderSelectedPreview() {
  const preview = $('inv-selected-preview');
  if (!preview) return;
  const entry = getSelectedCatalogEntry();
  if (!entry) {
    preview.hidden = true;
    preview.innerHTML = '';
    return;
  }
  const stats = formatEntryStats(entry);
  const extra = formatEntryExtra(entry);
  const missingWeight = entry.category !== 'magic' && entry.weight == null;
  const manualNote = (missingWeight || entry.price == null)
    ? '<span class="inv-selected-note">Вес или цена не указаны — после добавления задайте их в меню ☰ → «Настроить вес/цену».</span>'
    : '';
  preview.hidden = false;
  preview.innerHTML = `
    <div class="inv-selected-info">
      <span class="inv-selected-name">${escapeHtml(entry.name)}</span>
      ${extra ? `<span class="inv-selected-extra">${escapeHtml(extra)}</span>` : ''}
      ${stats ? `<span class="inv-selected-stats">${escapeHtml(stats)}</span>` : ''}
      ${manualNote}
    </div>
    <div class="inv-selected-actions">
      <button type="button" class="secondary small inv-selected-btn" data-inv-selected-cancel title="Отмена" aria-label="Отмена">✕</button>
      <button type="button" class="success-btn small inv-selected-btn" data-inv-selected-confirm title="Подтвердить" aria-label="Подтвердить">✓</button>
    </div>
  `;
}

function clearSelectedCatalog() {
  selectedCatalogKey = null;
  const search = $('inv-search');
  if (search) search.value = '';
  hideCatalogResults();
  renderSelectedPreview();
}

function selectCatalogEntry(key) {
  const entry = getCatalog().find(e => e.key === key);
  if (!entry) return;
  selectedCatalogKey = key;
  const search = $('inv-search');
  if (search) search.value = '';
  hideCatalogResults();
  setInventoryError('');
  renderSelectedPreview();
}

function itemFromCatalogEntry(entry, qty = 1) {
  return {
    name: entry.name,
    category: normalizeCategory(entry.category),
    qty,
    weight: entry.weight != null ? round2(entry.weight) : 0,
    price: entry.price != null ? round2(entry.price) : 0
  };
}

function addItemToInventory(m, item) {
  const inv = getInventory(m);
  inv.push({
    id: makeItemId(),
    name: item.name,
    category: normalizeCategory(item.category),
    qty: Math.max(1, parseInt(item.qty, 10) || 1),
    weight: Number(item.weight) || 0,
    price: Number(item.price) || 0
  });
}

function addSelectedItem() {
  setInventoryError('');
  const m = getActiveMember();
  if (!m) return;
  const entry = getSelectedCatalogEntry();
  if (!entry) {
    setInventoryError('Выберите предмет из подсказок');
    return;
  }
  addItemToInventory(m, itemFromCatalogEntry(entry, 1));
  activeInventoryTab = entry.category === 'other' ? 'other' : 'equipment';
  persist();
  clearSelectedCatalog();
  renderInventoryTabs();
  refreshInventoryView();
}

function addCustomItem(name) {
  const m = getActiveMember();
  if (!m) return;
  const itemName = String(name || '').trim();
  if (!itemName) {
    setInventoryError('Введите название предмета');
    return;
  }
  addItemToInventory(m, {
    name: itemName,
    category: 'other',
    qty: 1,
    weight: 0,
    price: 0
  });
  activeInventoryTab = 'other';
  persist();
  const search = $('inv-search');
  if (search) search.value = '';
  hideCatalogResults();
  setInventoryError('');
  renderInventoryTabs();
  refreshInventoryView();
}

function renderInventoryTabs() {
  const tabs = $('inv-tabs');
  if (!tabs) return;
  tabs.querySelectorAll('[data-inv-tab]').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.invTab === activeInventoryTab);
  });
}

function renderInventoryRow(it) {
  const qty = Number(it.qty) || 1;
  const weight = Number(it.weight) || 0;
  const price = Number(it.price) || 0;
  return `<div class="inv-item-row">
    <div class="inv-item-main">
      <span class="inv-item-name">${escapeHtml(it.name)}</span>
    </div>
    <div class="inv-item-stats">
      <div class="inv-qty-control" title="Количество">
        <button type="button" class="secondary small inv-qty-btn" data-inv-qty-dec="${escapeAttr(it.id)}" aria-label="Уменьшить количество">-</button>
        <span class="inv-qty-value">${qty}</span>
        <button type="button" class="secondary small inv-qty-btn" data-inv-qty-inc="${escapeAttr(it.id)}" aria-label="Увеличить количество">+</button>
      </div>
      <span class="inv-item-stat">${formatWeight(weight * qty)} фунт.</span>
      <span class="inv-item-stat">${formatPrice(price * qty)}</span>
    </div>
    <button type="button" class="secondary small inv-menu-btn" data-inv-menu="${escapeAttr(it.id)}" title="Действия с предметом" aria-label="Действия с предметом">☰</button>
  </div>`;
}

function renderInventoryGroup(groupKey, title, items) {
  const collapsed = collapsedInvGroups.has(groupKey);
  return `<div class="inv-items-group${collapsed ? ' collapsed' : ''}" data-inv-group="${escapeAttr(groupKey)}">
    <button type="button" class="inv-items-group-title" data-inv-group-toggle="${escapeAttr(groupKey)}" aria-expanded="${collapsed ? 'false' : 'true'}">
      <span class="inv-group-arrow">${collapsed ? '▸' : '▾'}</span>
      <span>${escapeHtml(title)}</span>
    </button>
    <div class="inv-items-group-body">
      ${items.map(renderInventoryRow).join('')}
    </div>
  </div>`;
}

function renderInventoryItems() {
  const listEl = $('inv-items-list');
  if (!listEl) return;
  const m = getActiveMember();
  if (!m) {
    listEl.innerHTML = '<div class="empty">Персонаж не выбран</div>';
    return;
  }
  const inv = getInventory(m);
  if (activeInventoryTab === 'other') {
    const others = inv.filter(it => it.category === 'other');
    if (!others.length) {
      listEl.innerHTML = '<div class="empty">Других предметов нет</div>';
      return;
    }
    listEl.innerHTML = renderInventoryGroup('other', 'Другое', others);
    return;
  }

  const general = inv.filter(it => it.category !== 'other');
  if (!general.length) {
    listEl.innerHTML = '<div class="empty">Инвентарь пуст</div>';
    return;
  }
  const groups = new Map();
  general.forEach(it => {
    const cat = normalizeCategory(it.category);
    if (!groups.has(cat)) groups.set(cat, []);
    groups.get(cat).push(it);
  });
  const ordered = Array.from(groups.keys()).sort((a, b) => {
    const ia = CATEGORY_ORDER.indexOf(a);
    const ib = CATEGORY_ORDER.indexOf(b);
    return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
  });
  listEl.innerHTML = ordered.map(cat => renderInventoryGroup(cat, categoryLabel(cat), groups.get(cat))).join('');
}

function refreshInventoryView() {
  updateTotals();
  renderInventoryItems();
}

function changeItemQty(id, delta) {
  const m = getActiveMember();
  if (!m) return;
  const inv = getInventory(m);
  const item = inv.find(it => it.id === id);
  if (!item) return;
  const current = Math.max(1, Number(item.qty) || 1);
  const next = current + delta;
  if (next < 1) return;
  item.qty = next;
  persist();
  refreshInventoryView();
}

/* ---------- Меню действий с предметом ---------- */

function getActionItem() {
  const m = getActiveMember();
  if (!m || !actionItemId) return null;
  return getInventory(m).find(it => it.id === actionItemId) || null;
}

function openItemActionModal(itemId) {
  const m = getActiveMember();
  if (!m) return;
  const item = getInventory(m).find(it => it.id === itemId);
  const modal = $('modal-inv-item-action');
  if (!item || !modal) return;
  actionItemId = itemId;
  if ($('inv-action-item-id')) $('inv-action-item-id').value = itemId;
  if ($('inv-action-title')) $('inv-action-title').textContent = item.name;
  const buttons = $('inv-action-buttons');
  const config = $('inv-action-config');
  if (buttons) buttons.hidden = false;
  if (config) config.hidden = true;
  setActionError('');
  modal.style.display = 'flex';
}

function closeItemActionModal() {
  const modal = $('modal-inv-item-action');
  if (modal) modal.style.display = 'none';
  actionItemId = null;
}

function openConfigPanel() {
  const item = getActionItem();
  if (!item) return;
  if ($('inv-config-weight')) $('inv-config-weight').value = String(round2(item.weight));
  if ($('inv-config-price')) $('inv-config-price').value = String(round2(item.price));
  const buttons = $('inv-action-buttons');
  const config = $('inv-action-config');
  if (buttons) buttons.hidden = true;
  if (config) config.hidden = false;
  setActionError('');
  if ($('inv-config-weight')) $('inv-config-weight').focus();
}

function backToActionButtons() {
  const buttons = $('inv-action-buttons');
  const config = $('inv-action-config');
  if (buttons) buttons.hidden = false;
  if (config) config.hidden = true;
  setActionError('');
}

function saveItemConfig() {
  const item = getActionItem();
  if (!item) return;
  const weightRaw = parseNumber($('inv-config-weight') ? $('inv-config-weight').value : '');
  const priceRaw = parseNumber($('inv-config-price') ? $('inv-config-price').value : '');
  if (weightRaw !== null && weightRaw < 0) {
    setActionError('Вес не может быть отрицательным');
    return;
  }
  if (priceRaw !== null && priceRaw < 0) {
    setActionError('Цена не может быть отрицательной');
    return;
  }
  item.weight = weightRaw !== null ? round2(weightRaw) : 0;
  item.price = priceRaw !== null ? round2(priceRaw) : 0;
  persist();
  refreshInventoryView();
  closeItemActionModal();
}

/* ---------- Состав набора ---------- */

function getPackEntry(key) {
  if (!key) return null;
  const entry = getCatalog().find(e => e.key === key);
  return entry && entry.category === 'packs' ? entry : null;
}

function updatePackSummary() {
  const entry = getPackEntry(packModalKey);
  const summaryEl = $('inv-pack-summary');
  if (!entry || !summaryEl) return;
  let count = 0;
  let weight = 0;
  let price = 0;
  entry.contents.forEach((c, idx) => {
    if (!packSelection.has(idx)) return;
    count += c.qty;
    weight += (Number(c.weight) || 0) * c.qty;
    price += (Number(c.price) || 0) * c.qty;
  });
  summaryEl.innerHTML = `
    <span>Выбрано: <b>${count} шт.</b></span>
    <span>Вес: <b>${formatWeight(weight)} фунт</b></span>
    <span>Стоимость: <b>${formatPrice(price)}</b></span>
  `;
}

function renderPackModal() {
  const entry = getPackEntry(packModalKey);
  const itemsEl = $('inv-pack-items');
  if (!entry || !itemsEl) return;
  itemsEl.innerHTML = entry.contents.map((c, idx) => {
    const checked = packSelection.has(idx) ? 'checked' : '';
    const parts = [];
    if (c.weight != null) parts.push(`${formatWeight(c.weight * c.qty)} фунт`);
    if (c.price != null) parts.push(formatPrice(c.price * c.qty));
    return `<label class="inv-pack-item">
      <input type="checkbox" data-inv-pack-item="${idx}" ${checked}>
      <span class="inv-pack-item-name">${escapeHtml(c.name)}</span>
      <span class="inv-pack-item-qty">× ${c.qty}</span>
      <span class="inv-pack-item-stats">${escapeHtml(parts.join(', '))}</span>
    </label>`;
  }).join('');
  updatePackSummary();
}

function openPackModal(key) {
  const entry = getPackEntry(key);
  const modal = $('modal-inv-pack');
  if (!entry || !modal) return;
  packModalKey = key;
  packSelection = new Set();
  if ($('inv-pack-key')) $('inv-pack-key').value = key;
  if ($('inv-pack-title')) $('inv-pack-title').textContent = entry.name;
  const errEl = $('inv-pack-error');
  if (errEl) errEl.textContent = '';
  renderPackModal();
  modal.style.display = 'flex';
}

function closePackModal() {
  const modal = $('modal-inv-pack');
  if (modal) modal.style.display = 'none';
  packModalKey = null;
  packSelection = new Set();
}

function confirmPack() {
  const m = getActiveMember();
  const entry = getPackEntry(packModalKey);
  if (!m || !entry) return;
  if (!packSelection.size) {
    const errEl = $('inv-pack-error');
    if (errEl) errEl.textContent = 'Выберите хотя бы один предмет';
    return;
  }
  Array.from(packSelection).sort((a, b) => a - b).forEach(idx => {
    const c = entry.contents[idx];
    if (!c) return;
    addItemToInventory(m, {
      name: c.name,
      category: normalizeCategory(c.category),
      qty: c.qty,
      weight: c.weight != null ? c.weight : 0,
      price: c.price != null ? c.price : 0
    });
  });
  activeInventoryTab = 'equipment';
  persist();
  closePackModal();
  renderInventoryTabs();
  refreshInventoryView();
}

function warehouseCategoryFor(category) {
  if (category === 'weapon') return 'Оружие';
  if (category === 'armor') return 'Броня';
  return 'Снаряжение';
}

function sendItemToWarehouse() {
  const m = getActiveMember();
  const item = getActionItem();
  if (!m || !item) return;
  const qty = Math.max(1, Number(item.qty) || 1);
  const category = warehouseCategoryFor(item.category);
  if (!Array.isArray(state.warehouse)) state.warehouse = [];
  const existing = state.warehouse.find(w =>
    w && w.name === item.name && w.unit === 'шт.' && w.category === category
  );
  if (existing) {
    existing.quantity = roundTenths((Number(existing.quantity) || 0) + qty);
  } else {
    state.warehouse.push({
      id: Date.now() + '_' + Math.random().toString(36).slice(2, 7),
      name: item.name,
      quantity: qty,
      unit: 'шт.',
      category
    });
  }
  m.inventory = getInventory(m).filter(it => it.id !== item.id);
  persist();
  refreshInventoryView();
  closeItemActionModal();
}

function openTransferModal() {
  const m = getActiveMember();
  const item = getActionItem();
  const modal = $('modal-inv-transfer');
  const list = $('inv-transfer-list');
  const subtitle = $('inv-transfer-subtitle');
  const qtyInput = $('inv-transfer-qty');
  const remainingEl = $('inv-transfer-remaining');
  const errEl = $('inv-transfer-error');
  if (!m || !item || !modal || !list) return;
  const qty = Math.max(1, Number(item.qty) || 1);
  if (subtitle) subtitle.textContent = `Предмет: «${item.name}» (всего ${qty} шт.). Выберите персонажа:`;
  if (qtyInput) {
    qtyInput.min = '1';
    qtyInput.max = String(qty);
    qtyInput.value = '1';
  }
  if (remainingEl) remainingEl.textContent = `Осталось у предмета: ${qty} шт.`;
  if (errEl) errEl.textContent = '';
  const others = state.members.filter(x =>
    x && !x.fired && x.id !== m.id && x.type === 'Игрок'
  );
  if (!others.length) {
    list.innerHTML = '<div class="empty">Нет других игроков в составе</div>';
  } else {
    list.innerHTML = others.map(x => `<button type="button" class="add-player-row inv-transfer-row" data-inv-transfer-member="${escapeAttr(x.id)}">
      <span class="inv-transfer-name">${escapeHtml(x.name)}</span>
      <span class="hint">Игрок</span>
    </button>`).join('');
  }
  modal.style.display = 'flex';
}

function adjustTransferQty(delta) {
  const input = $('inv-transfer-qty');
  if (!input) return;
  const max = parseInt(input.max, 10) || 1;
  let value = parseInt(input.value, 10);
  if (!Number.isFinite(value)) value = 1;
  value = Math.max(1, Math.min(max, value + delta));
  input.value = String(value);
  const errEl = $('inv-transfer-error');
  if (errEl) errEl.textContent = '';
}

function closeTransferModal() {
  const modal = $('modal-inv-transfer');
  if (modal) modal.style.display = 'none';
}

async function transferItemToMember(targetId) {
  const m = getActiveMember();
  const item = getActionItem();
  if (!m || !item) return;
  const target = getMember(targetId);
  if (!target || target.id === m.id || target.type !== 'Игрок' || target.fired) return;
  const errEl = $('inv-transfer-error');
  if (errEl) errEl.textContent = '';
  const maxQty = Math.max(1, Number(item.qty) || 1);
  const qtyInput = $('inv-transfer-qty');
  const qty = qtyInput ? parseInt(qtyInput.value, 10) : 1;
  if (!Number.isFinite(qty) || qty < 1) {
    if (errEl) errEl.textContent = 'Введите количество от 1';
    return;
  }
  if (qty > maxQty) {
    if (errEl) errEl.textContent = `У предмета только ${maxQty} шт.`;
    return;
  }
  const ok = await showConfirm(`Передать «${item.name}» (${qty} шт.) персонажу «${target.name}»?`, 'Да', 'Нет');
  if (!ok) return;
  const remaining = maxQty - qty;
  if (remaining <= 0) {
    m.inventory = getInventory(m).filter(it => it.id !== item.id);
  } else {
    item.qty = remaining;
  }
  const targetInv = getInventory(target);
  const existing = targetInv.find(t =>
    t && t.name === item.name &&
    normalizeCategory(t.category) === normalizeCategory(item.category) &&
    Number(t.weight) === Number(item.weight) &&
    Number(t.price) === Number(item.price)
  );
  if (existing) {
    existing.qty = (Number(existing.qty) || 1) + qty;
  } else {
    targetInv.push({
      id: makeItemId(),
      name: item.name,
      category: normalizeCategory(item.category),
      qty,
      weight: Number(item.weight) || 0,
      price: Number(item.price) || 0
    });
  }
  persist();
  refreshInventoryView();
  if (remaining <= 0) {
    closeTransferModal();
    closeItemActionModal();
  } else {
    if (qtyInput) {
      qtyInput.max = String(remaining);
      qtyInput.value = '1';
    }
    const subtitle = $('inv-transfer-subtitle');
    if (subtitle) subtitle.textContent = `Предмет: «${item.name}» (осталось ${remaining} шт.). Выберите персонажа:`;
    const remainingEl = $('inv-transfer-remaining');
    if (remainingEl) remainingEl.textContent = `Осталось у предмета: ${remaining} шт.`;
  }
}

function discardActionItem() {
  const m = getActiveMember();
  const item = getActionItem();
  if (!m || !item) return;
  m.inventory = getInventory(m).filter(it => it.id !== item.id);
  persist();
  refreshInventoryView();
  closeItemActionModal();
}

export function openInventoryForMember(memberId) {
  const m = getMember(memberId);
  const modal = $('modal-character-inventory');
  if (!m || !modal) return;
  bindInventoryHandlers();
  if ($('inv-member-id')) $('inv-member-id').value = m.id;
  if ($('inv-character-name')) $('inv-character-name').textContent = m.name;
  selectedCatalogKey = null;
  actionItemId = null;
  activeInventoryTab = 'equipment';
  collapsedInvGroups = new Set();
  if ($('inv-search')) $('inv-search').value = '';
  if ($('inv-category-filter')) $('inv-category-filter').value = 'all';
  hideCatalogResults();
  setInventoryError('');
  renderSelectedPreview();
  renderInventoryTabs();
  refreshInventoryView();
  modal.style.display = 'flex';
}

function bindInventoryHandlers() {
  if (inventoryBound) return;
  inventoryBound = true;

  const search = $('inv-search');
  if (search) {
    search.addEventListener('focus', () => {
      renderCatalogResults({ allowEmpty: true });
    });
    search.addEventListener('click', () => {
      renderCatalogResults({ allowEmpty: true });
    });
    search.addEventListener('input', () => {
      if (selectedCatalogKey) {
        selectedCatalogKey = null;
        renderSelectedPreview();
      }
      const filter = $('inv-category-filter');
      renderCatalogResults({ allowEmpty: !!filter && filter.value !== 'all' });
    });
    search.addEventListener('keydown', e => {
      if (e.key === 'Escape') {
        const results = $('inv-search-results');
        if (results && !results.hidden) {
          e.stopPropagation();
          hideCatalogResults();
        }
      }
    });
  }
  const filter = $('inv-category-filter');
  if (filter) {
    filter.addEventListener('change', () => {
      if (selectedCatalogKey) {
        selectedCatalogKey = null;
        renderSelectedPreview();
      }
      hideCatalogResults();
    });
  }

  document.addEventListener('mousedown', e => {
    const results = $('inv-search-results');
    if (!results || results.hidden) return;
    if (e.target.closest && e.target.closest('.inv-search-field')) return;
    hideCatalogResults();
  });

  const results = $('inv-search-results');
  if (results) {
    results.addEventListener('click', e => {
      const customBtn = e.target.closest('[data-inv-add-custom]');
      if (customBtn) {
        e.stopPropagation();
        addCustomItem(customBtn.dataset.invAddCustom);
        return;
      }
      const optionsBtn = e.target.closest('[data-inv-pack-options]');
      if (optionsBtn) {
        e.stopPropagation();
        openPackModal(optionsBtn.dataset.invPackOptions);
        return;
      }
      const btn = e.target.closest('[data-inv-catalog]');
      if (!btn) return;
      selectCatalogEntry(btn.dataset.invCatalog);
    });
  }

  const invTabs = $('inv-tabs');
  if (invTabs) {
    invTabs.addEventListener('click', e => {
      const tabBtn = e.target.closest('[data-inv-tab]');
      if (!tabBtn) return;
      activeInventoryTab = tabBtn.dataset.invTab === 'other' ? 'other' : 'equipment';
      renderInventoryTabs();
      renderInventoryItems();
    });
  }

  const preview = $('inv-selected-preview');
  if (preview) {
    preview.addEventListener('click', e => {
      if (e.target.closest('[data-inv-selected-cancel]')) {
        setInventoryError('');
        clearSelectedCatalog();
        return;
      }
      if (e.target.closest('[data-inv-selected-confirm]')) {
        addSelectedItem();
      }
    });
  }

  const itemsList = $('inv-items-list');
  if (itemsList) {
    itemsList.addEventListener('click', e => {
      const groupToggle = e.target.closest('[data-inv-group-toggle]');
      if (groupToggle) {
        const key = groupToggle.dataset.invGroupToggle;
        if (collapsedInvGroups.has(key)) collapsedInvGroups.delete(key);
        else collapsedInvGroups.add(key);
        renderInventoryItems();
        return;
      }
      const menuBtn = e.target.closest('[data-inv-menu]');
      if (menuBtn) {
        openItemActionModal(menuBtn.dataset.invMenu);
        return;
      }
      const decBtn = e.target.closest('[data-inv-qty-dec]');
      if (decBtn) {
        changeItemQty(decBtn.dataset.invQtyDec, -1);
        return;
      }
      const incBtn = e.target.closest('[data-inv-qty-inc]');
      if (incBtn) {
        changeItemQty(incBtn.dataset.invQtyInc, 1);
      }
    });
  }

  const actionConfigBtn = $('btn-inv-action-config');
  if (actionConfigBtn) actionConfigBtn.addEventListener('click', openConfigPanel);
  const actionWarehouseBtn = $('btn-inv-action-warehouse');
  if (actionWarehouseBtn) actionWarehouseBtn.addEventListener('click', sendItemToWarehouse);
  const actionTransferBtn = $('btn-inv-action-transfer');
  if (actionTransferBtn) actionTransferBtn.addEventListener('click', openTransferModal);
  const actionDiscardBtn = $('btn-inv-action-discard');
  if (actionDiscardBtn) actionDiscardBtn.addEventListener('click', discardActionItem);

  const configSaveBtn = $('btn-inv-config-save');
  if (configSaveBtn) configSaveBtn.addEventListener('click', saveItemConfig);
  const configBackBtn = $('btn-inv-config-back');
  if (configBackBtn) configBackBtn.addEventListener('click', backToActionButtons);

  const packItems = $('inv-pack-items');
  if (packItems) {
    packItems.addEventListener('change', e => {
      const cb = e.target.closest('[data-inv-pack-item]');
      if (!cb) return;
      const idx = parseInt(cb.dataset.invPackItem, 10);
      if (!Number.isInteger(idx)) return;
      if (cb.checked) packSelection.add(idx);
      else packSelection.delete(idx);
      const errEl = $('inv-pack-error');
      if (errEl) errEl.textContent = '';
      updatePackSummary();
    });
  }
  const packConfirmBtn = $('btn-inv-pack-confirm');
  if (packConfirmBtn) packConfirmBtn.addEventListener('click', confirmPack);
  const packCancelBtn = $('btn-inv-pack-cancel');
  if (packCancelBtn) packCancelBtn.addEventListener('click', closePackModal);

  const transferList = $('inv-transfer-list');
  if (transferList) {
    transferList.addEventListener('click', e => {
      const btn = e.target.closest('[data-inv-transfer-member]');
      if (!btn) return;
      transferItemToMember(btn.dataset.invTransferMember);
    });
  }
  const transferMinus = $('btn-inv-transfer-minus');
  if (transferMinus) transferMinus.addEventListener('click', () => adjustTransferQty(-1));
  const transferPlus = $('btn-inv-transfer-plus');
  if (transferPlus) transferPlus.addEventListener('click', () => adjustTransferQty(1));
  const transferQty = $('inv-transfer-qty');
  if (transferQty) transferQty.addEventListener('input', () => {
    const errEl = $('inv-transfer-error');
    if (errEl) errEl.textContent = '';
  });
}

export function initInventoryHandlers() {
  bindInventoryHandlers();
}
