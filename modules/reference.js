/* ============================================================
   REFERENCE.JS — Справочники (Мирталис)
   Кнопка «Справочники» в главном меню, окно с вкладками.
   Раздел «Болезни» — из diseases-data.js; остальные вкладки
   наполняются по мере готовности (свои *-data.js файлы).
   Файл самодостаточен: сам добавляет кнопку, окно и стили,
   поэтому index.html и style.css менять не нужно.
   ============================================================ */

import { DISEASE_INTRO, DISEASES } from './diseases-data.js';

const TABS = [
  { id: 'diseases', name: 'Болезни', ready: true },
  { id: 'spells',   name: 'Заклинания', ready: false },
  { id: 'states',   name: 'Состояния', ready: false },
  { id: 'chase',    name: 'Погоня', ready: false },
  { id: 'traits',   name: 'Черты', ready: false }
];

const STYLES = `
.ref-tabs { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 14px; }
.ref-tab {
  background: var(--panel-2, #242434);
  border: 1px solid var(--border, #2e2e42);
  color: var(--text, #e4e4ef);
  border-radius: 8px;
  padding: 8px 14px;
  font-size: 0.9rem;
  cursor: pointer;
  transition: all 0.15s;
}
.ref-tab:hover { border-color: var(--accent, #7c5cff); }
.ref-tab.active { background: var(--accent, #7c5cff); border-color: var(--accent, #7c5cff); color: #fff; }
.ref-tab.ref-tab--soon { opacity: 0.45; cursor: default; }

.ref-content { max-height: 60vh; overflow-y: auto; padding-right: 4px; }
.ref-intro { background: var(--panel-2, #242434); border: 1px solid var(--border, #2e2e42); border-radius: 10px; padding: 14px; margin-bottom: 14px; line-height: 1.5; }
.ref-soon { color: var(--text-dim, #8a8aa0); font-style: italic; padding: 12px 0; }

.ref-disease { border: 1px solid var(--border, #2e2e42); border-radius: 10px; margin-bottom: 8px; overflow: hidden; }
.ref-disease-head {
  width: 100%; text-align: left;
  background: var(--panel-2, #242434); border: none;
  color: var(--text, #e4e4ef);
  padding: 11px 14px; font-size: 0.95rem; font-weight: 500; cursor: pointer;
  display: flex; justify-content: space-between; align-items: center;
  transition: background 0.15s;
}
.ref-disease-head:hover { background: var(--panel-2, #242434); border-color: var(--accent, #7c5cff); color: var(--accent-hover, #9078ff); }
.ref-disease-head .ref-arrow { transition: transform 0.15s; color: var(--text-dim, #8a8aa0); }
.ref-disease.open .ref-disease-head { color: var(--accent-hover, #9078ff); }
.ref-disease.open .ref-arrow { transform: rotate(90deg); }
.ref-disease-body {
  display: none; padding: 4px 14px 14px; border-top: 1px solid var(--border, #2e2e42);
  line-height: 1.5; font-size: 0.92rem;
}
.ref-disease.open .ref-disease-body { display: block; }
.ref-disease-body p { margin: 8px 0; }
.ref-table { width: 100%; border-collapse: collapse; margin: 10px 0; font-size: 0.88rem; }
.ref-table th, .ref-table td { border: 1px solid var(--border, #2e2e42); padding: 7px 9px; text-align: left; vertical-align: top; }
.ref-table th { background: var(--panel-2, #242434); color: var(--gold, #ffd166); }
`;

function buildContent() {
  const intro = `<div class="ref-intro"><strong>Лечение болезней</strong>${DISEASE_INTRO.replace('<p>', '').replace(/<\/p>$/, '')}</div>`;
  const list = DISEASES.map((d, i) => `
    <div class="ref-disease" data-ref-disease="${i}">
      <button type="button" class="ref-disease-head">
        <span>${d.name}</span><span class="ref-arrow">▸</span>
      </button>
      <div class="ref-disease-body">${d.html}</div>
    </div>`).join('');
  return intro + list;
}

export function initReferenceHandlers() {
  if (document.getElementById('ref-styles')) return; // защита от повторной инициализации

  // стили
  const style = document.createElement('style');
  style.id = 'ref-styles';
  style.textContent = STYLES;
  document.head.appendChild(style);

  // кнопка в главном меню
  const menu = document.querySelector('.main-menu');
  let menuBtn = null;
  if (menu) {
    menuBtn = document.createElement('button');
    menuBtn.type = 'button';
    menuBtn.textContent = 'Справочники';
    menu.appendChild(menuBtn);
  }

  // окно справочников
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.id = 'modal-reference';
  overlay.style.display = 'none';

  const tabsHtml = TABS.map(t =>
    `<button type="button" class="ref-tab${t.ready ? '' : ' ref-tab--soon'}" data-ref-tab="${t.id}">${t.name}${t.ready ? '' : ' (скоро)'}</button>`
  ).join('');

  overlay.innerHTML = `
    <div class="modal">
      <button type="button" class="modal-close" data-close>×</button>
      <h2>Справочники</h2>
      <div class="ref-tabs">${tabsHtml}</div>
      <div class="ref-content" id="ref-content"></div>
    </div>`;
  document.body.appendChild(overlay);

  const content = overlay.querySelector('#ref-content');

  function showTab(id) {
    overlay.querySelectorAll('.ref-tab').forEach(b => b.classList.toggle('active', b.dataset.refTab === id));
    if (id === 'diseases') {
      if (!content.dataset.rendered) {
        content.innerHTML = buildContent();
        content.dataset.rendered = '1';
        content.querySelectorAll('.ref-disease-head').forEach(head => {
          head.addEventListener('click', () => head.parentElement.classList.toggle('open'));
        });
      }
    } else {
      const tab = TABS.find(t => t.id === id);
      content.innerHTML = `<div class="ref-soon">Раздел «${tab.name}» в подготовке.</div>`;
    }
  }

  overlay.querySelectorAll('.ref-tab').forEach(b => {
    b.addEventListener('click', () => showTab(b.dataset.refTab));
  });

  // закрытие окна
  overlay.addEventListener('click', e => { if (e.target === overlay) overlay.style.display = 'none'; });
  overlay.querySelectorAll('[data-close]').forEach(btn => {
    btn.addEventListener('click', () => { overlay.style.display = 'none'; });
  });

  // открытие
  if (menuBtn) {
    menuBtn.addEventListener('click', () => { overlay.style.display = 'flex'; showTab('diseases'); });
  } else {
    // если меню не найдено — плавающая кнопка в углу
    const floatBtn = document.createElement('button');
    floatBtn.type = 'button';
    floatBtn.textContent = '📖 Справочники';
    floatBtn.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:150;border-radius:20px;padding:12px 18px;box-shadow:0 4px 16px rgba(0,0,0,0.4);';
    floatBtn.addEventListener('click', () => { overlay.style.display = 'flex'; showTab('diseases'); });
    document.body.appendChild(floatBtn);
  }
}
