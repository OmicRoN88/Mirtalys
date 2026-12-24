/* ============================================================
   INVENTORY.JS — Инвентарь персонажа (карточка персонажа)
   ============================================================ */

import {
  $, state, persist,
  escapeHtml, escapeAttr,
  ensureAccount, formatMoney, roundTenths, MONTHS
} from './core.js';

import { showConfirm } from './dialogi.js';
import { EQUIPMENT, EQUIPMENT_GROUPS } from './equipment-data.js';
import { ITEMS } from './items-data.js';

const CATEGORY_LABELS = {
  equipment: 'Снаряжение',
  magic: 'Магический предмет',
  weapon: 'Оружие',
  armor: 'Доспех / щит',
  other: 'Прочее'
};

const COIN_RATE = { 'зм': 1, 'см': 0.1, 'мм': 0.01, 'эм': 0.5, 'пм': 10 };

let catalog = null;
let cart = [];
let selectedCatalogKey = null;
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

function buildCatalog() {
  const list = [];
  const groupLabels = new Map((EQUIPMENT_GROUPS || []).map(g => [g.id, g.label]));

  (EQUIPMENT || []).forEach(item => {
    const stats = {};
    (item.stats || []).forEach(st => {
      if (st && st.label) stats[st.label] = st.value;
    });
    const weightText = stats['Вес'] || '';
    const priceText = stats['Стоимость'] || '';
    let category = 'equipment';
    if (item.kind === 'weapon') category = 'weapon';
    else if (item.kind === 'armor' || item.kind === 'shield') category = 'armor';
    list.push({
      key: 'equipment:' + item.id,
      source: 'equipment',
      id: item.id,
      name: item.name,
      nameEn: item.nameEn || '',
      category,
      typeLabel: item.typeLine || groupLabels.get(item.group) || '',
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
  inv.forEach(it => {
    const qty = Number(it.qty) || 1;
    const weight = Number(it.weight) || 0;
    equipWeight += weight * qty;
  });
  const charWeight = getCharacterWeight(m);
  return {
    equipWeight,
    charWeight,
    combined: equipWeight + charWeight
  };
}

function updateTotals() {
  const m = getActiveMember();
  if (!m) return;
  const totals = computeTotals(m);
  const equipEl = $('inv-total-weight');
  const combinedEl = $('inv-total-weight-char');
  const charEl = $('inv-char-weight');
  if (equipEl) equipEl.textContent = `${formatWeight(totals.equipWeight)} фнт.`;
  if (combinedEl) combinedEl.textContent = `${formatWeight(totals.combined)} фнт.`;
  if (charEl) charEl.textContent = formatWeight(totals.charWeight);
}

function setInventoryError(text) {
  const el = $('inv-error');
  if (el) el.textContent = text || '';
}

function renderCatalogResults() {
  const resultsEl = $('inv-search-results');
  if (!resultsEl) return;
  const search = $('inv-search');
  const filter = $('inv-category-filter');
  const query = search ? search.value.trim().toLowerCase() : '';
  const category = filter ? filter.value : 'all';

  const all = getCatalog();
  const matches = all.filter(entry => {
    if (category !== 'all' && entry.category !== category) return false;
    if (!query) return true;
    const hay = `${entry.name || ''} ${entry.nameEn || ''} ${entry.typeLabel || ''}`.toLowerCase();
    return hay.includes(query);
  });

  if (!matches.length) {
    resultsEl.innerHTML = '<div class="inv-catalog-hint">Ничего не найдено. Можно ввести предмет вручную ниже.</div>';
    return;
  }

  const limit = 40;
  const shown = matches.slice(0, limit);
  const rows = shown.map(entry => {
    const active = selectedCatalogKey === entry.key ? ' active' : '';
    const weightInfo = entry.weight != null
      ? `${formatWeight(entry.weight)} фнт.`
      : 'вес: —';
    const priceInfo = entry.price != null
      ? formatPrice(entry.price)
      : (entry.priceText ? entry.priceText : 'цена: —');
    return `<button type="button" class="inv-catalog-item${active}" data-inv-catalog="${escapeAttr(entry.key)}">
      <span class="inv-catalog-name">${escapeHtml(entry.name)}</span>
      <span class="inv-catalog-meta">${escapeHtml(categoryLabel(entry.category))}${entry.typeLabel ? ` · ${escapeHtml(entry.typeLabel)}` : ''}</span>
      <span class="inv-catalog-stats">${escapeHtml(weightInfo)} · ${escapeHtml(priceInfo)}</span>
    </button>`;
  }).join('');

  const hint = matches.length > limit
    ? `<div class="inv-catalog-hint">Показано ${limit} из ${matches.length} — уточните запрос или выберите раздел.</div>`
    : '';
  resultsEl.innerHTML = `<div class="inv-catalog-list">${rows}</div>${hint}`;
}

function selectCatalogEntry(key) {
  const entry = getCatalog().find(e => e.key === key);
  if (!entry) return;
  selectedCatalogKey = key;
  if ($('inv-item-name')) $('inv-item-name').value = entry.name;
  if ($('inv-item-category')) $('inv-item-category').value = normalizeCategory(entry.category);
  if ($('inv-item-qty')) $('inv-item-qty').value = '1';
  if ($('inv-item-weight')) $('inv-item-weight').value = entry.weight != null ? String(round2(entry.weight)) : '';
  if ($('inv-item-price')) $('inv-item-price').value = entry.price != null ? String(round2(entry.price)) : '';
  setInventoryError('');
  renderCatalogResults();
}

function clearItemForm() {
  selectedCatalogKey = null;
  if ($('inv-item-name')) $('inv-item-name').value = '';
  if ($('inv-item-category')) $('inv-item-category').value = 'other';
  if ($('inv-item-qty')) $('inv-item-qty').value = '1';
  if ($('inv-item-weight')) $('inv-item-weight').value = '';
  if ($('inv-item-price')) $('inv-item-price').value = '';
  setInventoryError('');
  renderCatalogResults();
}

function readItemForm() {
  const name = $('inv-item-name') ? $('inv-item-name').value.trim() : '';
  if (!name) {
    setInventoryError('Введите название предмета');
    return null;
  }
  const qtyRaw = parseInt($('inv-item-qty') ? $('inv-item-qty').value : '1', 10);
  if (!Number.isFinite(qtyRaw) || qtyRaw < 1) {
    setInventoryError('Количество должно быть ≥ 1');
    return null;
  }
  const weightRaw = parseNumber($('inv-item-weight') ? $('inv-item-weight').value : '');
  const priceRaw = parseNumber($('inv-item-price') ? $('inv-item-price').value : '');
  if (weightRaw !== null && weightRaw < 0) {
    setInventoryError('Вес не может быть отрицательным');
    return null;
  }
  if (priceRaw !== null && priceRaw < 0) {
    setInventoryError('Цена не может быть отрицательной');
    return null;
  }
  return {
    name,
    category: normalizeCategory($('inv-item-category') ? $('inv-item-category').value : 'other'),
    qty: qtyRaw,
    weight: weightRaw !== null ? round2(weightRaw) : 0,
    price: priceRaw !== null ? round2(priceRaw) : 0
  };
}

function addItemToInventory(m, item) {
  const inv = getInventory(m);
  inv.push({
    id: makeItemId(),
    name: item.name,
    category: item.category,
    qty: item.qty,
    weight: item.weight,
    price: item.price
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
      <button type="button" class="danger small inv-item-remove" data-inv-remove="${escapeAttr(it.id)}" title="Удалить предмет" aria-label="Удалить предмет">×</button>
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

function addToCart() {
  setInventoryError('');
  const item = readItemForm();
  if (!item) return;
  cart.push(item);
  renderCart();
  clearItemForm();
  const wrap = $('inv-cart-wrap');
  if (wrap && wrap.scrollIntoView) {
    try { wrap.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch (_) { /* ignore */ }
  }
}

function addFreeItem() {
  setInventoryError('');
  const m = getActiveMember();
  if (!m) return;
  const item = readItemForm();
  if (!item) return;
  addItemToInventory(m, item);
  persist();
  clearItemForm();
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

function removeItem(id) {
  const m = getActiveMember();
  if (!m) return;
  const inv = getInventory(m);
  const item = inv.find(it => it.id === id);
  if (!item) return;
  showConfirm(`Удалить «${item.name}» из инвентаря?`, 'Удалить', 'Отмена').then(ok => {
    if (!ok) return;
    m.inventory = getInventory(m).filter(it => it.id !== id);
    persist();
    refreshInventoryView();
  });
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

export function openInventoryForMember(memberId) {
  const m = getMember(memberId);
  const modal = $('modal-character-inventory');
  if (!m || !modal) return;
  bindInventoryHandlers();
  if ($('inv-member-id')) $('inv-member-id').value = m.id;
  if ($('inv-character-name')) $('inv-character-name').textContent = m.name;
  cart = [];
  selectedCatalogKey = null;
  if ($('inv-search')) $('inv-search').value = '';
  if ($('inv-category-filter')) $('inv-category-filter').value = 'all';
  if ($('inv-item-name')) $('inv-item-name').value = '';
  if ($('inv-item-category')) $('inv-item-category').value = 'other';
  if ($('inv-item-qty')) $('inv-item-qty').value = '1';
  if ($('inv-item-weight')) $('inv-item-weight').value = '';
  if ($('inv-item-price')) $('inv-item-price').value = '';
  setInventoryError('');
  renderCatalogResults();
  renderCart();
  refreshInventoryView();
  modal.style.display = 'flex';
}

function bindInventoryHandlers() {
  if (inventoryBound) return;
  inventoryBound = true;

  const search = $('inv-search');
  if (search) search.addEventListener('input', renderCatalogResults);
  const filter = $('inv-category-filter');
  if (filter) filter.addEventListener('change', renderCatalogResults);

  const results = $('inv-search-results');
  if (results) {
    results.addEventListener('click', e => {
      const btn = e.target.closest('[data-inv-catalog]');
      if (!btn) return;
      selectCatalogEntry(btn.dataset.invCatalog);
    });
  }

  const buyBtn = $('btn-inv-buy');
  if (buyBtn) buyBtn.addEventListener('click', addToCart);
  const freeBtn = $('btn-inv-free');
  if (freeBtn) freeBtn.addEventListener('click', addFreeItem);
  const clearBtn = $('btn-inv-clear-form');
  if (clearBtn) clearBtn.addEventListener('click', clearItemForm);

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
      const btn = e.target.closest('[data-inv-remove]');
      if (!btn) return;
      removeItem(btn.dataset.invRemove);
    });
    itemsList.addEventListener('change', e => {
      const input = e.target.closest('[data-inv-qty]');
      if (!input) return;
      updateItemQty(input.dataset.invQty, input.value);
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
