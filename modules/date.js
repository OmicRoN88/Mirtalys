/* ============================================================
   DATE.JS — Логика даты и времени
   Все месяцы по 30 дней, 360 дней в году
   ============================================================ */

import {
  $, state, persist,
  MONTHS, WEEKDAYS, DAYS_IN_MONTH, CAMPAIGN_START
} from './core.js';

export function formatDate(date) {
  const wd = WEEKDAYS[weekdayIndex(date)];
  const month = MONTHS[date.month - 1];
  const hh = String(date.hours).padStart(2, '0');
  const mm = String(date.minutes).padStart(2, '0');
  return `${wd}, ${date.day} ${month}, ${date.year} год. ${hh}:${mm}`;
}

// ============================================================
// ДЕНЬ НЕДЕЛИ
// В мире со 30-дневными месяцами формула Зеллера (для григорианского
// календаря) давала скачки дня недели на стыках месяцев: после
// «воскресенья» наступала «пятница». Считаем день недели от счёта
// дней с начала времен: смещение подобрано так, чтобы 19 февраля
// 2926 года (старт кампании) оставался вторником, как и было.
// ============================================================

const WEEKDAY_OFFSET = 6;

export function weekdayIndex(date) {
  return ((absoluteDay(date) + WEEKDAY_OFFSET) % 7 + 7) % 7;
}

/* ============================================================
   СЕЗОНЫ
   Месяцы по григорианской схеме: декабрь-февраль — зима,
   март-май — весна, июнь-август — лето, сентябрь-ноябрь — осень.
   Сезон используется погодой в Путешествии и показывается в шапке.
   ============================================================ */

export const SEASON_BY_MONTH = {
  1: 'Зима', 2: 'Зима', 3: 'Весна', 4: 'Весна', 5: 'Весна',
  6: 'Лето', 7: 'Лето', 8: 'Лето',
  9: 'Осень', 10: 'Осень', 11: 'Осень', 12: 'Зима'
};

export function getSeason(month) {
  return SEASON_BY_MONTH[month] || 'Весна';
}

const SEASON_COLORS = {
  'Зима':  '#7ec8ff',
  'Весна': '#4ade80',
  'Лето':  '#ffd166',
  'Осень': '#ffb86b'
};

export function daysInMonth(month) {
  return 30;
}

export function absoluteDay(d) {
  return (d.year - 1) * 360 + (d.month - 1) * 30 + (d.day - 1);
}

export function daysBetween(a, b) {
  return absoluteDay(b) - absoluteDay(a);
}

export function addMinutes(date, minutes) {
  const d = { ...date };
  d.minutes += minutes;
  while (d.minutes >= 60) { d.minutes -= 60; d.hours += 1; }
  while (d.hours >= 24) { d.hours -= 24; d.day += 1; }
  while (d.day > 30) {
    d.day -= 30;
    d.month += 1;
    if (d.month > 12) { d.month = 1; d.year += 1; }
  }
  return d;
}

export function nextDayMorning(date) {
  const d = { ...date };
  d.day += 1;
  if (d.day > 30) {
    d.day = 1; d.month += 1;
    if (d.month > 12) { d.month = 1; d.year += 1; }
  }
  d.hours = 7; d.minutes = 0;
  return d;
}

export function updateDateDisplay() {
  const formatted = formatDate(state.date);
  const season = getSeason(state.date.month);
  const seasonColor = SEASON_COLORS[season] || 'var(--text)';
  $('topbar-date').innerHTML = `${formatted} · <strong style="color: ${seasonColor}">${season}</strong>`;
  $('date-display-big').innerHTML = `${formatted} · <span style="color: ${seasonColor}">${season}</span>`;

  const startStr = `${CAMPAIGN_START.day} ${MONTHS[CAMPAIGN_START.month - 1]}, ${CAMPAIGN_START.year} года`;
  const passed = daysBetween(CAMPAIGN_START, state.date);
  const passedStr = passed >= 0 ? passed : 0;
  $('topbar-start').innerHTML = `Старт кампании: <strong>${startStr}</strong>. Прошло <strong>${passedStr}</strong> дн.`;
}

export function fillDateInputs() {
  $('set-year').value = state.date.year;
  $('set-month').value = state.date.month;
  $('set-day').value = state.date.day;
  const t = String(state.date.hours).padStart(2,'0') + ':' + String(state.date.minutes).padStart(2,'0');
  $('set-time').value = t;
}

export function initDateSelects() {
  const monthSel = $('set-month');
  if (!monthSel) return;
  monthSel.innerHTML = '';
  MONTHS.forEach((m, i) => {
    const opt = document.createElement('option');
    opt.value = i + 1;
    opt.textContent = m.charAt(0).toUpperCase() + m.slice(1);
    monthSel.appendChild(opt);
  });

  const timeSel = $('set-time');
  if (!timeSel) return;
  timeSel.innerHTML = '';
  for (let h = 0; h < 24; h++) {
    for (let m = 0; m < 60; m += 30) {
      const val = String(h).padStart(2,'0') + ':' + String(m).padStart(2,'0');
      const opt = document.createElement('option');
      opt.value = val;
      opt.textContent = val;
      timeSel.appendChild(opt);
    }
  }
}

// После изменения даты: обновить отображение, счётчик расходов, корм
function afterDateChange() {
  persist();
  updateDateDisplay();
  fillDateInputs();
  if (typeof window.__renderExpenseInfo === 'function') window.__renderExpenseInfo();
  if (typeof window.__chargeFeed === 'function') window.__chargeFeed();
  if (typeof window.__renderMissions === 'function') window.__renderMissions();
}

export function initDateHandlers() {
  $('btn-plus-1h').addEventListener('click', () => {
    state.date = addMinutes(state.date, 60);
    afterDateChange();
  });

  $('btn-plus-2h').addEventListener('click', () => {
    state.date = addMinutes(state.date, 120);
    afterDateChange();
  });

  $('btn-plus-6h').addEventListener('click', () => {
    state.date = addMinutes(state.date, 360);
    afterDateChange();
  });

  $('btn-next-day').addEventListener('click', () => {
    state.date = nextDayMorning(state.date);
    afterDateChange();
  });

  $('btn-set-date').addEventListener('click', () => {
    const errEl = $('date-error');
    if (errEl) errEl.textContent = '';

    const year = parseInt($('set-year').value, 10);
    const month = parseInt($('set-month').value, 10);
    const day = parseInt($('set-day').value, 10);
    const time = $('set-time').value;
    const [hh, mm] = time.split(':').map(Number);

    if (!Number.isInteger(year) || year < 1) {
      if (errEl) errEl.textContent = 'Год должен быть ≥ 1';
      return;
    }
    if (!Number.isInteger(month) || month < 1 || month > 12) {
      if (errEl) errEl.textContent = 'Месяц от 1 до 12';
      return;
    }
    if (!Number.isInteger(day) || day < 1 || day > 30) {
      if (errEl) errEl.textContent = 'День должен быть от 1 до 30';
      return;
    }
    state.date = { year, month, day, hours: hh, minutes: mm };
    afterDateChange();
  });
}
