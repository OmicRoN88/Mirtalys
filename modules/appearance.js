/* ============================================================
   APPEARANCE.JS — Внешность персонажа (карточка персонажа)
   ============================================================ */

import { $, state, persist } from './core.js';

const APPEARANCE_KEYS = ['gender', 'age', 'height', 'weight', 'other'];

let appearanceBound = false;

function getMember(id) {
  return state.members.find(m => m.id === id) || null;
}

function ensureAppearance(member) {
  if (!member.appearance || typeof member.appearance !== 'object' || Array.isArray(member.appearance)) {
    member.appearance = {};
  }
  APPEARANCE_KEYS.forEach(key => {
    if (typeof member.appearance[key] !== 'string') {
      member.appearance[key] = member.appearance[key] == null ? '' : String(member.appearance[key]);
    }
  });
  return member.appearance;
}

export function openAppearanceForMember(memberId) {
  const m = getMember(memberId);
  const modal = $('modal-character-appearance');
  if (!m || !modal) return;
  bindAppearanceHandlers();
  const app = ensureAppearance(m);
  if ($('appearance-member-id')) $('appearance-member-id').value = m.id;
  if ($('appearance-character-name')) $('appearance-character-name').textContent = m.name;
  let gender = app.gender || '';
  if (gender && gender !== 'Женский' && gender !== 'Мужской') {
    if (/жен/i.test(gender)) gender = 'Женский';
    else if (/муж/i.test(gender)) gender = 'Мужской';
  }
  const values = {
    gender,
    age: app.age,
    height: app.height,
    weight: app.weight || (m.weight ? String(m.weight) : ''),
    other: app.other
  };
  Object.keys(values).forEach(key => {
    const el = $('app-' + key);
    if (el) el.value = values[key] || '';
  });
  const errEl = $('appearance-error');
  if (errEl) errEl.textContent = '';
  modal.style.display = 'flex';
}

function closeAppearanceModal() {
  const modal = $('modal-character-appearance');
  if (modal) modal.style.display = 'none';
}

function saveAppearance() {
  const id = $('appearance-member-id') ? $('appearance-member-id').value : '';
  const m = getMember(id);
  if (!m) return;
  const app = ensureAppearance(m);
  APPEARANCE_KEYS.forEach(key => {
    const el = $('app-' + key);
    app[key] = el ? el.value.trim() : '';
  });
  // Совместимость со старым полем веса персонажа
  const w = parseFloat(String(app.weight || '').replace(',', '.').replace(/[^0-9.\-]/g, ''));
  if (Number.isFinite(w) && w >= 0) m.weight = w;
  persist();
  closeAppearanceModal();
}

function bindAppearanceHandlers() {
  if (appearanceBound) return;
  appearanceBound = true;
  const saveBtn = $('btn-save-appearance');
  if (saveBtn) saveBtn.addEventListener('click', saveAppearance);
  const cancelBtn = $('btn-cancel-appearance');
  if (cancelBtn) cancelBtn.addEventListener('click', closeAppearanceModal);
}

export function initAppearanceHandlers() {
  bindAppearanceHandlers();
}
