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
  initMusicHandlers
} from './modules/music.js';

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
  overlay.addEventListener('click', e => {
    if (e.target === overlay) closeModal(overlay);
  });
  overlay.querySelectorAll('[data-close]').forEach(btn => {
    btn.addEventListener('click', () => closeModal(overlay));
  });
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
initMusicHandlers();
initProgressionHandlers();
initMapHandlers();

updateDateDisplay();
renderHeader();
renderMembers();
renderBank();
