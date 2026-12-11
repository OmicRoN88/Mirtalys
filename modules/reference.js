/* ============================================================
   REFERENCE.JS — Справочники (Мирталис)
   Кнопка «Справочники» добавляется в главное меню автоматически.
   Стили окна — в style.css (классы .ref-*), здесь только логика.
   Логика вкладок: клик по вкладке ВСЕГДА перерисовывает контент
   заново — переключение по заглушкам не «ломает» раздел.
   ============================================================ */

import { DISEASES_INTRO, DISEASES } from './diseases-data.js';

const TABS = [
  { id: 'diseases',   name: 'Болезни' },
  { id: 'spells',     name: 'Заклинания', soon: true },
  { id: 'conditions', name: 'Состояния',  soon: true },
  { id: 'chase',      name: 'Погоня',     soon: true },
  { id: 'feats',      name: 'Черты',      soon: true }
];

let refWindow = null;
let refTabsEl = null;
let refContent = null;
let currentTab = 'diseases';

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
    b.addEventListener('click', () => renderTab(t.id));
    refTabsEl.appendChild(b);
  });

  refContent = document.createElement('div');
  refContent.className = 'ref-content';
  // Делегирование: раскрытие вкладки болезни работает после любой перерисовки
  refContent.addEventListener('click', e => {
    const head = e.target.closest('.ref-item-head');
    if (!head) return;
    const body = head.parentElement.querySelector('.ref-item-body');
    if (body) body.hidden = !body.hidden;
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
