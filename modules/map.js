/* ============================================================
   MAP.JS — Карта Мирталиса: маркеры, карточки, маршруты и кривые
   ============================================================ */

import { state, persist, escapeHtml, escapeAttr } from './core.js';
import {
  MAP_IMAGE, MAP_WIDTH, MAP_HEIGHT, MAP_KM_PER_PIXEL,
  MAP_PLACE_TYPES, MAP_PACES, MAP_PLACES
} from './map-data.js';

const KM_PER_MILE = 1.609344;
const DEFAULT_PACE = 'normal';
const DEFAULT_HOURS_PER_DAY = 8;

let mapBound = false;
let routeState = {
  fromId: null,
  toId: null,
  mode: 'straight',
  control: null,
  pace: DEFAULT_PACE,
  hoursPerDay: DEFAULT_HOURS_PER_DAY,
  pickMode: false,
  activeRouteId: null
};

function $(id) {
  return document.getElementById(id);
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function typeInfo(type) {
  return MAP_PLACE_TYPES.find(t => t.id === type) || MAP_PLACE_TYPES[MAP_PLACE_TYPES.length - 1];
}

function getBasePlace(id) {
  return MAP_PLACES.find(p => p.id === id) || null;
}

function getPlace(id) {
  const base = getBasePlace(id);
  if (!base) return null;
  const overrides = state.mapPlaces && typeof state.mapPlaces === 'object' ? state.mapPlaces[id] : null;
  if (!overrides || typeof overrides !== 'object') return Object.assign({}, base);
  const validType = MAP_PLACE_TYPES.some(t => t.id === overrides.type);
  const str = (v, fallback = '') => (typeof v === 'string' ? v : fallback);
  return Object.assign({}, base, {
    name: str(overrides.name).trim() || base.name,
    type: validType ? overrides.type : base.type,
    description: str(overrides.description),
    population: str(overrides.population),
    ruler: str(overrides.ruler),
    notes: str(overrides.notes)
  });
}

function getSortedPlaces() {
  return MAP_PLACES.map(p => ({ id: p.id, name: getPlace(p.id).name }))
    .sort((a, b) => a.name.localeCompare(b.name, 'ru'));
}

function populateSelect(select, options, value) {
  if (!select) return;
  select.innerHTML = options.map(opt =>
    `<option value="${escapeAttr(opt.id)}">${escapeHtml(opt.label)}</option>`
  ).join('');
  if (value != null && options.some(o => String(o.id) === String(value))) {
    select.value = String(value);
  }
}

function populateTypeSelect(select, value) {
  populateSelect(select, MAP_PLACE_TYPES.map(t => ({ id: t.id, label: t.label })), value);
}

function populatePaceSelect(select, value) {
  populateSelect(select, MAP_PACES.map(p => ({ id: p.id, label: p.label })), value);
}

function populatePlaceSelects() {
  const fromSel = $('map-from');
  const toSel = $('map-to');
  const places = getSortedPlaces();
  [fromSel, toSel].forEach(sel => {
    if (!sel) return;
    const current = sel.value;
    sel.innerHTML = '<option value="">— выберите пункт —</option>' + places.map(p =>
      `<option value="${escapeAttr(p.id)}">${escapeHtml(p.name)}</option>`
    ).join('');
    const wanted = sel === fromSel ? routeState.fromId : routeState.toId;
    sel.value = wanted || (current && places.some(p => p.id === current) ? current : '');
  });
  if (fromSel) fromSel.value = routeState.fromId || '';
  if (toSel) toSel.value = routeState.toId || '';
}

function renderMarkers() {
  const container = $('map-markers');
  if (!container) return;
  container.innerHTML = MAP_PLACES.map(base => {
    const place = getPlace(base.id);
    const info = typeInfo(place.type);
    const classes = ['map-marker', info.markerClass || 'map-marker-village'];
    let label = '';
    if (routeState.fromId === place.id) { classes.push('map-marker-a'); label = 'А'; }
    else if (routeState.toId === place.id) { classes.push('map-marker-b'); label = 'Б'; }
    return `<button type="button" class="${classes.join(' ')}" style="left:${(place.x * 100).toFixed(3)}%;top:${(place.y * 100).toFixed(3)}%;" data-map-marker="${escapeAttr(place.id)}" title="${escapeAttr(place.name)}" aria-label="${escapeAttr(place.name)}">${label ? `<span class="map-marker-badge">${label}</span>` : ''}</button>`;
  }).join('');
}

function defaultControl() {
  const from = getPlace(routeState.fromId);
  const to = getPlace(routeState.toId);
  if (!from || !to) return null;
  const fx = from.x * MAP_WIDTH;
  const fy = from.y * MAP_HEIGHT;
  const tx = to.x * MAP_WIDTH;
  const ty = to.y * MAP_HEIGHT;
  const mx = (fx + tx) / 2;
  const my = (fy + ty) / 2;
  const dx = tx - fx;
  const dy = ty - fy;
  const len = Math.hypot(dx, dy) || 1;
  const offset = Math.max(24, len * 0.18);
  const cx = mx - (dy / len) * offset;
  const cy = my + (dx / len) * offset;
  return {
    x: clamp(cx / MAP_WIDTH, 0.01, 0.99),
    y: clamp(cy / MAP_HEIGHT, 0.01, 0.99)
  };
}

function renderRouteLayer() {
  const svg = $('map-route-layer');
  if (!svg) return;
  const from = getPlace(routeState.fromId);
  const to = getPlace(routeState.toId);
  if (!from || !to) {
    svg.innerHTML = '';
    return;
  }
  const fx = from.x * MAP_WIDTH;
  const fy = from.y * MAP_HEIGHT;
  const tx = to.x * MAP_WIDTH;
  const ty = to.y * MAP_HEIGHT;
  if (routeState.mode === 'curve') {
    if (!routeState.control) routeState.control = defaultControl();
    const c = routeState.control || defaultControl();
    const cx = c.x * MAP_WIDTH;
    const cy = c.y * MAP_HEIGHT;
    svg.innerHTML = `
      <path id="map-route-path" class="map-route-path map-route-path-curve" d="M ${fx} ${fy} Q ${cx} ${cy} ${tx} ${ty}" vector-effect="non-scaling-stroke" />
      <line class="map-curve-guide" x1="${fx}" y1="${fy}" x2="${cx}" y2="${cy}" vector-effect="non-scaling-stroke" />
      <line class="map-curve-guide" x1="${cx}" y1="${cy}" x2="${tx}" y2="${ty}" vector-effect="non-scaling-stroke" />
      <circle class="map-curve-handle" data-map-curve-handle="1" cx="${cx}" cy="${cy}" r="15" />
    `;
  } else {
    svg.innerHTML = `<path id="map-route-path" class="map-route-path" d="M ${fx} ${fy} L ${tx} ${ty}" vector-effect="non-scaling-stroke" />`;
  }
}

function formatDistance(km) {
  if (km < 100) {
    return km.toLocaleString('ru-RU', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  }
  return Math.round(km).toLocaleString('ru-RU');
}

function formatDuration(hours, hoursPerDay) {
  const totalMinutes = Math.max(1, Math.round(hours * 60));
  const dayMinutes = Math.max(1, hoursPerDay) * 60;
  const days = Math.floor(totalMinutes / dayMinutes);
  const rem = totalMinutes - days * dayMinutes;
  const h = Math.floor(rem / 60);
  const m = rem % 60;
  const parts = [];
  if (days > 0) parts.push(`${days} д.`);
  if (h > 0) parts.push(`${h} ч`);
  if (m > 0) parts.push(`${m} мин`);
  if (!parts.length) parts.push('0 мин');
  return parts.join(' ');
}

function getCurrentPathLengthPx() {
  const path = $('map-route-path');
  if (path && typeof path.getTotalLength === 'function') {
    try {
      const len = path.getTotalLength();
      if (Number.isFinite(len) && len > 0) return len;
    } catch (e) { /* fallback */ }
  }
  const from = getPlace(routeState.fromId);
  const to = getPlace(routeState.toId);
  if (!from || !to) return 0;
  return Math.hypot((to.x - from.x) * MAP_WIDTH, (to.y - from.y) * MAP_HEIGHT);
}

function updateRouteResult() {
  const resultEl = $('map-route-result');
  if (!resultEl) return;
  const from = getPlace(routeState.fromId);
  const to = getPlace(routeState.toId);
  if (!from || !to) {
    resultEl.innerHTML = '<div class="map-route-placeholder">Выберите точку А и точку Б, чтобы рассчитать расстояние и время в пути.</div>';
    return;
  }
  const lengthPx = getCurrentPathLengthPx();
  const km = lengthPx * MAP_KM_PER_PIXEL;
  const pace = MAP_PACES.find(p => p.id === routeState.pace) || MAP_PACES[1];
  const hoursPerDay = clamp(parseInt(routeState.hoursPerDay, 10) || DEFAULT_HOURS_PER_DAY, 1, 24);
  const speedKmh = pace.mph * KM_PER_MILE;
  const hours = speedKmh > 0 ? km / speedKmh : 0;
  const duration = formatDuration(hours, hoursPerDay);
  const totalHours = hours.toLocaleString('ru-RU', { maximumFractionDigits: 1 });
  const modeLabel = routeState.mode === 'curve' ? 'по кривой' : 'по прямой';
  resultEl.innerHTML = `
    <div class="map-route-distance">≈ ${escapeHtml(formatDistance(km))} км</div>
    <div class="map-route-time">${escapeHtml(duration)}</div>
    <div class="map-route-meta">${escapeHtml(pace.label)} · ${hoursPerDay} ч/день · ${escapeHtml(modeLabel)}</div>
    <div class="map-route-meta">${escapeHtml(from.name)} → ${escapeHtml(to.name)}${hours > 0 ? ` · всего ≈ ${escapeHtml(totalHours)} ч` : ''}</div>
  `;
}

function updatePickModeButton() {
  const btn = $('btn-map-pick-mode');
  if (!btn) return;
  btn.classList.toggle('active', !!routeState.pickMode);
  btn.textContent = routeState.pickMode ? 'Выбор точек: вкл' : 'Выбрать точки на карте';
}

function updateRouteDisplay() {
  renderMarkers();
  renderRouteLayer();
  const curveControls = $('map-curve-controls');
  if (curveControls) curveControls.hidden = routeState.mode !== 'curve';
  updatePickModeButton();
  updateRouteResult();
}

function syncRouteControls() {
  const fromSel = $('map-from');
  const toSel = $('map-to');
  if (fromSel) fromSel.value = routeState.fromId || '';
  if (toSel) toSel.value = routeState.toId || '';
  document.querySelectorAll('input[name="map-route-mode"]').forEach(radio => {
    radio.checked = radio.value === routeState.mode;
  });
  const paceSel = $('map-pace');
  if (paceSel) paceSel.value = routeState.pace;
  const hoursInput = $('map-hours-per-day');
  if (hoursInput) hoursInput.value = String(routeState.hoursPerDay);
}

function renderSavedRoutes() {
  const list = $('map-saved-routes-list');
  if (!list) return;
  const routes = Array.isArray(state.mapRoutes) ? state.mapRoutes : [];
  if (!routes.length) {
    list.innerHTML = '<div class="map-saved-empty">Пока нет сохранённых кривых</div>';
    return;
  }
  list.innerHTML = routes.map(r => {
    const from = getPlace(r.fromId);
    const to = getPlace(r.toId);
    const title = r.name || `Кривая ${from ? from.name : '?'} → ${to ? to.name : '?'}`;
    const sub = `${from ? from.name : '?'} → ${to ? to.name : '?'}`;
    const active = routeState.activeRouteId === r.id ? ' active' : '';
    return `<div class="map-saved-route${active}">
      <button type="button" class="map-saved-route-open" data-map-route-open="${escapeAttr(r.id)}">
        <span class="map-saved-route-name">${escapeHtml(title)}</span>
        <span class="map-saved-route-sub">${escapeHtml(sub)}</span>
      </button>
      <button type="button" class="danger small" data-map-route-delete="${escapeAttr(r.id)}" title="Удалить кривую" aria-label="Удалить кривую">×</button>
    </div>`;
  }).join('');
}

function ensureStateContainers() {
  if (!state.mapPlaces || typeof state.mapPlaces !== 'object' || Array.isArray(state.mapPlaces)) {
    state.mapPlaces = {};
  }
  if (!Array.isArray(state.mapRoutes)) state.mapRoutes = [];
}

function loadSavedRoute(id) {
  const r = (state.mapRoutes || []).find(x => x.id === id);
  if (!r) return;
  routeState.fromId = r.fromId;
  routeState.toId = r.toId;
  routeState.mode = 'curve';
  routeState.control = { x: clamp(Number(r.cx) || 0.5, 0.01, 0.99), y: clamp(Number(r.cy) || 0.5, 0.01, 0.99) };
  routeState.activeRouteId = r.id;
  routeState.pickMode = false;
  syncRouteControls();
  const nameInput = $('map-route-name');
  if (nameInput) nameInput.value = r.name || '';
  updateRouteDisplay();
  renderSavedRoutes();
}

function saveCurrentCurve() {
  const from = getPlace(routeState.fromId);
  const to = getPlace(routeState.toId);
  if (!from || !to) return;
  if (!routeState.control) routeState.control = defaultControl();
  if (!routeState.control) return;
  const nameInput = $('map-route-name');
  const typedName = nameInput ? nameInput.value.trim() : '';
  const name = typedName || `Кривая ${from.name} → ${to.name}`;
  ensureStateContainers();
  if (routeState.activeRouteId) {
    const existing = state.mapRoutes.find(r => r.id === routeState.activeRouteId);
    if (existing) {
      existing.name = name;
      existing.fromId = routeState.fromId;
      existing.toId = routeState.toId;
      existing.cx = routeState.control.x;
      existing.cy = routeState.control.y;
      persist();
      updateRouteDisplay();
      renderSavedRoutes();
      return;
    }
  }
  const id = 'route-' + Date.now().toString(36) + '-' + Math.floor(Math.random() * 10000);
  state.mapRoutes.push({
    id,
    name,
    fromId: routeState.fromId,
    toId: routeState.toId,
    cx: routeState.control.x,
    cy: routeState.control.y
  });
  routeState.activeRouteId = id;
  persist();
  if (nameInput) nameInput.value = '';
  updateRouteDisplay();
  renderSavedRoutes();
}

function resetRoute() {
  routeState.fromId = null;
  routeState.toId = null;
  routeState.mode = 'straight';
  routeState.control = null;
  routeState.pickMode = false;
  routeState.activeRouteId = null;
  const nameInput = $('map-route-name');
  if (nameInput) nameInput.value = '';
  syncRouteControls();
  updateRouteDisplay();
  renderSavedRoutes();
}

/* ---------- Карточка населённого пункта ---------- */

function openPlaceCard(id) {
  const base = getBasePlace(id);
  if (!base) return;
  const place = getPlace(id);
  const overlay = $('map-card-overlay');
  if (!overlay) return;
  $('map-card-id').value = id;
  $('map-card-title').textContent = place.name;
  $('map-card-name').value = place.name;
  populateTypeSelect($('map-card-type'), place.type);
  $('map-card-description').value = place.description || '';
  $('map-card-population').value = place.population || '';
  $('map-card-ruler').value = place.ruler || '';
  $('map-card-notes').value = place.notes || '';
  overlay.hidden = false;
  const nameInput = $('map-card-name');
  if (nameInput) setTimeout(() => nameInput.focus(), 0);
}

function closePlaceCard() {
  const overlay = $('map-card-overlay');
  if (overlay) overlay.hidden = true;
}

function refreshMapAfterPlaceChange() {
  populatePlaceSelects();
  syncRouteControls();
  updateRouteDisplay();
  renderSavedRoutes();
}

function savePlaceCard() {
  const id = $('map-card-id').value;
  const base = getBasePlace(id);
  if (!base) return;
  const name = $('map-card-name').value.trim() || base.name;
  const typeVal = $('map-card-type').value;
  const type = MAP_PLACE_TYPES.some(t => t.id === typeVal) ? typeVal : base.type;
  ensureStateContainers();
  state.mapPlaces[id] = {
    name,
    type,
    description: $('map-card-description').value.trim(),
    population: $('map-card-population').value.trim(),
    ruler: $('map-card-ruler').value.trim(),
    notes: $('map-card-notes').value.trim()
  };
  persist();
  closePlaceCard();
  refreshMapAfterPlaceChange();
}

function resetPlaceCard() {
  const id = $('map-card-id').value;
  if (!getBasePlace(id)) return;
  ensureStateContainers();
  delete state.mapPlaces[id];
  persist();
  refreshMapAfterPlaceChange();
  openPlaceCard(id);
}

/* ---------- События ---------- */

function bindMapEvents() {
  if (mapBound) return;
  const modal = $('modal-map');
  if (!modal) return;
  mapBound = true;
  ensureStateContainers();

  const markers = $('map-markers');
  if (markers) {
    markers.addEventListener('click', e => {
      const marker = e.target.closest('[data-map-marker]');
      if (!marker) return;
      const id = marker.dataset.mapMarker;
      if (!getBasePlace(id)) return;
      if (routeState.pickMode) {
        if (!routeState.fromId || (routeState.fromId && routeState.toId)) {
          routeState.fromId = id;
          routeState.toId = null;
        } else if (routeState.fromId && !routeState.toId) {
          if (id === routeState.fromId) return;
          routeState.toId = id;
          routeState.pickMode = false;
        }
        routeState.control = null;
        routeState.activeRouteId = null;
        const nameInput = $('map-route-name');
        if (nameInput) nameInput.value = '';
        syncRouteControls();
        updateRouteDisplay();
        return;
      }
      openPlaceCard(id);
    });
  }

  const fromSel = $('map-from');
  const toSel = $('map-to');
  if (fromSel) {
    fromSel.addEventListener('change', () => {
      routeState.fromId = fromSel.value || null;
      routeState.control = null;
      routeState.activeRouteId = null;
      const nameInput = $('map-route-name');
      if (nameInput) nameInput.value = '';
      updateRouteDisplay();
    });
  }
  if (toSel) {
    toSel.addEventListener('change', () => {
      routeState.toId = toSel.value || null;
      routeState.control = null;
      routeState.activeRouteId = null;
      const nameInput = $('map-route-name');
      if (nameInput) nameInput.value = '';
      updateRouteDisplay();
    });
  }

  document.querySelectorAll('input[name="map-route-mode"]').forEach(radio => {
    radio.addEventListener('change', () => {
      if (!radio.checked) return;
      routeState.mode = radio.value;
      routeState.activeRouteId = null;
      routeState.control = null;
      const nameInput = $('map-route-name');
      if (nameInput) nameInput.value = '';
      updateRouteDisplay();
    });
  });

  const paceSel = $('map-pace');
  if (paceSel) {
    paceSel.addEventListener('change', () => {
      routeState.pace = paceSel.value;
      updateRouteResult();
    });
  }

  const hoursInput = $('map-hours-per-day');
  if (hoursInput) {
    hoursInput.addEventListener('input', () => {
      let v = parseInt(hoursInput.value, 10);
      if (!Number.isFinite(v)) v = DEFAULT_HOURS_PER_DAY;
      v = clamp(v, 1, 24);
      routeState.hoursPerDay = v;
      updateRouteResult();
    });
    hoursInput.addEventListener('blur', () => {
      hoursInput.value = String(routeState.hoursPerDay);
    });
  }

  const pickBtn = $('btn-map-pick-mode');
  if (pickBtn) {
    pickBtn.addEventListener('click', () => {
      routeState.pickMode = !routeState.pickMode;
      updatePickModeButton();
    });
  }

  const resetBtn = $('btn-map-reset-route');
  if (resetBtn) resetBtn.addEventListener('click', resetRoute);

  const saveRouteBtn = $('btn-map-save-route');
  if (saveRouteBtn) saveRouteBtn.addEventListener('click', saveCurrentCurve);

  const savedList = $('map-saved-routes-list');
  if (savedList) {
    savedList.addEventListener('click', e => {
      const openBtn = e.target.closest('[data-map-route-open]');
      if (openBtn) {
        loadSavedRoute(openBtn.dataset.mapRouteOpen);
        return;
      }
      const delBtn = e.target.closest('[data-map-route-delete]');
      if (delBtn) {
        const id = delBtn.dataset.mapRouteDelete;
        state.mapRoutes = (state.mapRoutes || []).filter(r => r.id !== id);
        if (routeState.activeRouteId === id) routeState.activeRouteId = null;
        persist();
        updateRouteDisplay();
        renderSavedRoutes();
      }
    });
  }

  // Перетаскивание опорной точки кривой
  const svg = $('map-route-layer');
  if (svg) {
    svg.addEventListener('pointerdown', e => {
      const handle = e.target.closest ? e.target.closest('[data-map-curve-handle]') : null;
      if (!handle) return;
      e.preventDefault();
      const stage = $('map-stage');
      const onMove = ev => {
        if (!stage) return;
        const rect = stage.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const x = clamp((ev.clientX - rect.left) / rect.width, 0.005, 0.995);
        const y = clamp((ev.clientY - rect.top) / rect.height, 0.005, 0.995);
        routeState.control = { x, y };
        renderRouteLayer();
        updateRouteResult();
      };
      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
    });
  }

  // Кнопки карточки места
  const cardOverlay = $('map-card-overlay');
  if (cardOverlay) {
    cardOverlay.addEventListener('click', e => {
      if (e.target === cardOverlay) closePlaceCard();
    });
  }
  const closeBtn = $('map-card-close');
  if (closeBtn) closeBtn.addEventListener('click', closePlaceCard);
  const cancelBtn = $('map-card-cancel');
  if (cancelBtn) cancelBtn.addEventListener('click', closePlaceCard);
  const saveBtn = $('map-card-save');
  if (saveBtn) saveBtn.addEventListener('click', savePlaceCard);
  const resetPlaceBtn = $('map-card-reset');
  if (resetPlaceBtn) resetPlaceBtn.addEventListener('click', resetPlaceCard);

  modal.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      const overlay = $('map-card-overlay');
      if (overlay && !overlay.hidden) {
        closePlaceCard();
        e.stopPropagation();
      }
    }
  });
}

export function renderMap() {
  bindMapEvents();
  ensureStateContainers();
  const img = $('map-image');
  if (img) img.src = MAP_IMAGE;
  populatePaceSelect($('map-pace'), routeState.pace);
  populatePlaceSelects();
  syncRouteControls();
  populateTypeSelect($('map-card-type'), $('map-card-type')?.value || MAP_PLACE_TYPES[0].id);
  renderSavedRoutes();
  updateRouteDisplay();
  closePlaceCard();
}

export function initMapHandlers() {
  bindMapEvents();
}
