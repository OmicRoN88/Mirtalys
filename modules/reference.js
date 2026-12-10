/* ============================================================
   REFERENCE.JS — Справочники (Мирталис)
   Кнопка «Справочники» в главном меню + окно с вкладками.
   Содержимое каждой вкладки рендерится заново при каждом клике —
   переключение между вкладками ничего не затирает.

   Готова вкладка «Болезни» (diseases-data.js). Остальные — заглушки.
   ============================================================ */

import { $ } from './core.js';
import { DISEASES, TREATMENT, TREATMENT_HTML } from './diseases-data.js';

const TABS = [
  { id: 'diseases', name: 'Болезни' },
  { id: 'spells',   name: 'Заклинания', soon: true },
  { id: 'conditions', name: 'Состояния', soon: true },
  { id: 'chase',    name: 'Погоня', soon: true },
  { id: 'traits',   name: 'Черты', soon: true }
];

let activeTab = 'diseases';

/* ---------- СТИЛИ ---------- */

function injectStyles() {
  if (document.getElementById('ref-styles')) return;
  const style = document.createElement('style');
  style.id = 'ref-styles';
  style.textContent = `
    .ref-overlay { position: fixed; inset: 0; background: rgba(0,0,0,0.65);
      display: none; justify-content: center; align-items: flex-start;
      padding: 40px 16px; overflow-y: auto; z-index: 300; }
    .ref-window { background: var(--panel); border: 1px solid var(--border);
      border-radius: 16px; padding: 24px; width: 100%; max-width: 760px;
      position: relative; }
    .ref-close { position: absolute; top: 12px; right: 14px; background: transparent;
      border: none; color: var(--text-dim); font-size: 1.4rem; cursor: pointer;
      padding: 4px 8px; border-radius: 6px; }
    .ref-close:hover { color: var(--text); background: var(--panel-2); }
    .ref-tabs { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 18px; }
    .ref-tab { background: var(--panel-2); border: 1px solid var(--border);
      color: var(--text); border-radius: 8px; padding: 8px 14px; cursor: pointer;
      font-size: 0.9rem; transition: all 0.15s; }
    .ref-tab:hover { border-color: var(--accent); }
    .ref-tab.active { background: var(--accent); color: #fff; border-color: var(--accent); }
    .ref-tab .soon { font-size: 0.7rem; opacity: 0.7; margin-left: 4px; }
    .ref-content { max-height: 65vh; overflow-y: auto; padding-right: 6px; }
    .ref-content p { margin-bottom: 10px; }
    .ref-treatment { background: var(--panel-2); border: 1px solid var(--border);
      border-radius: 10px; padding: 14px 16px; margin-bottom: 16px; }
    .ref-treatment h3 { color: var(--gold); margin-bottom: 8px; font-size: 1rem; }
    .ref-disease { border: 1px solid var(--border); border-radius: 10px;
      margin-bottom: 10px; overflow: hidden; }
    .ref-disease-title { padding: 12px 16px; cursor: pointer; user-select: none;
      background: var(--panel-2); transition: background 0.15s;
      display: flex; justify-content: space-between; align-items: center; }
    .ref-disease-title:hover { background: var(--panel-2); border-left: 3px solid var(--accent); }
    .ref-disease-title .ref-arrow { transition: transform 0.15s; color: var(--text-dim); }
    .ref-disease.open .ref-disease-title .ref-arrow { transform: rotate(90deg); }
    .ref-disease-body { display: none; padding: 12px 16px; border-top: 1px solid var(--border); }
    .ref-disease.open .ref-disease-body { display: block; }
    .ref-table { width: 100%; border-collapse: collapse; margin: 10px 0; font-size: 0.88rem; }
    .ref-table td, .ref-table th { border: 1px solid var(--border); padding: 6px 9px; }
    .ref-table td strong, .ref-table th { color: var(--gold); }
  `;
  document.head.appendChild(style);
}

/* ---------- РЕНДЕР ВКЛАДОК ---------- */

function renderDiseases() {
  let html = `<div class="ref-treatment"><h3>${TREATMENT}</h3>${TREATMENT_HTML}</div>`;
  html += '<div class="ref-accordion">';
  for (const d of DISEASES) {
    html += `
      <div class="ref-disease">
        <div class="ref-disease-title" data-disease="${d.name}">
          <span>${d.name}</span><span class="ref-arrow">▶</span>
        </div>
        <div class="ref-disease-body">${d.html}</div>
      </div>`;
  }
  html += '</div>';
  return html;
}

function renderSoon() {
  return '<p style="color: var(--text-dim);">Раздел в подготовке 🛠️</p>';
}

// Каждая вкладка — функция рендера. Вызывается при КАЖДОМ клике.
function renderTab(id) {
  if (id === 'diseases') return renderDiseases();
  return renderSoon();
}

function setActiveTab(id) {
  activeTab = id;
  const tabsEl = document.querySelector('.ref-tabs');
  const contentEl = document.querySelector('.ref-content');
  if (!tabsEl || !contentEl) return;
  tabsEl.querySelectorAll('.ref-tab').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.tab === id);
  });
  contentEl.innerHTML = renderTab(id);
  contentEl.scrollTop = 0;
}

/* ---------- СОЗДАНИЕ ОКНА И КНОПКИ ---------- */

function buildWindow() {
  if (document.getElementById('ref-overlay')) return;
  injectStyles();

  const overlay = document.createElement('div');
  overlay.id = 'ref-overlay';
  overlay.className = 'ref-overlay';

  const win = document.createElement('div');
  win.className = 'ref-window';

  const closeBtn = document.createElement('button');
  closeBtn.className = 'ref-close';
  closeBtn.textContent = '×';
  closeBtn.addEventListener('click', () => overlay.style.display = 'none');

  const tabs = document.createElement('div');
  tabs.className = 'ref-tabs';
  for (const t of TABS) {
    const btn = document.createElement('button');
    btn.className = 'ref-tab' + (t.id === activeTab ? ' active' : '');
    btn.dataset.tab = t.id;
    btn.innerHTML = t.name + (t.soon ? '<span class="soon">(скоро)</span>' : '');
    btn.addEventListener('click', () => setActiveTab(t.id));
    tabs.appendChild(btn);
  }

  const content = document.createElement('div');
  content.className = 'ref-content';
  content.innerHTML = renderTab(activeTab);

  // Аккордеон болезней: делегирование на контейнер — работает после любой перерисовки
  content.addEventListener('click', e => {
    const title = e.target.closest('.ref-disease-title');
    if (!title) return;
    title.parentElement.classList.toggle('open');
  });

  // Клик по тёмному фону закрывает окно
  overlay.addEventListener('click', e => {
    if (e.target === overlay) overlay.style.display = 'none';
  });

  win.appendChild(closeBtn);
  win.appendChild(tabs);
  win.appendChild(content);
  overlay.appendChild(win);
  document.body.appendChild(overlay);
}

function addReferenceButton() {
  const menu = document.querySelector('.main-menu');
  const btn = document.createElement('button');
  btn.textContent = 'Справочники';
  btn.dataset.reference = 'true';
  btn.addEventListener('click', () => {
    const overlay = document.getElementById('ref-overlay');
    if (!overlay) { buildWindow(); }
    document.getElementById('ref-overlay').style.display = 'flex';
  });
  if (menu) menu.appendChild(btn);
  else document.body.appendChild(btn);
}

export function initReferenceHandlers() {
  addReferenceButton();
}
