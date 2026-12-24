/* ============================================================
   DIALOGI.JS — Кастомные диалоги в стиле сайта
   ============================================================ */

import { escapeHtml, escapeAttr } from './core.js';

export function showConfirm(message, okText = 'Да', cancelText = 'Отмена') {
  return new Promise(resolve => {
    const overlay = document.createElement('div');
    overlay.className = 'dialog-overlay';
    overlay.innerHTML = `
      <div class="dialog">
        <p>${escapeHtml(message)}</p>
        <div class="dialog-actions">
          <button class="secondary" data-cancel>${cancelText}</button>
          <button data-ok>${okText}</button>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);
    const close = val => {
      document.removeEventListener('keydown', onKey);
      overlay.remove();
      resolve(val);
    };
    const onKey = e => { if (e.key === 'Escape') close(false); };
    document.addEventListener('keydown', onKey);
    overlay.querySelector('[data-ok]').addEventListener('click', () => close(true));
    overlay.querySelector('[data-cancel]').addEventListener('click', () => close(false));
  });
}

export function showSaveChangesDialog() {
  return new Promise(resolve => {
    const overlay = document.createElement('div');
    overlay.className = 'dialog-overlay';
    overlay.innerHTML = `
      <div class="dialog">
        <p>Сохранить изменения?</p>
        <div class="dialog-actions">
          <button class="secondary" data-cancel>Отмена</button>
          <button class="danger" data-discard>Не сохранять</button>
          <button class="success-btn" data-save>Сохранить</button>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);
    const finish = choice => {
      document.removeEventListener('keydown', onKey);
      overlay.remove();
      resolve(choice);
    };
    const onKey = e => { if (e.key === 'Escape') finish('cancel'); };
    document.addEventListener('keydown', onKey);
    overlay.querySelector('[data-save]').addEventListener('click', () => finish('save'));
    overlay.querySelector('[data-discard]').addEventListener('click', () => finish('discard'));
    overlay.querySelector('[data-cancel]').addEventListener('click', () => finish('cancel'));
  });
}

export function showPrompt(message, defaultValue = '') {
  return new Promise(resolve => {
    const overlay = document.createElement('div');
    overlay.className = 'dialog-overlay';
    overlay.innerHTML = `
      <div class="dialog">
        <p>${escapeHtml(message)}</p>
        <input type="text" id="dialog-input" value="${escapeAttr(defaultValue)}" style="margin-bottom: 16px;">
        <div class="dialog-actions">
          <button class="secondary" data-cancel>Отмена</button>
          <button data-ok>OK</button>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);
    const input = overlay.querySelector('#dialog-input');
    input.focus();
    input.select();
    const close = val => {
      document.removeEventListener('keydown', onKey);
      overlay.remove();
      resolve(val);
    };
    const onKey = e => { if (e.key === 'Escape') close(null); };
    document.addEventListener('keydown', onKey);
    overlay.querySelector('[data-ok]').addEventListener('click', () => close(input.value));
    overlay.querySelector('[data-cancel]').addEventListener('click', () => close(null));
    input.addEventListener('keydown', e => {
      if (e.key === 'Enter') close(input.value);
    });
  });
}
