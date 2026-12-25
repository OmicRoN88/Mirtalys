/* ============================================================
   INVENTORY.JS — Инвентарь персонажа (карточка персонажа)
   ============================================================ */

import {
  $, state, persist,
  escapeHtml, escapeAttr,
  ensureAccount, roundTenths, MONTHS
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
  other: 'Прочее'
};

const COIN_RATE = { 'зм': 1, 'см': 0.1, 'мм': 0.01, 'эм': 0.5, 'пм': 10 };

let catalog = null;
let selectedCatalogKey = null;
let actionItemId = null;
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

function buildCatalog() {
  const list = [];
  const groupLabels = new Map((EQUIPMENT_GROUPS || []).map(g => [g.id, g.label]));
  const itemTypeLabels = new Map((ITEM_TYPES || []).map(t => [t.id, t.label]));

  (EQUIPMENT || []).forEach(item => {
    const stats = {};
    (item.stats || []).forEach(st => {
      if (st && st.label) stats[st.label] = st.value;
    });
    const weightText = stats['Вес'] || '';
    const priceText = stats['Стоимость'] || '';
    let category = 'other';
    if (item.kind === 'weapon') category = 'weapon';
    else if (item.kind === 'armor' || item.kind === 'shield') category = 'armor';
    else if (item.group === 'equipment') category = 'equipment';
    const group = groupLabels.get(item.group) || item.typeLine || categoryLabel(category);
    list.push({
      key: 'equipment:' + item.id,
      source: 'equipment',
      id: item.id,
      name: item.name,
      nameEn: item.nameEn || '',
      category,
      group,
      typeLabel: item.typeLine || '',
      weight: parseWeight(weightText),
      price: parsePrice(priceText),
      weightText,
      priceText
    });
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
      typeLabel: item.typeLine || '',
      weight: null,
      price: parsePrice(item.price),
      weightText: '',
      priceText: item.price || ''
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
  if (curEl) curEl.textContent = formatWeight(weight);
  if (lim1El) lim1El.textContent = formatWeight(limit1);
  if (lim2El) lim2El.textContent = formatWeight(limit2);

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
  const equipEl = $('inv-total-weight');
  const costEl = $('inv-total-cost');
  if (equipEl) equipEl.textContent = `${formatWeight(totals.equipWeight)} фунт.`;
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

function setSellError(text) {
  const el = $('inv-sell-error');
  if (el) el.textContent = text || '';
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

  if (!matches.length) {
    resultsEl.hidden = false;
    resultsEl.innerHTML = '<div class="inv-catalog-hint">Ничего не найдено</div>';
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
    const groupKey = `${entry.category}::${entry.group}`;
    if (!groups.has(groupKey)) {
      groups.set(groupKey, {
        category: entry.category,
        group: entry.group,
        minPrice: priceValue(entry),
        items: []
      });
    }
    const g = groups.get(groupKey);
    g.items.push(entry);
    const p = priceValue(entry);
    if (p < g.minPrice) g.minPrice = p;
  });

  const groupList = Array.from(groups.values()).sort((a, b) => {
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
      const weightInfo = entry.weight != null
        ? `Вес: ${formatWeight(entry.weight)} фунт.`
        : 'Вес: —';
      const priceInfo = entry.price != null
        ? `Цена: ${formatPrice(entry.price)}`
        : (entry.priceText ? `Цена: ${entry.priceText}` : 'Цена: —');
      return `<button type="button" class="inv-catalog-item${active}" data-inv-catalog="${escapeAttr(entry.key)}">
        <span class="inv-catalog-name">${escapeHtml(entry.name)}</span>
        <span class="inv-catalog-stats">${escapeHtml(weightInfo)} · ${escapeHtml(priceInfo)}</span>
      </button>`;
    }).join('');
    return `<div class="inv-catalog-group">
      <div class="inv-catalog-group-title">${escapeHtml(title)}</div>
      <div class="inv-catalog-list">${rows}</div>
    </div>`;
  }).join('');

  resultsEl.hidden = false;
  resultsEl.innerHTML = groupsHtml;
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
  const weightInfo = entry.weight != null ? `Вес: ${formatWeight(entry.weight)} фунт.` : 'Вес: —';
  const priceInfo = entry.price != null
    ? `Цена: ${formatPrice(entry.price)}`
    : (entry.priceText ? `Цена: ${entry.priceText}` : 'Цена: —');
  const manualNote = (entry.weight == null || entry.price == null)
    ? '<span class="inv-selected-note">Вес или цена не указаны — после добавления задайте их в меню ☰ → «Настроить вес/цену».</span>'
    : '';
  preview.hidden = false;
  preview.innerHTML = `
    <div class="inv-selected-info">
      <span class="inv-selected-name">${escapeHtml(entry.name)}</span>
      <span class="inv-selected-stats">${escapeHtml(weightInfo)} · ${escapeHtml(priceInfo)}</span>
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
  persist();
  clearSelectedCatalog();
  refreshInventoryView();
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
  if (!inv.length) {
    listEl.innerHTML = '<div class="empty">Инвентарь пуст</div>';
    return;
  }
  listEl.innerHTML = inv.map(it => {
    const qty = Number(it.qty) || 1;
    const weight = Number(it.weight) || 0;
    const price = Number(it.price) || 0;
    return `<div class="inv-item-row">
      <div class="inv-item-main">
        <span class="inv-item-name">${escapeHtml(it.name)}</span>
        <span class="inv-item-cat">${escapeHtml(categoryLabel(it.category))}</span>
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
  }).join('');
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

function openSellModal() {
  const item = getActionItem();
  const modal = $('modal-inv-sell');
  if (!item || !modal) return;
  const qty = Math.max(1, Number(item.qty) || 1);
  const standard = round2((Number(item.price) || 0) * qty);
  if ($('inv-sell-item-id')) $('inv-sell-item-id').value = item.id;
  if ($('inv-sell-item-name')) $('inv-sell-item-name').textContent = `${item.name}${qty > 1 ? ` (${qty} шт.)` : ''}`;
  const stdEl = $('inv-sell-standard');
  if (stdEl) {
    stdEl.textContent = standard > 0
      ? `Стандартная цена: ${formatPrice(standard)}${qty > 1 ? ` (${qty} шт. × ${formatPrice(item.price)})` : ''}`
      : 'Стандартная цена не указана';
  }
  if ($('inv-sell-price')) $('inv-sell-price').value = standard > 0 ? String(standard) : '';
  setSellError('');
  modal.style.display = 'flex';
}

function closeSellModal() {
  const modal = $('modal-inv-sell');
  if (modal) modal.style.display = 'none';
}

function confirmSell() {
  const m = getActiveMember();
  const item = getActionItem();
  if (!m || !item) return;
  const raw = parseNumber($('inv-sell-price') ? $('inv-sell-price').value : '');
  if (raw === null || raw < 0) {
    setSellError('Введите стоимость продажи');
    return;
  }
  const sale = round2(raw);
  m.inventory = getInventory(m).filter(it => it.id !== item.id);
  if (sale > 0) {
    if (m.type === 'Игрок') {
      const acc = ensureAccount(m.name);
      acc.personalIn = roundTenths(acc.personalIn + sale);
    }
    const d = state.date || {};
    const monthName = MONTHS && MONTHS[(d.month || 1) - 1] ? MONTHS[(d.month || 1) - 1] : '';
    const dateStr = `${d.day || 1} ${monthName}`.trim();
    state.history.unshift({ date: dateStr, text: `${m.type === 'Игрок' ? 'Игрок' : 'НИП'} ${m.name} продал «${item.name}» за ${formatPrice(sale)}` });
    if (state.history.length > 300) state.history.pop();
  }
  persist();
  closeSellModal();
  closeItemActionModal();
  refreshInventoryView();
  if (typeof window.__renderBank === 'function') window.__renderBank();
  if (typeof window.__renderHeader === 'function') window.__renderHeader();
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
  if (!m || !item || !modal || !list) return;
  if (subtitle) subtitle.textContent = `Предмет: «${item.name}». Выберите персонажа:`;
  const others = state.members.filter(x => x && !x.fired && x.id !== m.id);
  if (!others.length) {
    list.innerHTML = '<div class="empty">Нет других членов состава</div>';
  } else {
    list.innerHTML = others.map(x => {
      const role = x.type === 'Игрок' ? 'Игрок' : 'НИП';
      return `<button type="button" class="add-player-row inv-transfer-row" data-inv-transfer-member="${escapeAttr(x.id)}">
        <span class="inv-transfer-name">${escapeHtml(x.name)}</span>
        <span class="hint">${escapeHtml(role)}</span>
      </button>`;
    }).join('');
  }
  modal.style.display = 'flex';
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
  if (!target || target.id === m.id) return;
  const ok = await showConfirm(`Передать «${item.name}» персонажу «${target.name}»?`, 'Да', 'Нет');
  if (!ok) return;
  m.inventory = getInventory(m).filter(it => it.id !== item.id);
  const targetInv = getInventory(target);
  targetInv.push({
    id: makeItemId(),
    name: item.name,
    category: normalizeCategory(item.category),
    qty: Math.max(1, parseInt(item.qty, 10) || 1),
    weight: Number(item.weight) || 0,
    price: Number(item.price) || 0
  });
  persist();
  closeTransferModal();
  closeItemActionModal();
  refreshInventoryView();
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
  if ($('inv-search')) $('inv-search').value = '';
  if ($('inv-category-filter')) $('inv-category-filter').value = 'all';
  hideCatalogResults();
  setInventoryError('');
  renderSelectedPreview();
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
      const btn = e.target.closest('[data-inv-catalog]');
      if (!btn) return;
      selectCatalogEntry(btn.dataset.invCatalog);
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
  const actionSellBtn = $('btn-inv-action-sell');
  if (actionSellBtn) actionSellBtn.addEventListener('click', openSellModal);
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

  const sellConfirmBtn = $('btn-inv-sell-confirm');
  if (sellConfirmBtn) sellConfirmBtn.addEventListener('click', confirmSell);
  const sellCancelBtn = $('btn-inv-sell-cancel');
  if (sellCancelBtn) sellCancelBtn.addEventListener('click', closeSellModal);

  const transferList = $('inv-transfer-list');
  if (transferList) {
    transferList.addEventListener('click', e => {
      const btn = e.target.closest('[data-inv-transfer-member]');
      if (!btn) return;
      transferItemToMember(btn.dataset.invTransferMember);
    });
  }
}

export function initInventoryHandlers() {
  bindInventoryHandlers();
}
