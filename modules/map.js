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
const HOURS_PER_DAY = 8;
const ZOOM_MIN = 1;
const ZOOM_MAX = 4;

let mapBound = false;
let panState = null;
let mapView = { scale: 1, tx: 0, ty: 0 };

let routeState = {
  fromId: null,
  toId: null,
  points: [],
  pace: DEFAULT_PACE,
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
  const str = (v, fallback = '') => (typeof v === 'string' ? v : fallback);
  return Object.assign({}, base, {
    name: base.name,
    type: base.type,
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

function defaultPoint() {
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

function ensureRoutePoints() {
  const from = getPlace(routeState.fromId);
  const to = getPlace(routeState.toId);
  if (!from || !to) return;
  if (!Array.isArray(routeState.points)) routeState.points = [];
  if (!routeState.points.length) {
    const p = defaultPoint();
    if (p) routeState.points = [p];
  }
}

function getRouteVertices() {
  const from = getPlace(routeState.fromId);
  const to = getPlace(routeState.toId);
  if (!from || !to) return null;
  ensureRoutePoints();
  const middle = (routeState.points || []).map(p => ({ x: p.x, y: p.y }));
  return [{ x: from.x, y: from.y }, ...middle, { x: to.x, y: to.y }];
}

function renderRouteLayer() {
  const svg = $('map-route-layer');
  if (!svg) return;
  const verts = getRouteVertices();
  if (!verts || verts.length < 2) {
    svg.innerHTML = '';
    return;
  }
  const toPx = p => ({ x: p.x * MAP_WIDTH, y: p.y * MAP_HEIGHT });
  const pxVerts = verts.map(toPx);
  let d = `M ${pxVerts[0].x} ${pxVerts[0].y}`;
  for (let i = 1; i < pxVerts.length; i++) {
    d += ` L ${pxVerts[i].x} ${pxVerts[i].y}`;
  }

  const pointHandles = (routeState.points || []).map((p, i) => {
    const px = toPx(p);
    return `<circle class="map-curve-handle" data-map-point-index="${i}" cx="${px.x}" cy="${px.y}" r="15" />`;
  }).join('');

  const addHandles = [];
  for (let i = 0; i < pxVerts.length - 1; i++) {
    const a = pxVerts[i];
    const b = pxVerts[i + 1];
    const mx = (a.x + b.x) / 2;
    const my = (a.y + b.y) / 2;
    addHandles.push(`<g class="map-point-add" data-map-add-point="${i}" transform="translate(${mx} ${my})" role="button" aria-label="Добавить точку">
      <circle r="9"></circle>
      <path d="M -3.5 0 H 3.5 M 0 -3.5 V 3.5"></path>
    </g>`);
  }

  svg.innerHTML = `
    <path id="map-route-path" class="map-route-path map-route-path-curve" d="${d}" vector-effect="non-scaling-stroke" />
    ${pointHandles}
    ${addHandles.join('')}
  `;
}

function formatDistance(km) {
  if (km < 100) {
    return km.toLocaleString('ru-RU', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  }
  return Math.round(km).toLocaleString('ru-RU');
}

function formatDuration(hours) {
  const totalHours = Math.max(0, Math.ceil(hours - 1e-9));
  const days = Math.floor(totalHours / HOURS_PER_DAY);
  const rem = totalHours % HOURS_PER_DAY;
  const parts = [];
  if (days > 0) parts.push(`${days} д.`);
  if (rem > 0) parts.push(`${rem} ч`);
  if (!parts.length) parts.push('0 ч');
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
  const speedKmh = pace.mph * KM_PER_MILE;
  const hours = speedKmh > 0 ? km / speedKmh : 0;
  const duration = formatDuration(hours);
  resultEl.innerHTML = `
    <div class="map-route-distance">≈ ${escapeHtml(formatDistance(km))} км</div>
    <div class="map-route-time">${escapeHtml(duration)}</div>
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
  updatePickModeButton();
  updateRouteResult();
}

function syncRouteControls() {
  const fromSel = $('map-from');
  const toSel = $('map-to');
  if (fromSel) fromSel.value = routeState.fromId || '';
  if (toSel) toSel.value = routeState.toId || '';
  const paceSel = $('map-pace');
  if (paceSel) paceSel.value = routeState.pace;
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

function normalizeRoutePoints(list) {
  if (!Array.isArray(list)) return [];
  return list
    .filter(p => p && typeof p === 'object')
    .map(p => ({
      x: clamp(Number(p.x) || 0.5, 0.005, 0.995),
      y: clamp(Number(p.y) || 0.5, 0.005, 0.995)
    }));
}

function getSavedRoutePoints(r) {
  if (!r) return [];
  const points = normalizeRoutePoints(r.points);
  if (points.length) return points;
  if (r.cx != null || r.cy != null) {
    return [{
      x: clamp(Number(r.cx) || 0.5, 0.005, 0.995),
      y: clamp(Number(r.cy) || 0.5, 0.005, 0.995)
    }];
  }
  return [];
}

function loadSavedRoute(id) {
  const r = (state.mapRoutes || []).find(x => x.id === id);
  if (!r) return;
  routeState.fromId = r.fromId;
  routeState.toId = r.toId;
  routeState.points = getSavedRoutePoints(r);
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
  ensureRoutePoints();
  if (!routeState.points.length) return;
  const points = normalizeRoutePoints(routeState.points);
  const nameInput = $('map-route-name');
  const typedName = nameInput ? nameInput.value.trim() : '';
  const name = typedName || `Маршрут ${from.name} → ${to.name}`;
  ensureStateContainers();
  if (routeState.activeRouteId) {
    const existing = state.mapRoutes.find(r => r.id === routeState.activeRouteId);
    if (existing) {
      existing.name = name;
      existing.fromId = routeState.fromId;
      existing.toId = routeState.toId;
      existing.points = points;
      delete existing.cx;
      delete existing.cy;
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
    points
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
  routeState.points = [];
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
  $('map-card-description').value = place.description || '';
  $('map-card-population').value = place.population || '';
  $('map-card-ruler').value = place.ruler || '';
  $('map-card-notes').value = place.notes || '';
  overlay.hidden = false;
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
  ensureStateContainers();
  state.mapPlaces[id] = {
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

/* ---------- Масштаб и перемещение карты ---------- */

function clampMapPan() {
  const stage = $('map-stage');
  if (!stage || !stage.offsetWidth) return;
  const minTx = stage.offsetWidth * (1 - mapView.scale);
  const minTy = stage.offsetHeight * (1 - mapView.scale);
  mapView.tx = clamp(mapView.tx, minTx, 0);
  mapView.ty = clamp(mapView.ty, minTy, 0);
}

function applyMapZoom() {
  const stage = $('map-stage');
  const viewport = $('map-viewport');
  if (!stage) return;
  stage.style.transform = `translate(${mapView.tx}px, ${mapView.ty}px) scale(${mapView.scale})`;
  const slider = $('map-zoom');
  if (slider) slider.value = String(mapView.scale);
  const valueEl = $('map-zoom-value');
  if (valueEl) valueEl.textContent = `${Math.round(mapView.scale * 100)}%`;
  if (viewport) viewport.classList.toggle('can-pan', mapView.scale > 1.0001);
}

function setMapZoom(newScale, focalClientX, focalClientY) {
  const viewport = $('map-viewport');
  const stage = $('map-stage');
  if (!viewport || !stage) return;
  const nextScale = clamp(newScale, ZOOM_MIN, ZOOM_MAX);
  const prevScale = mapView.scale;
  if (Math.abs(nextScale - prevScale) < 0.0001) return;
  const rect = viewport.getBoundingClientRect();
  const fx = focalClientX != null ? focalClientX - rect.left : rect.width / 2;
  const fy = focalClientY != null ? focalClientY - rect.top : rect.height / 2;
  mapView.tx = fx - (fx - mapView.tx) * (nextScale / prevScale);
  mapView.ty = fy - (fy - mapView.ty) * (nextScale / prevScale);
  mapView.scale = nextScale;
  clampMapPan();
  applyMapZoom();
}

function resetMapZoom() {
  mapView.scale = 1;
  mapView.tx = 0;
  mapView.ty = 0;
  panState = null;
  const viewport = $('map-viewport');
  if (viewport) viewport.classList.remove('panning');
  applyMapZoom();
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
        routeState.points = [];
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
      routeState.points = [];
      routeState.activeRouteId = null;
      const nameInput = $('map-route-name');
      if (nameInput) nameInput.value = '';
      updateRouteDisplay();
    });
  }
  if (toSel) {
    toSel.addEventListener('change', () => {
      routeState.toId = toSel.value || null;
      routeState.points = [];
      routeState.activeRouteId = null;
      const nameInput = $('map-route-name');
      if (nameInput) nameInput.value = '';
      updateRouteDisplay();
    });
  }

  const paceSel = $('map-pace');
  if (paceSel) {
    paceSel.addEventListener('change', () => {
      routeState.pace = paceSel.value;
      updateRouteResult();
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

  // Перетаскивание точек маршрута и добавление новых точек на отрезках
  const svg = $('map-route-layer');
  if (svg) {
    svg.addEventListener('pointerdown', e => {
      const handle = e.target.closest ? e.target.closest('[data-map-point-index]') : null;
      if (!handle) return;
      e.preventDefault();
      e.stopPropagation();
      const index = parseInt(handle.dataset.mapPointIndex, 10);
      if (!Number.isInteger(index) || index < 0 || index >= routeState.points.length) return;
      const stage = $('map-stage');
      const onMove = ev => {
        if (!stage || !routeState.points[index]) return;
        const rect = stage.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const x = clamp((ev.clientX - rect.left) / rect.width, 0.005, 0.995);
        const y = clamp((ev.clientY - rect.top) / rect.height, 0.005, 0.995);
        routeState.points[index] = { x, y };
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

    svg.addEventListener('click', e => {
      const addBtn = e.target.closest ? e.target.closest('[data-map-add-point]') : null;
      if (!addBtn) return;
      e.stopPropagation();
      const segIndex = parseInt(addBtn.dataset.mapAddPoint, 10);
      if (!Number.isInteger(segIndex)) return;
      const verts = getRouteVertices();
      if (!verts || segIndex < 0 || segIndex >= verts.length - 1) return;
      const a = verts[segIndex];
      const b = verts[segIndex + 1];
      const point = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      if (!Array.isArray(routeState.points)) routeState.points = [];
      routeState.points.splice(segIndex, 0, point);
      renderRouteLayer();
      updateRouteResult();
    });
  }

  // Масштабирование (Ctrl + колесо, ползунок) и перемещение карты
  const viewport = $('map-viewport');
  if (viewport) {
    viewport.addEventListener('wheel', e => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15;
      setMapZoom(mapView.scale * factor, e.clientX, e.clientY);
    }, { passive: false });

    viewport.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      if (mapView.scale <= 1.0001) return;
      if (e.target.closest && e.target.closest('.map-marker, .map-curve-handle, .map-point-add, .map-zoom-control')) return;
      e.preventDefault();
      panState = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        tx: mapView.tx,
        ty: mapView.ty
      };
      viewport.classList.add('panning');
      if (viewport.setPointerCapture) {
        try { viewport.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
      }
    });

    viewport.addEventListener('pointermove', e => {
      if (!panState || e.pointerId !== panState.pointerId) return;
      mapView.tx = panState.tx + (e.clientX - panState.startX);
      mapView.ty = panState.ty + (e.clientY - panState.startY);
      clampMapPan();
      applyMapZoom();
    });

    const endPan = e => {
      if (!panState || (e && e.pointerId !== panState.pointerId)) return;
      const pointerId = panState.pointerId;
      panState = null;
      viewport.classList.remove('panning');
      if (viewport.releasePointerCapture) {
        try { viewport.releasePointerCapture(pointerId); } catch (_) { /* ignore */ }
      }
    };
    viewport.addEventListener('pointerup', endPan);
    viewport.addEventListener('pointercancel', endPan);

    window.addEventListener('resize', () => {
      if (!viewport.offsetWidth) return;
      clampMapPan();
      applyMapZoom();
    });
  }

  const zoomSlider = $('map-zoom');
  if (zoomSlider) {
    zoomSlider.addEventListener('input', () => {
      const rect = viewport ? viewport.getBoundingClientRect() : null;
      const value = parseFloat(zoomSlider.value);
      setMapZoom(
        Number.isFinite(value) ? value : 1,
        rect ? rect.left + rect.width / 2 : null,
        rect ? rect.top + rect.height / 2 : null
      );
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
  renderSavedRoutes();
  updateRouteDisplay();
  resetMapZoom();
  closePlaceCard();
}

export function initMapHandlers() {
  bindMapEvents();
}
