/* ============================================================
   MAIN.JS — Точка входа Мирталиса
   ============================================================ */

import { $, getGuildRank } from './modules/core.js';

import {
  updateDateDisplay, fillDateInputs, initDateSelects, initDateHandlers
} from './modules/date.js';

import {
  renderMembers, initSostavHandlers, collapseAllMembers, requestCloseCharacterCard
} from './modules/sostav.js';

import {
  renderBank, renderExpenseInfo, renderExpenses, renderHistory,
  initBankHandlers
} from './modules/bank.js';

import {
  renderWarehouse, initSkladHandlers
} from './modules/sklad.js';

import {
  renderTraders, initTorgovcyHandlers
} from './modules/torgovcy.js';

import {
  renderMissions, checkOverdueMissions, initMissionsHandlers
} from './modules/missions.js';

import {
  renderStoila, initStoilaHandlers, chargeFeed
} from './modules/stoila.js';

import {
  initPersonajHandlers
} from './modules/personaj.js';

import {
  renderTravel, initTravelHandlers
} from './modules/travel.js';

import {
  renderEncounter, initEncounterHandlers
} from './modules/encounter.js';

import {
  initReferenceHandlers
} from './modules/reference.js';

import {
  initProgressionHandlers
} from './modules/progression.js';

import {
  initMapHandlers, renderMap
} from './modules/map.js';

window.__renderBank = renderBank;
window.__renderExpenseInfo = renderExpenseInfo;
window.__renderMissions = renderMissions;
window.__checkOverdueMissions = checkOverdueMissions;
window.__chargeFeed = chargeFeed;

export function renderHeader() {
  const el = $('guild-title');
  if (!el) return;
  const rank = getGuildRank();
  el.innerHTML = `Гильдия <span class="guild-rank">${rank}-ранга</span> «Клинки зари»`;
}

window.__renderHeader = renderHeader;

async function openModal(name) {
  const el = $('modal-' + name);
  if (!el) return;
  el.style.display = 'flex';

  if (name === 'members') {
    collapseAllMembers();
    renderMembers();
  }
  if (name === 'bank') renderBank();
  if (name === 'date') { fillDateInputs(); updateDateDisplay(); }
  if (name === 'history') renderHistory();
  if (name === 'expenses') { renderExpenses(); showError('pay-error', ''); }
  if (name === 'warehouse') { renderWarehouse(); showError('wh-error', ''); }
  if (name === 'traders') { renderTraders(); showError('tr-error', ''); }
  if (name === 'missions') { renderMissions(); await checkOverdueMissions(); }
  if (name === 'stoila') { renderStoila(); showError('stoila-error', ''); }
  if (name === 'travel') { renderTravel(); }
  if (name === 'encounter') { renderEncounter(); }
  if (name === 'map') { renderMap(); }
}

function closeModal(el) {
  if (el.id === 'modal-character-card') {
    requestCloseCharacterCard();
    return;
  }
  if (el.id === 'modal-mission-form') {
    el.style.display = 'none';
    const missions = $('modal-missions');
    if (missions) missions.style.display = 'flex';
    renderMissions();
    return;
  }
  el.style.display = 'none';
}

function showError(id, msg) {
  const el = $(id);
  if (el) el.textContent = msg || '';
}

document.querySelectorAll('.main-menu button').forEach(btn => {
  btn.addEventListener('click', () => openModal(btn.dataset.modal));
});

document.querySelectorAll('.modal-overlay').forEach(overlay => {
  overlay.querySelectorAll('[data-close]').forEach(btn => {
    btn.addEventListener('click', () => closeModal(overlay));
  });
});

// Закрытие модальных окон по Esc (клик вне окна окно не закрывает)
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  if (document.querySelector('.dialog-overlay')) return;
  if (document.querySelector('.ref-tabs.open')) return;
  const openOverlays = Array.from(document.querySelectorAll('.modal-overlay'))
    .filter(el => el.style.display !== 'none' && el.id !== 'modal-mission-form');
  if (!openOverlays.length) return;
  const mapModal = openOverlays.find(el => el.id === 'modal-map');
  const mapCard = $('map-card-overlay');
  if (mapModal && mapCard && !mapCard.hidden) {
    mapCard.hidden = true;
    e.preventDefault();
    return;
  }
  const topmost = openOverlays[openOverlays.length - 1];
  if (topmost) {
    closeModal(topmost);
    if (document.activeElement && typeof document.activeElement.blur === 'function') {
      document.activeElement.blur();
    }
    e.preventDefault();
  }
});

initDateSelects();
initDateHandlers();
initSostavHandlers();
initBankHandlers();
initSkladHandlers();
initTorgovcyHandlers();
initMissionsHandlers();
initStoilaHandlers();
initPersonajHandlers();
initTravelHandlers();
initEncounterHandlers();
initReferenceHandlers();
initProgressionHandlers();
initMapHandlers();

updateDateDisplay();
renderHeader();
renderMembers();
renderBank();
