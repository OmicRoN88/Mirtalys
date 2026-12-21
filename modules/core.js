/* ============================================================
   CORE.JS — Фундамент Мирталиса
   ============================================================ */

const STORAGE_KEY = 'mirtalis_state_v1';

export const $ = id => document.getElementById(id);

export function floorTenths(x) { return Math.floor(x * 10) / 10; }
export function ceilTenths(x) { return Math.ceil(x * 10) / 10; }
export function roundTenths(x) { return Math.round(x * 10) / 10; }

export function formatMoney(n) {
  const r = roundTenths(n);
  if (Number.isInteger(r)) return r + ' ЗМ';
  return r.toFixed(1) + ' ЗМ';
}

export function formatQty(n) {
  const r = roundTenths(n);
  if (Number.isInteger(r)) return r.toString();
  return r.toFixed(1);
}

export function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}

export function escapeAttr(s) {
  return String(s).replace(/"/g, '&quot;');
}

export function cssEscape(s) {
  return String(s).replace(/["\\]/g, '\\$&');
}

function defaultState() {
  return {
    date: { year: 2926, month: 2, day: 19, hours: 12, minutes: 0 },
    members: [],
    accounts: {},
    unallocatedFunds: 0,
    totals: { commonIncome: 0, commonExpense: 0 },
    history: [],
    expenses: [],
    expensesLastPaidMonth: null,
    expensesLastPaidAmount: 0,
    warehouse: [],
    traders: [],
    missions: [],
    stoila: [],
    feed: 0,
    feedLastChargedDay: null,
    encounter: {
      active: false, round: 1, turnIndex: 0, combatants: [],
      finished: false, logs: {}, history: [], surpriseSide: null
    }
  };
}

export function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultState();
    const s = JSON.parse(raw);
    if (!s || typeof s !== 'object' || !s.date || !Array.isArray(s.members)) {
      return defaultState();
    }

    const isObject = v => v !== null && typeof v === 'object' && !Array.isArray(v);
    if (!isObject(s.encounter) || !Array.isArray(s.encounter.combatants)) {
      s.encounter = {
        active: false, round: 1, turnIndex: 0, combatants: [],
        finished: false, logs: {}, history: [], surpriseSide: null
      };
    } else {
      if (!isObject(s.encounter.logs)) s.encounter.logs = {};
      if (!Array.isArray(s.encounter.history)) s.encounter.history = [];
      if (typeof s.encounter.round !== 'number') s.encounter.round = 1;
      if (typeof s.encounter.turnIndex !== 'number') s.encounter.turnIndex = 0;
      if (typeof s.encounter.active !== 'boolean') s.encounter.active = false;
      if (typeof s.encounter.finished !== 'boolean') s.encounter.finished = false;
      if (!s.encounter.surpriseSide) s.encounter.surpriseSide = null;
    }

    if (!s.accounts) s.accounts = {};
    if (typeof s.unallocatedFunds !== 'number') s.unallocatedFunds = 0;
    if (!s.totals) s.totals = { commonIncome: 0, commonExpense: 0 };
    if (!Array.isArray(s.history)) s.history = [];
    if (!Array.isArray(s.expenses)) s.expenses = [];
    if (!s.expensesLastPaidMonth) s.expensesLastPaidMonth = null;
    if (typeof s.expensesLastPaidAmount !== 'number') s.expensesLastPaidAmount = 0;
    if (!Array.isArray(s.warehouse)) s.warehouse = [];
    if (!Array.isArray(s.traders)) s.traders = [];
    if (!Array.isArray(s.missions)) s.missions = [];
    if (!Array.isArray(s.stoila)) s.stoila = [];
    if (typeof s.feed !== 'number') s.feed = 0;
    if (!s.feedLastChargedDay) s.feedLastChargedDay = null;
    s.members.forEach(m => {
      if (typeof m.fired !== 'boolean') m.fired = false;
      if (!m.type) m.type = 'Игрок';
      if (!m.rank) m.rank = '';
      if (!m.position) m.position = '';
      if (!m.info) m.info = '';
      if (!m.expanded) m.expanded = false;
      if (!Array.isArray(m.classes)) m.classes = [];
      if (typeof m.level !== 'number') m.level = 1;
      if (!m.species) m.species = '';
      if (typeof m.hp !== 'number') m.hp = 10;
      if (typeof m.maxHp !== 'number') m.maxHp = 10;
      if (typeof m.ac !== 'number') m.ac = 10;
      if (typeof m.passivePerception !== 'number') m.passivePerception = 10;
      if (typeof m.weight !== 'number') m.weight = 0;
      delete m.status;
      delete m.statusDate;
    });
    if (s.date.day > 30) s.date.day = 30;
    if (s.date.month > 12) s.date.month = 12;
    return s;
  } catch {
    return defaultState();
  }
}

export function saveState(state) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

export let state = loadState();

export function persist() { saveState(state); }

export function ensureAccount(name) {
  if (!state.accounts[name]) {
    state.accounts[name] = { personalIn: 0, personalOut: 0, commonShare: 0, commonExpenseShare: 0 };
  }
  return state.accounts[name];
}

/* ============================================================
   РАНГИ
   ============================================================ */

export function getActivePlayers() {
  return state.members.filter(m => m.type === 'Игрок' && !m.fired);
}

export function getAveragePlayerLevel() {
  const players = getActivePlayers();
  if (!players.length) return 0;
  const sum = players.reduce((s, p) => s + (p.level || 1), 0);
  return Math.round(sum / players.length);
}

export function getMaxPlayerLevel() {
  const players = getActivePlayers();
  if (!players.length) return 1;
  return Math.max(...players.map(p => p.level || 1));
}

export function getGuildRank() {
  const avg = getAveragePlayerLevel();
  if (avg <= 2) return 'E';
  if (avg <= 6) return 'D';
  if (avg <= 8) return 'C';
  if (avg <= 12) return 'B';
  if (avg <= 14) return 'A';
  return 'S';
}

/* ============================================================
   КОНСТАНТЫ
   ============================================================ */

export const MONTHS = ['января','февраля','марта','апреля','мая','июня',
                       'июля','августа','сентября','октября','ноября','декабря'];
export const WEEKDAYS = ['Воскресенье','Понедельник','Вторник','Среда',
                         'Четверг','Пятница','Суббота'];
export const DAYS_IN_MONTH = [30,30,30,30,30,30,30,30,30,30,30,30];

export const WAREHOUSE_CATEGORIES = ['Оружие', 'Броня', 'Снаряжение', 'Инструменты',
                                    'Ресурсы', 'Пища', 'Расходники', 'Маг. предмет'];
export const WAREHOUSE_UNITS = ['шт.', 'кг', 'л', 'м'];

export const TRADER_CATEGORIES = ['Оружейник', 'Бронник', 'Лекарь', 'Травник', 'Кузнец',
                                  'Ювелир', 'Алхимик', 'Торговец едой', 'Торговец снаряжением',
                                  'Магический торговец', 'Прочее'];

export const CAMPAIGN_START = { year: 2926, month: 2, day: 19 };

export const DND_CLASSES = ['Артефактор', 'Бард', 'Варвар', 'Воин', 'Волшебник',
                            'Друид', 'Жрец', 'Колдун', 'Монах', 'Паладин', 'Плут',
                            'Следопыт', 'Чародей'];

export const DND_LEVELS = Array.from({ length: 20 }, (_, i) => i + 1);
