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

const CATEGORY_LABELS = {
  equipment: 'Снаряжение',
  weapon: 'Оружие',
  armor: 'Доспех / щит',
  magic: 'Магический предмет',
  other: 'Прочее'
};

const COIN_RATE = { 'зм': 1, 'см': 0.1, 'мм': 0.01, 'эм': 0.5, 'пм': 10 };

let catalog = null;
let cart = [];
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

function getCharacterWeight(m) {
  const cardModal = $('modal-character-card');
  if (m && cardModal && cardModal.style.display !== 'none') {
    const ccId = $('cc-id');
    if (ccId && ccId.value === m.id) {
      const current = parseNumber($('cc-weight') ? $('cc-weight').value : '');
      if (current !== null) return Math.max(0, current);
    }
  }
  return Math.max(0, Number(m && m.weight) || 0);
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
  const charWeight = getCharacterWeight(m);
  return {
    equipWeight,
    charWeight,
    combined: equipWeight + charWeight,
    totalCost
  };
}

function updateTotals() {
  const m = getActiveMember();
  if (!m) return;
  const totals = computeTotals(m);
  const equipEl = $('inv-total-weight');
  const combinedEl = $('inv-total-weight-char');
  const charEl = $('inv-char-weight');
  const costEl = $('inv-total-cost');
  if (equipEl) equipEl.textContent = `${formatWeight(totals.equipWeight)} фнт.`;
  if (combinedEl) combinedEl.textContent = `${formatWeight(totals.combined)} фнт.`;
  if (charEl) charEl.textContent = formatWeight(totals.charWeight);
  if (costEl) costEl.textContent = formatPrice(totals.totalCost);
}

function setInventoryError(text) {
  const el = $('inv-error');
  if (el) el.textContent = text || '';
}

function setActionError(text) {
  const el = $('inv-action-error');
  if (el) el.textContent = text || '';
}

function renderCatalogResults() {
  const resultsEl = $('inv-search-results');
  if (!resultsEl) return;
  const search = $('inv-search');
  const filter = $('inv-category-filter');
  const rawQuery = search ? search.value.trim() : '';
  const category = filter ? filter.value : 'all';

  if (!rawQuery) {
    resultsEl.hidden = true;
    resultsEl.innerHTML = '';
    return;
  }

  const query = normalizeSearch(rawQuery);
  const all = getCatalog();
  const matches = all.filter(entry => {
    if (category !== 'all' && entry.category !== category) return false;
    const hay = `${normalizeSearch(entry.name)} ${normalizeSearch(entry.nameEn)}`;
    return hay.includes(query);
  });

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

  const limit = 80;
  const shown = matches.slice(0, limit);

  const groups = new Map();
  shown.forEach(entry => {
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
        ? `Вес: ${formatWeight(entry.weight)} фнт.`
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

  const hint = matches.length > limit
    ? `<div class="inv-catalog-hint">Показано ${limit} из ${matches.length} — уточните запрос.</div>`
    : '';

  resultsEl.hidden = false;
  resultsEl.innerHTML = `${groupsHtml}${hint}`;
}

function getSelectedCatalogEntry() {
  if (!selectedCatalogKey) return null;
  return getCatalog().find(e => e.key === selectedCatalogKey) || null;
}

function renderSelectedPreview() {
  const preview = $('inv-selected-preview');
  const buyBtn = $('btn-inv-buy');
  const freeBtn = $('btn-inv-free');
  const entry = getSelectedCatalogEntry();
  if (buyBtn) buyBtn.disabled = !entry;
  if (freeBtn) freeBtn.disabled = !entry;
  if (!preview) return;
  if (!entry) {
    preview.hidden = true;
    preview.innerHTML = '';
    return;
  }
  const weightInfo = entry.weight != null ? `Вес: ${formatWeight(entry.weight)} фнт.` : 'Вес: —';
  const priceInfo = entry.price != null
    ? `Цена: ${formatPrice(entry.price)}`
    : (entry.priceText ? `Цена: ${entry.priceText}` : 'Цена: —');
  const manualNote = (entry.weight == null || entry.price == null)
    ? '<span class="inv-selected-note">Вес или цена не указаны — после добавления задайте их в меню ☰ → «Настроить».</span>'
    : '';
  preview.hidden = false;
  preview.innerHTML = `
    <span class="inv-selected-name">${escapeHtml(entry.name)}</span>
    <span class="inv-selected-stats">${escapeHtml(weightInfo)} · ${escapeHtml(priceInfo)}</span>
    ${manualNote}
  `;
}

function clearSelectedCatalog() {
  selectedCatalogKey = null;
  const search = $('inv-search');
  if (search) search.value = '';
  const results = $('inv-search-results');
  if (results) { results.hidden = true; results.innerHTML = ''; }
  renderSelectedPreview();
}

function selectCatalogEntry(key) {
  const entry = getCatalog().find(e => e.key === key);
  if (!entry) return;
  selectedCatalogKey = key;
  const search = $('inv-search');
  if (search) search.value = '';
  const results = $('inv-search-results');
  if (results) { results.hidden = true; results.innerHTML = ''; }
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
        <label class="inv-item-qty-label">Кол-во
          <input type="number" class="inv-item-qty-input" min="1" step="1" value="${qty}" data-inv-qty="${escapeAttr(it.id)}">
        </label>
        <span class="inv-item-stat">${formatWeight(weight * qty)} фнт.</span>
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

function renderCart() {
  const wrap = $('inv-cart-wrap');
  const listEl = $('inv-cart-list');
  const totalEl = $('inv-cart-total');
  if (!wrap || !listEl) return;
  if (!cart.length) {
    wrap.hidden = true;
    listEl.innerHTML = '';
    if (totalEl) totalEl.textContent = formatPrice(0);
    return;
  }
  wrap.hidden = false;
  let total = 0;
  listEl.innerHTML = cart.map((item, idx) => {
    const sum = (Number(item.price) || 0) * (Number(item.qty) || 1);
    total += sum;
    return `<div class="inv-cart-row">
      <span class="inv-cart-name">${escapeHtml(item.name)}</span>
      <span class="inv-cart-details">${item.qty} шт. × ${formatPrice(item.price)}</span>
      <span class="inv-cart-sum">${formatPrice(sum)}</span>
      <button type="button" class="secondary small inv-cart-remove" data-inv-cart-remove="${idx}" title="Убрать из чека" aria-label="Убрать из чека">×</button>
    </div>`;
  }).join('');
  if (totalEl) totalEl.textContent = formatPrice(total);
}

function addSelectedToCart() {
  setInventoryError('');
  const entry = getSelectedCatalogEntry();
  if (!entry) {
    setInventoryError('Выберите предмет из подсказок');
    return;
  }
  cart.push(itemFromCatalogEntry(entry, 1));
  clearSelectedCatalog();
  renderCart();
  const wrap = $('inv-cart-wrap');
  if (wrap && wrap.scrollIntoView) {
    try { wrap.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch (_) { /* ignore */ }
  }
}

function addSelectedFree() {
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

function confirmCart() {
  const m = getActiveMember();
  if (!m || !cart.length) return;
  setInventoryError('');
  const total = roundTenths(cart.reduce((sum, it) => sum + (Number(it.price) || 0) * (Number(it.qty) || 1), 0));
  cart.forEach(item => addItemToInventory(m, item));
  if (total > 0) {
    if (m.type === 'Игрок') {
      const acc = ensureAccount(m.name);
      acc.personalOut = roundTenths(acc.personalOut + total);
    }
    const d = state.date || {};
    const monthName = MONTHS && MONTHS[(d.month || 1) - 1] ? MONTHS[(d.month || 1) - 1] : '';
    const dateStr = `${d.day || 1} ${monthName}`.trim();
    state.history.unshift({ date: dateStr, text: `${m.type === 'Игрок' ? 'Игрок' : 'НИП'} ${m.name} приобрёл предметы на ${formatPrice(total)}` });
    if (state.history.length > 300) state.history.pop();
  }
  cart = [];
  persist();
  renderCart();
  refreshInventoryView();
  if (typeof window.__renderBank === 'function') window.__renderBank();
  if (typeof window.__renderHeader === 'function') window.__renderHeader();
}

function cancelCart() {
  cart = [];
  setInventoryError('');
  renderCart();
}

function updateItemQty(id, value) {
  const m = getActiveMember();
  if (!m) return;
  const inv = getInventory(m);
  const item = inv.find(it => it.id === id);
  if (!item) return;
  const qty = parseInt(value, 10);
  item.qty = Number.isFinite(qty) && qty >= 1 ? qty : 1;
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
  cart = [];
  selectedCatalogKey = null;
  actionItemId = null;
  if ($('inv-search')) $('inv-search').value = '';
  if ($('inv-category-filter')) $('inv-category-filter').value = 'all';
  const results = $('inv-search-results');
  if (results) { results.hidden = true; results.innerHTML = ''; }
  setInventoryError('');
  renderSelectedPreview();
  renderCart();
  refreshInventoryView();
  modal.style.display = 'flex';
}

function bindInventoryHandlers() {
  if (inventoryBound) return;
  inventoryBound = true;

  const search = $('inv-search');
  if (search) {
    search.addEventListener('input', () => {
      if (selectedCatalogKey) {
        selectedCatalogKey = null;
        renderSelectedPreview();
      }
      renderCatalogResults();
    });
    search.addEventListener('keydown', e => {
      if (e.key === 'Escape' && !$('inv-search-results')?.hidden) {
        e.stopPropagation();
        const results = $('inv-search-results');
        if (results) { results.hidden = true; results.innerHTML = ''; }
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
      renderCatalogResults();
    });
  }

  const results = $('inv-search-results');
  if (results) {
    results.addEventListener('click', e => {
      const btn = e.target.closest('[data-inv-catalog]');
      if (!btn) return;
      selectCatalogEntry(btn.dataset.invCatalog);
    });
  }

  const buyBtn = $('btn-inv-buy');
  if (buyBtn) buyBtn.addEventListener('click', addSelectedToCart);
  const freeBtn = $('btn-inv-free');
  if (freeBtn) freeBtn.addEventListener('click', addSelectedFree);

  const cartList = $('inv-cart-list');
  if (cartList) {
    cartList.addEventListener('click', e => {
      const btn = e.target.closest('[data-inv-cart-remove]');
      if (!btn) return;
      const idx = parseInt(btn.dataset.invCartRemove, 10);
      if (!Number.isInteger(idx) || idx < 0 || idx >= cart.length) return;
      cart.splice(idx, 1);
      renderCart();
    });
  }
  const confirmBtn = $('btn-inv-confirm-purchase');
  if (confirmBtn) confirmBtn.addEventListener('click', confirmCart);
  const cancelBtn = $('btn-inv-cancel-purchase');
  if (cancelBtn) cancelBtn.addEventListener('click', cancelCart);

  const itemsList = $('inv-items-list');
  if (itemsList) {
    itemsList.addEventListener('click', e => {
      const menuBtn = e.target.closest('[data-inv-menu]');
      if (menuBtn) {
        openItemActionModal(menuBtn.dataset.invMenu);
        return;
      }
    });
    itemsList.addEventListener('change', e => {
      const input = e.target.closest('[data-inv-qty]');
      if (!input) return;
      updateItemQty(input.dataset.invQty, input.value);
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

  const transferList = $('inv-transfer-list');
  if (transferList) {
    transferList.addEventListener('click', e => {
      const btn = e.target.closest('[data-inv-transfer-member]');
      if (!btn) return;
      transferItemToMember(btn.dataset.invTransferMember);
    });
  }

  const cardWeight = $('cc-weight');
  if (cardWeight) cardWeight.addEventListener('input', () => {
    const invModal = $('modal-character-inventory');
    if (invModal && invModal.style.display !== 'none') updateTotals();
  });
}

export function initInventoryHandlers() {
  bindInventoryHandlers();
}
