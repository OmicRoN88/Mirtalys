/* ============================================================
   REFERENCE.JS — Справочники (Мирталис)
   Кнопка «Справочники» добавляется в главное меню автоматически.
   Стили окна — в style.css (классы .ref-*), здесь только логика.
   ============================================================ */

import { escapeHtml } from './core.js';
import { DISEASES_INTRO, DISEASES } from './diseases-data.js';
import {
  CRIT_FAIL_TABLES, CONDITIONS, WILD_MAGIC_TABLES, CHASE_INFO_HTML
} from './reference-data.js';

const TABS = [
  { id: 'diseases',   name: 'Болезни' },
  { id: 'crits',      name: 'Крит. провалы' },
  { id: 'conditions', name: 'Состояния' },
  { id: 'wild',       name: 'Дикая магия' },
  { id: 'chase',      name: 'Погоня' },
  { id: 'spells',     name: 'Заклинания', soon: true },
  { id: 'feats',      name: 'Черты',      soon: true }
];

const CHASE_STORAGE_KEY = 'mirtalis_chase_progress_v1';

let refWindow = null;
let refTabsEl = null;
let refContent = null;
let currentTab = 'diseases';
let subView = null; // { type: 'crit'|'wild', key }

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
  closeBtn.addEventListener('click', () => { refWindow.style.display = 'none'; });

  const title = document.createElement('h2');
  title.textContent = 'Справочники';

  refTabsEl = document.createElement('div');
  refTabsEl.className = 'ref-tabs';
  TABS.forEach(t => {
    const b = document.createElement('button');
    b.className = 'ref-tab';
    b.dataset.tab = t.id;
    b.textContent = t.soon ? `${t.name} (скоро)` : t.name;
    b.addEventListener('click', () => {
      subView = null;
      renderTab(t.id);
    });
    refTabsEl.appendChild(b);
  });

  refContent = document.createElement('div');
  refContent.className = 'ref-content';
  // Делегирование: раскрытие строк, переходы внутри справочников, погоня
  refContent.addEventListener('click', e => {
    const head = e.target.closest('.ref-item-head');
    if (head) {
      const body = head.parentElement.querySelector('.ref-item-body');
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

  refContent.addEventListener('change', e => {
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

  // Клик по затемнению закрывает окно
  refWindow.addEventListener('click', e => {
    if (e.target === refWindow) refWindow.style.display = 'none';
  });

  box.appendChild(closeBtn);
  box.appendChild(title);
  box.appendChild(refTabsEl);
  box.appendChild(refContent);
  refWindow.appendChild(box);
  document.body.appendChild(refWindow);
}

/* ---------- Рендер вкладок ---------- */

function renderTab(id) {
  currentTab = id;
  refTabsEl.querySelectorAll('.ref-tab').forEach(b => {
    b.classList.toggle('active', b.dataset.tab === id);
  });

  const tab = TABS.find(t => t.id === id);
  if (!tab) return;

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
}

function renderDiseases() {
  const parts = [`<div class="ref-intro">${DISEASES_INTRO}</div>`];
  DISEASES.forEach(d => {
    parts.push(
      `<div class="ref-item">` +
        `<button class="ref-item-head">${d.name}</button>` +
        `<div class="ref-item-body" hidden>${d.html}</div>` +
      `</div>`
    );
  });
  return parts.join('');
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
  return `
    <div class="ref-intro">Мастер просит игрока бросить 1d20 и сверяется с таблицей критического провала для нужного типа атаки.</div>
    <div class="ref-choice-grid">${buttons}</div>`;
}

function renderConditions() {
  const parts = [
    `<div class="ref-intro">Нажмите на состояние, чтобы раскрыть его описание.</div>`
  ];
  CONDITIONS.forEach(c => {
    parts.push(
      `<div class="ref-item">` +
        `<button class="ref-item-head">${escapeHtml(c.name)}</button>` +
        `<div class="ref-item-body" hidden>${c.html}</div>` +
      `</div>`
    );
  });
  return parts.join('');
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
  return `
    <div class="ref-intro">Игрок бросает 1d100, Мастер сверяется с таблицей эффекта дикой магии.</div>
    <div class="ref-choice-grid">${buttons}</div>`;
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

/* ---------- Кнопка «Справочники» в меню ---------- */

function addMenuButton() {
  if (document.getElementById('btn-reference')) return;
  const btn = document.createElement('button');
  btn.id = 'btn-reference';
  btn.textContent = 'Справочники';
  btn.addEventListener('click', () => {
    ensureWindow();
    refWindow.style.display = 'flex';
    renderTab(currentTab); // всегда перерисовываем активную вкладку
  });

  const menu = document.querySelector('.main-menu');
  if (menu) {
    menu.appendChild(btn);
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
